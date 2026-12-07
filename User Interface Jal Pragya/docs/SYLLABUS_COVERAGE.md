# KR23 23CS308PC syllabus coverage

This is a working coverage register for frontend features requested for JALPRAGYA. The official syllabus text was not present in the inspected workspace, so this document does not invent module numbers, unit names, or grading claims. Confirm exact mapping against the official 23CS308PC syllabus before submission.

| Requested syllabus-facing feature / learning area | Planned evidence in this project | Status |
|---|---|---|
| Semantic HTML and accessible forms | `index.html`, labeled filters, table headers, keyboard focus states including textareas | Frontend implementation |
| CSS layout and responsive design | `css/styles.css`, CSS Grid/Flexbox, responsive breakpoints | Phase 1 shell |
| Bootstrap 5 components | Bootstrap stylesheet and responsive utility/component integration | Phase 1 shell |
| JavaScript ES modules and ES6 syntax | `js/app.js`, `js/api.js`, `js/access.js`, `js/auth.js` (loaded only in session mode), `js/config.js`, and the lazily loaded `js/mock.js` demo adapter | Phase 1 shell, optional access layer, and opt-in demo mode |
| Callbacks, Promises, and `async`/`await` | DOM event callbacks and asynchronous API loaders; `docs/ASYNC_GUIDE.md` | Phase 1 shell |
| JSON-driven 16-feature parameter table with source units | `js/parameters.json` defines the ordered keys, labels, units, and Nitrate unit-basis tooltip; `js/workspace.js` builds both active forms from this file | UI Revision 4 · Part 2 · Implemented |
| Quick Lab Calculator (BOD/COD ratio and percent deviation only) | Planned scientist-side calculator; no health or compliance verdict | Not started |
| OpenWeatherMap city card, context only | Planned separate context-only card; key must live in a git-ignored local config | Not started |
| Sample comparison basket | Planned scientist-side comparison selection | Not started |
| Historical Analysis and Reports | `js/trends.js` uses the proposed API routes for annual station/parameter trends, yearly classification and anomaly distributions, and API-generated reports; missing years remain gaps | Implemented; live responses require the API |
| Chart.js visualizations | `index.html` loads Chart.js; `js/trends.js` charts API-provided annual parameter and distribution data, respects reduced motion, and shows returned limitations | Implemented; charts require API data |
| Static deployment | Planned static-hosting steps after API base URL/CORS configuration is confirmed | Not started |
| Pointer-driven canvas interaction and animation | `js/effects/waterCursor.js` uses `pointermove`, `pointerdown`, `resize`, and `visibilitychange` events, an ES module/class, arrow callbacks, distance-throttled glide rings, fixed reusable pools (120 glide rings, 90 splash rings, 60 droplets), translucent splash drawing, and `requestAnimationFrame`; `js/app.js` adds a persistent accessible toggle and disables initialization for reduced-motion preference | UI Revision 2 · Steps 1–3 |
| Responsive main navigation and accessible tabs | `index.html` uses a semantic header/nav, Bootstrap 5 collapse data attributes, tab/tabpanel roles, URL hashes, browser history handling, arrow-key navigation, panel-heading focus, and mobile-menu close behavior | Frontend patch · Step 2; browser behavior still needs manual checking |
| Optional access modes and session flow | `js/config.js` selects `open` (default), `session`, or `dev`; `js/access.js` exposes `hasWorkspaceAccess()`, `getCurrentUser()`, and `onAccessChange()`; session mode dynamically loads `js/auth.js` and uses credentialed API requests. The `DEV ACCESS` badge is shown only in dev mode. | UI Revision 4 · Part 1 |
| Persistent theme preference | `data-theme` and `theme-color` metadata in `index.html`; `js/app.js` uses `localStorage`, `dataset`, conditional expressions, and a click event to apply and save the selected theme, including the browser toolbar color | UI Revision 3 · Step 1 |
| SVG branding and motion accessibility | `index.html` references a reusable external SVG symbol for the navbar and an SVG favicon; `css/styles.css` uses `currentColor` through the theme token and a CSS pseudo-element animation disabled by `prefers-reduced-motion` | UI Revision 3 · Step 2 |
| Semantic hero content and responsive copy | `index.html` uses a single `h1`, an explicit `br`, and a `span` for the accent phrase; `css/styles.css` applies theme tokens and responsive sizing | UI Revision 3 · Step 3 |
| Session-aware 3D opening | `index.html` uses `sessionStorage`, `visibilityState`, and `matchMedia` before styles load; `js/app.js` uses `requestAnimationFrame`, a short 180 ms start delay, and click/keydown/transition events; `css/styles.css` uses perspective, `translateZ`, transforms, opacity, and staggered transitions | UI Revision 3 · Step 4 |
| Sample-flow navigation and controls | `js/workspace.js` provides station/sample lists, annual history, sample details, and a Leaflet map. Map markers use verified API coordinates or unique exact station-name matches from the official Government of Telangana GIS layer stored in `js/station-coordinate-data.js`; unmatched stations remain unplaced. Review, publication, CSV import, and review-group filtering are disabled with reasons because their backend routes or filters are absent. Demo map coordinates are fictitious and confined to `js/mock.js`. | Frontend patch · Steps 3 and 5; 35 of 298 live station names matched the GIS layer |
| Client-side parameter validation and CSV import | `js/workspace.js` blocks missing/non-numeric/negative values and pH outside 0–14; unusual values remain API-defined. CSV selection and upload are disabled because no live import route exists. | Existing validation; CSV import unavailable on the current backend |
| Shared analysis-result presentation | `renderAnalysisResults()` displays the API fields, SHAP explanation, and a field-derived Result summary in AI Analysis; sample details show only the historical fields they actually return. | Frontend patch · Step 4; real API rendering was not tested in this session |
| Reviewer identity without sign-in | `js/workspace.js` uses `getCurrentUser()` and `onAccessChange()` to show the optional reviewer-name field when there is no current user | UI Revision 4 · Part 2 · Implemented |
| API client and workspace contract | `js/api.js` centralizes routes and hides server error details; unavailable 404/405 actions use a safe message. `docs/BACKEND_FINDINGS.md` lists frontend/backend gaps. | Frontend patch · Steps 3 and 6; live API remains unverified |
| Session-only demo adapter | `js/config.js` defaults `DEMO_MODE` to false and rejects enabling it off localhost; `js/api.js` loads `js/mock.js` only when enabled. Existing demo fixtures remain in memory and are labeled; only three demo stations have fictitious map coordinates. | Demo mode · UI only; never real observations or model output |

## Phase 1 scope

Phase 1 establishes the single-page shell, theme tokens, public API client, development-only workspace gate, public-safe overview table, and documentation foundations. It does not claim that backend endpoints, source units, or scientist workflows are implemented.

## UI Revision 2 progress

Steps 1–3 add the pointer-distance-spaced glide wake and pointerdown splash on a fixed, pointer-transparent canvas. The effects use existing theme tokens, device-pixel-ratio drawing, expanding rings, and gravity-driven translucent droplets; fixed reusable pools cap all particle types, and the animation loop stops when effects expire. A navbar button persists the on/off choice, updates `aria-pressed`, removes the canvas when off, and prevents initialization under `prefers-reduced-motion`.

## UI Revision 3 progress

- **Step 0:** Replaces the sidebar with a Bootstrap-collapsible top navigation, keeps exactly four main tabs, relocates the annual-data note below Overview KPIs and the tagline into the footer, and styles the API error surface for both themes. The existing ES module continues to use DOM selectors and event listeners for tab access; this step adds no new JavaScript language syntax.
- **Step 1:** Makes light the first-visit theme while retaining valid saved `light` or `dark` preferences. Theme selection updates the root `data-theme` attribute, theme button, browser toolbar color, and `localStorage`; light-theme muted text and aqua accents are darkened for readable contrast.
- **Step 2:** Adds reusable single-color SVG logos (nodes and graduation-cap variants), applies the existing aqua token to the navbar logo, links the favicon, and adds a reduced-motion-aware hover ripple. The DOM uses an external SVG `<use>` reference; CSS uses pseudo-elements, keyframes, and the `prefers-reduced-motion` media query.
- **Step 3:** Replaces the hero headline, keeps the requested scientist-reviewed subtext and footer tagline, and sets the page title. The semantic heading uses static HTML (`h1`, `br`, and `span`); this copy update adds no JavaScript or ES6 features.
- **Step 4:** Adds a first-visible-load-per-session opening for the hero, KPI cards, and records section, with a short 180 ms pause before motion begins. CSS handles all transform/opacity motion; user click or key press skips it, while reduced motion and initially hidden tabs bypass it. JavaScript demonstrates an immediately invoked arrow function, `const`, `dataset`, `sessionStorage`, event listeners, and `requestAnimationFrame`.

## UI Revision 4 · Part 2 implementation

The frontend uses the existing station, dataset, history, and prediction routes. CSV import, investigation storage, publication actions, and review-group filtering are disabled because this backend does not provide the needed route or query filter. The Map uses Leaflet and displays only records accepted by `getVerifiedCoordinates()`; the current station route does not include coordinates. No live API response or MySQL operation was tested for this frontend patch.

## Historical Analysis and Reports phase

`js/trends.js` loads annual comparison and distribution results from the proposed `/api/trends` route and submits report scopes to `/api/reports`. Chart and table content comes from API responses; missing observation years are not interpolated, and report limitations and date range are shown. Demo mode has matching in-memory responses for local screen testing. The routes and response shapes are documented in `docs/API_CONTRACT.md`; live backend behavior remains unverified.

## How to use demo mode

For local UI testing only, set `DEMO_MODE = true` in `js/config.js` and serve the app from `localhost` or `127.0.0.1`. The persistent banner identifies all demo values and canned results; sample, review, and publication changes exist only in memory and reset to the original fixtures on page refresh. Restore `DEMO_MODE = false` before deployment.
