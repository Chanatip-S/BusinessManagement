"""Business logic: price comparison and cross-selling recommendations.

No AI service or external price API is needed; both algorithms use only
products and transactions that belong to the authenticated store.
"""
from __future__ import annotations

from collections import defaultdict
from statistics import median

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import Product, Sale, SaleItem
from app.schemas import ProductOut, ProductSimilarity, money


def product_view(product: Product) -> ProductOut:
    """Convert an internal Product database row into a public API response.

    Format cents as dollars and calculate the low-stock flag so that
    the frontend receives the same fields for all products."""
    return ProductOut(
        id=product.id,
        store_id=product.store_id,
        sku=product.sku,
        name=product.name,
        category=product.category,
        brand=product.brand,
        condition=product.condition,
        tags=product.tags or [],
        storage_location=product.storage_location,
        price=money(product.price_cents),
        quantity=product.quantity,
        low_stock_threshold=product.low_stock_threshold,
        is_low_stock=product.quantity <= product.low_stock_threshold,
        has_image=product.image is not None,
    )


def similarity_score(target: ProductSimilarity | Product, item: Product) -> int:
    """Score how closely an existing product matches a target product.

    Matching categories are required. Matching brand, condition, and
    shared tags add points; a zero means the products are not comparable."""
    if target.category.strip().casefold() != item.category.strip().casefold():
        return 0
    score = 4
    if target.brand.strip() and target.brand.strip().casefold() == item.brand.strip().casefold():
        score += 3
    if target.condition == item.condition:
        score += 2
    tags = {t.casefold() for t in (target.tags or [])}
    item_tags = {t.casefold() for t in (item.tags or [])}
    score += min(3, len(tags & item_tags))
    return score


def suggest_price(db: Session, store_id: int, target: ProductSimilarity | Product, exclude_id: int | None = None):
    """Suggest a price using comparable products in the current store.

    Search the same category, rank candidates by similarity, and use
    the median price of the strongest matches. If no match exists,
    return an empty suggestion so the owner can choose manually."""
    # The caller's store_id is mandatory. Another store's prices are never exposed.
    choices = db.scalars(select(Product).where(
        Product.store_id == store_id,
        Product.is_active.is_(True),
        func.lower(Product.category) == target.category.strip().lower(),
    )).all()
    matches = []
    for candidate in choices:
        if candidate.id == exclude_id:
            continue
        score = similarity_score(target, candidate)
        if score:
            matches.append((score, candidate))
    # Higher similarity wins; price and ID break ties deterministically.
    matches.sort(key=lambda pair: (-pair[0], pair[1].price_cents, pair[1].id))
    matches = matches[:10]
    if not matches:
        return {
            "suggested_price": None,
            "range_low": None,
            "range_high": None,
            "compared_count": 0,
            "matches": [],
            "note": "No comparable products in this store. Set the price manually.",
        }

    # Prefer the best-quality matches. Not an ML prediction or external market valuation.
    best_score = matches[0][0]
    best = [(score, item) for score, item in matches if score >= best_score - 2]
    prices = sorted(item.price_cents for _, item in best)
    return {
        "suggested_price": money(round(median(prices))),
        "range_low": money(prices[0]),
        "range_high": money(prices[-1]),
        "compared_count": len(best),
        "matches": [
            {"id": item.id, "name": item.name, "price": money(item.price_cents), "similarity_score": score}
            for score, item in best
        ],
        "note": ("Only one comparable product; treat this estimate cautiously."
                 if len(best) == 1 else "Based on the closest matching products in this store."),
    }


def recommend_products(db: Session, store_id: int, selected_ids: list[int], limit: int = 5):
    """Recommend available products from the authenticated store.

    Rank products bought together in previous sales first. When there
    is little sales history, use category, brand, condition, and tags
    to find relevant products; never recommend an item already selected."""
    # Remove duplicate cart IDs so each selected product is counted once.
    selected_ids = list(dict.fromkeys(selected_ids))
    selected = db.scalars(select(Product).where(
        Product.store_id == store_id,
        Product.id.in_(selected_ids),
        Product.is_active.is_(True),
    )).all()
    if len(selected) != len(selected_ids):
        raise ValueError("One or more selected products do not exist in this store")

    # Do not suggest sold-out products or products already in the cart.
    candidates = db.scalars(select(Product).where(
        Product.store_id == store_id,
        Product.is_active.is_(True),
        Product.quantity > 0,
        Product.id.not_in(selected_ids),
    )).all()

    # Sales must be from this store. We count distinct transactions, not units sold.
    selected_sale_ids = select(SaleItem.sale_id).join(Sale, Sale.id == SaleItem.sale_id).where(
        Sale.store_id == store_id,
        SaleItem.product_id.in_(selected_ids),
    )
    co_counts = dict(db.execute(
        select(SaleItem.product_id, func.count(func.distinct(SaleItem.sale_id)))
        .where(SaleItem.sale_id.in_(selected_sale_ids), SaleItem.product_id.not_in(selected_ids))
        .group_by(SaleItem.product_id)
    ).all())

    scores = []
    for candidate in candidates:
        similarity = max((similarity_score(product, candidate) for product in selected), default=0)
        count = co_counts.get(candidate.id, 0)
        if similarity == 0 and count == 0:
            continue
        scores.append((count, similarity, candidate))
    # Prioritize co-purchases, then similarity; alphabetical order breaks ties.
    scores.sort(key=lambda item: (-item[0], -item[1], item[2].name.casefold(), item[2].id))

    return [
        {
            "product": product_view(candidate),
            "reason": "Frequently purchased in the same transaction" if count else "Similar category, brand or tags",
            "co_purchase_count": count,
            "similarity_score": similarity,
        }
        for count, similarity, candidate in scores[:limit]
    ]
