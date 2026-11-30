"""Run with: pytest -q"""
import os

# Avoid creating a production-like local file when importing the API for tests.
os.environ["DATABASE_URL"] = "sqlite://"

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


def test_v2_history_tracks_sales_and_edits_and_store_isolation(client):
    """Capture creation, edits, stock updates, sales and archiving with user names."""
    owner = register(client, "Alpha Store", "alpha-new@example.com")
    another = register(client, "Beta Store", "beta-new@example.com")
    product = add_product(client, owner, sku="HISTORY-1", quantity=8)
    client.patch(f"/products/{product['id']}", headers=owner,
                 json={"price": "101.00", "quantity": 7})
    client.post(f"/products/{product['id']}/adjust-stock", headers=owner,
                json={"quantity": 9, "reason": "Received more stock"})
    sale = client.post('/sales', headers=owner, json={
        "items": [{"product_id": product["id"], "quantity": 2}], "payment_method": "cash"
    })
    assert sale.status_code == 201, sale.text
    client.delete(f"/products/{product['id']}", headers=owner)
    hist = client.get('/inventory/events', headers=owner)
    assert hist.status_code == 200
    items = hist.json()
    assert [e["action"] for e in items] == ["archived", "sale", "stock_adjusted", "edited", "created"]
    assert items[1]["changes"]["quantity"] == {"before": 9, "after": 7}
    assert items[1]["sale_id"] == sale.json()["id"]
    assert items[2]["reason"] == "Received more stock"
    assert items[3]["changes"]["price"] == {"before": 99.0, "after": 101.0}
    assert items[0]["user_name"] == "Demo Owner"
    assert client.get('/inventory/events', headers=another).json() == []
    assert client.get('/inventory/events', headers=another, params={"product_id": product['id']}).status_code == 404
    staff_request = client.post('/users', headers=owner, json={
        'full_name':'Employee','email':'employee-hist@example.com',
        'password':'SecureDemo123!', 'role':'staff'
    })
    assert staff_request.status_code == 201
    token = client.post('/auth/login', json={
        'email':'employee-hist@example.com','password':'SecureDemo123!'
    }).json()['access_token']
    assert client.get('/inventory/events', headers={"Authorization": f"Bearer {token}"}).status_code == 403


def test_v2_csv_export_import_preview_and_atomicity(client):
    """Check safe CSV downloads, preview, duplicate handling and all-or-nothing import."""
    import csv
    from io import StringIO
    owner = register(client)
    first = add_product(client, owner, sku='SEED-1')
    export = client.get('/inventory/export?format=csv', headers=owner)
    assert export.status_code == 200 and 'attachment' in export.headers['content-disposition']
    content = list(csv.DictReader(StringIO(export.content.decode('utf-8-sig'))))
    assert content[0]['sku'] == 'SEED-1'
    assert content[0]['price'] == '99.0'

    headings = 'sku,name,category,brand,condition,tags,storage_location,price,quantity,low_stock_threshold\n'
    valid = 'NEW-1,Leather Bag,Accessories,,good,"leather, vintage",Rack 1,23.50,5,2\n'
    problem = 'SEED-1,Duplicate,Cameras,,good,,Rack 2,10,1,3\n'
    response = client.post('/inventory/import?preview=true', headers=owner,
                           files={'file':('bulk.csv',(headings+valid).encode(),'text/csv')})
    assert response.status_code == 200 and response.json()['valid_count'] == 1
    assert response.json()['imported_count'] == 0
    assert len(client.get('/products', headers=owner).json()) == 1

    fail = client.post('/inventory/import?preview=false', headers=owner,
                       files={'file':('bulk.csv',(headings+valid+problem).encode(),'text/csv')})
    assert fail.status_code == 200 and fail.json()['errors']
    assert fail.json()['imported_count'] == 0
    assert len(client.get('/products', headers=owner).json()) == 1

    done = client.post('/inventory/import?preview=false', headers=owner,
                       files={'file':('bulk.csv',(headings+valid).encode(),'text/csv')})
    assert done.status_code == 200 and done.json()['imported_count'] == 1
    assert len(client.get('/products', headers=owner).json()) == 2
    assert any(e['action']=='imported' for e in client.get('/inventory/events', headers=owner).json())
    other = register(client, 'Other Shop', 'other-import@example.com')
    assert len(client.get('/products', headers=other).json()) == 0
    assert len(list(csv.DictReader(StringIO(client.get('/inventory/export?format=csv', headers=other).content.decode('utf-8-sig'))))) == 0


def test_v2_excel_roundtrip_and_protect_formulas(client):
    """Excel templates must be parseable, and malicious text must not become formulas."""
    from io import BytesIO
    from openpyxl import load_workbook, Workbook
    owner = register(client)
    p = add_product(client, owner, sku='SHEET-1', name='=HYPERLINK("https://bad.example")')
    output = client.get('/inventory/export?format=xlsx', headers=owner)
    assert output.status_code == 200
    workbook = load_workbook(BytesIO(output.content))
    sheet = workbook.active
    assert sheet['B2'].data_type != 'f'
    assert sheet['B2'].value.startswith("'=")
    workbook.close()

    book = Workbook()
    ws = book.active
    ws.append(['sku','name','category','brand','condition','tags','storage_location','price','quantity','low_stock_threshold'])
    ws.append(['XLSX-1','Canvas Tote','Accessories','','good','bag, canvas','Shelf 3',15.75,3,2])
    stream = BytesIO()
    book.save(stream)
    response = client.post('/inventory/import?preview=false', headers=owner,
                           files={'file':('products.xlsx',stream.getvalue(),
                                          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')})
    assert response.status_code == 200, response.text
    assert response.json()['imported_count'] == 1
    assert client.get('/products', headers=owner).json()[1]['name'] == 'Canvas Tote'


def test_v2_private_product_images_and_upload_validation(client, tmp_path, monkeypatch):
    """Images require authorization, validate file content, and work across replacements."""
    from PIL import Image
    from io import BytesIO
    monkeypatch.setenv('PRODUCT_IMAGE_DIR', str(tmp_path/'private_images'))
    owner = register(client)
    other = register(client, 'Other Shop', 'image-other@example.com')
    p = add_product(client, owner, sku='IMG-1')
    assert client.get(f"/products/{p['id']}/image", headers=owner).status_code == 404
    assert client.post(f"/products/{p['id']}/image", headers=owner,
                       files={'file':('notphoto.jpg',b'this is not a photo','image/jpeg')}).status_code == 422

    image = Image.new('RGB',(32,32),'navy')
    buf = BytesIO(); image.save(buf,format='PNG')
    response = client.post(f"/products/{p['id']}/image", headers=owner,
                           files={'file':('test.png',buf.getvalue(),'image/png')})
    assert response.status_code == 200, response.text
    assert client.get(f"/products/{p['id']}", headers=owner).json()['has_image'] is True
    loaded = client.get(f"/products/{p['id']}/image", headers=owner)
    assert loaded.status_code == 200
    assert loaded.headers['content-type'].startswith('image/webp')
    assert loaded.content[:4] == b'RIFF'
    assert client.get(f"/products/{p['id']}/image", headers=other).status_code == 404
    assert client.get(f"/products/{p['id']}/image").status_code == 401
    assert client.post(f"/products/{p['id']}/image", headers=other,
                       files={'file':('test.png',buf.getvalue(),'image/png')}).status_code == 404
    delete = client.delete(f"/products/{p['id']}/image", headers=owner)
    assert delete.status_code == 200
    assert client.get(f"/products/{p['id']}", headers=owner).json()['has_image'] is False
    assert client.get(f"/products/{p['id']}/image", headers=owner).status_code == 404
    actions = [e['action'] for e in client.get('/inventory/events', headers=owner).json()]
    assert 'image_uploaded' in actions and 'image_removed' in actions


def test_v2_bad_file_limits_and_role_permissions(client):
    """Staff cannot import/export and oversized files or invalid types are rejected."""
    owner = register(client)
    staff_request = client.post('/users', headers=owner, json={
        'full_name':'Operator','email':'operator-v2@example.com',
        'password':'SecureDemo123!', 'role':'staff'
    })
    assert staff_request.status_code == 201
    token = client.post('/auth/login', json={
        'email':'operator-v2@example.com','password':'SecureDemo123!'
    }).json()['access_token']
    staff = {"Authorization": f"Bearer {token}"}
    assert client.get('/inventory/export', headers=staff).status_code == 403
    assert client.post('/inventory/import', headers=staff,
                       files={'file':('example.csv',b'hello','text/csv')}).status_code == 403
    bad = client.post('/inventory/import', headers=owner,
                      files={'file':('example.txt',b'hello','text/plain')})
    assert bad.status_code == 422
    too_big = client.post('/inventory/import', headers=owner,
                          files={'file':('huge.csv',b'x'*(2*1024*1024+20),'text/csv')})
    assert too_big.status_code == 413
    large_photo = client.post('/products/999/image', headers=owner,
                              files={'file':('huge.png',b'X'*2000,'image/png')})
    assert large_photo.status_code == 404


def test_v3_analytics_uses_real_sales_and_current_inventory(client):
    """Check KPI math, zero days, product rankings and inventory categories."""
    owner = register(client)
    jacket = add_product(client, owner, sku='CHART-J', name='Denim Jacket',
                         category='Clothing', quantity=10, price='25.50')
    cap = add_product(client, owner, sku='CHART-C', name='Wool Cap',
                      category='Accessories', quantity=5, price='15.00')
    response = client.post('/sales', headers=owner, json={
        'items': [{'product_id': jacket['id'], 'quantity': 2},
                  {'product_id': cap['id'], 'quantity': 1}], 'payment_method': 'cash',
    })
    assert response.status_code == 201, response.text
    output = client.get('/analytics/dashboard?period=7d', headers=owner)
    assert output.status_code == 200
    data = output.json()
    assert data['period'] == '7d' and data['timezone'] == 'UTC'
    assert len(data['series']) == 7
    assert data['summary'] == {'revenue': 66.0, 'transactions': 1,
                               'units_sold': 3, 'average_sale': 66.0}
    assert sum(point['revenue'] for point in data['series']) == 66.0
    assert sum(point['transactions'] for point in data['series']) == 1
    assert sum(point['units'] for point in data['series']) == 3
    assert data['top_products'][0]['name'] == 'Denim Jacket'
    assert data['top_products'][0]['units_sold'] == 2
    assert {item['category']: item['units'] for item in data['categories']} == {
        'Clothing': 8, 'Accessories': 4,
    }
    assert data['series'][-1]['transactions'] == 1
    assert all(p['transactions'] == 0 for p in data['series'][:-1])


def test_v3_analytics_role_protection_and_store_isolation(client):
    """Analytics must never show another store's records or allow staff access."""
    owner_a = register(client, 'Store A', 'charts-a@example.com')
    owner_b = register(client, 'Store B', 'charts-b@example.com')
    product = add_product(client, owner_a, sku='CHART-1', quantity=5, price='10.00')
    client.post('/sales', headers=owner_a, json={
        'items': [{'product_id': product['id'], 'quantity': 2}], 'payment_method': 'cash'
    })
    private = client.get('/analytics/dashboard?period=30d', headers=owner_b)
    assert private.status_code == 200
    assert private.json()['summary']['revenue'] == 0
    assert private.json()['summary']['units_sold'] == 0
    assert private.json()['top_products'] == [] and private.json()['categories'] == []
    assert client.get('/analytics/dashboard').status_code == 401
    assert client.get('/analytics/dashboard?period=bad', headers=owner_a).status_code == 422

    request = client.post('/users', headers=owner_a, json={
        'full_name': 'A Manager', 'email': 'chartmanager@example.com',
        'password': 'SecureDemo123!', 'role': 'manager'
    })
    assert request.status_code == 201
    manager_token = client.post('/auth/login', json={
        'email': 'chartmanager@example.com', 'password': 'SecureDemo123!'
    }).json()['access_token']
    manager = {'Authorization': f'Bearer {manager_token}'}
    assert client.get('/analytics/dashboard', headers=manager).status_code == 200
    request = client.post('/users', headers=owner_a, json={
        'full_name': 'A Staff', 'email': 'chartstaff@example.com',
        'password': 'SecureDemo123!', 'role': 'staff'
    })
    assert request.status_code == 201
    staff_token = client.post('/auth/login', json={
        'email': 'chartstaff@example.com', 'password': 'SecureDemo123!'
    }).json()['access_token']
    staff = {'Authorization': f'Bearer {staff_token}'}
    assert client.get('/analytics/dashboard', headers=staff).status_code == 403


def test_v3_analytics_buckets_and_archive_safety(client):
    """Older sales appear in year reports and archived goods remain in historical sales."""
    from datetime import timedelta
    from sqlalchemy import update
    from app.database import Sale, utc_now
    owner = register(client)
    product = add_product(client, owner, sku='ARCHIVE-CHART', quantity=4, price='30.00')
    sold = client.post('/sales', headers=owner, json={
        'items': [{'product_id': product['id'], 'quantity': 1}], 'payment_method': 'cash',
    })
    assert sold.status_code == 201
    sale_id = sold.json()['id']
    # Move the recorded sale 60 days into the past to exercise the reporting periods.
    generator = app.dependency_overrides[get_db]()
    session = next(generator)
    try:
        session.execute(update(Sale).where(Sale.id == sale_id)
                        .values(created_at=utc_now()-timedelta(days=60)))
        session.commit()
    finally:
        try:
            next(generator)
        except StopIteration:
            pass
    client.delete(f'/products/{product["id"]}', headers=owner)
    week = client.get('/analytics/dashboard?period=7d', headers=owner).json()
    month = client.get('/analytics/dashboard?period=30d', headers=owner).json()
    year = client.get('/analytics/dashboard?period=12m', headers=owner).json()
    assert week['summary']['revenue'] == 0 and len(week['series']) == 7
    assert month['summary']['transactions'] == 0 and len(month['series']) == 30
    assert year['summary']['revenue'] == 30.0 and len(year['series']) == 12
    assert sum(x['transactions'] for x in year['series']) == 1
    assert year['top_products'][0]['name'] == 'Film Camera'
    assert year['categories'] == []  # Archived products are excluded from live stock.


def test_v3_web_contains_analytics_assets(client):
    """The frontend includes role-scoped analytics page and a working graph renderer."""
    page = client.get('/assets/app.js')
    styles = client.get('/assets/styles.css')
    assert page.status_code == 200 and styles.status_code == 200
    assert 'Analytics studio' in page.text
    assert 'analytics/dashboard?period=' in page.text
    assert 'function timeseriesSvg(' in page.text
    assert 'function doughnutSvg(' in page.text
    assert 'function downloadChart(' in page.text
    assert '.analytics-chart-container' in styles.text
