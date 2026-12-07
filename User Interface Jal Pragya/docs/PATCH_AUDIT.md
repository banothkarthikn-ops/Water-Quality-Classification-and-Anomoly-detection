# Frontend Patch Audit

Audit date: 2026-12-04
Scope: static inspection of the existing frontend and `main.py`; no API server or database calls were made for this audit.

## A. User-visible wording, spelling, and labels

- `index.html` AI Analysis banner says each submitted sample and result “is saved to MySQL.” That wording is unconditional. The API response includes `mysql_saved`; the interface should say results are saved when the database is connected and use the returned flag for each result.
- The Overview “Latest recorded year” KPI is rendered with the shared number formatter and count-up animation in `js/app.js`; years should display plainly (for example, `2025`). Other count KPIs can retain their formatting and animation.
- `js/workspace.js` builds station/sample/history/detail column headings from raw API keys. Keys such as `station_id`, `station_name`, and `source_type` appear as machine labels instead of “Station ID”, “Station name”, and “Source type”.
- Parameter metadata in `js/parameters.json` already uses “Faecal Coliform” and “Sulphate”. The Nitrate field is shown as `mg/L` with a tooltip explaining that the source does not state the basis as N or NO3. Preserve these spellings and the code key `FecalColi`.
- No obvious spelling errors were found by a targeted scan of current HTML, JavaScript, and docs. A full editorial proofread of all prose remains a manual review item.
- The Overview table has no “How to read these labels” note. Current `data_dictionary.csv` should be consulted for any class descriptions; do not infer definitions from model labels.

## B. Controls and keyboard access

- The logo is already a keyboard-focusable `<a href="#overview">` with `aria-label="JALPRAGYA home"`.
- Search, filters, pagination, retry buttons, station History, sample Details, sample analysis, and Trends/Reports forms have event handlers in the frontend.
- CSV selection remains available, but the Upload CSV button is disabled and the UI states that CSV import is not connected. This is consistent with the backend route inventory.
- Review and publication actions must remain unavailable: `POST /investigations`, `GET /investigations/{sample_id}`, and the publication approve/reject routes are not present in `main.py`.
- Global `:focus-visible` styling covers buttons, links, inputs, and selects, but not `textarea`. The review Notes and Recommended follow-up textareas therefore lack the explicit global focus treatment.
- The Trends & Reports inner tab list has no arrow-key handler. The main tab list also has no arrow-key handler; Water Bodies & Samples has one.
- API errors with HTTP 404/405 are currently reduced to a generic error unless the response provides a `message`; the requested unavailable-feature wording is not implemented. The API client also trusts a response `message`, which could expose server-provided detail.

## C. Navigation

- Main tab switching is click-only in `js/app.js`. It does not update/read the URL hash, handle browser back/forward, move focus to the new panel heading, or explicitly scroll to the panel top.
- The logo link changes the hash to `#overview`, but no hash listener activates the matching main tab.
- Water Bodies & Samples inner tabs have click and arrow-key behavior. Their selected tab remains in the DOM while other main tabs are selected, so the selection is retained in memory.
- Historical Analysis/Reports switch through the Trends sub-tab control; their choice also remains in the DOM, but arrow-key handling is absent.
- Bootstrap's collapsible mobile navigation is present. The main-tab handler does not explicitly close it after a tab choice; verify the mobile state and fix if the collapse remains open.

## D. Frontend route calls compared with `main.py`

Implemented by the inspected FastAPI app:

- `GET /api/dataset/overview`
- `GET /api/dataset/samples`
- `GET /api/dataset/samples/{sample_id}`
- `GET /api/stations`
- `GET /api/stations/{station_id}/history`
- `GET /api/trends`
- `POST /api/reports`
- `POST /predict`
- `GET /health` (not currently part of the frontend `ROUTES` list)

Listed in `js/api.js` but not implemented in `main.py`:

- `POST /samples/import`
- `POST /investigations`
- `GET /investigations/{sample_id}`
- `POST /publication/{sample_id}/approve`
- `POST /publication/{sample_id}/reject`
- `POST /auth/login`, `POST /auth/logout`, and `GET /auth/me`
- `/samples` is also listed but the active sample-list/detail client uses `/api/dataset/samples...` instead.

The active client maps the implemented dataset sample response’s camelCase fields into its UI record fields. `GET /api/stations` returns `station_id`, `station_name`, `source_type`, `first_year`, and `last_year`; it does not return coordinates. `getVerifiedCoordinates()` exists in `js/workspace.js`, but there are currently no verified coordinates in this endpoint response, and the Map view renders a station list rather than a Leaflet map.

`ACCESS_MODE` is currently `"open"`, so authentication routes are not used in this configuration. No authentication routes or server-side authorization checks were found in the inspected `main.py`; do not present frontend access gating as backend security.

## Audit limitations

This is a source-code comparison only. No real API, database, mobile device, screen-reader, or browser back/forward behavior was exercised. API behavior must not be described as live-verified based on this audit.
