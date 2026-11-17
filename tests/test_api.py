"""Run with: pytest -q"""
import os

# Avoid creating a production-like local file when importing the API for tests.
os.environ.setdefault("DATABASE_URL", "sqlite://")

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base, get_db
from app.main import app


@pytest.fixture
def client():
    """Create an isolated temporary database and API test client.

    Each test starts with empty tables, and the production database
    dependency is replaced only for the duration of that test."""
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, expire_on_commit=False)

    def override_db():
        """Supply the temporary database session to API routes during a test."""
        with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    engine.dispose()


def register(client, store="Vintage Store", email="owner@test.example"):
    """Register a test store owner and return its authorization header."""
    response = client.post("/auth/register-store", json={
        "store_name": store, "owner_name": "Demo Owner", "email": email, "password": "SecureDemo123!"
    })
    assert response.status_code == 201, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def add_product(client, auth, sku="CAM-1", name="Film Camera", category="Cameras", quantity=3, price="99.00", **fields):
    """Insert a sample product through the API for repeatable tests."""
    response = client.post("/products", headers=auth, json={
        "sku": sku, "name": name, "category": category,
        "condition": "good", "brand": "Canon", "tags": ["photography", "film"],
        "storage_location": "Shelf A", "price": price,
        "quantity": quantity, "low_stock_threshold": 2, **fields,
    })
    assert response.status_code == 201, response.text
    return response.json()


def test_register_login_logout(client):
    """Verify signup, successful and failed login, logout, and protected routes."""
    auth = register(client)
    assert client.get("/auth/me", headers=auth).json()["role"] == "owner"
    bad = client.post("/auth/login", json={"email": "owner@test.example", "password": "bad"})
    assert bad.status_code == 401
    ok = client.post("/auth/login", json={"email": "owner@test.example", "password": "SecureDemo123!"})
    assert ok.status_code == 200
    assert client.post("/auth/logout", headers=auth).status_code == 200
    assert client.get("/auth/me", headers=auth).status_code == 401
    assert client.get("/products").status_code == 401


def test_store_isolation_and_duplicate_skus_across_stores(client):
    """Check that one store cannot view, edit, sell, or compare another store's items.

    Also confirm the same SKU may be used by separate stores."""
    owner_a = register(client, "Vintage Store", "owner-a@test.example")
    owner_b = register(client, "Book Store", "owner-b@test.example")
    item_a = add_product(client, owner_a, sku="SAME-1")
    assert client.get("/products", headers=owner_b).json() == []
    assert client.get(f"/products/{item_a['id']}", headers=owner_b).status_code == 404
    assert client.patch(f"/products/{item_a['id']}", headers=owner_b, json={"price": 1}).status_code == 404
    assert client.post("/sales", headers=owner_b, json={"items": [{"product_id": item_a["id"], "quantity": 1}]}).status_code == 404
    assert client.post("/recommendations/checkout", headers=owner_b, json={"product_ids": [item_a["id"]]}).status_code == 404
    assert client.post("/products/price-suggestion", headers=owner_b, json={"category": "Cameras"}).json()["compared_count"] == 0
    add_product(client, owner_b, sku="SAME-1")
    assert len(client.get("/products", headers=owner_b).json()) == 1


def test_roles_checkout_and_reporting(client):
    """Verify staff permissions, checkout inventory updates, and owner reports."""
    owner = register(client)
    product = add_product(client, owner, quantity=2)
    response = client.post("/users", headers=owner, json={
        "full_name": "Checkout Staff", "email": "staff@test.example",
        "password": "SecureDemo123!", "role": "staff",
    })
    assert response.status_code == 201
    login = client.post("/auth/login", json={"email": "staff@test.example", "password": "SecureDemo123!"})
    staff = {"Authorization": "Bearer " + login.json()["access_token"]}
    assert client.get("/products", headers=staff).status_code == 200
    assert client.post("/products", headers=staff, json={}).status_code == 403
    assert client.patch(f"/products/{product['id']}", headers=staff, json={"price": 1}).status_code == 403
    assert client.get("/reports/sales", headers=staff).status_code == 403
    sale = client.post("/sales", headers=staff, json={
        "payment_method": "cash", "items": [{"product_id": product["id"], "quantity": 1}]
    })
    assert sale.status_code == 201, sale.text
    assert sale.json()["total"] == 99.0
    assert client.get(f"/products/{product['id']}", headers=staff).json()["quantity"] == 1
    assert len(client.get("/alerts/low-stock", headers=staff).json()) == 1
    report = client.get("/reports/sales", headers=owner).json()
    assert report["revenue"] == 99.0
    assert report["top_products"][0]["units_sold"] == 1


def test_sale_rolls_back_if_any_item_out_of_stock(client):
    """Make sure a failed multi-product sale does not deduct ANY stock.

    Also check that repeated cart lines cannot bypass quantity checks."""
    owner = register(client)
    first = add_product(client, owner, sku="A", quantity=1)
    second = add_product(client, owner, sku="B", quantity=2)
    response = client.post("/sales", headers=owner, json={
        "items": [
            {"product_id": first["id"], "quantity": 1},
            {"product_id": second["id"], "quantity": 3},
        ]
    })
    assert response.status_code == 409
    assert client.get(f"/products/{first['id']}", headers=owner).json()["quantity"] == 1
    assert client.get(f"/products/{second['id']}", headers=owner).json()["quantity"] == 2
    duplicate = client.post("/sales", headers=owner, json={
        "items": [{"product_id": second["id"], "quantity": 1},
                  {"product_id": second["id"], "quantity": 2}]
    })
    assert duplicate.status_code == 409
    assert client.get(f"/products/{second['id']}", headers=owner).json()["quantity"] == 2


def test_price_suggestions_and_recommendations(client):
    """Check median-based price suggestions and purchase-history recommendations."""
    owner = register(client)
    camera = add_product(client, owner, sku="CAM", quantity=5, price="99.00")
    film = add_product(client, owner, sku="FILM", name="Film Roll", quantity=10, price="16.00", brand="Kodak")
    strap = add_product(client, owner, sku="STRAP", name="Camera Strap", quantity=5, price="12.00", tags=["photography", "accessory"], brand="")
    result = client.post("/products/price-suggestion", headers=owner, json={
        "category": "Cameras", "brand": "Canon", "condition": "good", "tags": ["film"]
    })
    assert result.status_code == 200
    assert result.json()["suggested_price"] == 99.0
    assert result.json()["compared_count"] >= 1
    client.post("/sales", headers=owner, json={"items": [
        {"product_id": camera["id"], "quantity": 1},
        {"product_id": film["id"], "quantity": 1},
    ]})
    rec = client.get(f"/products/{camera['id']}/recommendations", headers=owner)
    assert rec.status_code == 200
    assert rec.json()[0]["product"]["id"] == film["id"]
    assert rec.json()[0]["co_purchase_count"] == 1
    assert all(row["product"]["id"] != camera["id"] for row in rec.json())
    assert any(row["product"]["id"] == strap["id"] for row in rec.json())


def test_edit_archive_and_inventory_history(client):
    """Check product edits, manual stock adjustments, archive behavior, and audit history."""
    owner = register(client)
    product = add_product(client, owner, quantity=5)
    patched = client.patch(f"/products/{product['id']}", headers=owner, json={"price": "45.99", "quantity": 4})
    assert patched.status_code == 200
    assert patched.json()["price"] == 45.99
    changed = client.post(f"/products/{product['id']}/adjust-stock", headers=owner, json={"quantity": 8, "reason": "New shipment"})
    assert changed.status_code == 200
    history = client.get("/inventory/adjustments", headers=owner).json()
    assert len(history) == 2
    assert history[0]["reason"] == "New shipment"
    assert client.delete(f"/products/{product['id']}", headers=owner).status_code == 200
    assert client.get(f"/products/{product['id']}", headers=owner).status_code == 404


def test_reject_bad_product_prices_and_duplicate_sku(client):
    """Reject SKUs duplicated within a store and prices with invalid precision."""
    owner = register(client)
    add_product(client, owner, sku="DUP")
    duplicate = client.post("/products", headers=owner, json={
        "sku": "DUP", "name": "Another", "category": "Cameras", "price": 12, "quantity": 1
    })
    assert duplicate.status_code == 409
    bad = client.post("/products", headers=owner, json={
        "sku": "BAD", "name": "Another", "category": "Cameras", "price": "12.999", "quantity": 1
    })
    assert bad.status_code == 422


def test_owner_can_manage_only_own_users(client):
    """Check owner-only user administration, account disablement, and store boundaries."""
    owner = register(client, "Store A", "owner-a@test.example")
    other_store = register(client, "Store B", "owner-b@test.example")
    staff = client.post("/users", headers=owner, json={
        "full_name": "New Staff", "email": "helper@test.example",
        "password": "SecureDemo123!", "role": "staff",
    }).json()
    assert client.patch(f"/users/{staff['id']}", headers=other_store,
                        json={"role": "manager"}).status_code == 404
    promoted = client.patch(f"/users/{staff['id']}", headers=owner, json={"role": "manager"})
    assert promoted.status_code == 200 and promoted.json()["role"] == "manager"
    disabled = client.patch(f"/users/{staff['id']}", headers=owner, json={"is_active": False})
    assert disabled.status_code == 200
    invalid_login = client.post("/auth/login", json={"email": "helper@test.example", "password": "SecureDemo123!"})
    assert invalid_login.status_code == 401
    owner_id = client.get("/auth/me", headers=owner).json()["id"]
    assert client.patch(f"/users/{owner_id}", headers=owner, json={"is_active": False}).status_code == 403


def test_website_is_served_from_the_fastapi_app(client):
    """Verify the login website and its assets work without a separate web server."""
    homepage = client.get("/")
    assert homepage.status_code == 200
    assert "Stockwise" in homepage.text
    assert 'id="app"' in homepage.text
    for filename, content_type in [("app.js", "javascript"), ("styles.css", "css"), ("favicon.svg", "svg")]:
        response = client.get(f"/assets/{filename}")
        assert response.status_code == 200
        assert content_type in response.headers["content-type"]


def test_store_header_is_private_and_isolated(client):
    """Store names for the dashboard must come from the authenticated user's store."""
    alpha = register(client, "Alpha Boutique", "alpha@test.example")
    beta = register(client, "Beta Books", "beta@test.example")
    assert client.get("/store").status_code == 401
    assert client.get("/store", headers=alpha).json()["name"] == "Alpha Boutique"
    assert client.get("/store", headers=beta).json()["name"] == "Beta Books"
