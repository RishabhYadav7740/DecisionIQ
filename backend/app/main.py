import json
import logging
import time
from collections import OrderedDict
from datetime import date
from typing import Annotated, Literal

import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.concurrency import run_in_threadpool

from .agent import run
from .ai import answer
from .analytics import filtered, summarize
from .core import MAX_ROWS, settings
from .datasets import ALIASES, Cleaning, inspect, read_table, records, sample, standardize, suggest, upload_bytes
from .ml import anomalies, run_forecast
from .rag import document, extract, retrieve, samples

app = FastAPI(title="DecisionIQ API", version="2.0.0")
log = logging.getLogger("decisioniq")
requests = OrderedDict()
app.add_middleware(CORSMiddleware, allow_origins=settings.frontend_url.split(","),
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"])


@app.middleware("http")
async def limits(request: Request, call_next):
    if request.method == "POST":
        maximum = 3_500_000
        declared = request.headers.get("content-length", "")
        if declared and (not declared.isdecimal() or len(declared) > 10 or int(declared) > maximum):
            return JSONResponse({"detail": "The request exceeds the size limit. Use a smaller dataset."}, 413)
        received = 0
        original = request.receive

        async def bounded_receive():
            nonlocal received
            message = await original()
            received += len(message.get("body", b""))
            if received > maximum:
                raise HTTPException(413, "The request exceeds the size limit.")
            return message

        request._receive = bounded_receive
        costly = request.url.path in ("/api/chat", "/api/report", "/api/predictions")
        key = (request.client.host if request.client else "unknown", costly)
        now = time.monotonic()
        until, count = requests.pop(key, (now + 60, 0))
        if now >= until:
            until, count = now + 60, 0
        requests[key] = (until, count + 1)
        if len(requests) > 2048:
            requests.popitem(last=False)
        if count >= (18 if costly else 100):
            return JSONResponse({"detail": "Too many requests. Try again in a minute."}, 429)
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(Exception)
async def error_handler(request, error):
    log.error("Request failed (%s)", type(error).__name__)
    return JSONResponse({"detail": "DecisionIQ could not complete this request."}, 500)


@app.get("/health")
def health():
    return {"status": "ok", "gemini_configured": bool(settings.gemini_api_key)}


Text = Annotated[str, Field(max_length=160)]
Amount = Annotated[float, Field(ge=-1e12, le=1e12, allow_inf_nan=False)]


class Sale(BaseModel):
    model_config = ConfigDict(extra="forbid")
    date: Annotated[date, Field(ge=date(1900, 1, 1), le=date(2100, 12, 31))]
    revenue: Amount
    cost: Amount | None = None
    expenses: Amount | None = None
    profit: Amount | None = None
    quantity: Amount | None = None
    unit_price: Amount | None = None
    discount: Amount | None = None
    inventory: Amount | None = None
    order_id: Text | None = None
    product: Text | None = None
    category: Text | None = None
    region: Text | None = None


class Selection(BaseModel):
    rows: list[Sale] | None = Field(default=None, min_length=1, max_length=MAX_ROWS)
    start: date | None = None
    end: date | None = None
    category: Text | None = None
    product: Text | None = None
    region: Text | None = None

    def frame(self):
        return sample() if self.rows is None else pd.DataFrame(
            [row.model_dump(mode="json", exclude_unset=True) for row in self.rows])

    def selected(self, frame=None):
        return filtered(self.frame() if frame is None else frame, self.start, self.end,
                        self.category, self.product, self.region)


class Prediction(Selection):
    horizon: int = Field(default=4, ge=1, le=12)
    sensitivity: float = Field(default=.02, ge=.01, le=.10)


class Chunk(BaseModel):
    content: str = Field(min_length=1, max_length=900)
    page: int | None = Field(default=None, ge=1, le=30)
    position: int = Field(ge=1, le=60)


class Document(BaseModel):
    name: Text
    chunks: list[Chunk] = Field(min_length=1, max_length=60)


class Search(BaseModel):
    question: str = Field(min_length=2, max_length=1600)
    documents: list[Document] = Field(default_factory=list, max_length=5)
    include_samples: bool = True

    def corpus(self):
        return [item.model_dump() for item in self.documents]


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4500)


class Chat(Selection, Search):
    history: list[Message] = Field(default_factory=list, max_length=8)
    include_documents_in_prompt: bool = False


class Scenario(Selection):
    sales_change: float = Field(ge=-90, le=300, allow_inf_nan=False)
    expenses_change: float = Field(ge=-90, le=300, allow_inf_nan=False)


def numbers(frame):
    result = summarize(frame)
    result["scenario_available"] = bool(
        len(frame) and {"cost", "expenses"} <= set(frame) and frame[["cost", "expenses"]].notna().all().all()
        and frame.revenue.sum() > 0)
    return result


def rows_for_upload(frame):
    if any(frame[col].dropna().astype(str).str.len().gt(160).any() for col in ("product", "category", "region", "order_id") if col in frame):
        raise HTTPException(422, "Mapped text values must be at most 160 characters.")
    if frame.date.min() < "1900-01-01" or frame.date.max() > "2100-12-31":
        raise HTTPException(422, "Dates must be between 1900 and 2100.")
    rows = records(frame)
    if len(json.dumps(rows, ensure_ascii=False).encode()) > 2_800_000:
        raise HTTPException(413, "The cleaned dataset is too large to analyze. Try fewer rows or mapped columns.")
    return rows


def quality_for(frame, mapping):
    normalized, quality = inspect(frame, mapping)
    outliers = {}
    for field in normalized.select_dtypes(include="number"):
        values = normalized[field].dropna()
        if len(values) >= 4:
            low, high = values.quantile([.25, .75])
            iqr = high - low
            outliers[field] = int(((values < low - 1.5 * iqr) | (values > high + 1.5 * iqr)).sum())
    return {**quality, "outliers": outliers}


async def uploaded(file):
    content, extension = await upload_bytes(file, {"csv", "xlsx"})
    return await run_in_threadpool(read_table, content, extension)


@app.post("/api/data/preview")
async def preview(file: UploadFile = File()):
    frame = await uploaded(file)
    mapping = suggest(frame.columns)
    return {"columns": frame.columns.tolist(), "mapping": mapping, "fields": list(ALIASES),
            "quality": quality_for(frame, mapping), "sample": records(frame.head(10))}


@app.post("/api/data/clean")
async def clean(file: UploadFile = File(), cleaning: str = Form()):
    try:
        options = Cleaning.model_validate_json(cleaning)
    except ValidationError:
        raise HTTPException(422, "Invalid column mapping or cleaning options.") from None
    original = await uploaded(file)
    frame, _ = standardize(original, options)
    return {"rows": rows_for_upload(frame), "before": quality_for(original, options.mapping),
            "after": quality_for(frame, {field: field for field in frame.columns})}


@app.get("/api/data/sample")
def sample_file():
    content = sample().to_csv(index=False)
    return Response(content, media_type="text/csv", headers={"Content-Disposition": 'attachment; filename="retail-sample.csv"'})


@app.post("/api/analytics")
def analytics(request: Selection):
    frame = request.frame()
    selected = request.selected(frame)
    return {**numbers(selected),
            "options": {field: sorted(frame[field].dropna().unique())[:250] for field in ("product", "category", "region") if field in frame},
            "range": {"start": frame.date.min(), "end": frame.date.max()},
            "period": {"start": selected.date.min(), "end": selected.date.max()} if len(selected) else None}


@app.post("/api/predictions")
def predictions(request: Prediction):
    frame = request.selected()
    return {"forecast": run_forecast(frame, request.horizon, cache=request.rows is None),
            "anomalies": anomalies(frame, contamination=request.sensitivity)}


@app.get("/api/knowledge/sample")
def sample_knowledge():
    return [{"name": item["name"], "passages": len(item["chunks"])} for item in samples()]


@app.post("/api/knowledge/upload")
async def knowledge_upload(file: UploadFile = File()):
    content, extension = await upload_bytes(file, {"pdf", "txt", "docx"})
    return document(file.filename or "Document", await run_in_threadpool(extract, content, extension))


@app.post("/api/knowledge/search")
def knowledge_search(request: Search):
    return {"sources": retrieve(request.question, request.corpus(), request.include_samples)}


def evidence_for(request):
    frame = request.selected()
    evidence = summarize(frame)
    context = {"totals": evidence["totals"], "months": evidence["monthly"][-6:],
               "products_by_profit": sorted((row for row in evidence["groups"].get("product", [])
                                             if row.get("profit") is not None), key=lambda row: -row["profit"])[:5],
               "categories": evidence["groups"].get("category", [])[:5]}
    if any(word in request.question.lower() for word in ("future", "forecast", "predict", "next")):
        estimate = run_forecast(frame, cache=request.rows is None)
        context["forecast"] = {key: estimate[key] for key in ("model", "forecast_total", "future", "message") if key in estimate}
    return context


@app.post("/api/evidence")
def evidence(request: Chat):
    return {"evidence": evidence_for(request),
            "sources": retrieve(request.question, request.corpus(), request.include_samples)}


@app.post("/api/chat")
def chat(request: Chat):
    allowed = retrieve(request.question, request.corpus() if request.include_documents_in_prompt else [], request.include_samples)
    return {"markdown": answer(request.question, evidence_for(request), [m.model_dump() for m in request.history], allowed),
            "sources": allowed}


@app.post("/api/report")
def decision_report(request: Chat):
    return run(request.selected(), request.question, request.corpus(), request.include_samples)


@app.post("/api/scenario")
def scenario(request: Scenario):
    data = numbers(request.selected())
    if not data["scenario_available"]:
        raise HTTPException(422, "What-if analysis needs positive revenue and complete cost and expense columns.")
    totals = data["totals"]
    current = totals["revenue"] - totals["cost"] - totals["expenses"]
    multiplier = 1 + request.sales_change / 100
    sales = totals["revenue"] * multiplier
    profit = sales - totals["cost"] * multiplier - totals["expenses"] * (1 + request.expenses_change / 100)
    return {"revenue": round(sales, 2), "profit": round(profit, 2),
            "margin": round(profit / sales * 100, 2), "profit_change": round(profit - current, 2)}
