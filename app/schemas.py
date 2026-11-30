"""Validation and response schemas for the public API."""
from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Role = Literal["owner", "manager", "staff"]
Condition = Literal["new", "like_new", "good", "fair", "poor"]


def dollars_to_cents(value: Decimal | str | float | int) -> int:
    """Validate a dollar amount and convert it to integer cents.

    Money is saved as cents to avoid floating-point calculation errors.
    Reject negative amounts and prices with more than two decimals."""
    amount = Decimal(str(value))
    if not amount.is_finite() or amount < 0 or amount > 1_000_000:
        raise ValueError("Price must be between 0 and 1,000,000")
    if amount != amount.quantize(Decimal("0.01")):
        raise ValueError("Price cannot have more than two decimal places")
    return int((amount * 100).to_integral_value(rounding=ROUND_HALF_UP))


def money(cents: int) -> float:
    """Convert stored integer cents back into a dollar amount for the API."""
    return round(cents / 100, 2)


class StoreRegister(BaseModel):
    """Input fields for creating a new store and its owner account."""
    store_name: str = Field(min_length=2, max_length=120)
    owner_name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    """Email and password entered on the login screen."""
    email: EmailStr
    password: str


class UserCreate(BaseModel):
    """Owner-provided details for a new manager or staff account."""
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)
    role: Literal["manager", "staff"]


class UserUpdate(BaseModel):
    """Optional user fields that the store owner may change."""
    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    role: Literal["manager", "staff"] | None = None
    is_active: bool | None = None


class UserOut(BaseModel):
    """Public user profile returned to the frontend, without password hashes."""
    id: int
    store_id: int
    email: str
    full_name: str
    role: Role
    is_active: bool
    model_config = ConfigDict(from_attributes=True)


class TokenOut(BaseModel):
    """Login response containing an access token and the user profile."""
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProductSimilarity(BaseModel):
    """Product properties used to compare pricing and related products."""
    category: str = Field(min_length=1, max_length=80)
    brand: str = Field(default="", max_length=80)
    condition: Condition = "good"
    tags: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, values: list[str]) -> list[str]:
        """Normalize product tags before they are stored or compared.

        Remove blank or oversized entries, convert to lowercase, and
        remove duplicates while preserving their original order."""
        return list(dict.fromkeys(tag.strip().lower() for tag in values if tag.strip() and len(tag) <= 50))


class ProductCreate(ProductSimilarity):
    """Required product information when adding new inventory."""
    sku: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=160)
    storage_location: str = Field(default="", max_length=100)
    price: Decimal = Field(ge=0, le=1_000_000)
    quantity: int = Field(ge=0)
    low_stock_threshold: int = Field(default=3, ge=0)

    @field_validator("price")
    @classmethod
    def validate_price(cls, v: Decimal) -> Decimal:
        """Reject new-product prices that cannot be represented in cents.

        Pydantic checks the range; dollars_to_cents also checks precision."""
        dollars_to_cents(v)
        return v


class ProductUpdate(BaseModel):
    """Optional product fields permitted during inventory editing."""
    sku: str | None = Field(default=None, min_length=1, max_length=60)
    name: str | None = Field(default=None, min_length=1, max_length=160)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    brand: str | None = Field(default=None, max_length=80)
    condition: Condition | None = None
    tags: list[str] | None = Field(default=None, max_length=20)
    storage_location: str | None = Field(default=None, max_length=100)
    price: Decimal | None = Field(default=None, ge=0, le=1_000_000)
    quantity: int | None = Field(default=None, ge=0)
    low_stock_threshold: int | None = Field(default=None, ge=0)

    @field_validator("price")
    @classmethod
    def validate_price(cls, v: Decimal | None):
        """Validate an updated price only when one was supplied.

        Omitting a field means the existing product value is unchanged."""
        if v is not None:
            dollars_to_cents(v)
        return v

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, tags: list[str] | None):
        """Apply the same tag cleanup to edits as to new products.

        A missing tag list stays None, which means no update was requested."""
        if tags is None:
            return None
        return ProductSimilarity.clean_tags(tags)


class ProductOut(BaseModel):
    """Product data returned to the app, including low-stock status."""
    id: int
    store_id: int
    sku: str
    name: str
    category: str
    brand: str
    condition: Condition
    tags: list[str]
    storage_location: str
    price: float
    quantity: int
    low_stock_threshold: int
    is_low_stock: bool
    has_image: bool = False


class PriceMatch(BaseModel):
    """One matching product used to explain a suggested price."""
    id: int
    name: str
    price: float
    similarity_score: int


class PriceSuggestionOut(BaseModel):
    """Recommended price, price range, matched items, and explanatory note."""
    suggested_price: float | None
    range_low: float | None
    range_high: float | None
    compared_count: int
    matches: list[PriceMatch]
    note: str


class SaleRequestItem(BaseModel):
    """Product ID and requested quantity for one checkout line."""
    product_id: int = Field(gt=0)
    quantity: int = Field(gt=0)


class SaleCreate(BaseModel):
    """Checkout request containing items and a payment-method label."""
    items: list[SaleRequestItem] = Field(min_length=1, max_length=100)
    payment_method: Literal["cash", "card", "other"] = "other"


class SaleLineOut(BaseModel):
    """Price and subtotal for one item on the completed receipt."""
    product_id: int
    product_name: str
    quantity: int
    unit_price: float
    subtotal: float


class SaleOut(BaseModel):
    """Completed sale receipt with totals, items, and transaction time."""
    id: int
    store_id: int
    total: float
    payment_method: str
    items: list[SaleLineOut]
    created_at: str


class RecommendationRequest(BaseModel):
    """List of products the customer is considering at checkout."""
    product_ids: list[int] = Field(min_length=1, max_length=30)


class RecommendedProduct(BaseModel):
    """Recommended in-stock item with ranking explanation and scores."""
    product: ProductOut
    reason: str
    co_purchase_count: int
    similarity_score: int


class InventoryAdjust(BaseModel):
    """New stock count and reason for an authorized manual adjustment."""
    quantity: int = Field(ge=0)
    reason: str = Field(min_length=3, max_length=200)
