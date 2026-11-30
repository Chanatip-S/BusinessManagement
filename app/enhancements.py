"""Stockwise V2 helpers for private audit history, CSV/XLSX and images.

Functions here do not implement authorization: API routes perform role and
store checks before invoking them. The original database schema stays intact.
"""
from __future__ import annotations

import csv
import io
import os
from itertools import islice
from zipfile import ZipFile, BadZipFile
from pathlib import Path
from decimal import Decimal

from fastapi import HTTPException
from openpyxl import Workbook, load_workbook
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import InventoryEvent, Product
from app.schemas import ProductCreate, dollars_to_cents

FIELDS = (
    "sku", "name", "category", "brand", "condition", "tags",
    "storage_location", "price", "quantity", "low_stock_threshold",
)
MAX_IMPORT_BYTES = 2 * 1024 * 1024
MAX_ROWS = 500


def record_event(db: Session, *, user_id: int, store_id: int, product_id: int,
                 action: str, changes: dict | None = None, reason: str = "",
                 sale_id: int | None = None) -> None:
    """Add a history event to the same transaction as the business operation."""
    db.add(InventoryEvent(
        user_id=user_id, store_id=store_id, product_id=product_id,
        action=action, changes=changes or {}, reason=reason[:200], sale_id=sale_id,
    ))


def product_snapshot(product: Product) -> dict:
    """Return only safe product fields for before/after comparison."""
    return {
        "sku": product.sku, "name": product.name, "category": product.category,
        "brand": product.brand, "condition": product.condition,
        "tags": list(product.tags or []), "storage_location": product.storage_location,
        "price": round(product.price_cents / 100, 2),
        "quantity": product.quantity, "low_stock_threshold": product.low_stock_threshold,
        "is_active": product.is_active,
    }


def diff_snapshots(before: dict, after: dict) -> dict:
    """Return changed field names with old/new values for the audit screen."""
    return {key: {"before": before[key], "after": after[key]}
            for key in before if before[key] != after.get(key)}


def protect_formula(value: object) -> object:
    """Prevent exported spreadsheet cells from running formulas when opened."""
    if isinstance(value, str) and value.lstrip().startswith(("=", "+", "-", "@")):
        return "'" + value
    return value


def export_rows(products: list[Product]) -> list[list]:
    """Convert store products into flat rows for CSV or Excel."""
    result = []
    for item in products:
        result.append([
            protect_formula(item.sku), protect_formula(item.name),
            protect_formula(item.category), protect_formula(item.brand),
            item.condition, protect_formula(", ".join(item.tags or [])),
            protect_formula(item.storage_location), item.price_cents / 100,
            item.quantity, item.low_stock_threshold,
        ])
    return result


def build_export(products: list[Product], format: str) -> tuple[bytes, str, str]:
    """Build a downloadable CSV or XLSX in memory (never on disk)."""
    rows = export_rows(products)
    if format == "csv":
        output = io.StringIO(newline="")
        writer = csv.writer(output)
        writer.writerow(FIELDS)
        writer.writerows(rows)
        return ("\ufeff" + output.getvalue()).encode("utf-8"), "text/csv", "csv"
    if format == "xlsx":
        workbook = Workbook()
        sheet = workbook.active
        sheet.title = "Inventory"
        sheet.append(list(FIELDS))
        for row in rows:
            sheet.append(row)
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = f"A1:J{len(rows) + 1}"
        for cell in sheet[1]:
            from openpyxl.styles import Font, PatternFill
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill(fill_type="solid", fgColor="285E4C")
        for col, width in {"A": 18, "B": 28, "C": 18, "D": 18, "E": 16,
                           "F": 32, "G": 24, "H": 14, "I": 12, "J": 20}.items():
            sheet.column_dimensions[col].width = width
        for cell in sheet["H"][1:]:
            cell.number_format = '"$"#,##0.00'
        output = io.BytesIO()
        workbook.save(output)
        return output.getvalue(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"
    raise HTTPException(422, "Choose csv or xlsx")


def parse_import(data: bytes, filename: str) -> list[dict]:
    """Parse an uploaded spreadsheet, enforcing row/file size and field headers."""
    name = filename.casefold()
    if len(data) > MAX_IMPORT_BYTES:
        raise HTTPException(413, "File is too large (maximum 2 MB)")
    if not data:
        raise HTTPException(422, "Upload a non-empty CSV or XLSX file")
    try:
        if name.endswith(".csv"):
            reader = csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""))
            headers = reader.fieldnames or []
            rows = list(islice(reader, MAX_ROWS + 1))
        elif name.endswith(".xlsx"):
            # A small ZIP can contain a huge XML document; cap decompressed size.
            with ZipFile(io.BytesIO(data)) as archive:
                if (len(archive.infolist()) > 2000 or
                        sum(info.file_size for info in archive.infolist()) > 15 * 1024 * 1024):
                    raise HTTPException(413, "Excel file expands beyond the safe limit")
            book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            try:
                sheet = book.active
                iterator = sheet.iter_rows(values_only=True)
                headers = [str(v).strip() if v is not None else "" for v in next(iterator, [])]
                rows = [dict(zip(headers, values)) for values in islice(iterator, MAX_ROWS + 1)]
            finally:
                book.close()
        else:
            raise HTTPException(422, "Only .csv and .xlsx files are supported")
    except HTTPException:
        raise
    except (UnicodeError, csv.Error, OSError, ValueError, KeyError, EOFError, TypeError, BadZipFile) as exc:
        raise HTTPException(422, f"Could not read the file: {str(exc)[:100]}") from exc
    except Exception as exc:
        # openpyxl raises several distinct errors for corrupt XLSX/ZIP files.
        raise HTTPException(422, "Could not read this spreadsheet") from exc
    if len(rows) > MAX_ROWS:
        raise HTTPException(422, f"Maximum {MAX_ROWS} product rows per import")
    if set(FIELDS) - set(headers):
        raise HTTPException(422, "Missing columns: " + ", ".join(sorted(set(FIELDS) - set(headers))))
    return rows


def validate_import(db: Session, store_id: int, raw_rows: list[dict]) -> tuple[list[ProductCreate], list[dict]]:
    """Check all rows before saving anything; reject duplicates and invalid values."""
    existing_skus = set(db.scalars(select(Product.sku).where(Product.store_id == store_id)).all())
    seen = set()
    clean, errors = [], []
    for index, record in enumerate(raw_rows, start=2):
        try:
            raw = {k: record.get(k) for k in FIELDS}
            for key in ("sku", "name", "category", "brand", "condition", "storage_location", "price", "quantity", "low_stock_threshold"):
                if raw[key] is not None:
                    raw[key] = str(raw[key]).strip()
            raw["brand"] = raw["brand"] or ""
            raw["storage_location"] = raw["storage_location"] or ""
            raw["condition"] = raw["condition"] or "good"
            raw["low_stock_threshold"] = raw["low_stock_threshold"] or "3"
            raw["tags"] = [s.strip() for s in str(raw["tags"] or "").split(",") if s.strip()]
            row = ProductCreate.model_validate(raw)
            sku = row.sku.strip()
            if sku in existing_skus or sku in seen:
                raise ValueError(f"Duplicate SKU '{sku}' (already in this store or spreadsheet)")
            seen.add(sku)
            clean.append(row)
        except (ValidationError, ValueError, TypeError) as exc:
            errors.append({"row": index, "error": str(exc)[:220]})
    return clean, errors


def image_root() -> Path:
    """Locate private image storage (never the publicly served web folder)."""
    return Path(os.getenv("PRODUCT_IMAGE_DIR", "./product_images")).resolve()
