import io
import json

import pandas as pd
import pytest
from docx import Document
from fastapi import HTTPException
from fastapi.testclient import TestClient
from openpyxl import Workbook

from app.analytics import summarize
from app.datasets import Cleaning, read_table, sample, standardize, suggest
from app.main import app
from app.ml import anomalies, features, forecast
from app.rag import extract, retrieve

client = TestClient(app)


def upload(text, filename="data.csv"):
    return {"file": (filename, text, "text/csv")}


def test_sample_dashboard_and_filters():
    result = client.get("/api/demo/overview").json()
    assert result["rows"] == 4380
    assert result["totals"]["orders"] == 4380
    assert result["totals"]["revenue"] == pytest.approx(sample().revenue.sum())
    subset = client.get("/api/demo/overview?category=Outdoor&start=2024-02-01&end=2024-02-29").json()
    assert 0 < subset["rows"] < result["rows"]
    assert list(subset["groups"]["category"])[0]["category"] == "Outdoor"
    selected = sample().query("category == 'Outdoor' and date >= '2024-02-01' and date <= '2024-02-29'")
    assert subset["totals"]["revenue"] == pytest.approx(selected.revenue.sum())
    assert client.get("/api/demo/overview?end=2024-02-01&start=2024-02-03").status_code == 422
    assert client.get("/api/demo/overview?product=unknown").json()["rows"] == 0


def test_mapping_approval_and_negative_values():
    content = b"Purchased On,Turnover,Order ID\n2024-01-01,20,A\n2024-01-01,20,A\n2024-01-02,-3,B\ninvalid,10,C\n"
    preview = client.post("/api/preview", files=upload(content))
    assert preview.status_code == 200
    assert preview.json()["quality"]["duplicates"] == 1
    mapping = {"date": "Purchased On", "revenue": "Turnover", "order_id": "Order ID"}
    cleaning = {"mapping": mapping, "remove_duplicates": True}
    reply = client.post("/api/demo/clean", files=upload(content), data={"cleaning": json.dumps(cleaning)})
    assert reply.status_code == 422
    cleaning["drop_invalid_required"] = True
    reply = client.post("/api/demo/clean", files=upload(content), data={"cleaning": json.dumps(cleaning)})
    assert reply.status_code == 200
    assert list(pd.read_csv(io.StringIO(reply.text)).revenue) == [20, -3]


@pytest.mark.parametrize(("data", "filename", "status"), [
    (b"", "empty.csv", 422), (b"Revenue,Date\n", "headers.csv", 422),
    (b"a,a\n1,2", "duplicate.csv", 422), (b"a,b\n1", "malformed.csv", 422),
    (b"x", "data.pdf", 415), (b"garbage", "data.xlsx", 422),
    (b"A\n" + b"1\n" * 10001, "oversized.csv", 422),
])
def test_invalid_uploads(data, filename, status):
    assert client.post("/api/preview", files=upload(data, filename)).status_code == status


def test_excel_upload_and_unavailable_metrics():
    workbook = Workbook()
    workbook.active.append(["Date", "Sales"])
    workbook.active.append(["2024-04-01", 250])
    target = io.BytesIO()
    workbook.save(target)
    response = client.post("/api/preview", files=upload(target.getvalue(), "sales.xlsx"))
    assert response.status_code == 200
    source = read_table(target.getvalue(), "xlsx")
    frame, _ = standardize(source, Cleaning(mapping=suggest(source.columns)))
    output = summarize(frame)
    assert output["totals"] == {"revenue": 250}
    with pytest.raises(HTTPException):
        standardize(source, Cleaning(mapping={"date": "Date"}))


def test_forecast_metrics_and_no_holdout_leakage():
    frame = sample().copy()
    result = forecast(frame)
    assert len(result["future"]) == 4
    assert result["metrics"]["mae"] > 0 and result["baseline"]["rmse"] > 0
    assert result["evaluation"][0]["date"] > result["historical"][result["train_weeks"] - 1]["date"]
    cutoff = result["historical"][result["train_weeks"] - 1]["date"]
    frame.loc[frame.date > cutoff, "revenue"] *= 10
    changed = forecast(frame)
    assert [row["predicted"] for row in changed["evaluation"]] == [row["predicted"] for row in result["evaluation"]]
    assert changed["metrics"]["mae"] > result["metrics"]["mae"]
    assert features(pd.Timestamp("2025-01-01"), list(range(8)))[:4] == [7, 6, 4, 0]
    assert "30 consecutive" in forecast(frame.head(10))["message"]


def test_anomaly_scores():
    dataset = sample()
    first = anomalies(dataset)
    assert first["count"] >= 1
    assert first["items"][0]["score"] > 0
    assert first["items"] == anomalies(dataset)["items"]
    assert anomalies(dataset.head(5))["count"] is None


def test_rag_parsing_and_sources():
    doc = Document()
    doc.add_paragraph("Inventory policy. Check retail stock weekly.")
    buffer = io.BytesIO()
    doc.save(buffer)
    assert "Check retail stock" in extract(buffer.getvalue(), "docx")[0]["content"]
    assert extract(b"Inventory guidance", "txt")[0]["content"] == "Inventory guidance"
    assert retrieve("inventory replenishment")[0]["name"].endswith(".txt")
    assert retrieve("xylophonic") == []
    with pytest.raises(HTTPException):
        extract(b"invalid", "pdf")


def run_task(question, **fields):
    response = client.post("/api/demo/agent", json={"question": question, **fields})
    assert response.status_code == 200
    events = [json.loads(row) for row in response.text.splitlines()]
    assert events[-1]["type"] == "result", events
    return events


def test_agent_report_and_follow_up():
    results = run_task("Generate report", report=True)
    assert sum(event["type"] == "status" for event in results) == 6
    assert "## Recommended actions" in results[-1]["markdown"]
    assert results[-1]["citations"]
    results = run_task("What about that?", history=[{"role": "user", "content": "What are the inventory guidelines?"}])
    assert results[-1]["citations"]
    assert any("Knowledge base" in event.get("message", "") for event in results)


def test_backend_rejects_anonymous_private_access():
    for path in ("/api/datasets", "/api/documents", "/api/reports", "/api/conversations",
                 "/api/datasets/56c3f046-4790-4d89-897c-108058faf3c2/overview"):
        assert client.get(path).status_code == 401


def test_health_swagger_and_cors():
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/docs").status_code == 200
    response = client.options("/api/demo/overview",
        headers={"origin": "http://localhost:3000", "access-control-request-method": "GET"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
