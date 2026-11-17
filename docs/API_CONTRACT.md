# API Contract — For the Kotlin Frontend Developer

**Default local base URL:** `http://127.0.0.1:8000` (Windows PC).

**Android Emulator base URL (backend on PC):** `http://10.0.2.2:8000`. Start backend with `--host 0.0.0.0` only if needed for devices outside localhost; configure a trusted network/firewall. Android debug builds using plain HTTP may need `usesCleartextTraffic="true"` or a development network security configuration. Use HTTPS for any real deployment.

**Auth:** Once logged in, send `Authorization: Bearer <access_token>` for all routes except `/health`, `/auth/login` and `/auth/register-store`. Store token securely, never in a hardcoded source file. `401` means missing/expired login; `403` means role forbidden; `404` often means the resource belongs to another store.

## Authentication

### `POST /auth/login`

```json
{"email":"owner@vintage.demo","password":"DemoPass123!"}
```

Response:

```json
{
  "access_token":"<random secret>",
  "token_type":"bearer",
  "user":{"id":1,"store_id":1,"email":"owner@vintage.demo","full_name":"Vintage Owner","role":"owner","is_active":true}
}
```

Use `GET /auth/me` to load current user. Use `POST /auth/logout` to revoke token. Owner-only: `POST /users`, `GET /users`, `PATCH /users/{id}` (change role, status, or full name). `POST /auth/register-store` creates a completely new store and owner account.

## Inventory

### `GET /products?search=denim&category=Clothing&limit=50&offset=0`

Response: JSON array of product objects. Only the logged-in store is returned. Also supports `low_stock_only=true`.

Product object example:

```json
{
  "id":1,"store_id":1,"sku":"JACKET-001","name":"Vintage Denim Jacket",
  "category":"Clothing","brand":"Levis","condition":"good",
  "tags":["denim","retro","outerwear"],"storage_location":"Rack A3",
  "price":45.0,"quantity":4,"low_stock_threshold":2,"is_low_stock":false
}
```

### `POST /products` (owner/manager only)

```json
{
  "sku":"HAT-005","name":"Vintage Cotton Cap","category":"Accessories",
  "brand":"","condition":"good","tags":["hat","vintage"],
  "storage_location":"Rack D2","price":"19.99","quantity":5,
  "low_stock_threshold":2
}
```

Other inventory routes:
- `GET /products/{id}` — details for any signed-in user.
- `PATCH /products/{id}` — editable fields: `sku`, `name`, `category`, `brand`, `condition`, `tags`, `storage_location`, `price`, `quantity`, `low_stock_threshold`.
- `POST /products/{id}/adjust-stock` — owner/manager only, request `{"quantity":8,"reason":"New shipment"}`.
- `DELETE /products/{id}` — soft archive (owner/manager only).
- `GET /inventory/adjustments` — owner/manager audit history.

## Price suggestions

### `POST /products/price-suggestion` (before creating a product)

```json
{"category":"Clothing","brand":"Levis","condition":"good","tags":["denim","retro"]}
```

Response (illustrative; depends on current data):

```json
{
  "suggested_price":40.0,"range_low":38.0,"range_high":45.0,
  "compared_count":3,
  "matches":[
    {"id":1,"name":"Vintage Denim Jacket","price":45.0,"similarity_score":11}
  ],
  "note":"Based on the closest matching products in this store."
}
```

If no comparable products are found, suggestion/range fields are `null` and `compared_count` is 0. **Frontend must permit manual pricing.**

`GET /products/{id}/price-suggestion` compares an already stored item against other items (excluding itself).

## Checkout and cross-selling

### `POST /recommendations/checkout`

```json
{"product_ids":[5]}
```

Returns up to 5 recommendations, each with:

```json
{
  "product":{"id":6,"store_id":1,"sku":"FILM-001","name":"35mm Film Roll","category":"Cameras","brand":"Kodak","condition":"new","tags":["film","photography"],"storage_location":"Shelf C2","price":16.0,"quantity":9,"low_stock_threshold":2,"is_low_stock":false},
  "reason":"Frequently purchased in the same transaction",
  "co_purchase_count":1,"similarity_score":5
}
```

Another option: `GET /products/{id}/recommendations` to recommend based on one product. No external AI service is needed.

### `POST /sales`

```json
{
  "payment_method":"cash",
  "items":[{"product_id":5,"quantity":1},{"product_id":6,"quantity":2}]
}
```

The server calculates prices and reduces stock **atomically**. Never let the frontend send a trusted `total` or trusted `unit_price`: prices come from the DB. A response includes a sale ID, `total`, `created_at`, and lines with `unit_price`/`subtotal`. `409` means at least one item has insufficient stock; the entire checkout is rolled back.

`GET /sales` is owner/manager-only for history.

## Alerts and reports

- `GET /alerts/low-stock`: products with `quantity <= low_stock_threshold` (all authenticated roles).
- `GET /reports/sales?days=30`: `{ "store_id":1,"period_days":30,"transaction_count":1,"revenue":127.0,"top_products":[...] }` (owner/manager).

## Suggested frontend screens

1. Login — call `/auth/login` and save token securely.
2. Dashboard — call `/alerts/low-stock` and `/reports/sales` if permitted.
3. Inventory — call `/products` with filters; add/edit forms depend on role.
4. New Product — request price suggestion as category, brand, condition, tags are entered; owner sets final price.
5. Checkout — show in-stock products and call `/recommendations/checkout`; finalize using `/sales`.
6. Reports — show revenue and top products for owner/manager.

## Roles and error handling

| Endpoint group | Owner | Manager | Staff |
|---|---|---|---|
| Read inventory, pricing, recommendations and alerts | Yes | Yes | Yes |
| Add/edit/archive products, adjust stock | Yes | Yes | No |
| Complete checkout | Yes | Yes | Yes |
| View sales history / reports | Yes | Yes | No |
| Create/edit users and roles | Yes | No | No |

Show error bodies such as `{"detail":"Insufficient stock for Film Camera"}` to staff. An expired session requires logging in again. Product IDs are numeric but **must always be checked server-side**; never trust a `store_id` supplied by a client.

## Website frontend (new)

The website is now served by the FastAPI application at `GET /`, with CSS/JavaScript under `/assets/`. The authenticated store display name is available at `GET /store` (bearer token required). This returns `{"id": 1, "name": "Vintage Corner"}` for that user's own store. See `docs/WEBSITE_GUIDE.md` for the full frontend-to-API mapping and role access levels.
