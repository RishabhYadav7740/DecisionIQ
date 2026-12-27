from functools import lru_cache
from io import StringIO

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest, RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

from .datasets import records

LOOKBACK = 8
EVALUATION_HORIZON = 4
MODELS = {"Last-value baseline": None, "Linear regression": LinearRegression,
          "Random forest": lambda: RandomForestRegressor(
              n_estimators=50, min_samples_leaf=3, random_state=44, n_jobs=1)}


def features(when, history):
    phase = 2 * np.pi * when.day_of_year / 365.25
    return [history[-lag] for lag in (1, 2, 4, 8)] + [
        np.mean(history[-4:]), np.mean(history[-8:]), np.sin(phase), np.cos(phase),
        (when - pd.Timestamp("2000-01-02")).days / 365.25,
    ]


def score(actual, predicted):
    return {
        "mae": round(float(mean_absolute_error(actual, predicted)), 2),
        "rmse": round(float(np.sqrt(mean_squared_error(actual, predicted))), 2),
        "r2": round(float(r2_score(actual, predicted)), 4) if len(actual) >= 2 and np.ptp(actual) > 0 else None,
    }


def weekly_sales(frame):
    observations = frame.assign(when=pd.to_datetime(frame.date)).groupby("when").revenue.sum()
    weeks = observations.resample("W-SUN").sum(min_count=1)
    first, last = observations.index[[0, -1]]
    weeks = weeks[(weeks.index - pd.Timedelta(days=6) >= first) & (weeks.index <= last)]
    missing = np.flatnonzero(weeks.isna())
    if len(missing):
        weeks = weeks.iloc[missing[-1] + 1:]
    return weeks.tail(260)


def predict(estimator, history, dates):
    history = list(history)
    if estimator is None:
        return [history[-1]] * len(dates)
    predictions = []
    for when in dates:
        prediction = float(estimator.predict([features(when, history)])[0])
        history.append(prediction)
        predictions.append(prediction)
    return predictions


def forecast(frame, horizon=4, artifact=None):
    if frame.empty:
        return {"message": "Select filters that include sales observations."}
    weeks = weekly_sales(frame)
    if len(weeks) < 30:
        return {"message": "Forecasting needs at least 30 consecutive complete weeks with recorded sales."}
    values, dates = weeks.tolist(), list(weeks.index)
    split = len(values) - max(6, len(values) // 5)
    x = [features(dates[i], values[:i]) for i in range(LOOKBACK, len(values))]

    def train(factory, origin):
        return factory().fit(x[:origin - LOOKBACK], values[LOOKBACK:origin]) if factory else None

    def evaluate(factory, origins, stop):
        output = []
        for origin in origins:
            output.extend(predict(train(factory, origin), values[:origin],
                                  dates[origin:min(origin + EVALUATION_HORIZON, stop)]))
        return output

    # The calibration folds end before the test period. Each validation block is forecast recursively.
    calibration = list(range(split - EVALUATION_HORIZON * 2, split, EVALUATION_HORIZON))
    cv = {name: score(values[calibration[0]:split], evaluate(factory, calibration, split))
          for name, factory in MODELS.items()}
    winner = min(MODELS, key=lambda name: cv[name]["mae"])
    holdout = {name: evaluate(factory, range(split, len(values), EVALUATION_HORIZON), len(values))
               for name, factory in MODELS.items()}
    comparisons = [{"model": name, "validation_mae": cv[name]["mae"],
                    **score(values[split:], holdout[name])} for name in MODELS]
    estimator = train(MODELS[winner], len(values))
    if artifact:
        joblib.dump({"model": winner, "estimator": estimator, "last_date": dates[-1],
                     "history": values[-LOOKBACK:]}, artifact)
    future_dates = [dates[-1] + pd.Timedelta(weeks=i) for i in range(1, horizon + 1)]
    future = predict(estimator, values, future_dates)

    def point(when, **fields):
        return {"date": when.date().isoformat(), **{key: round(value, 2) for key, value in fields.items()}}

    return {
        "model": winner, "comparison": comparisons, "last_date": dates[-1].date().isoformat(),
        "historical": [point(when, actual=value) for when, value in zip(dates, values)],
        "evaluation": [point(when, actual=actual, predicted=estimate)
                       for when, actual, estimate in zip(dates[split:], values[split:], holdout[winner])],
        "future": [point(when, predicted=value) for when, value in zip(future_dates, future)],
        "forecast_total": round(sum(future), 2), "train_weeks": split, "test_weeks": len(values) - split,
        "evaluation_horizon": EVALUATION_HORIZON,
    }


@lru_cache(maxsize=8)
def sample_forecast(series, horizon):
    return forecast(pd.read_json(StringIO(series), dtype={"date": str, "revenue": float}), horizon)


def run_forecast(frame, horizon=4, cache=False):
    if cache:
        sales = frame.groupby("date", as_index=False).revenue.sum()
        return sample_forecast(sales.to_json(orient="records", double_precision=12), horizon)
    return forecast(frame, horizon)


def anomalies(frame, artifact=None, contamination=0.02):
    frame = frame.copy()
    fields = [field for field in ("revenue", "expenses", "profit", "quantity", "cost") if field in frame]
    values = frame[fields].apply(pd.to_numeric, errors="coerce")
    fields = [field for field in fields if values[field].nunique() > 1]
    if len(frame) < 30 or not fields:
        return {"items": [], "count": None, "features": fields,
                "message": "Anomaly detection needs at least 30 transactions and a varying numeric feature."}
    medians = values[fields].median()
    values = values[fields].fillna(medians)
    model = IsolationForest(n_estimators=60, contamination=contamination, random_state=44, n_jobs=1)
    model.fit(values)
    if artifact:
        joblib.dump({"estimator": model, "features": fields, "medians": medians.to_dict()}, artifact)
    spread = (values.quantile(0.75) - values.quantile(0.25)).replace(0, np.nan)
    deviation = values.sub(medians).abs().div(spread).fillna(0)
    frame["score"] = -model.decision_function(values)
    flagged = frame[frame.score > 0].sort_values("score", ascending=False).head(30).copy()
    reasons = deviation.loc[flagged.index].idxmax(axis=1)
    flagged["review"] = [f"Review {field.replace('_', ' ')} ({values.loc[index, field]:,.2f}) against the dataset median ({medians[field]:,.2f})."
                         for index, field in reasons.items()]
    columns = [key for key in ("date", "order_id", "product", "region", *fields, "score", "review") if key in flagged]
    return {"items": records(flagged[columns].round(4)), "count": int((frame.score > 0).sum()),
            "features": fields, "contamination": contamination}
