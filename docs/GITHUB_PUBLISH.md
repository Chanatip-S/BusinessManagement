# Publish Stockwise source code to GitHub

Open the **SmallBusinessInventory_Website** folder in VS Code and use Terminal > New Terminal.

### First time (Git + GitHub CLI installed)

```powershell
gh auth login
git init -b main
git add .
git status
git commit -m "Add Stockwise website and inventory backend"
gh repo create small-business-inventory --public --source=. --remote=origin --push
```

If the folder already contains a Git repository linked to your account, do **not** run `git init` or `gh repo create` again. Instead update it with:

```powershell
git add .
git status
git commit -m "Add login website, inventory UI, checkout and access control"
git push
```

Check that `inventory.db`, `.env`, passwords, customer records, tokens, and `.venv` are not committed. The included `.gitignore` excludes database files and secrets. The sample seed script contains only publicly documented **local demo** accounts; never run it on an internet-facing service.

For actual website hosting, connect the repository to a Python web service (such as Render), use the build command `pip install -r requirements.txt`, and use the start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. The hosted website appears at the service's base URL (`/`).
