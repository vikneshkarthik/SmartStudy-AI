# SmartStudy AI

**Learn Smarter. Understand Deeper. Score Higher.**

A local-first AI study platform: upload your college PDFs and slides, get an exam-focused topic map,
interactive lessons grounded in your own material, working simulations, mind maps, notes, a realistic
study plan, mock examinations with concept-level feedback, and export-ready revision designs.

It runs two ways:

| Mode | What it is | Who it is for |
| --- | --- | --- |
| **Windows desktop app** | A single `SmartStudyAI-Setup.exe` that bundles the UI, the Python backend and SQLite | Students — nothing to install or configure |
| **Developer checkout** | Vite dev server + FastAPI with hot reload | Working on the code |

Both share the same code, database schema, API and UI. The desktop build does **not** rebuild or fork any
feature — it packages the existing app.

---

## 1. Install the desktop app (end users)

1. Double-click **`SmartStudyAI-Setup.exe`**.
2. Windows SmartScreen may warn because the installer is not code-signed: choose **More info → Run anyway**.
3. The installer is per-user (no administrator password) and lets you pick a folder.
4. It creates a **Desktop shortcut**, a **Start Menu shortcut**, an uninstaller in *Settings → Apps*, and
   file metadata (Product name, version 1.0.0).
5. On first launch, paste your Gemini API key into the setup screen and press **Save & test**.

After that, every launch opens straight into the workspace. No Python, Node.js, browser or internet
connection to a server is needed — the app talks only to Google's Gemini API.

**Where the installer is generated**

```
release\SmartStudyAI-Setup.exe        <- the installer (deliverable)
release\win-unpacked\                 <- the portable, unpacked application
release\SmartStudyAI-Setup.exe.blockmap
```

**Uninstall** — *Settings → Apps → SmartStudy AI → Uninstall*, or run
`Uninstall SmartStudy AI.exe` in the install folder. Your study data is **kept** on purpose, so a
reinstall keeps your notes. Delete `%APPDATA%\SmartStudy AI` to remove everything.

---

## 2. Where your data lives

The packaged app never writes inside its installation folder (that folder is read-only for normal use).

| What | Location |
| --- | --- |
| Database (`smartstudy.db`), uploads | `%APPDATA%\SmartStudy AI\data\` |
| Uploaded documents | `%APPDATA%\SmartStudy AI\data\uploads\` |
| Logs (`main.log`, `backend.log`) | `%APPDATA%\SmartStudy AI\logs\` |
| Encrypted Gemini key | `%APPDATA%\SmartStudy AI\credentials.bin` |
| Port preference | `%APPDATA%\SmartStudy AI\settings.json` |

These are reachable from the app menu: **File → Open Data Folder** and **File → Open Logs Folder**.

### API key handling

- The first-run screen stores the key with **Electron `safeStorage`**, which on Windows is DPAPI,
  encrypted to your Windows user account.
- The key is handed to the local Python process **through its environment only**; it is never written
  into the UI bundle, never logged, never included in the installer, and never returned by any API route.
- To change or clear it: **File → API Key Settings…** (also `Ctrl+Shift+K`), or delete
  `credentials.bin` while the app is closed.
- If Windows secure storage is unavailable (for example a broken/roaming profile), the setup screen
  explains the limitation and keeps the key **in memory for that session only** instead of storing it.

### Ports

The backend always listens on `127.0.0.1` only, on a free port chosen at startup, so two apps can never
fight over 8000. To pin a port, create `settings.json` in `%APPDATA%\SmartStudy AI`:

```json
{ "port": 47823 }
```

If that port is busy, the app logs it and falls back to an automatically chosen free port. The
`SMARTSTUDY_PORT` environment variable overrides the file.

---

## 3. Build the installer from source (Windows)

### 3.1 What you need once

1. **Node.js 20 or newer** — <https://nodejs.org> (LTS installer).
2. **Python 3.11 – 3.13** — <https://www.python.org/downloads/windows/>. During setup, tick
   *Add python.exe to PATH*.
3. A terminal. In this project, commands are shown for **Git Bash** (installed with Git for Windows).
   PowerShell works too if you translate the paths.

Check them:

```bash
node -v
npm -v
python --version
```

### 3.2 First-time project setup

From the project folder (`study ai app`):

```bash
# 1. Python virtual environment + backend dependencies
python -m venv backend/.venv
backend/.venv/Scripts/python -m pip install --upgrade pip
backend/.venv/Scripts/python -m pip install -r backend/requirements.txt
backend/.venv/Scripts/python -m pip install pyinstaller

# 2. Frontend dependencies
npm --prefix frontend install

# 3. Desktop shell dependencies (Electron + electron-builder)
npm install
```

Create `backend/.env` for **development only** (the packaged app never reads it and it is never shipped):

```bash
cp .env.example backend/.env
# then edit backend/.env and set GEMINI_API_KEY=...
```

> `backend/.env`, the database, uploads, `node_modules`, `release/` and the PyInstaller output are all
> git-ignored. No key is committed, bundled or logged.

### 3.3 Build everything

```bash
npm run dist
```

That single command runs, in order:

1. `npm run build:frontend` → `vite build` into `frontend/dist`.
2. `npm run build:backend` → PyInstaller bundles `backend/run_backend.py` into
   `backend/dist/smartstudy-backend/` (about 60 MB).
3. `electron-builder --win --dir` → `release/win-unpacked/`.
4. `node scripts/patch-exe.mjs` → applies the icon and version metadata with `rcedit`.
5. `node scripts/verify-package.mjs` → asserts the packaged app contains `desktop/main.cjs`, the
   preload, the setup/splash pages, the icon, the bundled backend and the bundled UI, and that the
   packaged `package.json` still declares `main: desktop/main.cjs`. **The build stops here if anything
   is missing**, so a broken installer cannot be produced.
6. `electron-builder --prepackaged release/win-unpacked --win nsis` → `release/SmartStudyAI-Setup.exe`.

Run the package check alone at any time with `npm run verify:package`.

Individual steps, if you need them:

```bash
npm run build:frontend   # UI only
npm run build:backend    # backend .exe only
npm run pack             # unpacked portable app in release/win-unpacked
npm run dist             # the NSIS installer
npm run dev              # dev servers only (Vite + uvicorn, no Electron)
```

**Versioning** — change `"version"` in the root `package.json` (and optionally `productName` in the NSIS
block) and rebuild. The version flows into the exe metadata, the uninstall entry and
`SmartStudyAI-Setup.exe`. To ship a versioned file name as well, set
`"artifactName": "SmartStudyAI-Setup-${version}.${ext}"` in `build.nsis`.

### 3.4 How the desktop packaging works

```
SmartStudy AI.exe (Electron main, desktop/main.cjs)
  ├─ picks a free loopback port
  ├─ spawns resources/backend/smartstudy-backend.exe
  │     --port --data-dir %APPDATA%\SmartStudy AI\data --static-dir resources/ui
  │     (GEMINI_API_KEY passed only via the child process environment)
  ├─ polls /api/health until ready (60–120 s ceiling, retries on port conflict)
  ├─ loads http://127.0.0.1:<port>/  — the production UI, served by FastAPI
  └─ on exit: POST /api/desktop/shutdown (token) → graceful stop → app quit
```

The Python side (`backend/run_backend.py`) adds the token-protected shutdown route and a parent-process
watchdog, so the backend can never outlive the window even if Electron is killed from Task Manager.

### 3.5 Troubleshooting the build

- **`ELECTRON_RUN_AS_NODE` / electron won't start** — unset it in your shell.
- **`Cannot create symbolic link … winCodeSign`** — happens on Windows accounts without Developer Mode.
  This project avoids it: `signAndEditExecutable` is disabled and `scripts/patch-exe.mjs` applies the icon
  and version metadata itself.
- **`PyInstaller not found`** — run
  `backend/.venv/Scripts/python -m pip install pyinstaller`.
- **`Unable to find Electron app at … Cannot find module …`** — this is Electron being started with a
  script/file path instead of the application folder, i.e. someone ran
  `electron.exe some\script.cjs`. It is not an installer problem: the app is always launched through
  `SmartStudy AI.exe`, whose entry point is the permanent `desktop/main.cjs` declared in `package.json`.
  Launch the installed shortcut, or run `npm start` from the project root — never pass a script path to
  `electron.exe`.
- **Blank window on launch** — check `%APPDATA%\SmartStudy AI\logs\main.log` and `backend.log`; the main
  log records the chosen port, health timing and the UI page title once it loads.
- **Antivirus blocks the installer** — the app is unsigned; add an exclusion while testing, or sign the
  build with a code-signing certificate (`CSC_LINK` / `CSC_KEY_PASSWORD`) before distribution.

---

## 4. Test the installer on a clean Windows account or PC

1. Create a **new local Windows user** (Settings → Accounts → Other users), or use a spare PC / VM.
   A new user is what exposes per-user path bugs; a fresh PC additionally proves nothing else is required.
2. Copy **only** `SmartStudyAI-Setup.exe` to that account. Do not copy the project folder.
3. Install, launch, and confirm:
   - the setup screen appears and the key saves (`Save & test` → *Connected…*);
   - the dashboard loads with an empty state;
   - upload a PDF/PPTX in **Material Analyzer** and run the analysis;
   - open **AI Teacher**, generate a lesson, open the **Interactive Lab**;
   - create a note, close and reopen the app, confirm the note is still there;
   - start a **Smart Exam**, submit it, see the result;
   - close the app and confirm in Task Manager that **no `smartstudy-backend.exe` remains**.
4. Confirm no Python or Node.js is installed on that account — the app must still work.
5. Uninstall from *Settings → Apps*; shortcuts disappear and `%APPDATA%\SmartStudy AI` remains (by design).

Automated checks used while building this package (Windows, Git Bash):

```bash
npm run dist                     # reproducible build
# installer + first run + features + uninstall are exercised by the scripts described in the report
```

---

## 5. Publish a GitHub Release (optional, never automatic)

Nothing in this project uploads anything. When **you** decide to publish:

1. Commit and push the source (**never** `backend/.env`, `credentials.bin`, `release/`):
   ```bash
   git add .
   git status                # confirm no secrets, no release/ folder
   git commit -m "Desktop build"
   git push
   ```
2. Tag the version:
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```
3. On GitHub: **Releases → Draft a new release**, pick tag `v1.0.0`, title `SmartStudy AI 1.0.0`.
4. Attach `release/SmartStudyAI-Setup.exe` (optionally the `.blockmap`) by dragging it into the assets box.
5. Write notes — for example:
   - Windows 10/11 x64, per-user install, no admin rights required
   - First launch asks for a Gemini API key (not included)
   - Data stored in `%APPDATA%\SmartStudy AI`
   - Unsigned build: SmartScreen → More info → Run anyway
6. **Publish release.**

CLI equivalent (after `gh auth login`):

```bash
gh release create v1.0.0 "release/SmartStudyAI-Setup.exe" \
  --title "SmartStudy AI 1.0.0" \
  --notes "Windows desktop build. Requires your own Gemini API key."
```

---

## 6. Development

Backend:

```bash
cd backend
./.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
```

Frontend (second terminal):

```bash
cd frontend
npm run dev
```

Open <http://127.0.0.1:5173> — Vite proxies `/api` to `127.0.0.1:8000`. Or run both with `npm run dev`
from the project root.

Production-style single server (no Electron):

```bash
npm run build:frontend
cd backend && ./.venv/Scripts/python -m uvicorn app.main:app --port 8000
```

API documentation: <http://127.0.0.1:8000/docs>

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Tailwind CSS v4, Vite, lucide icons |
| Backend | Python FastAPI, SQLAlchemy, SQLite (swap `DATABASE_URL` for PostgreSQL/MySQL) |
| AI | Google Gemini (`gemini-3.5-flash`, with model fallbacks) — every call proxied server-side |
| Documents | `pypdf` (PDF), `python-pptx` (PPTX), `olefile` (legacy PPT best-effort) |
| Export | Hand-built SVG renderers → PNG (canvas), PDF (jsPDF), SVG files |
| Desktop | Electron 33, PyInstaller, electron-builder (NSIS), safeStorage (DPAPI) |

## Configuration reference (`backend/.env`, development only)

```
GEMINI_API_KEY=...            # server-only, never sent to the browser
GEMINI_MODEL=gemini-3.5-flash
GEMINI_FALLBACK_MODELS=gemini-3.6-flash,gemini-3.1-flash-lite,gemini-3.5-flash-lite
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
MAX_UPLOAD_MB=40
CANVA_CLIENT_ID=              # optional
CANVA_CLIENT_SECRET=          # optional
```

`.env.example` contains the same keys with placeholders only. Packaged builds ignore this file — the key
arrives from the desktop shell.

## What each area does

- **Dashboard** — materials, subjects, topics, high-priority and completed counts, upcoming exams,
  today's schedule, continue-learning list, weekly study chart, subject progress, recent exams.
- **My Subjects** — modules → topics hierarchy, AI importance with reasons, manual priority edits,
  previous-year question references, source references, per-topic study time.
- **Material Analyzer** — drag-and-drop PDF/PPT/PPTX upload, text extraction, AI curriculum analysis,
  optional grounded web research, previous-year paper matching (quoted verbatim only).
- **AI Teacher** — 9-part lesson (intro → beginner → steps → mechanism → real-world examples → visual →
  checks → exam answers), plus 2/5/10/16-mark answer generator and follow-up Q&A.
- **Interactive Lab** — twelve working simulations: binary adder, multiplexer, logic gates, CPU scheduling,
  SQL joins, sorting, packet routing, least-squares regression, gradient descent, OOP dispatch, Big-O
  growth and a guided concept walkthrough.
- **Mind Maps** — AI trees with collapse/expand, zoom/pan, high-priority highlighting, PNG/PDF/SVG export.
- **My Notes** — autosaving markdown-lite editor, subject/topic links, checklists, highlights, search,
  PDF export, "save lesson as note".
- **Study Planner** — deterministic scheduler (priority → difficulty) that respects exam date and daily
  hours, creates learn/lab/practice/revision blocks, and updates progress on completion.
- **Smart Exam** — paper generation, timed or practice mode, question palette, review flags, autosave,
  deterministic MCQ scoring, AI concept-based descriptive grading, model answers, weak/strong topics.
- **Canva Workspace** — posters, infographics, flashcards, slides, summaries and revision sheets rendered
  as real SVG and exported to PNG/PDF/SVG; "Copy text" and a Canva upload workflow.
- **Progress Analytics** — subject progress, mastery, mock-exam trend, weak areas, study time by activity.
- **Settings** — theme, display name, daily goal, live Gemini test, JSON data export, full data deletion.

## Security notes

- In the desktop app the key is DPAPI-encrypted and passed to the backend via its environment; in
  development it lives only in `backend/.env`. Either way it never reaches client-side JavaScript.
- CORS is restricted; the desktop backend binds to `127.0.0.1` and the renderer has `contextIsolation`,
  `sandbox`, no `nodeIntegration`, and navigation blocked to anything but the local app.
- Uploads are extension-checked, size-capped and signature-checked for PDFs; filenames become UUIDs.
- Exam answers are stripped from the paper payload until submission.
- All study data can be exported as JSON or deleted from Settings.

## Honest limitations

- Scanned/image-only PDFs yield little text; the app says so instead of inventing topics.
- Legacy `.ppt` extraction is best effort — save as `.pptx` for reliable analysis.
- Grounded web research depends on Gemini's Search grounding quota; when unavailable the UI reports it
  and no citations are fabricated.
- Descriptive answers are graded against concept coverage — an AI estimate, explicitly not official
  university marking.
- Canva direct editing/publishing requires Canva Connect API credentials; without them the export
  workflow is the supported path.
- The desktop app is single-user, unsigned, and has no cloud sync or auto-update. Notes, exams and plans
  live in SQLite on this machine.
