# Update your existing GitHub repository — standard Git commands (Windows/VS Code)

Repository: **https://github.com/Chanatip-S/BusinessManagement**

**Goal:** Publish the new Stockwise V3 website on a separate branch named `version-2` so your current `main` branch stays intact for the capstone demonstration. You can change the branch name if you already use `version-2` for another purpose.

## 1. Extract the ZIP

1. Download and extract the supplied `Stockwise_V3_Analytics_Complete_VSCode.zip`.
2. Locate the **inside** folder `SmallBusinessInventory_Website` — it contains `app`, `web`, `tests`, `docs`, `requirements.txt`, etc.
3. Close your running server (Ctrl+C in the terminal) before copying files.

## 2. Prepare the real Git repository

If you already have the `BusinessManagement` repository cloned on your computer, open **that** folder in VS Code and skip the `git clone` command below.

If it is not cloned yet, open a terminal in a parent folder such as `Documents`, and run:

```powershell
git clone https://github.com/Chanatip-S/BusinessManagement.git
cd BusinessManagement
code .
```

Before changing anything, make sure you are at the repository's top level, where `.git` exists:

```powershell
git status
git branch --show-current
git remote -v
```

If `git status` shows uncommitted work, save or commit those changes first, instead of overwriting them.

## 3. Create a safe development branch

If this branch doesn't exist yet:

```powershell
git switch main
git pull origin main
git switch -c version-2
```

If `version-2` **already exists locally**, use instead:

```powershell
git switch version-2
git pull origin version-2
```

If it exists on GitHub but not locally:

```powershell
git fetch origin
git switch --track origin/version-2
```

## 4. Copy the new code into your Git repository

Use **Windows File Explorer** (simplest/safest method):

1. Open the extracted ZIP's **inside** `SmallBusinessInventory_Website` folder.
2. Select the project files and folders **inside** it (e.g. `app`, `web`, `tests`, `docs`, `.vscode`, `requirements.txt`, `README.md`).
3. Copy them **into the Git repository folder** that contains `.git`, replacing older copies as appropriate.
4. **Do not copy or delete the `.git` folder.** Do **not** copy `.venv`, `.env`, database files, `product_images`, or real client data. Keep your current local database safe if it contains data you need.
5. If Kaidon has made frontend edits, **compare `web/app.js` and `web/styles.css` before replacing them**. Integrate his changes instead of overwriting them.
6. Confirm the code files are at the repository root (`BusinessManagement/app/main.py`), not one folder deeper (`BusinessManagement/SmallBusinessInventory_Website/app/main.py`). If your existing repository intentionally uses a different layout, maintain that layout and adapt the run commands.

## 5. Check, commit, push

In the VS Code terminal of the **Git repository folder**, run:

```powershell
git status
git diff --stat
git add -A
git status
git commit -m "Add analytics studio and V2 inventory enhancements"
git push -u origin version-2
```

If `git status` says there is nothing to commit, there are no new changes to upload. If a commit succeeds and the branch already tracks GitHub, future pushes can use `git push`.

**Before `git commit`:** In the `git status` output, make sure you do not see secrets, `.env`, `.venv`, `inventory.db`, `*.sqlite`, customer information, or image uploads. The included `.gitignore` protects untracked files, but it cannot untrack files that were already committed.

## 6. See your code on GitHub

Visit:

- Repository: <https://github.com/Chanatip-S/BusinessManagement>
- Your development branch: <https://github.com/Chanatip-S/BusinessManagement/tree/version-2>

To merge later, open **Pull requests > New pull request**, select `base: main` and `compare: version-2`, review the changes, and merge only when you and Kaidon agree.

## 7. Future updates

When you are on your `version-2` branch:

```powershell
git add -A
git commit -m "Improve Stockwise analytics"
git push
```

**Important:** Publishing code to GitHub is not the same as deploying a public website. If Render is configured to deploy `main`, pushing `version-2` does not automatically update the deployed version. You can test locally and merge when ready.
