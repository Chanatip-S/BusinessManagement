"""Database setup and SQLAlchemy models."""
from __future__ import annotations

import os
from datetime import datetime, timezone

from pathlib import Path
from dotenv import load_dotenv

from sqlalchemy import (
    Boolean, CheckConstraint, DateTime, ForeignKey, Index, Integer, JSON,
    String, UniqueConstraint, create_engine, event,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker


def utc_now() -> datetime:
    """Get the current UTC time without timezone metadata.

    The database stores timestamps consistently in this format so that
    login expiration, sales history, and report time filters agree."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Base(DeclarativeBase):
    """Shared parent class for all SQLAlchemy database tables."""
    pass


class Store(Base):
    """One business location. Users, products, and sales reference a store ID."""
    __tablename__ = "stores"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class User(Base):
    """Login account, permission role, and the store it is allowed to access."""
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    __table_args__ = (CheckConstraint("role IN ('owner', 'manager', 'staff')"),)


class AccessToken(Base):
    """Revocable, expiring login session. Only the token hash is stored."""
    __tablename__ = "access_tokens"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)


class Product(Base):
    """Inventory record with price, stock, similarity tags, and storage location."""
    __tablename__ = "products"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    sku: Mapped[str] = mapped_column(String(60), nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    brand: Mapped[str] = mapped_column(String(80), default="")
    condition: Mapped[str] = mapped_column(String(20), default="good")
    tags: Mapped[list] = mapped_column(JSON, default=list)
    storage_location: Mapped[str] = mapped_column(String(100), default="")
    price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    low_stock_threshold: Mapped[int] = mapped_column(Integer, default=3)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now, onupdate=utc_now)
    image: Mapped["ProductImage | None"] = relationship(back_populates="product", uselist=False, lazy="selectin")
    __table_args__ = (
        UniqueConstraint("store_id", "sku", name="uq_store_sku"),
        CheckConstraint("price_cents >= 0"),
        CheckConstraint("quantity >= 0"),
        CheckConstraint("low_stock_threshold >= 0"),
        Index("ix_product_store_category", "store_id", "category"),
    )


class Sale(Base):
    """One completed checkout, containing multiple sold items."""
    __tablename__ = "sales"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    payment_method: Mapped[str] = mapped_column(String(20), default="other")
    total_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    items: Mapped[list["SaleItem"]] = relationship(back_populates="sale", cascade="all, delete-orphan")


class SaleItem(Base):
    """Historical snapshot of a product and selling price within a sale."""
    __tablename__ = "sale_items"
    id: Mapped[int] = mapped_column(primary_key=True)
    sale_id: Mapped[int] = mapped_column(ForeignKey("sales.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    product_name: Mapped[str] = mapped_column(String(160))
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_cents: Mapped[int] = mapped_column(Integer, nullable=False)
    sale: Mapped[Sale] = relationship(back_populates="items")


class InventoryAdjustment(Base):
    """Audit record showing a manual change in a product's stock level."""
    __tablename__ = "inventory_adjustments"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    old_quantity: Mapped[int] = mapped_column(Integer)
    new_quantity: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)


class InventoryEvent(Base):
    """Append-only audit event for product changes, imports, images and sales.

    A record includes the store and actor, which allows the backend to provide a
    private history without relying on timestamps or browser-side permissions.
    """
    __tablename__ = "inventory_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(40), index=True)
    changes: Mapped[dict] = mapped_column(JSON, default=dict)
    reason: Mapped[str] = mapped_column(String(200), default="")
    sale_id: Mapped[int | None] = mapped_column(ForeignKey("sales.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now, index=True)


class ProductImage(Base):
    """Private image metadata. The image bytes live outside the public web tree."""
    __tablename__ = "product_images"
    id: Mapped[int] = mapped_column(primary_key=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id"), index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), unique=True, index=True)
    filename: Mapped[str] = mapped_column(String(120), nullable=False)
    uploaded_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_now)
    product: Mapped[Product] = relationship(back_populates="image")


def normalize_database_url(url: str) -> str:
    """Use the synchronous Psycopg 3 driver for Neon PostgreSQL URLs."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


# Neon CLI writes .env.local (or .env). Hosting environment variables take priority.
project_root = Path(__file__).resolve().parent.parent
load_dotenv(project_root / ".env.local", override=False)
load_dotenv(project_root / ".env", override=False)
DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL", "sqlite:///./inventory.db"))
engine_args = {"pool_pre_ping": True}
if DATABASE_URL.startswith("sqlite"):
    engine_args["connect_args"] = {"check_same_thread": False, "timeout": 30}

engine = create_engine(DATABASE_URL, **engine_args)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def sqlite_options(connection, record):
        """Configure each new SQLite connection.

        Enable foreign-key checks so records reference valid users/stores,
        and allow a short waiting period when the database is locked."""
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA busy_timeout=30000")
        cursor.close()

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def get_db():
    """Give one database session to an API request and close it afterward.

    FastAPI uses this generator as a dependency; the `with` block
    closes the session even when an endpoint raises an error."""
    with SessionLocal() as session:
        yield session


def init_db():
    """Create any missing database tables using the SQLAlchemy models.

    This is convenient for a class prototype; a deployed system would
    use versioned database migrations when changing schemas."""
    Base.metadata.create_all(bind=engine)
