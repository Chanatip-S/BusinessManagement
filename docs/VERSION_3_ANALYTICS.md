# Stockwise Version 3 — Analytics Studio

This project includes **all Version 2 features** (inventory history, CSV/XLSX import/export, and private product images) **plus Version 3 analytics**. No existing feature is replaced.

## Analytics Studio

Log in as an **Owner** or **Manager**, then choose **Analytics studio** in the sidebar.

- **Live KPI cards:** Gross revenue, transactions, units sold, and average sale value.
- **Custom chart generator:** Choose revenue / transactions / units sold / inventory categories / best-selling products, then a time range of **7 days**, **30 days**, or **12 months**. Choose a line, bar, or doughnut chart where meaningful.
- **Best sellers:** Ranked products by units sold for the selected period.
- **Inventory mix:** Number of current active inventory units by category.
- **Download chart (SVG):** Save the currently generated chart as an editable vector image that can be placed in your capstone slides.
- **Data privacy:** API access is limited to Owner/Manager; all queries use the authenticated user's store ID. Other stores' data stays private.

The statistics use **real transactions and inventory** from your database, not fabricated example values. Reporting uses **UTC dates** to keep server behavior consistent. A brand-new store will display empty states until products/sales are entered. Revenue is **gross recorded sales**, not business profit. Adding profit analytics requires storing item acquisition cost.

### API endpoint

`GET /analytics/dashboard?period=7d` (also `30d` or `12m`) requires `Authorization: Bearer <token>` for an owner/manager.

Response includes:

```json
{
  "period": "7d",
  "timezone": "UTC",
  "summary": {"revenue": 0, "transactions": 0, "units_sold": 0, "average_sale": 0},
  "series": [{"date": "2026-11-29", "label": "Nov 29", "revenue": 0, "transactions": 0, "units": 0}],
  "top_products": [],
  "categories": []
}
```

The example above demonstrates field shapes only, not a real response or the exact number of time buckets. Actual responses include **7 daily**, **30 daily**, or **12 monthly** time buckets, including zero-activity periods.

### Key implementation files

- `app/analytics.py`: sales aggregation and category statistics; integer-cent money calculations.
- `app/main.py`: protected FastAPI endpoint.
- `web/app.js`: data fetch, interactive SVG charts, chart export, and role-aware navigation.
- `web/styles.css`: visual styling and responsive chart layout.
- `tests/test_api.py`: analytics calculations, date ranges, private-store checks and staff restrictions.

## Running locally

Open the `SmallBusinessInventory_Website` folder in VS Code and run these PowerShell commands:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

Visit <http://127.0.0.1:8000/>. For **local demonstration only**, the seeded Owner email is `owner@vintage.demo`, with password `DemoPass123!`. Never use these accounts publicly.

Existing SQLite databases are not deleted by the V3 code, and analytics requires no new database tables. The original V2 image storage still needs persistent storage when deployed to cloud hosting. `DATA_URL` is not used; configure `DATABASE_URL` for PostgreSQL. **Do not run the demo seed command on a public server**.

## How to publish with Git

See [`GITHUB_UPDATE_GUIDE.md`](GITHUB_UPDATE_GUIDE.md) for the exact commands using your existing [BusinessManagement](https://github.com/Chanatip-S/BusinessManagement) repository and preserving `main`.
