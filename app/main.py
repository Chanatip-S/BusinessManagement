"""FastAPI endpoints for inventory, sales, access control and recommendations."""
from __future__ import annotations

import os
from collections import Counter
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path
from io import BytesIO
from uuid import uuid4

from PIL import Image, ImageOps, UnidentifiedImageError

from fastapi import Depends, FastAPI, HTTPException, Query, UploadFile, File
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.database import (
    AccessToken, InventoryAdjustment, InventoryEvent, ProductImage, Product, Sale, SaleItem, Store, User,
    get_db, init_db, utc_now,
)
from app.logic import product_view, recommend_products, suggest_price
from app.analytics import PERIODS, build_dashboard
from app.enhancements import (
    build_export, diff_snapshots, image_root, parse_import, product_snapshot,
    record_event, validate_import, MAX_IMPORT_BYTES,
)
from app.schemas import (
    InventoryAdjust, LoginRequest, PriceSuggestionOut, ProductCreate, ProductOut,
    ProductSimilarity, ProductUpdate, RecommendedProduct, RecommendationRequest,
    SaleCreate, SaleLineOut, SaleOut, StoreRegister, TokenOut, UserCreate,
    UserOut, UserUpdate, dollars_to_cents, money,
)
from app.security import hash_password, new_token, token_digest, token_expiration, verify_password


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database tables when the FastAPI application starts.

    FastAPI calls this function once for startup and later exits after
    the `yield` when the application shuts down."""
    init_db()  # Prototype table creation; use migrations for larger deployments.
    yield


app = FastAPI(
    title="Small Business Inventory & Sales Management API",
    version="3.0.0",
    description="Store-isolated inventory, product price comparison and sales recommendations.",
    lifespan=lifespan,
)

origins = [origin.strip() for origin in os.getenv(
    "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8080"
).split(",") if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["*"], allow_headers=["*"])

bearer = HTTPBearer(auto_error=False)


# Serve the browser interface from the same server and origin as the API.
# This avoids requiring a separate frontend build server or CORS configuration.
WEB_DIR = Path(__file__).resolve().parent.parent / "web"
app.mount("/assets", StaticFiles(directory=WEB_DIR), name="web-assets")


@app.get("/", include_in_schema=False)
def website_home():
    """Render the website login or dashboard; JavaScript handles its screens."""
    return FileResponse(WEB_DIR / "index.html", headers={"Cache-Control": "no-store"})




def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    """Identify the active user from an Authorization: Bearer token.

    Verify token existence, expiration, and account status before
    allowing an endpoint to access protected store information."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(401, "Bearer token required")
    # Never trust the token text alone: check its hash and expiry in the database.
    now = utc_now()
    token = db.scalar(select(AccessToken).where(
        AccessToken.token_hash == token_digest(credentials.credentials),
        AccessToken.expires_at > now,
    ))
    if token is None:
        raise HTTPException(401, "Token invalid or expired")
    user = db.get(User, token.user_id)
    if user is None or not user.is_active:
        raise HTTPException(401, "Account not active")
    return user


def roles(*allowed: str):
    """Create a reusable FastAPI dependency for role-based permissions.

    For example, roles("owner", "manager") permits those roles only;
    a different role receives HTTP 403 Forbidden."""
    def check(user: User = Depends(current_user)) -> User:
        """Allow the request only when the logged-in user has an allowed role.

        The returned user also tells the endpoint which store it belongs to."""
        if user.role not in allowed:
            raise HTTPException(403, "You do not have permission for this operation")
        return user
    return check


def product_in_store(db: Session, product_id: int, store_id: int, *, active: bool = True) -> Product:
    """Find a product by ID only inside the current user's store.

    By default, archived products are hidden. Return HTTP 404 when
    the product does not exist or belongs to another store."""
    # Store ID is part of the query, so guessing a valid product ID is not enough.
    conditions = [Product.id == product_id, Product.store_id == store_id]
    if active:
        conditions.append(Product.is_active.is_(True))
    product = db.scalar(select(Product).where(*conditions))
    if product is None:
        raise HTTPException(404, "Product not found in your store")
    return product


def create_session(db: Session, user: User) -> dict:
    """Create a revocable login session after successful authentication.

    Save a hash of the random token and its expiration, then return
    the raw token to the client for future authenticated requests."""
    token, digest = new_token()
    db.add(AccessToken(user_id=user.id, token_hash=digest, expires_at=token_expiration()))
    db.commit()
    return {"access_token": token, "token_type": "bearer", "user": user}


@app.get("/store", tags=["Store"])
def store_profile(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Show only the signed-in user's store for the website header."""
    store = db.get(Store, user.store_id)
    if store is None:
        raise HTTPException(404, "Store not found")
    return {"id": store.id, "name": store.name}


@app.get("/health", tags=["Utility"])
def health():
    """Return a simple status response for local server health checks.

    This endpoint does not require a login or check database readiness."""
    return {"status": "ok"}


@app.post("/auth/register-store", response_model=TokenOut, status_code=201, tags=["Authentication"])
def register_store(payload: StoreRegister, db: Session = Depends(get_db)):
    """Register a new business and its first owner account.

    Reject duplicate emails, create the store and owner together,
    and return a login session after saving both records."""
    email = str(payload.email).lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "Email already registered")
    # Save the store first to obtain its ID before creating the owner account.
    store = Store(name=payload.store_name.strip())
    db.add(store)
    db.flush()
    user = User(
        store_id=store.id,
        email=email,
        full_name=payload.owner_name.strip(),
        password_hash=hash_password(payload.password),
        role="owner",
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already registered")
    return create_session(db, user)


@app.post("/auth/login", response_model=TokenOut, tags=["Authentication"])
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    """Verify email and password, then issue a new bearer token.

    Inactive accounts and invalid credentials receive the same
    unauthorized response."""
    user = db.scalar(select(User).where(User.email == str(payload.email).lower()))
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    return create_session(db, user)


@app.post("/auth/logout", tags=["Authentication"])
def logout(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Revoke the bearer token used for the current request.

    Deleting its database record prevents the same token from being
    used again even if its original expiration time has not passed."""
    token = db.scalar(select(AccessToken).where(AccessToken.token_hash == token_digest(credentials.credentials)))
    if token:
        db.delete(token)
        db.commit()
    return {"message": "Logged out"}


@app.get("/auth/me", response_model=UserOut, tags=["Authentication"])
def my_profile(user: User = Depends(current_user)):
    """Return the currently authenticated user's public profile."""
    return user


@app.post("/users", response_model=UserOut, status_code=201, tags=["Store users"])
def create_user(payload: UserCreate, user: User = Depends(roles("owner")), db: Session = Depends(get_db)):
    """Let a store owner add a manager or staff member.

    The new account is automatically assigned to the owner's store;
    it cannot choose or join a different store through the request."""
    email = str(payload.email).lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, "Email already registered")
    new_user = User(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        store_id=user.store_id,
    )
    db.add(new_user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already registered")
    db.refresh(new_user)
    return new_user


@app.get("/users", response_model=list[UserOut], tags=["Store users"])
def list_users(user: User = Depends(roles("owner")), db: Session = Depends(get_db)):
    """List accounts belonging to the owner's store only.

    This endpoint is owner-only, so other roles cannot enumerate users."""
    return db.scalars(select(User).where(User.store_id == user.store_id).order_by(User.id)).all()


@app.patch("/users/{user_id}", response_model=UserOut, tags=["Store users"])
def update_user(
    user_id: int, payload: UserUpdate,
    owner: User = Depends(roles("owner")), db: Session = Depends(get_db),
):
    """Let an owner update a local user's name, role, or active status.

    Prevent edits to users in other stores and do not allow the store
    owner account to be demoted or deactivated."""
    target = db.scalar(select(User).where(User.id == user_id, User.store_id == owner.store_id))
    if target is None:
        raise HTTPException(404, "User not found in your store")
    changes = payload.model_dump(exclude_unset=True)
    if any(value is None for value in changes.values()):
        raise HTTPException(422, "Null is not supported; omit unchanged fields")
    if target.role == "owner" and ("role" in changes or changes.get("is_active") is False):
        raise HTTPException(403, "Cannot remove or deactivate the store owner")
    for field, value in changes.items():
        setattr(target, field, value.strip() if field == "full_name" else value)
    db.commit()
    db.refresh(target)
    return target


@app.post("/products", response_model=ProductOut, status_code=201, tags=["Inventory"])
def create_product(
    payload: ProductCreate,
    user: User = Depends(roles("owner", "manager")),
    db: Session = Depends(get_db),
):
    """Add a product to the authenticated manager/owner's inventory.

    Assign its store automatically, convert its price to cents, and
    reject a SKU that is already used within that store."""
    # The server, not the frontend, chooses the store where the new item lives.
    product = Product(
        store_id=user.store_id,
        sku=payload.sku.strip(),
        name=payload.name.strip(),
        category=payload.category.strip(),
        brand=payload.brand.strip(),
        condition=payload.condition,
        tags=payload.tags,
        storage_location=payload.storage_location.strip(),
        price_cents=dollars_to_cents(payload.price),
        quantity=payload.quantity,
        low_stock_threshold=payload.low_stock_threshold,
    )
    db.add(product)
    try:
        db.flush()
        record_event(db, user_id=user.id, store_id=user.store_id,
                     product_id=product.id, action="created",
                     changes={"product": product_snapshot(product)})
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "SKU already exists in your store")
    db.refresh(product)
    return product_view(product)


@app.get("/products", response_model=list[ProductOut], tags=["Inventory"])
def list_products(
    search: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=80),
    low_stock_only: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Retrieve a page of active products belonging to the current store.

    Optional text/category filters and a low-stock filter help the
    frontend build search, inventory lists, and alert views."""
    # Start from this user's active store inventory before applying optional filters.
    statement = select(Product).where(Product.store_id == user.store_id, Product.is_active.is_(True))
    if search:
        pattern = f"%{search}%"
        statement = statement.where(or_(
            Product.sku.ilike(pattern), Product.name.ilike(pattern),
            Product.category.ilike(pattern), Product.brand.ilike(pattern),
            Product.storage_location.ilike(pattern),
        ))
    if category:
        statement = statement.where(func.lower(Product.category) == category.lower())
    if low_stock_only:
        statement = statement.where(Product.quantity <= Product.low_stock_threshold)
    products = db.scalars(statement.options(selectinload(Product.image)).order_by(Product.id).limit(limit).offset(offset)).all()
    return [product_view(p) for p in products]


@app.post("/products/price-suggestion", response_model=PriceSuggestionOut, tags=["Pricing"])
def price_suggestion_for_new(
    payload: ProductSimilarity,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Suggest a price before a new product is saved.

    Compare the supplied category, brand, condition, and tags with
    existing products from the logged-in user's store."""
    return suggest_price(db, user.store_id, payload)


@app.get("/products/{product_id}", response_model=ProductOut, tags=["Inventory"])
def get_product(product_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Retrieve one active product without exposing another store's data."""
    return product_view(product_in_store(db, product_id, user.store_id))


@app.patch("/products/{product_id}", response_model=ProductOut, tags=["Inventory"])
def edit_product(
    product_id: int, payload: ProductUpdate,
    user: User = Depends(roles("owner", "manager")), db: Session = Depends(get_db),
):
    """Modify an existing product as a store owner or manager.

    Validate supplied changes, convert any new price to cents,
    and record an inventory adjustment if quantity was changed."""
    product = product_in_store(db, product_id, user.store_id)
    changes = payload.model_dump(exclude_unset=True)
    if any(value is None for value in changes.values()):
        raise HTTPException(422, "Pass a value or omit the field; null is not supported")
    # Keep the previous amount so quantity edits can be added to the audit trail.
    old_qty = product.quantity
    before = product_snapshot(product)
    for field, value in changes.items():
        if field == "price":
            product.price_cents = dollars_to_cents(value)
        elif field in ("sku", "name", "category", "brand", "storage_location"):
            setattr(product, field, value.strip())
        else:
            setattr(product, field, value)
    after = product_snapshot(product)
    if before != after:
        record_event(db, user_id=user.id, store_id=user.store_id,
                     product_id=product.id, action="edited",
                     changes=diff_snapshots(before, after), reason="Product details edited")
    if product.quantity != old_qty:
        db.add(InventoryAdjustment(
            store_id=user.store_id, product_id=product.id, user_id=user.id,
            old_quantity=old_qty, new_quantity=product.quantity,
            reason="Manual inventory edit",
        ))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "SKU already exists or product data is invalid")
    db.refresh(product)
    return product_view(product)


@app.post("/products/{product_id}/adjust-stock", response_model=ProductOut, tags=["Inventory"])
def adjust_stock(
    product_id: int, payload: InventoryAdjust,
    user: User = Depends(roles("owner", "manager")), db: Session = Depends(get_db),
):
    """Set a product's quantity and save a reason in its audit history.

    Only owners and managers can perform this manual stock change."""
    product = product_in_store(db, product_id, user.store_id)
    previous = product.quantity
    product.quantity = payload.quantity
    record_event(db, user_id=user.id, store_id=user.store_id,
                 product_id=product.id, action="stock_adjusted",
                 changes={"quantity": {"before": previous, "after": payload.quantity}},
                 reason=payload.reason.strip())
    db.add(InventoryAdjustment(
        store_id=user.store_id, product_id=product.id, user_id=user.id,
        old_quantity=previous, new_quantity=payload.quantity, reason=payload.reason.strip(),
    ))
    db.commit()
    db.refresh(product)
    return product_view(product)


@app.delete("/products/{product_id}", tags=["Inventory"])
def archive_product(
    product_id: int, user: User = Depends(roles("owner", "manager")), db: Session = Depends(get_db),
):
    """Hide a product from active inventory without deleting history.

    Past sales must continue to reference their original products."""
    product = product_in_store(db, product_id, user.store_id)
    product.is_active = False  # Preserve past sales and audit history.
    record_event(db, user_id=user.id, store_id=user.store_id,
                 product_id=product.id, action="archived",
                 changes={"is_active": {"before": True, "after": False}})
    db.commit()
    return {"message": "Product archived", "product_id": product_id}


@app.get("/products/{product_id}/price-suggestion", response_model=PriceSuggestionOut, tags=["Pricing"])
def price_suggestion_existing(
    product_id: int, user: User = Depends(current_user), db: Session = Depends(get_db),
):
    """Recalculate a price suggestion for an existing product.

    Exclude the product itself from comparisons so that it does not
    bias its own suggested selling price."""
    product = product_in_store(db, product_id, user.store_id)
    return suggest_price(db, user.store_id, product, exclude_id=product.id)


@app.get("/products/{product_id}/recommendations", response_model=list[RecommendedProduct], tags=["Recommendations"])
def recommended_for_product(
    product_id: int,
    limit: int = Query(default=5, ge=1, le=20),
    user: User = Depends(current_user), db: Session = Depends(get_db),
):
    """Find cross-sell suggestions for a specific in-store product.

    Recommendations include only other available, active products."""
    product_in_store(db, product_id, user.store_id)
    return recommend_products(db, user.store_id, [product_id], limit)


@app.post("/recommendations/checkout", response_model=list[RecommendedProduct], tags=["Recommendations"])
def checkout_recommendations(
    payload: RecommendationRequest,
    limit: int = Query(default=5, ge=1, le=20),
    user: User = Depends(current_user), db: Session = Depends(get_db),
):
    """Recommend related items for the products in a checkout cart.

    Reject carts containing IDs from a different store or missing items."""
    try:
        return recommend_products(db, user.store_id, payload.product_ids, limit)
    except ValueError as error:
        raise HTTPException(404, str(error))


@app.post("/sales", response_model=SaleOut, status_code=201, tags=["Checkout"])
def record_sale(
    payload: SaleCreate, user: User = Depends(current_user), db: Session = Depends(get_db),
):
    """Complete a checkout and subtract purchased quantities atomically.

    Combine duplicate cart lines, ensure all products belong to the
    current store, reject insufficient stock, and commit the sale and
    its line items only when every stock update succeeds."""
    # A cart may repeat a product ID; combine lines before checking stock.
    quantities = Counter()
    for item in payload.items:
        quantities[item.product_id] += item.quantity

    # Fetch ONLY items in the current store, not products from another business.
    products = db.scalars(select(Product).where(
        Product.store_id == user.store_id,
        Product.is_active.is_(True),
        Product.id.in_(list(quantities.keys())),
    )).all()
    product_map = {product.id: product for product in products}
    if len(product_map) != len(quantities):
        raise HTTPException(404, "One or more products not found in your store")

    # Conditional UPDATE makes stock deduction atomic even if two checkout
    # requests arrive simultaneously. Failed sales leave ALL quantities unchanged.
    items = []
    total_cents = 0
    for product_id, quantity in quantities.items():
        product = product_map[product_id]
        result = db.execute(
            update(Product)
            .where(Product.id == product_id, Product.store_id == user.store_id,
                   Product.is_active.is_(True), Product.quantity >= quantity)
            .values(quantity=Product.quantity - quantity)
        )
        if result.rowcount != 1:
            db.rollback()
            raise HTTPException(409, f"Insufficient stock for {product.name}")
        items.append(SaleItem(
            product_id=product_id,
            product_name=product.name,
            quantity=quantity,
            unit_price_cents=product.price_cents,
        ))
        total_cents += quantity * product.price_cents

    # Save the receipt in the same transaction as the stock deductions.
    sale = Sale(
        store_id=user.store_id, created_by=user.id,
        payment_method=payload.payment_method, total_cents=total_cents,
        items=items,
    )
    db.add(sale)
    db.flush()  # Obtain the sale ID so history links to this receipt.
    for product_id, quantity in quantities.items():
        product = product_map[product_id]
        # Refresh after the conditional UPDATE to record the final quantity.
        db.refresh(product, attribute_names=["quantity"])
        record_event(db, user_id=user.id, store_id=user.store_id,
                     product_id=product_id, action="sale",
                     changes={"quantity": {"before": product.quantity + quantity,
                                           "after": product.quantity}},
                     reason=f"Checkout #{sale.id}", sale_id=sale.id)
    db.commit()
    db.refresh(sale)
    return sale_view(sale)


def sale_view(sale: Sale) -> SaleOut:
    """Convert a saved sale into a JSON-friendly receipt.

    Show each item's price and subtotal as dollars while keeping
    the original transaction values recorded at checkout."""
    return SaleOut(
        id=sale.id,
        store_id=sale.store_id,
        total=money(sale.total_cents),
        payment_method=sale.payment_method,
        created_at=sale.created_at.isoformat() + "Z",
        items=[SaleLineOut(
            product_id=i.product_id, product_name=i.product_name, quantity=i.quantity,
            unit_price=money(i.unit_price_cents), subtotal=money(i.unit_price_cents * i.quantity),
        ) for i in sale.items],
    )


@app.get("/sales", response_model=list[SaleOut], tags=["Checkout"])
def list_sales(
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(roles("owner", "manager")), db: Session = Depends(get_db),
):
    """List recent transactions for the current store.

    Only owners and managers can access the sales history endpoint."""
    sales = db.scalars(select(Sale).where(Sale.store_id == user.store_id)
                       .order_by(Sale.created_at.desc(), Sale.id.desc()).limit(limit)).all()
    return [sale_view(sale) for sale in sales]


@app.get("/alerts/low-stock", response_model=list[ProductOut], tags=["Reports"])
def low_stock_alerts(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Show in-store products at or below their stock thresholds.

    The frontend can use this endpoint for low-stock notifications."""
    products = db.scalars(select(Product).where(
        Product.store_id == user.store_id,
        Product.is_active.is_(True),
        Product.quantity <= Product.low_stock_threshold,
    ).order_by(Product.quantity.asc(), Product.name.asc())).all()
    return [product_view(product) for product in products]


@app.get("/reports/sales", tags=["Reports"])
def sales_report(
    days: int = Query(default=30, ge=1, le=365),
    user: User = Depends(roles("owner", "manager")), db: Session = Depends(get_db),
):
    """Summarize store revenue, sale count, and top products.

    Only include transactions within the requested number of days,
    and do not reveal another store's sales information."""
    # Ignore older transactions and calculate revenue from recorded sale totals.
    cutoff = utc_now() - timedelta(days=days)
    sales = db.scalars(select(Sale).where(Sale.store_id == user.store_id, Sale.created_at >= cutoff)).all()
    sale_ids = [sale.id for sale in sales]
    item_summary = []
    if sale_ids:
        item_summary = db.execute(
            select(SaleItem.product_id, SaleItem.product_name, func.sum(SaleItem.quantity))
            .where(SaleItem.sale_id.in_(sale_ids))
            .group_by(SaleItem.product_id, SaleItem.product_name)
            .order_by(func.sum(SaleItem.quantity).desc()).limit(5)
        ).all()
    return {
        "store_id": user.store_id,
        "period_days": days,
        "transaction_count": len(sales),
        "revenue": money(sum(sale.total_cents for sale in sales)),
        "top_products": [
            {"product_id": pid, "name": name, "units_sold": int(units)}
            for pid, name, units in item_summary
        ],
    }


@app.get("/analytics/dashboard", tags=["Analytics"])
def analytics_dashboard(
    period: str = Query(default="30d", pattern="^(7d|30d|12m)$"),
    user: User = Depends(roles("owner", "manager")),
    db: Session = Depends(get_db),
):
    """Return store-private chart datasets and summary statistics.

    Valid periods: 7d, 30d, 12m. All time grouping uses UTC; archived products
    still appear in historical sales, and gross revenue excludes cost/profit.
    """
    return build_dashboard(db, user.store_id, period)


@app.get("/inventory/adjustments", tags=["Inventory"])
def inventory_history(
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(roles("owner", "manager")), db: Session = Depends(get_db),
):
    """List manual stock adjustments recorded for the current store.

    This owner/manager audit log includes quantities, the editor,
    the reason, and the time of each change."""
    rows = db.scalars(select(InventoryAdjustment).where(
        InventoryAdjustment.store_id == user.store_id
    ).order_by(InventoryAdjustment.created_at.desc(), InventoryAdjustment.id.desc()).limit(limit)).all()
    return [
        {
            "product_id": row.product_id, "user_id": row.user_id,
            "old_quantity": row.old_quantity, "new_quantity": row.new_quantity,
            "reason": row.reason, "created_at": row.created_at.isoformat() + "Z",
        }
        for row in rows
    ]


# ---- Stockwise V2: Private inventory history ---------------------------------

@app.get("/inventory/events", tags=["Inventory history"])
def inventory_events(
    product_id: int | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    user: User = Depends(roles("owner", "manager")),
    db: Session = Depends(get_db),
):
    """Show who changed a product and what changed, in newest-first order.

    The store filter is mandatory, and staff cannot access the audit log.
    No route supports modifying or deleting saved events.
    """
    query = select(InventoryEvent).where(InventoryEvent.store_id == user.store_id)
    if product_id is not None:
        product_in_store(db, product_id, user.store_id, active=False)
        query = query.where(InventoryEvent.product_id == product_id)
    events = db.scalars(query.order_by(InventoryEvent.created_at.desc(), InventoryEvent.id.desc()).limit(limit)).all()
    actors = {u.id: u.full_name for u in db.scalars(select(User).where(User.store_id == user.store_id)).all()}
    product_ids = {event.product_id for event in events}
    names = {p.id: p.name for p in db.scalars(select(Product).where(
        Product.store_id == user.store_id, Product.id.in_(product_ids)
    )).all()}
    return [{"id": item.id, "product_id": item.product_id,
             "product_name": names.get(item.product_id, "Unknown"),
             "user_name": actors.get(item.user_id, "Unknown"),
             "action": item.action, "changes": item.changes,
             "reason": item.reason, "sale_id": item.sale_id,
             "created_at": item.created_at.isoformat() + "Z"} for item in events]


# ---- Stockwise V2: CSV / XLSX import and export -------------------------------

@app.get("/inventory/export", tags=["Import / Export"])
def export_inventory(
    format: str = Query(default="csv", pattern="^(csv|xlsx)$"),
    user: User = Depends(roles("owner", "manager")),
    db: Session = Depends(get_db),
):
    """Download this store's active products as a CSV or formatted Excel file."""
    products = db.scalars(select(Product).where(
        Product.store_id == user.store_id, Product.is_active.is_(True)
    ).order_by(Product.id)).all()
    content, media_type, ext = build_export(products, format)
    return Response(content=content, media_type=media_type, headers={
        "Content-Disposition": f'attachment; filename="stockwise-inventory.{ext}"',
        "Cache-Control": "no-store",
    })


@app.post("/inventory/import", tags=["Import / Export"])
async def import_inventory(
    file: UploadFile = File(...),
    preview: bool = Query(default=True),
    user: User = Depends(roles("owner", "manager")),
    db: Session = Depends(get_db),
):
    """Validate an entire spreadsheet before applying an atomic bulk import.

    Preview is the default. Rows containing invalid data or duplicate SKUs
    block the whole import; nothing is silently overwritten or partially saved.
    """
    data = await file.read(MAX_IMPORT_BYTES + 1)
    await file.close()
    rows = parse_import(data, file.filename or "")
    cleaned, errors = validate_import(db, user.store_id, rows)
    outcome = {"valid_count": len(cleaned), "errors": errors,
               "preview": [{"sku": p.sku, "name": p.name, "price": float(p.price),
                            "quantity": p.quantity} for p in cleaned[:8]],
               "imported_count": 0}
    if preview or errors:
        return outcome
    try:
        for payload in cleaned:
            product = Product(
                store_id=user.store_id, sku=payload.sku.strip(), name=payload.name.strip(),
                category=payload.category.strip(), brand=payload.brand.strip(),
                condition=payload.condition, tags=payload.tags,
                storage_location=payload.storage_location.strip(),
                price_cents=dollars_to_cents(payload.price), quantity=payload.quantity,
                low_stock_threshold=payload.low_stock_threshold,
            )
            db.add(product)
            db.flush()
            record_event(db, user_id=user.id, store_id=user.store_id,
                         product_id=product.id, action="imported",
                         changes={"product": product_snapshot(product)},
                         reason="Spreadsheet import")
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "One or more SKUs already exist; import was cancelled") from exc
    outcome["imported_count"] = len(cleaned)
    return outcome


# ---- Stockwise V2: Authenticated product image storage ----------------------

@app.post("/products/{product_id}/image", tags=["Product images"])
async def upload_product_image(
    product_id: int,
    file: UploadFile = File(...),
    user: User = Depends(roles("owner", "manager")),
    db: Session = Depends(get_db),
):
    """Validate an uploaded image, strip metadata, and store one private photo.

    Images are re-encoded as WebP with a maximum 1600px side. Never trust a
    filename, image extension, or client-reported MIME type.
    """
    product = product_in_store(db, product_id, user.store_id)
    content = await file.read(5 * 1024 * 1024 + 1)
    await file.close()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(413, "Image exceeds the 5 MB upload limit")
    try:
        Image.MAX_IMAGE_PIXELS = 20_000_000
        with Image.open(BytesIO(content)) as candidate:
            if candidate.format not in {"JPEG", "PNG", "WEBP"}:
                raise HTTPException(422, "Use a JPEG, PNG or WebP image")
            candidate.load()
            picture = ImageOps.exif_transpose(candidate).convert("RGB")
            picture.thumbnail((1600, 1600))
            output = BytesIO()
            picture.save(output, format="WEBP", quality=82)
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise HTTPException(422, "Invalid or unsafe image") from exc
    folder = image_root() / str(user.store_id)
    folder.mkdir(parents=True, exist_ok=True)
    new_name = uuid4().hex + ".webp"
    target = folder / new_name
    target.write_bytes(output.getvalue())
    old = product.image
    old_name = old.filename if old else None
    if old:
        old.filename = new_name
        old.uploaded_by = user.id
        old.created_at = utc_now()
    else:
        db.add(ProductImage(store_id=user.store_id, product_id=product.id,
                            filename=new_name, uploaded_by=user.id))
    record_event(db, user_id=user.id, store_id=user.store_id,
                 product_id=product.id, action="image_uploaded", reason="Product photo updated")
    try:
        db.commit()
    except Exception:
        db.rollback()
        target.unlink(missing_ok=True)
        raise
    if old_name:
        (folder / old_name).unlink(missing_ok=True)
    return {"product_id": product.id, "has_image": True}


@app.get("/products/{product_id}/image", tags=["Product images"])
def get_product_image(
    product_id: int, user: User = Depends(current_user), db: Session = Depends(get_db),
):
    """Serve the image only after validating login and matching store ID."""
    product = product_in_store(db, product_id, user.store_id)
    if not product.image:
        raise HTTPException(404, "Product has no image")
    path = image_root() / str(user.store_id) / product.image.filename
    if not path.is_file():
        raise HTTPException(404, "Image file is missing from storage")
    return FileResponse(path, media_type="image/webp", headers={"Cache-Control": "private, no-store"})


@app.delete("/products/{product_id}/image", tags=["Product images"])
def delete_product_image(
    product_id: int,
    user: User = Depends(roles("owner", "manager")),
    db: Session = Depends(get_db),
):
    """Remove the image association and log who removed it."""
    product = product_in_store(db, product_id, user.store_id)
    if not product.image:
        raise HTTPException(404, "Product has no image")
    filename = product.image.filename
    db.delete(product.image)
    record_event(db, user_id=user.id, store_id=user.store_id,
                 product_id=product.id, action="image_removed", reason="Product photo removed")
    db.commit()
    (image_root() / str(user.store_id) / filename).unlink(missing_ok=True)
    return {"product_id": product.id, "has_image": False}
