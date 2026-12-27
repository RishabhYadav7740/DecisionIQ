import io
import json

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook

from app.core import settings
from app.datasets import sample
from app.main import app
from app.ml import anomalies, features, forecast, run_forecast

client = TestClient(app)


def upload(data, name="sales.csv"):
    return {"file": (name, data)}


def test_sample_and_session_data_match_scope():
    sample_data = client.post("/api/analytics", json={}).json()
    assert sample_data["rows"] == 4380
    rows = [
        {"date": "2025-01-01", "revenue": 125, "expenses": 10, "cost": 70, "region": "East"},
        {"date": "2025-01-02", "revenue": 500, "expenses": 35, "cost": 135, "region": "West"},
    ]
    result = client.post("/api/analytics", json={"rows": rows, "region": "East"})
    assert result.status_code == 200
    assert result.json()["totals"] == {"revenue": 125, "expenses": 10, "profit": 45, "cost": 70, "margin": 36}
    assert client.post("/api/analytics", json={}).json()["rows"] == 4380


def test_clean_preserves_refunds_and_activates_rows():
    content = b"Date,Sales\n2025-01-01,100\n2025-01-01,100\n2025-01-02,-25\ninvalid,5\n"
    mapping = {"mapping": {"date": "Date", "revenue": "Sales"}, "remove_duplicates": True, "drop_invalid_required": True}
    result = client.post("/api/data/clean", files=upload(content), data={"cleaning": json.dumps(mapping)}).json()
    assert result["before"]["duplicates"] == 1
    assert result["after"]["duplicates"] == 0
    assert result["after"]["negative"]["revenue"] == 1
    assert client.post("/api/analytics", json={"rows": result["rows"]}).json()["totals"]["revenue"] == 75


def test_excel_upload_and_missing_required_mapping():
    workbook = Workbook()
    workbook.active.append(["Order Date", "Sales", "Region"])
    workbook.active.append(["2025-01-01", 125, "East"])
    buffer = io.BytesIO()
    workbook.save(buffer)
    response = client.post("/api/data/preview", files=upload(buffer.getvalue(), "sales.xlsx"))
    assert response.json()["mapping"]["date"] == "Order Date"
    invalid = client.post("/api/data/clean", files=upload(buffer.getvalue(), "sales.xlsx"), data={"cleaning": '{"mapping":{}}'})
    assert invalid.status_code == 422


@pytest.mark.parametrize("data,code", [
    (b"", 422), (b"Date,Sales\n", 422), (b"Date,Sales\n2025-01-01\n", 422),
])
def test_bad_upload(data, code):
    assert client.post("/api/data/preview", files=upload(data)).status_code == code


def test_forecast_keeps_selection_independent_of_holdout():
    frame = sample()
    result = forecast(frame)
    assert len(result["comparison"]) == 3
    assert run_forecast(frame, cache=True)["comparison"] == result["comparison"]
    assert result["model"] == min(result["comparison"], key=lambda row: row["validation_mae"])["model"]
    assert result["future"][0]["date"] > result["last_date"]
    boundary = result["evaluation"][0]["date"]
    altered = frame.copy()
    altered.loc[altered.date >= boundary, "revenue"] *= 3
    after = forecast(altered)
    assert result["model"] == after["model"]
    assert result["evaluation"][0]["predicted"] == after["evaluation"][0]["predicted"]
    assert features(pd.Timestamp("2025-01-01"), list(range(8)))[:4] == [7, 6, 4, 0]


def test_small_data_gives_no_fabricated_forecast():
    result = client.post("/api/predictions", json={"rows": [{"date": "2025-01-01", "revenue": 10}]}).json()
    assert "30 consecutive" in result["forecast"]["message"]
    assert "future" not in result["forecast"]
    assert not result["anomalies"]["items"]


def test_anomaly_contains_score_and_review_reason():
    result = anomalies(sample())
    assert result["count"] > 0
    assert result["items"][0]["score"] > 0
    assert "median" in result["items"][0]["review"]


def test_knowledge_is_scoped_to_supplied_documents():
    document = client.post("/api/knowledge/upload", files=upload(b"Refrigeration inspections must happen weekly.", "policy.txt")).json()
    response = client.post("/api/knowledge/search", json={"question": "refrigeration inspections", "include_samples": False, "documents": [document]})
    assert response.json()["sources"][0]["name"] == "policy.txt"
    later = client.post("/api/knowledge/search", json={"question": "refrigeration inspections", "include_samples": False})
    assert later.json()["sources"] == []


def test_agent_selects_relevant_tools():
    response = client.post("/api/report", json={"question": "Review profit", "rows": [
        {"date": "2025-03-01", "revenue": 200, "cost": 50, "expenses": 25},
    ]})
    assert response.status_code == 200
    assert response.json()["steps"] == ["Analyzed transactions", "Generated the report"]
    assert "125.00" in response.json()["markdown"]


def test_scenario_assumptions():
    rows = [{"date": "2025-03-01", "revenue": 200, "cost": 50, "expenses": 25}]
    scenario = client.post("/api/scenario", json={"rows": rows, "sales_change": 10, "expenses_change": 20}).json()
    assert scenario == {"revenue": 220, "profit": 135, "margin": 61.36, "profit_change": 10}
    response = client.post("/api/scenario", json={"rows": [{"date": "2025-03-01", "revenue": 200}], "sales_change": 10, "expenses_change": 20})
    assert response.status_code == 422


def test_provider_failure_is_explicit(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    response = client.post("/api/chat", json={"question": "Which category sold the most?"})
    assert response.status_code == 503
    assert "Gemini" in response.json()["detail"]


def test_legacy_storage_endpoints_are_not_public():
    assert client.get("/api/datasets").status_code == 404
    assert client.get("/health").json()["status"] == "ok"

def test_evidence_works_without_a_gemini_key(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    response = client.post("/api/evidence", json={"question": "inventory",
        "rows": [{"date": "2025-03-01", "revenue": 200}]})
    assert response.status_code == 200
    assert response.json()["evidence"]["totals"]["revenue"] == 200
    assert response.json()["sources"]
    assert "markdown" not in response.json()
