import asyncio
import csv
import io
import json
import logging
import re
import time
from collections import OrderedDict
from datetime import date
from typing import Annotated, Literal
from uuid import UUID

import pandas as pd
from fastapi import Body, Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse
from pydantic import BaseModel, Field, ValidationError
from starlette.concurrency import run_in_threadpool

from .agent import graph
from .analytics import filtered, summarize
from .core import MAX_BYTES, settings
from .database import User, authenticate
from .datasets import ALIASES, Cleaning, inspect, read_table, records, sample, standardize, suggest, upload_bytes
from .ml import anomalies, run_forecast
from .rag import demo_documents, extract, ingest, retrieve

app = FastAPI(title="DecisionIQ API", version="1.0.0")
log = logging.getLogger("decisioniq")
usage = OrderedDict()
model_slots = asyncio.Semaphore(2)
CurrentUser = Annotated[User, Depends(authenticate)]


@app.middleware("http")
async def limits(request: Request, call_next):
    if request.method in ("POST", "PUT", "PATCH"):
        limit = MAX_BYTES + 64_000 if request.headers.get("content-type", "").startswith("multipart/") else 196_608
        declared = request.headers.get("content-length")
        if declared and (not declared.isdecimal() or len(declared) > 12 or int(declared) > limit):
            return JSONResponse({"detail": "Request exceeds the upload limit."}, 413)
        received = 0
        original = request.receive

        async def bounded_receive():
            nonlocal received
            message = await original()
            received += len(message.get("body", b""))
            if received > limit:
                raise HTTPException(413, "Request exceeds the upload limit.")
            return message

        request._receive = bounded_receive

    if request.url.path.startswith("/api/") and request.method != "OPTIONS":
        costly = request.url.path.endswith(("/agent", "/search", "/forecast")) or (
            request.method == "POST" and request.url.path.endswith("/documents"))
        address = request.client.host if request.client else "unknown"
        key = (address, costly)
        now = time.monotonic()
        expiry, count = usage.pop(key, (now + 60, 0))
        if expiry <= now:
            expiry, count = now + 60, 0
        usage[key] = expiry, count + 1
        if len(usage) > 2048:
            usage.popitem(last=False)
        if count >= (24 if costly else 180):
            return JSONResponse({"detail": "Too many requests. Try again in a minute."}, 429, headers={"Retry-After": str(max(1, int(expiry - now)))})
    return await call_next(request)


app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.frontend_url.split(",") if o.strip()],
                   allow_methods=["GET", "POST", "PUT", "DELETE"], allow_headers=["Authorization", "Content-Type"])


@app.exception_handler(Exception)
async def server_error(request, error):
    log.error("Unhandled request failure (%s)", type(error).__name__)
    return JSONResponse({"detail": "DecisionIQ could not complete this request."}, status_code=500)


@app.get("/health")
def health():
    return {"status": "ok", "demo": settings.demo_enabled}


def demo_only():
    if not settings.demo_enabled:
        raise HTTPException(404, "Demo mode is disabled.")


def table(user, dataset):
    return pd.DataFrame.from_records(user.get("diq_datasets", dataset, "data")["data"])


class Scope:
    def __init__(self, start: date | None = None, end: date | None = None,
                 category: Annotated[str | None, Query(max_length=250)] = None,
                 product: Annotated[str | None, Query(max_length=250)] = None):
        self.start = start
        self.end = end
        self.category = category
        self.product = product

    def apply(self, frame):
        return filtered(frame, self.start, self.end, self.category, self.product)


Filters = Annotated[Scope, Depends(Scope)]
Horizon = Annotated[int, Query(ge=1, le=12)]


def overview(frame, scope):
    selected = scope.apply(frame)
    result = summarize(selected)
    result.update({
        "options": {**{field: sorted(frame[field].dropna().unique().tolist())[:500]
                       for field in ("product", "category") if field in frame},
                    "min": frame.date.min(), "max": frame.date.max()},
        "sample": records(selected.head(20)),
    })
    return result


def csv_download(rows, name):
    output = io.StringIO(newline="")
    if rows:
        writer = csv.DictWriter(output, fieldnames=list(rows[0]))
        writer.writeheader()
        for row in rows:
            writer.writerow({key: "'" + v if isinstance(v, str) and (v.startswith(("\t", "\r", "\n")) or re.match(r"^\s*[=+\-@]", v)) else v
                             for key, v in row.items()})
    return Response(output.getvalue(), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


async def uploaded_table(file):
    data, extension = await upload_bytes(file, {"csv", "xlsx"})
    return await run_in_threadpool(read_table, data, extension)


@app.post("/api/preview")
async def preview(file: UploadFile = File()):
    frame = await uploaded_table(file)
    mapping = suggest(frame.columns)
    _, quality = inspect(frame, mapping)
    return {"columns": frame.columns.tolist(), "mapping": mapping, "quality": quality,
            "sample": records(frame.head(10)), "fields": list(ALIASES)}


def cleaning_from_json(value):
    try:
        return Cleaning.model_validate_json(value)
    except ValidationError:
        raise HTTPException(422, "Invalid column mapping or cleaning options.") from None


@app.post("/api/demo/clean", dependencies=[Depends(demo_only)])
async def demo_clean(file: UploadFile = File(), cleaning: str = Form()):
    frame, _ = standardize(await uploaded_table(file), cleaning_from_json(cleaning))
    return csv_download(records(frame), "cleaned-dataset.csv")


@app.get("/api/datasets")
def datasets(user: CurrentUser):
    return user.list("diq_datasets", "id,name,quality,created_at")


@app.post("/api/datasets", status_code=201)
async def create_dataset(user: CurrentUser, file: UploadFile = File(), cleaning: str = Form()):
    frame, quality = standardize(await uploaded_table(file), cleaning_from_json(cleaning))
    item = user.save("diq_datasets", {"name": (file.filename or "Dataset")[:120], "quality": quality, "data": records(frame)})
    return {key: item[key] for key in ("id", "name", "quality", "created_at")}


@app.delete("/api/datasets/{dataset}", status_code=204)
def delete_dataset(dataset: UUID, user: CurrentUser):
    user.delete("diq_datasets", dataset)


@app.get("/api/demo/data", dependencies=[Depends(demo_only)])
def sample_data():
    return csv_download(records(sample()), "decisioniq-synthetic-retail.csv")


@app.get("/api/datasets/{dataset}/data")
def dataset_data(dataset: UUID, user: CurrentUser):
    return csv_download(records(table(user, dataset)), "cleaned-dataset.csv")


@app.get("/api/demo/overview", dependencies=[Depends(demo_only)])
def demo_overview(scope: Filters):
    return overview(sample(), scope)


@app.get("/api/datasets/{dataset}/overview")
def private_overview(dataset: UUID, scope: Filters, user: CurrentUser):
    return overview(table(user, dataset), scope)


@app.get("/api/demo/forecast", dependencies=[Depends(demo_only)])
def demo_forecast(scope: Filters, horizon: Horizon = 4):
    return run_forecast(scope.apply(sample()), horizon)


@app.get("/api/datasets/{dataset}/forecast")
def private_forecast(dataset: UUID, scope: Filters, user: CurrentUser, horizon: Horizon = 4):
    return run_forecast(scope.apply(table(user, dataset)), horizon)


@app.get("/api/demo/anomalies", dependencies=[Depends(demo_only)])
def demo_anomalies(scope: Filters):
    return anomalies(scope.apply(sample()))


@app.get("/api/datasets/{dataset}/anomalies")
def private_anomalies(dataset: UUID, scope: Filters, user: CurrentUser):
    return anomalies(scope.apply(table(user, dataset)))


@app.get("/api/demo/documents", dependencies=[Depends(demo_only)])
def demo_docs():
    return [{"id": doc.stem, "name": doc.name, "chunk_count": len(extract(doc.read_bytes(), "txt"))} for doc in demo_documents()]


@app.get("/api/documents")
def documents(user: CurrentUser):
    return user.list("diq_documents", "id,name,created_at,chunk_count")


@app.post("/api/documents", status_code=201)
async def add_document(user: CurrentUser, file: UploadFile = File()):
    data, extension = await upload_bytes(file, {"pdf", "txt", "docx"})
    async with model_slots:
        chunks = await run_in_threadpool(extract, data, extension)
        return await run_in_threadpool(ingest, user, (file.filename or "Document")[:120], chunks)


@app.delete("/api/documents/{document}", status_code=204)
def delete_document(document: UUID, user: CurrentUser):
    user.delete("diq_documents", document)


class Search(BaseModel):
    query: str = Field(min_length=2, max_length=1000)


@app.post("/api/demo/search", dependencies=[Depends(demo_only)])
def demo_search(payload: Search):
    return retrieve(payload.query)


@app.post("/api/search")
def search(payload: Search, user: CurrentUser):
    return retrieve(payload.query, user)


class Message(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=9000)


class Task(BaseModel):
    question: str = Field(min_length=1, max_length=1600)
    history: list[Message] = Field(default_factory=list, max_length=12)
    report: bool = False
    start: date | None = None
    end: date | None = None
    category: str | None = Field(default=None, max_length=250)
    product: str | None = Field(default=None, max_length=250)


STATUS = {"analysis": "Business data analyzed and KPIs calculated", "forecast": "Forecast checked",
          "anomalies": "Unusual observations checked", "knowledge": "Knowledge base checked",
          "compose": "Recommendations prepared"}


def execute(frame, task, user=None):
    selected = filtered(frame, task.start, task.end, task.category, task.product)
    state = {"frame": selected, "user": user, "report": task.report, "question": task.question,
             "history": [entry.model_dump() for entry in task.history]}

    def events():
        yield json.dumps({"type": "status", "message": "Analyzing business data"}) + "\n"
        try:
            for event in graph.stream(state, config={"recursion_limit": 9}, stream_mode="updates"):
                for name, value in event.items():
                    if name in STATUS:
                        yield json.dumps({"type": "status", "message": STATUS[name]}) + "\n"
                    if name == "knowledge":
                        state.update(value)
                    if name == "compose":
                        yield json.dumps({"type": "result", **value, "citations": state.get("citations", [])}, ensure_ascii=False) + "\n"
        except HTTPException as error:
            yield json.dumps({"type": "error", "message": str(error.detail)}) + "\n"
        except Exception as error:
            log.error("Agent execution failure (%s)", type(error).__name__)
            yield json.dumps({"type": "error", "message": "The agent could not complete this request."}) + "\n"

    async def stream():
        generator = iter(events())
        async with model_slots:
            while line := await run_in_threadpool(next, generator, None):
                yield line

    return StreamingResponse(stream(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@app.post("/api/demo/agent", dependencies=[Depends(demo_only)])
def demo_agent(task: Task):
    if not task.report:
        raise HTTPException(404, "Not found.")
    return execute(sample(), task)


@app.post("/api/datasets/{dataset}/agent")
def private_agent(dataset: UUID, task: Task, user: CurrentUser):
    if not task.report:
        raise HTTPException(404, "Not found.")
    return execute(table(user, dataset), task, user)


class Report(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    markdown: str = Field(min_length=1, max_length=30_000)


@app.get("/api/reports")
def reports(user: CurrentUser):
    return user.list("diq_reports", "id,name,created_at")


@app.post("/api/reports", status_code=201)
def save_report(report: Report, user: CurrentUser):
    return user.save("diq_reports", report.model_dump())


@app.get("/api/reports/{report}")
def get_report(report: UUID, user: CurrentUser):
    return user.get("diq_reports", report)


@app.delete("/api/reports/{report}", status_code=204)
def delete_report(report: UUID, user: CurrentUser):
    user.delete("diq_reports", report)


class Conversation(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    messages: list[Message] = Field(max_length=40)


@app.get("/api/conversations")
def conversations(user: CurrentUser):
    return user.list("diq_conversations", "id,name,created_at")


@app.post("/api/conversations", status_code=201)
def create_conversation(conversation: Conversation, user: CurrentUser):
    return user.save("diq_conversations", conversation.model_dump())


@app.get("/api/conversations/{conversation}")
def get_conversation(conversation: UUID, user: CurrentUser):
    return user.get("diq_conversations", conversation)


@app.put("/api/conversations/{conversation}")
def update_conversation(conversation: UUID, payload: Conversation, user: CurrentUser):
    rows = user.rest("PATCH", "diq_conversations", params={"id": f"eq.{conversation}"},
                     json=payload.model_dump(), headers={"Prefer": "return=representation"})
    if not rows:
        raise HTTPException(404, "This conversation could not be found.")
    return rows[0]


@app.delete("/api/conversations/{conversation}", status_code=204)
def delete_conversation(conversation: UUID, user: CurrentUser):
    user.delete("diq_conversations", conversation)
