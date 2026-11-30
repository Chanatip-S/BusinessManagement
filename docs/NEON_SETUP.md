# Neon setup — partial integration

This update prepares the existing Python/FastAPI Stockwise app for Neon PostgreSQL. It is not a completed six-service Neon integration. Both npm global installation and npx failed in the authoring environment with EAI_AGAIN resolving registry.npmjs.org. The Neon CLI did not initialize, no neon.ts or cloud credentials were obtained, and no live service was provisioned or tested.

## Windows / VS Code

Open the folder containing app/, web/, requirements.txt and package.json. Install Node.js and Python if needed. Run:

```powershell
npm i -g neon@latest
neon init -y --org-id org-wild-lake-23280468 --project-id red-lab-24144589 --branch production --services postgres,auth,ai-gateway,object-storage,functions,realtime
neon deploy
```

If the global install fails, substitute `npx neon@latest` for `neon`. Finish browser sign-in if prompted; if login times out, run `neon login` and retry (or `npx neon@latest login`). Review the generated neon.ts and the intended production branch and any resource costs before deploying. Do not publish `.env` or `.env.local` or paste their values into chat. Confirm `DATABASE_URL` is present; the code automatically translates `postgresql://` to `postgresql+psycopg://` and preserves connection options. Existing process environment variables override dotenv files.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
npm run build
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

The build checks JavaScript syntax, required assets and Python compilation; the project has no frontend bundling step. The test suite deliberately uses SQLite, not the production database. Do not seed the production database with demo credentials. To verify actual PostgreSQL, use a separate test branch if possible, start the app with its Neon DATABASE_URL, register a test store, create a product, restart and confirm the product persists. Local SQLite data will not automatically migrate to PostgreSQL.

## Remaining integrations

- Neon Auth: migrate identities and link verified identities to Stockwise store membership and roles. Existing FastAPI authentication remains unchanged.
- Object Storage: private image bucket and authorized uploads/downloads; images still use local files.
- AI Gateway: optional server-side suggestions with bounded cost and no disclosure of other stores' data; existing pricing/recommendations remain rule-based.
- Functions: identify suitable jobs, such as scheduled low-stock checks; no deployed functions yet.
- Realtime: authorized store-scoped inventory and sales updates; no subscription integration yet.

Neon backend setup does not itself publish the existing FastAPI site; use your application hosting provider (e.g. Render) and set DATABASE_URL as a private environment variable there. Do not put it in the repository.

Local verification: npm run build succeeded; 20 pytest tests passed using SQLite; Uvicorn local HTTP smoke test passed for health, homepage, registration, login, and creating/listing a product. Live Neon integration was not tested.
