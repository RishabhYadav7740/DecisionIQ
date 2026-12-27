"""Train the reproducible sample artifacts using the same code as the notebooks."""
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.datasets import sample
from app.ml import anomalies, forecast

target = ROOT / "models"
target.mkdir(exist_ok=True)
sales = forecast(sample(), artifact=target / "forecast.joblib")
anomalies(sample(), artifact=target / "anomalies.joblib")
summary = {key: sales[key] for key in ("model", "comparison", "train_weeks", "test_weeks", "evaluation_horizon")}
(ROOT / "docs/sample-model-evaluation.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf8")
print(json.dumps(summary, indent=2))
