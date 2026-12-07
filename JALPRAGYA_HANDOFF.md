# JALPRAGYA: Frontend Handoff

Last updated: 2 December 2026
Scope of this document: what has been built in the frontend repo, how it is organised, how to connect the backend, and what is left.

**Reading note.** Items marked **(verify)** were inferred from the development logs and prompts, not from reading the final files. Whoever picks this up should confirm them in the repo.

---

## 1. Project in brief

JALPRAGYA is a water-quality classification and anomaly-detection platform. It predicts a water-quality class from 16 chemical measurements, flags unusual samples using three anomaly detectors, and lets a scientist review a result before it is shown on the overview page.

- **Frontend:** HTML, CSS, vanilla JavaScript (ES modules), Bootstrap 5, Chart.js. One dynamic single-page site.
- **Backend (separate owner):** FastAPI, ML models, database (MySQL), API keys.
- **Frontend owner:** builds and maintains everything in this repo only. The frontend contains no ML, preprocessing or scientific logic.

## 2. Status at a glance

| Area | Status |
|---|---|
| Layout, top navbar, four tabs | Done |
| Light/dark theme (light default), logo, hero, 3D opening, water cursor | Done (cursor and opening: verify) |
| Access layer (open / session / dev modes) | Done, tested offline |
| Water Bodies & Samples (stations, samples, add sample, map) | Built, needs live API |
| AI Analysis (16-input form, shared results view) | Built, needs live API |
| Review and approve/reject publication | Built, needs live API |
| Trends & Reports (historical analysis, reports) | Built, tested in demo mode only |
| Demo mode (session-only sample data) | Done, off by default |
| API contract document | Done (proposed, not yet agreed with backend) |
| Quick Lab Calculator | Not built |
| Weather context card (OpenWeatherMap) | Not built, blocked on a decision (section 10) |
| Sample comparison basket | Not built |
| Static deployment guide | Not written |
| Real end-to-end testing | Blocked until the backend is running |

Nothing has been tested against a real API. With the backend offline the app shows an honest connection error. It never shows fake results unless demo mode is switched on.

## 3. How it was built (in order)

1. **Audit of the original ML project (ZIP).** The model files and datasets were inspected first. See section 11.
2. **Phase 1: structure.** Folder layout, design tokens, an API client with a configurable base URL, a tab shell.
3. **Revision 1.** Visible wording about "public" removed. Left sidebar replaced by a top navbar. The scientist sections were specified here.
4. **Revision 2: water cursor.** A canvas layer draws a boat-wake trail while the cursor moves and a transparent splash on click.
5. **Revision 3: look and feel.** Light default theme, logo, hero text, 3D opening.
6. **Revision 4, Part 1: access layer.** Three access modes, optional sign-in.
7. **Revision 4, Part 2: sample and analysis flows.** 16 inputs from `parameters.json`, validation, forms, tables, filters, review drawer.
8. **Revision 4, Part 3: API contract** written to `docs/API_CONTRACT.md`.
9. **Demo mode.** Session-only sample data for testing screens without a backend.
10. **Trends & Reports.** Historical analysis and reports sections.
11. **Stopped here.** The weather feature was started as a plan only and then paused.

### Design decisions (short)

- **Top navbar, four tabs:** Overview, Water Bodies & Samples, AI Analysis, Trends & Reports. The four-tab limit comes from the project spec. Everything else is a sub-section inside a tab.
- **Theme:** blue and white. Light is the default, dark is available through a toggle, and the choice is remembered. Colours come from CSS variables.
- **Logo:** a single-colour droplet outline with three connected dots inside (water plus analysis). It is used in the navbar and as the favicon. An alternate version with a graduation cap exists for comparison **(verify)**.
- **Hero:** headline "Every drop tells a story." Footer tagline: "Understanding water. Detecting change."
- **3D opening:** on the first load per session, page sections fly in from depth, one after another. It is skipped for users with reduced-motion settings **(verify)**.
- **Water cursor:** wake trail on mouse movement, splash on click, with an on/off toggle in the navbar. It never blocks clicks and respects reduced-motion settings **(verify)**.
- **Wording:** the word "public" is not shown anywhere in the UI. Internal code and API paths may still contain it.

## 4. File map

Paths are from the development logs. Confirm against the repo **(verify)**.

| File | What it does |
|---|---|
| `index.html` | Page structure: navbar, four tab panels, sample and analysis forms, review drawer, sign-in modal markup, dev-access badge. |
| `css/styles.css` | Theme tokens (light and dark), layout, cards, tables, forms, drawer, responsive rules. |
| `css/waterCursor.css`, `js/effects/waterCursor.js` | Water cursor effect **(verify names and paths)**. |
| `js/config.js` | Settings: API base URL, `ACCESS_MODE`, `DEMO_MODE`. The only file to edit for environment changes. |
| `js/api.js` | API client. Holds the `ROUTES` constant (every endpoint path in one place), `fetch` wrappers, error handling. |
| `js/access.js` | Access layer. Exposes `hasWorkspaceAccess()`, `getCurrentUser()`, `onAccessChange()`. The rest of the app uses only these. |
| `js/auth.js` | Optional sign-in code (login, logout, session check). Loaded only when `ACCESS_MODE` is `"session"`. Safe to delete. |
| `js/app.js` | App shell: tab switching, theme toggle, Overview tab (summary cards and records table), error and retry handling. |
| `js/workspace.js` | The large workspace module: Stations, Samples, Add New Sample, Map, AI Analysis, shared results component, review drawer, publication buttons, CSV import. Trends & Reports code may live here or in a separate file **(verify)**. |
| `js/parameters.json` | The 16 model inputs in model order: key, label, unit. Source: `data_dictionary.csv`. |
| `js/mock.js` | Demo adapter. Active only when `DEMO_MODE` is true. |
| `assets/logo.svg`, `assets/favicon.svg`, `assets/logo-alt-cap.svg` | Logo files **(verify)**. |
| `docs/API_CONTRACT.md` | Proposed endpoints, request and response JSON, status codes, cookie and CORS notes. Send this to the backend developer. |
| `docs/ASYNC_GUIDE.md` | Plain explanation of every async flow (callbacks, promises, async/await) with examples from this code. |
| `docs/SYLLABUS_COVERAGE.md` | Where each course exercise is satisfied in the code. |
| `.gitignore` | Must exclude any local config containing keys. |

## 5. Core concepts

**Access modes (`ACCESS_MODE` in `config.js`)**

| Value | Behaviour |
|---|---|
| `"open"` (default) | Tabs 2-4 unlocked. No lock icons, no sign-in UI. |
| `"session"` | Workspace gated by a backend session cookie. Lock icons, "Scientist sign in" button and modal. |
| `"dev"` | Same as open, plus a "DEV ACCESS" badge. Never deploy this. |

Frontend gating is user experience only. It is not security. The backend must restrict the workspace endpoints itself before real use. If someone bypasses the UI lock, the API must still refuse the request.

**Sign-in is optional.** There is no sign-up page anywhere. If the team does not want it, set `ACCESS_MODE` to `"open"` and delete `auth.js` and the modal markup. The app keeps working. When no user is signed in, the review form shows an optional "Reviewer name" field so review records still carry a name.

**Demo mode (`DEMO_MODE` in `config.js`)**

- Off by default. Must be `false` in anything committed or deployed.
- Shows a persistent "DEMO DATA" banner. Everything is held in memory and a page refresh resets it.
- Answers through the same routes and response shapes as the contract. Demo analysis results are canned examples, not model output.
- Refuses to turn on unless the host is localhost.

**Other conventions**

- All routes live in the `ROUTES` constant in `api.js`. If the backend changes a path, change it there only.
- The 16 inputs and their units come from `parameters.json`. The source treats Nitrate as mg/L but does not confirm whether values are reported as N or as NO3; the UI shows mg/L with a unit-basis tooltip.
- One shared results component renders both "Save and analyze" and "Analyze only".
- Every screen has loading, error and empty states.

## 6. Connecting the backend

1. Backend developer runs the API and confirms which routes exist. Compare them with `docs/API_CONTRACT.md` and update the contract and `ROUTES` where they differ.
2. In `js/config.js`: set the API base URL to the running backend and confirm `DEMO_MODE` is `false`.
3. Backend enables CORS for the frontend's origin. If sign-in is used with cookies, CORS must allow credentials and the cookie settings (SameSite, Secure) must suit the two origins.
4. Load the site. The Overview tab should fetch its summary and records. If it still shows the connection error, check the browser's Network tab for the failing request.
5. Compare each response with the shapes in the contract. Fix mismatches in the contract first, then in the code. Do not guess field names.
6. Decide `ACCESS_MODE` (section 7) and test the workspace tabs.
7. Walk through the full workflow in section 8.

**What should happen after connection**

- Overview cards and the records table fill with real values. The table shows only records the backend returns for the overview.
- Station and sample lists, filters and pagination fill from the API.
- Add New Sample becomes usable once the station list loads.
- Trends & Reports charts draw from the API. Missing years stay as gaps.

## 7. Authentication decision

The spec requires protected scientist routes and no public registration. The team still has to decide how the workspace will be protected: session login (`"session"` mode), network or hosting rules, or another method. Until that is decided, run `"open"` only on a trusted local setup. Accounts, if used, are created by an administrator.

## 8. Workflow to test end to end

Sample entered (form or CSV) -> validation -> `POST /api/samples` (backend validates, runs the models, stores the result) -> scientist opens the sample drawer -> reviews and writes notes -> approves or rejects publication -> approved records appear on the Overview. "Analyze only" on the AI Analysis tab calls `POST /api/analysis/predict` and saves nothing.

## 9. Proposed API routes

These are proposals. The backend developer may change them. Details and JSON shapes are in `docs/API_CONTRACT.md`.

- `GET /api/stations`, `GET /api/stations/{station_id}/history`
- `GET /api/samples` (filters: station, year, source type, predicted class, anomaly status, review status, page, page size), `POST /api/samples`, `GET /api/samples/{sample_id}`, `POST /api/samples/import` (CSV)
- `POST /api/analysis/predict`
- `POST /api/investigations`, `GET /api/investigations/{sample_id}`
- `POST /api/publication/{sample_id}/approve`, `POST /api/publication/{sample_id}/reject`
- `GET /api/trends`, `POST /api/reports`
- Overview data (the code currently reads from an `/api/public/...` path; check `ROUTES`)
- Optional: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`

## 10. What is left

**Syllabus items still to build** (course: KR23 Skill Development Course 1, 23CS308PC)

1. **Quick Lab Calculator:** BOD/COD ratio and percent deviation only. No unverified formulas.
2. **Weather context card (OpenWeatherMap):** blocked on a decision. The sample contract has no weather fields and no route to store them. Options to choose from:
   - Show-only: fetch by city name and display it, saving nothing.
   - Saved with the sample: needs the backend to add an optional weather context field linked to `sample_id`.
   Either way it must be labelled "context only, not used by the model". The API key must not be in public JavaScript, so ask the backend for a weather proxy route. For a local course demo, a git-ignored config file is acceptable. A suggested place is under Water Bodies & Samples. The decision is still open.
3. **Sample comparison basket:** collect samples or stations and compare them.
4. **JSON-driven parameter table:** `parameters.json` exists. Confirm a table in the UI displays it **(verify)**.
5. **Static deployment guide:** GitHub Pages or Netlify, with the correct API base URL and CORS.

**Other items**

- Mobile and accessibility review of every tab.
- Confirm Bootstrap and ES6 usage is documented in `SYLLABUS_COVERAGE.md`.
- Map stays an empty state until the API supplies verified coordinates. Coordinates do not exist in the current dataset.
- Reports: confirm the output includes date range, selected stations, and limitations.
- All live-API behaviour is untested.

**Open questions for the team**

- Which access method protects the workspace?
- Weather: save it or not?
- Are the route names in the contract acceptable to the backend?
- Does the course require a Node.js component? The syllabus title says Node JS but its objectives are frontend-only. Ask the faculty.
- Does the course require a registration and login page? Sign-in here is optional and has no sign-up.

## 11. Notes for the backend developer (from the ZIP audit)

**Existing ML assets (all load and predict under scikit-learn 1.9.1)**

- Classification model: `Model_Comparison/best_classification_model.pkl`. It is a **Gradient Boosting** classifier, not Random Forest, and is byte-identical to `gradient_boosting_model.pkl`. Test results (380 rows): accuracy 93.68%, balanced accuracy 84.43%, macro F1 0.8765.
- Preprocessing: `ML_Preprocessing/rf_imputer.pkl`, `label_encoder.pkl`, `if_imputer.pkl`, `if_scaler.pkl`.
- Anomaly detectors: `Anomaly_Detection/isolation_forest_model.pkl`, `local_outlier_factor_model.pkl` (trained with novelty enabled, so it can score new samples), `one_class_svm_model.pkl`. Consensus rule: 2 of 3 detectors flag the sample.
- Features (exact order): pH, DO, BOD, Cond, Nitrate, COD, TotalColi, FecalColi, Turbidity, TotAlk, Chloride, Sulphate, Hardness, TDS, TSS, Fluoride.
- Existing `main.py` has `/`, `/health` and `/predict`, and it implements the detector votes and the drinking-water screening.

**Problems to fix**

- No database, authentication, CORS or tests. `/health` hardcodes "loaded". HTTP 500 responses expose raw exception text. Models and the reference CSV load at import time instead of in a startup hook.
- **Nitrate unit mismatch:** the data dictionary says nitrate is "mg/L as N (assumption)", but the screening limit used is 45 mg/L, which applies to nitrate as NO3. Verify the units and the limit before showing screening results.
- Screening limits must be checked against the IS 10500 text. Chemical screening alone cannot certify water as safe.
- Class imbalance: "Unfit" has 7 records in the whole dataset and 1 in the test set. "Excellent" recall is about 43%. Do not present those classes as reliable. Only 33 of 298 stations have a single record.
- `nwmp_model_ready.csv` has columns that must never be model inputs: `wqi`, `wqi_class`, `cpcb_class`, `potable`, `potability_class` and others. The importer must whitelist columns.
- `source_type` is inferred from station names. There are no coordinates in the data.
- Database decision: **MySQL** (changed from the original MongoDB spec). Suggested stack is SQLAlchemy and Alembic, with the 16 measurements as numeric columns so range filters are simple.
- The Python requirements are missing pydantic, a MySQL driver and an ORM. `scikit-learn` is pinned to 1.9.0 while 1.9.1 was used for testing.
- `DiscordSetup.exe` (about 160 MB) was in the original ZIP and appears to be committed in its `.git` history. Start a clean repo or remove it from history before pushing.

**Server-side rules the frontend relies on**

- The overview must return only records that a scientist approved. This must be enforced by the backend, not hidden in JavaScript.
- Workspace routes must be protected.
- Error responses must not leak internals.

## 12. Scientific wording rules the UI follows

- An anomaly is not proof of pollution. Detector agreement is not scientific confirmation.
- Feature importance and correlation do not prove causation.
- Drinking-water screening is not a safety certification.
- The data is annual station averages. No daily, monthly or seasonal claims, and no forecasting. Missing years remain gaps and are never interpolated.
- Historical model scores are not guaranteed live performance.

## 13. Suggested next tasks, in order

1. Backend developer reviews `docs/API_CONTRACT.md` and replies with changes.
2. Backend runs a first version (`/health`, overview, stations, samples, predict).
3. Connect (section 6) and fix response-shape mismatches.
4. Decide the weather and access questions (sections 7 and 10).
5. Build the calculator, comparison basket and any missing parameter table.
6. Mobile and accessibility pass.
7. End-to-end test of the workflow in section 8.
8. Write the deployment guide, then deploy.

## 14. Before committing or pushing

- `DEMO_MODE` is `false` and `ACCESS_MODE` is not `"dev"`.
- No API key or password appears anywhere in the repo. Check `.gitignore`.
- Commit in small steps, for example one commit per completed feature.
