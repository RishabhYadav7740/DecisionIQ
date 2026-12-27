"""Train and export trusted, reproducible models for the synthetic dataset."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.datasets import sample
from app.ml import anomalies, forecast

target = ROOT / ".runtime" / "models"
target.mkdir(parents=True, exist_ok=True)
sales = forecast(sample(), artifact=target / "retail-random-forest.joblib")
outliers = anomalies(sample(), artifact=target / "retail-isolation-forest.joblib")
evaluation = {
    "dataset": "synthetic_retail.csv",
    "transactions": len(sample()),
    "forecast": {key: sales[key] for key in ("metrics", "baseline", "train_weeks", "test_weeks", "forecast_total")},
    "anomalies": {"count": outliers["count"], "features": outliers["features"]},
}
(ROOT / "docs").mkdir(exist_ok=True)
(ROOT / "docs" / "sample-model-evaluation.json").write_text(json.dumps(evaluation, indent=2) + "\n", encoding="utf-8")
print(json.dumps(evaluation, indent=2))
