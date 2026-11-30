# Stockwise Version 2 — New Features & Instructions

This project extends the original Stockwise FastAPI + HTML/CSS/JavaScript website. It **does not replace the login system**, and it preserves the existing product and sales tables. The original 10 tests and 5 new feature tests pass.

## Start locally (Windows / VS Code)

1. Extract the ZIP; open the **SmallBusinessInventory_Website** folder in VS Code.
2. Open **Terminal → New Terminal** in that folder.
3. Run the following commands. If `.venv` already exists, skip the first one:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/`. Local demo owner: `owner@vintage.demo` / `DemoPass123!`. You may instead register a new store. Never run `app.seed` on a public server.

## Inventory History

- Sign in as an **Owner** or **Manager** and select **Inventory history** in the left navigation.
- See who created, edited, or archived products, made inventory adjustments, uploaded photos, imported products, and completed checkouts.
- Each row has the product name, event type, responsible employee, time and changed values.
- Staff cannot open the history page or call the history API.
- History only begins recording comprehensive events **after installing V2**. Original V1 manual stock adjustment records still exist separately in `/inventory/adjustments`.
- `GET /inventory/events?product_id=123` optionally filters to one product.

## Excel / CSV Import and Export

1. Sign in as Owner or Manager and open **Inventory**.
2. Click **CSV** or **Excel** to export the current store's active products. Exported files use the correct import columns.
3. Edit the file in Excel or another spreadsheet app, keeping the column names unchanged.
4. Click **Import** and choose `.csv` or `.xlsx`, then **Preview**.
5. Review any errors. Import is enabled only if all rows are valid and the file contains new products.
6. Click **Import valid products** to save all rows as one transaction.

Supported columns:

`sku, name, category, brand, condition, tags, storage_location, price, quantity, low_stock_threshold`

- Required: `sku`, `name`, `category`, `price`, `quantity`.
- Conditions: `new`, `like_new`, `good`, `fair`, `poor`.
- Tags: comma-separated words inside a single cell.
- Existing SKUs are rejected rather than overwritten. If one row is invalid, **none** are imported.
- Maximum **500 product rows** or **2 MB** per file.
- Only active products are exported. Exports use authenticated store isolation. Files are downloaded directly, not saved on the server.
- Export protects spreadsheet applications from formula injection when product text starts with `=`, `+`, `-`, or `@`.

Try the example `docs/sample_import.csv`. Its test SKUs are different from seeded demo SKUs.

## Product Images

1. Sign in as Owner or Manager, select **Inventory**, then **Add new product** or edit an existing product.
2. Use the **Product photo** field to select a PNG, JPEG, or WebP image, up to **5 MB**.
3. Save. The backend validates and converts the image to a metadata-stripped, resized WebP photo.
4. Photos appear as thumbnails in your dashboard, inventory and checkout lists.
5. Reopen the product to replace or remove a photo.

Staff can view a photo for products **in their own store**, but cannot upload/delete photos. The image endpoint requires an authenticated bearer token and does not expose an unprotected public `/uploads` directory.

### Data persistence warning (important for Render)

Images are saved to the private local folder `product_images/<store_id>/`. This works on your development computer or a host with a **persistent disk**. Render **free** web services have ephemeral storage, so photos can disappear on redeployment/restart. To use images permanently on a free cloud host, extend this prototype to an object-storage provider such as S3 or R2, using private buckets and authenticated retrieval. Setting `DATABASE_URL` to PostgreSQL only persists the **image metadata**, not the actual photo bytes.

You can change the private image directory with the `PRODUCT_IMAGE_DIR` environment variable, but it must point to private, persistent storage. The default `product_images/` is excluded from GitHub using `.gitignore`. Back up this folder together with the database. Avoid using this prototype with real business information until production storage, authorization and operational security have been reviewed.

## Code changes by folder

| File | Purpose |
|---|---|
| `app/database.py` | Adds append-only `InventoryEvent` and private `ProductImage` metadata models |
| `app/enhancements.py` | CSV/XLSX parsing, export formatting, audit helpers, limits |
| `app/main.py` | New authenticated endpoints and event hooks on existing product/sale APIs |
| `app/logic.py` / `app/schemas.py` | `has_image` support in product responses |
| `web/app.js` | New History screen, Import/Export dialog, secure thumbnail fetching and image upload |
| `web/styles.css` | Styles for new actions, photo thumbnails, import preview and history |
| `tests/test_api.py` | Tests for history, spreadsheets, images and permissions |

## Suggested Git workflow (your existing repository)

Your GitHub repository: <https://github.com/Chanatip-S/BusinessManagement>

**Recommended:** Back up your old project and create a new `version-2` branch, instead of overwriting `main` during development. In a **clone of the existing GitHub repository**:

```powershell
git switch -c version-2
# Copy the V2 app/, web/, docs/, requirements.txt and other updated project files here.
git status
git add .
git commit -m "Add history, CSV Excel import export, and product images"
git push -u origin version-2
```

If the branch already exists, use `git switch version-2` instead of creating it. Review `git status` and verify you are not committing `.env`, databases or product_images. Review and merge a pull request into `main` only after testing.

## API endpoints

| Method | Endpoint | Access |
|---|---|---|
| GET | `/inventory/events` | Owner / Manager |
| GET | `/inventory/export?format=csv` | Owner / Manager |
| GET | `/inventory/export?format=xlsx` | Owner / Manager |
| POST multipart | `/inventory/import?preview=true` | Owner / Manager |
| POST multipart | `/inventory/import?preview=false` | Owner / Manager |
| POST multipart | `/products/{id}/image` | Owner / Manager |
| GET | `/products/{id}/image` | Any logged-in user in that store |
| DELETE | `/products/{id}/image` | Owner / Manager |

View interactive API docs at `http://127.0.0.1:8000/docs` while the server runs.

## Automated tests

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

15 tests passed during packaging. The test suite verifies original functions as well as Store A vs Store B data isolation, owners/managers/staff permissions, before/after audit events, import preview and validation, Excel round-trip, malicious spreadsheet cell protection, image uploads/reads/deletions and invalid files.
