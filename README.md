# Stockwise — Small Business Inventory & Sales Website

> **Version 3 update — November 2026:** Added a private **Analytics Studio** with customizable revenue, transaction, units-sold, category and top-product charts, 7-day / 30-day / 12-month filters, and SVG downloads. All three Version 2 enhancements remain included. See [Version 3 Analytics](docs/VERSION_3_ANALYTICS.md) and [Updating GitHub](docs/GITHUB_UPDATE_GUIDE.md).

> **Version 2 update — November 2026:** Added **Inventory history**, **CSV/Excel import & export**, and **private product images** with role-based access. See [Version 2 Features and Setup Guide](docs/VERSION_2_FEATURES.md) for screenshots/workflow descriptions, upload limits, cloud storage cautions, and Git commands.

A **working browser website** built on top of your existing Python/FastAPI inventory backend. Open the project folder in VS Code, run one command, then use the real login page at **http://127.0.0.1:8000/**. The previous API tester is still available at `/docs`.

## What the website can do

- **Login and register a store:** Sign in with a password or create a new store and owner account.
- **Three different access levels:** Owners manage the team, products, checkout and reports. Managers manage products, checkout and reports. Staff view inventory and record sales. The **backend checks permissions on every API call**, not only the visible buttons.
- **Store separation:** Every user belongs to one store and cannot see another store's products or sales.
- **Dashboard:** Inventory totals, available units, low-stock alerts, sales figures (for owner/manager), and recent items.
- **Inventory:** Search/filter products, add/edit/archive products, set storage locations and quantity thresholds.
- **Suggested pricing:** Compare similar products already stored in the same shop. The final price is always selected by the user.
- **Checkout:** Add products, change quantities, see suggested add-ons, record a sale and deduct inventory automatically.
- **Sales & reports:** Owner/manager view transaction history and 30-day revenue/best sellers.
- **Team access:** Owners create staff or manager accounts, update their roles and activate/deactivate them.
- **Inventory history (V2):** Owner/manager audit screen tracks changes, responsible employees and checkout-related stock changes.
- **Excel / CSV (V2):** Export inventory, preview uploaded rows, reject duplicate SKUs and import new products together.
- **Product images (V2):** Add, replace and remove private product photos; owner/manager can edit, store staff can view.
- **Analytics studio (V3):** Owner and Manager can generate live line, bar, and doughnut charts from store-specific sales and inventory, filter reporting periods and save charts as SVG.
- **Responsive design:** Desktop sidebar and mobile navigation. No Node, React, or frontend build step needed.

## Step 1: Open in VS Code

Unzip the file and select **File > Open Folder > SmallBusinessInventory_Website**. Open **Terminal > New Terminal**. Run these commands in the folder containing `requirements.txt`:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

*(If the virtual environment was already created for this folder, skip the first command.)*

## Step 2: Optional sample accounts

For a local demo with pre-filled products and two separate stores, run:

```powershell
.\.venv\Scripts\python.exe -m app.seed
```

The demo password for these **local testing accounts only** is `DemoPass123!`:

| Login email | Store | Role |
| --- | --- | --- |
| `owner@vintage.demo` | Vintage Corner | Owner |
| `manager@vintage.demo` | Vintage Corner | Manager |
| `staff@vintage.demo` | Vintage Corner | Staff |
| `owner@books.demo` | Book Nook | Owner |

**NEVER run the seed command on a publicly deployed server.** Seed accounts intentionally have a public known password. The login page only shows demo shortcuts on localhost; the Python seed script and its credentials are still part of the source code.

## Step 3: Run the website

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Open **http://127.0.0.1:8000/** in a browser. **Don't use `/docs` as the main site**; `/docs` is the optional API tester.

To stop the server, return to VS Code's terminal and press `Ctrl+C`.

### Even easier on Windows

Double-click **`START_WEBSITE_WINDOWS.bat`** from the extracted folder after Python is installed. It creates the environment and installs requirements if needed. It does not seed demo users automatically; create your own store through the web signup or run the sample seed command above.

## How to test the different access levels

1. Sign in as `owner@vintage.demo`: you can access **Overview, Inventory, Checkout, Sales & reports, Team access**.
2. Sign out from the icon at the bottom of the left sidebar.
3. Sign in as `manager@vintage.demo`: you have **Overview, Inventory, Checkout, Sales & reports**, but no Team access.
4. Sign in as `staff@vintage.demo`: you have **Overview, Inventory, Checkout**, with no add/edit product button and no Team access.
5. Sign in as `owner@books.demo`: this account sees **Book Nook** products instead of Vintage Corner inventory.

## Project layout

```text
SmallBusinessInventory_Website/
├── app/
│   ├── analytics.py      # Store-scoped time series, best sellers, and categories
│   ├── enhancements.py   # Inventory history, import/export, private image helpers
│   ├── main.py           # API routes and website entry point
│   ├── database.py       # SQLite/PostgreSQL models
│   ├── schemas.py        # Request/response validation
│   ├── security.py       # Password hashing and session tokens
│   ├── logic.py          # Suggested prices and product recommendations
│   └── seed.py           # OPTIONAL local demo data
├── web/
│   ├── index.html        # Browser page
│   ├── styles.css        # Responsive user interface
│   ├── app.js            # Login, dashboard, forms and API requests
│   └── favicon.svg       # Local logo
├── tests/test_api.py     # API, permissions, and website asset tests
├── docs/
│   ├── VERSION_3_ANALYTICS.md  # Analytics studio features and API
│   ├── GITHUB_UPDATE_GUIDE.md # Existing repository update instructions
│   ├── WEBSITE_GUIDE.md  # How screens connect to the backend
│   ├── API_CONTRACT.md   # API docs for the second developer
│   └── GITHUB_PUBLISH.md
├── .vscode/              # VS Code setup and debug tasks
├── requirements.txt
├── requirements-dev.txt
└── START_WEBSITE_WINDOWS.bat
```

## Working together

- **You (backend):** Maintain the `app/` Python files, database, permissions, sales, and recommendation algorithms.
- **Kaidon (frontend):** Can maintain the `web/` HTML/CSS/JavaScript files, improve layouts and interactions, and integrate additional screens. This version already includes a starter frontend he can adapt.
- Both work in the same Git repository. Frontend API calls are already connected; there is no separate React build or Kotlin app required to use this **web version**.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pytest -q
```

Expected: **10 passing tests**. This suite covers the API, store isolation, permissions, checkout behavior, pricing, login, and website asset delivery. Browser interaction testing is still recommended on your own computer.

## Publishing online

GitHub is for source hosting; Render (or another Python-capable host) is for the running website. Push the updated project to GitHub, then deploy a Python web service with:

- **Build command:** `pip install -r requirements.txt`
- **Start command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Public website:** `https://YOUR-SERVICE.onrender.com/`
- **API test page:** `https://YOUR-SERVICE.onrender.com/docs`

**Important:** The default SQLite file stored on Render's free service is ephemeral; it can be lost after restarts/redeploys. For a remotely hosted database, use PostgreSQL via `DATABASE_URL` and install `psycopg[binary]`. See `docs/WEBSITE_GUIDE.md` for details. Never deploy demonstration accounts or real customer/payment details to a school prototype.

## Prototype limitations

This is a course prototype. It does not charge cards, handle taxes/refunds, have password recovery, email verification, rate limiting, audit log for all actions, or production security controls. The UI displays the first 200 active products per store (the API supports pagination). Tokens are stored in the current browser session and erased on logout. Before real commercial use, add rate limiting, backups, migrations, TLS/HTTPS, operational monitoring and a complete security review.
