"""Read-only store-scoped sales and inventory analytics for Stockwise.

All money is calculated in integer cents until it is returned as a dollar amount.
Each chart only shows rows belonging to the logged-in user's store.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import Product, Sale, SaleItem, utc_now

PERIODS = {"7d": "Last 7 days", "30d": "Last 30 days", "12m": "Last 12 months"}


def month_start(months_back: int, today: date) -> date:
    """Return the first day of the month, going back a number of months."""
    index = today.year * 12 + (today.month - 1) - months_back
    return date(index // 12, index % 12 + 1, 1)


def period_dates(period: str, today: date) -> tuple[date, list[date]]:
    """Define inclusive UTC reporting dates and every day/month shown on charts.

    Empty buckets remain visible with a zero value, so charts do not invent sales.
    """
    if period == "7d":
        start = today - timedelta(days=6)
        buckets = [start + timedelta(days=i) for i in range(7)]
    elif period == "30d":
        start = today - timedelta(days=29)
        buckets = [start + timedelta(days=i) for i in range(30)]
    elif period == "12m":
        start = month_start(11, today)
        buckets = [month_start(11 - i, today) for i in range(12)]
    else:
        raise ValueError("Unknown analytics period")
    return start, buckets


def build_dashboard(db: Session, store_id: int, period: str = "30d") -> dict:
    """Build KPI totals and four chart datasets from one authorized store.

    Sales use completed checkout snapshots, including archived products. Inventory
    category counts use today's *active* product records. All periods are UTC.
    Revenue is gross recorded sales, not profit (purchase costs aren't stored).
    """
    now = utc_now()
    start, bucket_dates = period_dates(period, now.date())
    since = datetime.combine(start, datetime.min.time())

    # Do not rely on client-provided store IDs: callers use the authenticated store.
    sale_rows = db.execute(
        select(Sale.id, Sale.created_at, Sale.total_cents)
        .where(Sale.store_id == store_id, Sale.created_at >= since)
    ).all()
    metrics = {d.isoformat(): {"revenue_cents": 0, "transactions": 0, "units": 0}
               for d in bucket_dates}
    total_cents = 0

    def bucket_key(stamp: datetime) -> str:
        """Map a sale timestamp to its daily or monthly chart bucket."""
        when = stamp.date()
        return (when.replace(day=1) if period == "12m" else when).isoformat()

    for sale_id, created_at, revenue_cents in sale_rows:
        key = bucket_key(created_at)
        if key not in metrics:
            continue
        metrics[key]["revenue_cents"] += revenue_cents
        metrics[key]["transactions"] += 1
        total_cents += revenue_cents

    # Join sale items to the store-scoped sales, so the item IDs cannot cross stores.
    sold_items = db.execute(
        select(SaleItem.product_id, SaleItem.product_name, SaleItem.quantity,
               SaleItem.unit_price_cents, Sale.created_at)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .where(Sale.store_id == store_id, Sale.created_at >= since)
    ).all()
    total_units = 0
    top = defaultdict(lambda: {"units_sold": 0, "revenue_cents": 0})
    for product_id, product_name, qty, price_cents, created_at in sold_items:
        key = bucket_key(created_at)
        if key not in metrics:
            continue
        metrics[key]["units"] += qty
        total_units += qty
        entry = top[(product_id, product_name)]
        entry["units_sold"] += qty
        entry["revenue_cents"] += qty * price_cents

    categories = db.execute(
        select(Product.category, func.count(Product.id), func.sum(Product.quantity))
        .where(Product.store_id == store_id, Product.is_active.is_(True))
        .group_by(Product.category)
        .order_by(Product.category)
    ).all()
    category_data = [
        {"category": name, "products": int(count), "units": int(units or 0)}
        for name, count, units in categories
    ]
    top_products = [
        {"product_id": product_id, "name": name, "units_sold": counts["units_sold"],
         "revenue": round(counts["revenue_cents"] / 100, 2)}
        for (product_id, name), counts in sorted(
            top.items(), key=lambda row: (-row[1]["units_sold"], row[0][1])
        )[:8]
    ]
    points = [
        {"date": key, "label": (date.fromisoformat(key).strftime('%b %Y')
                                   if period == '12m' else date.fromisoformat(key).strftime('%b %d')),
         "revenue": round(values["revenue_cents"] / 100, 2),
         "transactions": values["transactions"], "units": values["units"]}
        for key, values in metrics.items()
    ]
    return {
        "period": period,
        "period_label": PERIODS[period],
        "timezone": "UTC",
        "start_date": start.isoformat(),
        "end_date": now.date().isoformat(),
        "summary": {
            "revenue": round(total_cents / 100, 2),
            "transactions": len(sale_rows),
            "units_sold": total_units,
            "average_sale": round(total_cents / len(sale_rows) / 100, 2) if sale_rows else 0,
        },
        "series": points,
        "top_products": top_products,
        "categories": category_data,
    }
