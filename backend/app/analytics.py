import pandas as pd
from fastapi import HTTPException

from .datasets import records


def filtered(frame, start=None, end=None, category=None, product=None, region=None):
    if start and end and start > end:
        raise HTTPException(422, "Start date must be on or before end date.")
    selected = frame
    for field, value in (("category", category), ("product", product), ("region", region)):
        if value and field in selected:
            selected = selected[selected[field] == value]
    if start:
        selected = selected[selected.date >= start.isoformat()]
    if end:
        selected = selected[selected.date <= end.isoformat()]
    return selected.copy()


def summarize(frame):
    data = frame.copy()
    for field in ("cost", "expenses", "profit", "inventory"):
        if field in data:
            data[field] = pd.to_numeric(data[field], errors="coerce")
    if "profit" not in data and {"cost", "expenses"} <= set(data):
        data["profit"] = data.revenue - data.cost - data.expenses
    dates = pd.to_datetime(data.date)
    data["month"] = dates.dt.strftime("%Y-%m")
    data["year"] = dates.dt.strftime("%Y")
    money = [col for col in ("revenue", "expenses", "profit", "cost") if col in data]
    totals = {col: round(float(data[col].sum()), 2) for col in money if data[col].notna().any()}
    if "profit" in totals and data.loc[data.profit.notna(), "revenue"].sum() > 0:
        totals["margin"] = round(totals["profit"] / data.loc[data.profit.notna(), "revenue"].sum() * 100, 2)
    if "order_id" in data and data.order_id.notna().any():
        totals["orders"] = int(data.order_id.nunique())
    monthly = data.groupby("month")[money].sum(min_count=1).round(2).reset_index()
    if len(monthly) >= 2:
        current, previous = monthly.iloc[-1], monthly.iloc[-2]
        consecutive = pd.Period(current.month, "M") - pd.Period(previous.month, "M")
        if consecutive.n == 1 and previous.revenue > 0:
            totals["growth"] = round((current.revenue / previous.revenue - 1) * 100, 2)

    groups = {}
    for field in ("category", "product", "region"):
        if field in data:
            grouped = data.groupby(field)[money].sum(min_count=1).reset_index()
            groups[field] = records(grouped.sort_values("revenue", ascending=False).round(2).head(100))
    inventory = []
    if {"product", "inventory"} <= set(data):
        latest = data.dropna(subset=["product", "inventory"]).sort_values("date", kind="stable")
        inventory = records(latest.drop_duplicates("product", keep="last")[["product", "date", "inventory"]]
                            .sort_values("inventory").head(100))
    distribution = []
    if not data.empty:
        distribution = [{"band": str(band), "rows": int(count)}
                        for band, count in pd.cut(data.revenue, bins=6, precision=0).value_counts(sort=False).items()]
    return {"totals": totals, "monthly": records(monthly),
            "yearly": records(data.groupby("year")[money].sum(min_count=1).round(2).reset_index()),
            "groups": groups, "inventory": inventory, "distribution": distribution, "rows": len(data)}
