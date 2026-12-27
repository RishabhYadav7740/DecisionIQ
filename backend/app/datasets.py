import csv
import io
import re
from functools import lru_cache
from zipfile import BadZipFile, ZipFile

import numpy as np
import pandas as pd
from fastapi import HTTPException, UploadFile
from pydantic import BaseModel, Field

from .core import MAX_BYTES, MAX_ROWS, ROOT

ALIASES = {
    "date": ["order date", "date", "transaction date", "sales date", "invoice date"],
    "revenue": ["revenue", "sales", "total sales", "sales amount", "net sales", "amount"],
    "cost": ["cost", "cost of goods", "cogs"],
    "expenses": ["expenses", "expense", "operating expenses"],
    "profit": ["profit", "net profit", "margin amount"],
    "order_id": ["order id", "invoice id", "transaction id"],
    "product": ["product name", "product", "item", "sku"],
    "category": ["category", "product category", "segment"],
    "region": ["region", "country", "state", "territory"],
    "quantity": ["quantity", "units", "units sold"],
    "unit_price": ["unit price", "price"],
    "discount": ["discount", "discount rate"],
    "inventory": ["inventory level", "inventory", "stock"],
}
NUMERIC = set(ALIASES) - {"date", "order_id", "product", "category", "region"}


class Cleaning(BaseModel):
    mapping: dict[str, str] = Field(default_factory=dict, max_length=20)
    remove_duplicates: bool = False
    drop_invalid_required: bool = False


async def upload_bytes(file: UploadFile, extensions: set[str]):
    extension = (file.filename or "").lower().rsplit(".", 1)[-1]
    if extension not in extensions:
        raise HTTPException(415, f"Allowed formats: {', '.join(sorted(extensions))}.")
    data = await file.read(MAX_BYTES + 1)
    if not data or len(data) > MAX_BYTES:
        raise HTTPException(413 if data else 422, "Choose a nonempty file up to 2 MB.")
    return data, extension


def guard_zip(data: bytes, required: str):
    with ZipFile(io.BytesIO(data)) as archive:
        members = archive.infolist()
        if len(members) > 1000 or sum(member.file_size for member in members) > 32 * 1024 * 1024:
            raise ValueError("Expanded document exceeds the processing limit.")
        if required not in archive.namelist():
            raise ValueError("File contents do not match the extension.")


def records(frame):
    return frame.astype(object).where(frame.notna(), None).to_dict("records")


def read_table(data, extension):
    try:
        if extension == "xlsx":
            guard_zip(data, "xl/workbook.xml")
            raw = pd.read_excel(io.BytesIO(data), engine="openpyxl", dtype=str,
                                nrows=MAX_ROWS + 2, header=None, keep_default_na=False)
        else:
            rows = []
            for row in csv.reader(io.StringIO(data.decode("utf-8-sig")), strict=True):
                if not row:
                    continue
                if len(row) > 40 or (rows and len(row) != len(rows[0])):
                    raise ValueError("CSV rows must contain the same number of columns, up to 40.")
                rows.append(row)
                if len(rows) > MAX_ROWS + 1:
                    break
            raw = pd.DataFrame(rows)
    except (ValueError, BadZipFile, OSError, csv.Error):
        raise HTTPException(422, "Could not read this table. Use a valid UTF-8 CSV or XLSX workbook.") from None
    if len(raw) < 2 or len(raw) > MAX_ROWS + 1 or not 1 <= len(raw.columns) <= 40:
        raise HTTPException(422, "Provide 1–10,000 data rows and 1–40 columns.")
    columns = [str(value).strip() for value in raw.iloc[0]]
    if any(not column or len(column) > 100 for column in columns) or len(set(columns)) != len(columns):
        raise HTTPException(422, "Column headers must be unique, nonempty and at most 100 characters.")
    result = raw.iloc[1:].copy()
    result.columns = columns
    return result.replace(r"^\s*$", None, regex=True)


def suggest(columns):
    normalized = {re.sub(r"[^a-z0-9]+", " ", col.lower()).strip(): col for col in columns}
    result = {}
    for field, aliases in ALIASES.items():
        match = next((normalized[alias] for alias in [field.replace("_", " "), *aliases] if alias in normalized), None)
        if match:
            result[field] = match
    return result


def inspect(frame, mapping):
    invalid = {}
    negative = {}
    result = pd.DataFrame(index=frame.index)
    for field, column in mapping.items():
        source = frame[column]
        if field == "date":
            parsed = pd.to_datetime(source, format="mixed", errors="coerce", utc=True)
            result[field] = parsed.dt.strftime("%Y-%m-%d")
            invalid[field] = int((source.notna() & parsed.isna()).sum())
        elif field in NUMERIC:
            parsed = pd.to_numeric(source, errors="coerce").replace([np.inf, -np.inf], np.nan)
            parsed = parsed.where(parsed.abs() <= 1e12)
            invalid[field] = int((source.notna() & parsed.isna()).sum())
            negative[field] = int(parsed.lt(0).sum())
            result[field] = parsed
        else:
            result[field] = source.astype("string").str.strip().replace("", pd.NA)
    quality = {"rows": len(frame), "duplicates": int(frame.duplicated().sum()),
               "missing": {col: int(frame[col].isna().sum()) for col in frame},
               "invalid": invalid, "negative": negative}
    return result, quality


def standardize(frame, cleaning):
    mapping = cleaning.mapping
    if set(mapping) - set(ALIASES) or set(mapping.values()) - set(frame.columns):
        raise HTTPException(422, "Map recognized business fields to columns in this file.")
    if len(set(mapping.values())) != len(mapping):
        raise HTTPException(422, "Each source column can map to only one business field.")
    if not {"date", "revenue"} <= mapping.keys():
        raise HTTPException(422, "Map a date column and a revenue column to analyze this dataset.")
    _, quality = inspect(frame, mapping)
    if cleaning.remove_duplicates:
        frame = frame.drop_duplicates()
    result, _ = inspect(frame, mapping)
    if cleaning.drop_invalid_required:
        result = result.dropna(subset=["date", "revenue"])
    if result[["date", "revenue"]].isna().any().any():
        raise HTTPException(422, "Some dates or revenue values are missing or invalid. Fix the file or approve dropping those rows.")
    if result.empty:
        raise HTTPException(422, "No valid date and revenue rows remain.")
    return result, {**quality, "saved_rows": len(result)}


@lru_cache(maxsize=1)
def sample():
    frame = read_table((ROOT / "datasets" / "synthetic_retail.csv").read_bytes(), "csv")
    return standardize(frame, Cleaning(mapping=suggest(frame.columns)))[0]
