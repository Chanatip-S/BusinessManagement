"""Create optional demonstration accounts and a small product catalogue.

Run once: python -m app.seed
NOT FOR PRODUCTION: seed credentials are public examples.
"""
from sqlalchemy import select

from app.database import Product, Sale, SaleItem, SessionLocal, Store, User, init_db
from app.security import hash_password

DEMO_PASSWORD = "DemoPass123!"


def seed():
    """Fill an empty local database with demonstration stores and products.

    Create owners, manager/staff accounts, sample inventory, and one
    example sale. Skip the operation if demo data is already present.
    These public demo credentials must not be used in production."""
    init_db()
    with SessionLocal() as db:
        # The seed script is safe to rerun without duplicating sample accounts.
        if db.scalar(select(User.id).where(User.email == "owner@vintage.demo")):
            print("Demo database already seeded; no changes made.")
            return
        vintage = Store(name="Vintage Corner")
        books = Store(name="Book Nook")
        db.add_all([vintage, books])
        db.flush()
        users = [
            User(store_id=vintage.id, email="owner@vintage.demo", full_name="Vintage Owner", role="owner", password_hash=hash_password(DEMO_PASSWORD)),
            User(store_id=vintage.id, email="manager@vintage.demo", full_name="Vintage Manager", role="manager", password_hash=hash_password(DEMO_PASSWORD)),
            User(store_id=vintage.id, email="staff@vintage.demo", full_name="Vintage Staff", role="staff", password_hash=hash_password(DEMO_PASSWORD)),
            User(store_id=books.id, email="owner@books.demo", full_name="Book Owner", role="owner", password_hash=hash_password(DEMO_PASSWORD)),
        ]
        db.add_all(users)
        db.flush()
        items = [
            (vintage.id, "JACKET-001", "Vintage Denim Jacket", "Clothing", "Levis", "good", ["denim", "retro", "outerwear"], "Rack A3", 4500, 4),
            (vintage.id, "JACKET-002", "Classic Denim Jacket", "Clothing", "Levis", "good", ["denim", "retro"], "Rack A4", 4000, 2),
            (vintage.id, "JACKET-003", "Retro Jean Jacket", "Clothing", "Levis", "good", ["denim", "outerwear"], "Rack A5", 3800, 5),
            (vintage.id, "SHIRT-001", "Retro Graphic Shirt", "Clothing", "", "good", ["retro", "cotton"], "Rack B2", 2500, 6),
            (vintage.id, "CAMERA-001", "Vintage Film Camera", "Cameras", "Canon", "good", ["film", "photography"], "Shelf C1", 9900, 3),
            (vintage.id, "FILM-001", "35mm Film Roll", "Cameras", "Kodak", "new", ["film", "photography"], "Shelf C2", 1600, 10),
            (vintage.id, "STRAP-001", "Camera Strap", "Cameras", "", "good", ["photography", "accessory"], "Shelf C3", 1200, 7),
            (vintage.id, "HAT-001", "Vintage Cap", "Accessories", "", "good", ["retro", "hat"], "Rack D1", 1800, 1),
            (books.id, "BOOK-001", "Used Python Textbook", "Books", "", "good", ["programming", "python"], "Shelf B1", 2000, 3),
            (books.id, "BOOK-002", "Used Algorithms Book", "Books", "", "good", ["programming", "algorithms"], "Shelf B2", 2500, 4),
        ]
        products = []
        for store_id, sku, name, category, brand, condition, tags, location, price_cents, qty in items:
            products.append(Product(
                store_id=store_id, sku=sku, name=name, category=category,
                brand=brand, condition=condition, tags=tags,
                storage_location=location, price_cents=price_cents,
                quantity=qty, low_stock_threshold=2,
            ))
        db.add_all(products)
        db.flush()
        camera = next(p for p in products if p.sku == "CAMERA-001")
        film = next(p for p in products if p.sku == "FILM-001")
        strap = next(p for p in products if p.sku == "STRAP-001")
        sale = Sale(store_id=vintage.id, created_by=users[0].id,
                    payment_method="cash", total_cents=12700,
                    items=[
                        SaleItem(product_id=camera.id, product_name=camera.name, quantity=1, unit_price_cents=9900),
                        SaleItem(product_id=film.id, product_name=film.name, quantity=1, unit_price_cents=1600),
                        SaleItem(product_id=strap.id, product_name=strap.name, quantity=1, unit_price_cents=1200),
                    ])
        camera.quantity -= 1
        film.quantity -= 1
        strap.quantity -= 1
        db.add(sale)
        db.commit()
        print("Created two demonstration stores and sample products.")
        print("Accounts: owner@vintage.demo, manager@vintage.demo, staff@vintage.demo, owner@books.demo")
        print(f"DEMO ONLY password for all accounts: {DEMO_PASSWORD}")


if __name__ == "__main__":
    seed()
