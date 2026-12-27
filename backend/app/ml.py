from functools import lru_cache
from io import StringIO

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from .datasets import records

LOOKBACK = 8


def features(when, history):
    phase = 2 * np.pi * when.day_of_year / 365.25
    return [history[-lag] for lag in (1, 2, 4, 8)] + [
        np.mean(history[-4:]), np.mean(history[-8:]), np.std(history[-4:]),
        np.sin(phase), np.cos(phase),
    ]


def score(actual, predicted):
    return {"mae": round(float(mean_absolute_error(actual, predicted)), 2),
            "rmse": round(float(np.sqrt(mean_squared_error(actual, predicted))), 2),
            "r2": round(float(r2_score(actual, predicted)), 4) if np.ptp(actual) > 0 else None}


def forest():
    return RandomForestRegressor(n_estimators=70, min_samples_leaf=2, random_state=44, n_jobs=1)


def forecast(frame, horizon=4, artifact=None):
    if frame.empty:
        return {"message": "Select a date range containing sales observations."}
    observations = frame.assign(when=pd.to_datetime(frame.date)).groupby("when").revenue.sum()
    weeks = observations.resample("W-SUN").sum(min_count=1)
    first = observations.index[0]
    last = observations.index[-1]
    weeks = weeks[(weeks.index - pd.Timedelta(days=6) >= first) & (weeks.index <= last)]
    # Use the latest uninterrupted weekly segment. A missing week is unknown, not zero sales.
    missing = np.flatnonzero(weeks.isna())
    if len(missing):
        weeks = weeks.iloc[missing[-1] + 1:]
    if len(weeks) < 30:
        return {"message": "Forecasting needs at least 30 consecutive complete weeks with recorded sales."}
    values = weeks.tolist()
    dates = list(weeks.index)
    split = len(values) - max(6, int(len(values) * .2))
    train_x = [features(dates[i], values[:i]) for i in range(LOOKBACK, split)]
    model = forest().fit(train_x, values[LOOKBACK:split])

    def predict_recursively(estimator, history, targets):
        history = list(history)
        predictions = []
        for when in targets:
            prediction = float(estimator.predict([features(when, history)])[0])
            predictions.append(prediction)
            history.append(prediction)
        return predictions

    predicted = predict_recursively(model, values[:split], dates[split:])
    baseline = [values[split - 1]] * len(predicted)
    train_x.extend(features(dates[i], values[:i]) for i in range(split, len(values)))
    model.fit(train_x, values[LOOKBACK:])
    if artifact:
        joblib.dump({"estimator": model, "lookback": LOOKBACK, "last_date": dates[-1], "history": values[-LOOKBACK:]}, artifact)
    future_dates = [dates[-1] + pd.Timedelta(weeks=i) for i in range(1, horizon + 1)]
    future = predict_recursively(model, values, future_dates)

    def point(when, **fields):
        return {"date": when.strftime("%Y-%m-%d"), **{k: round(v, 2) for k, v in fields.items()}}

    return {"historical": [point(when, actual=value) for when, value in zip(dates, values)],
            "evaluation": [point(when, actual=actual, predicted=prediction, baseline=reference)
                           for when, actual, prediction, reference in zip(dates[split:], values[split:], predicted, baseline)],
            "future": [point(when, predicted=value) for when, value in zip(future_dates, future)],
            "metrics": score(values[split:], predicted), "baseline": score(values[split:], baseline),
            "forecast_total": round(sum(future), 2), "train_weeks": split, "test_weeks": len(predicted)}


@lru_cache(maxsize=10)
def cached_forecast(series: str, horizon: int):
    return forecast(pd.read_json(StringIO(series), dtype={"date": str, "revenue": float}), horizon)


def run_forecast(frame, horizon=4):
    sales = frame.groupby("date", as_index=False).revenue.sum()
    return cached_forecast(sales.to_json(orient="records", double_precision=12), horizon)


def anomalies(frame, artifact=None):
    frame = frame.copy()
    fields = [field for field in ("revenue", "expenses", "profit", "quantity", "cost") if field in frame]
    features = frame[fields].apply(pd.to_numeric, errors="coerce")
    fields = [field for field in fields if features[field].nunique() > 1]
    if len(frame) < 30 or not fields:
        return {"items": [], "count": None, "features": fields,
                "message": "Anomaly detection needs at least 30 transactions and a varying numeric feature."}
    features = features[fields].fillna(features[fields].median())
    model = IsolationForest(n_estimators=75, contamination=0.02, random_state=44, n_jobs=1)
    model.fit(features)
    if artifact:
        joblib.dump({"estimator": model, "features": fields, "medians": features.median().to_dict()}, artifact)
    frame["score"] = -model.decision_function(features)
    flagged = frame[frame.score > 0].sort_values("score", ascending=False)
    columns = [key for key in ("date", "order_id", "product", "category", *fields, "score") if key in flagged]
    return {"items": records(flagged[columns].head(100).round(4)), "count": len(flagged), "features": fields}
