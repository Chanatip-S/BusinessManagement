# Website Guide — Screen-to-API Map

The browser UI (`web/index.html`, `web/styles.css`, `web/app.js`) is served directly by FastAPI (`app/main.py`). All user data is obtained over the existing same-origin REST API. No Node or separate frontend server is needed.

| Website screen | Core backend routes | Allowed roles |
| --- | --- | --- |
| Login / new store | `POST /auth/login`, `POST /auth/register-store` | Public |
| Signed-in header | `GET /auth/me`, `GET /store` | All authenticated |
| Overview | `GET /products`, `GET /alerts/low-stock`, `GET /reports/sales` (only privileged roles) | All authenticated |
| Inventory listing | `GET /products` | All authenticated |
| Add / edit product | `POST /products`, `PATCH /products/{id}`, `DELETE /products/{id}` | Owner, Manager |
| Price suggestion | `POST /products/price-suggestion` | All authenticated, UI in edit/add form |
| Checkout | `POST /recommendations/checkout`, `POST /sales` | All authenticated |
| Reports | `GET /sales`, `GET /reports/sales` | Owner, Manager |
| Team management | `GET /users`, `POST /users`, `PATCH /users/{id}` | Owner |
| Sign out | `POST /auth/logout` | All authenticated |

## Roles

**Owner:** full access, including creation/activation of staff and managers. The backend does not allow removing or deactivating the store owner.

**Manager:** can manage the store's inventory, sales and reports; cannot manage users.

**Staff:** can view store inventory and stock alerts, and complete sales; cannot change listed prices or products, view owner reports, or manage users.

The interface hides unauthorized buttons and sections, **but role- and store-based restrictions are enforced inside the Python API**. Users cannot bypass permissions simply by editing browser HTML or making requests outside the UI.

## How products and sales work

- The product form accepts an SKU, name, category, brand, condition, tags, storage location, price, quantity and low stock threshold.
- Clicking *Suggest a price* calls the same backend rule-based comparable-product algorithm implemented in `app/logic.py`. When too few comparable items exist, no suggested price is shown.
- Checkout collects product IDs and selected quantities, and may show recommendations based on co-purchase history or similarity.
- Completing a sale writes a sale and reduces inventory atomically in `app/main.py`; items never become negative. The displayed 'card' payment method is a **record of an external payment**, not a card payment gateway.
- Product archiving keeps historical sales intact.

## Running locally

In the VS Code terminal from the project root:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/`.

## Web security and deployment

- The website uses short-lived, opaque bearer tokens stored in `sessionStorage`; closing the tab ends the browser-side session. Tokens are not embedded in generated HTML.
- All product names and other user-defined strings are HTML-escaped before being rendered.
- The backend hashes passwords and stores only digests of session tokens in the database.
- The browser frontend is hosted from the same origin as the API; CORS is not required for this setup.
- Real deployments require HTTPS and additional protections: rate limiting, secure account recovery, validated origin/deployment settings, production database, backups and monitoring.
- **Never call `python -m app.seed` on an internet-facing deployment.** It creates known passwords; local demo buttons are also hidden away from localhost.
- For Render, configure `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. The free plan has ephemeral local filesystem storage, so do not use SQLite there for persistent business records. Configure `DATABASE_URL` for a hosted PostgreSQL database and install the optional `psycopg[binary]` driver. The website is then at `/`, not only `/docs`.
