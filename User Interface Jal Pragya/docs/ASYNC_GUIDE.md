# Async flows in JALPRAGYA

## Callbacks, Promises, and `async`/`await`

A callback is a function given to another function to run later. DOM listeners use callbacks when a user submits a form or changes a filter:

```js
elements.sampleFiltersForm.addEventListener("submit", (event) => {
  event.preventDefault();
  state.samplePage = 1;
  loadSamples();
});
```

The browser calls the handler after the submit event. `loadSamples()` starts work without blocking the interface.

A Promise represents a result that is available later. `fetch()` returns a Promise. `async` functions also return Promises; `await` pauses that function until the Promise settles, without blocking the browser's event loop. This app uses `try`/`catch`/`finally` so success, failure, and cleanup are explicit.

## Shared API client

`js/api.js` is the only HTTP client. `ROUTES` stores the proposed route suffixes in one place. `request()` combines a route with `config.apiBaseUrl` and awaits `fetch()`. It keeps 401/403 errors as a safe permission message, shows “This feature isn't available on the server yet.” for 404/405, and uses a generic safe message for other unsuccessful responses. It does not display server-provided error details. Network failures and unexpected successful responses have separate safe messages. JSON bodies use the JSON content type; CSV `FormData` is sent without setting that header so the browser can add the multipart boundary.

Example call flow:

```js
const response = await api.getSamples(filters);
const records = response.data;
renderTable(records);
```

The actual screen loaders show loading state before awaiting the client, render returned data, and show explicit error or empty states. They do not substitute local fixture records when the API is offline.

## Public Overview flow

At startup, `loadOverview()` in `js/app.js` requests approved-record aggregates through `api.getPublicOverview()`. On success, the page renders the returned KPIs and reporting period; on failure, it shows the API error and a retry action. The public sample table uses its own `loadSamples()` flow in `js/app.js`, while the scientist workspace has a separate loader in `js/workspace.js`.

## Parameter definitions and validation

`loadParameters()` fetches `js/parameters.json`, checks that it contains sixteen uniquely keyed labeled parameters with units, and returns the definitions. `renderParameterInputs()` creates the Add New Sample and Analyze-only inputs from that data. Input callbacks call `updateFormControls()` to disable or enable the submit buttons. The submit callbacks run custom validation for required values, numeric and non-negative values, and the pH 0–14 rule before sending requests. Scientific unusual-value thresholds are not implemented in JavaScript; the backend response supplies data-quality warnings.

## Stations, history, and map

`loadStations()` awaits `api.getStations()`, then returns records used for the searchable/paginated stations table, station selectors, and map. Leaflet markers are created only when `getVerifiedCoordinates()` accepts verified API coordinates or a unique exact station-name match from the official Government of Telangana GIS layer in `js/station-coordinate-data.js`. No fuzzy name matching is used. The map shows the coordinate source in each matched station popup; unmatched stations stay unplaced. If no stations qualify, it reports the verified-coordinate count and does not load OpenStreetMap tiles. Tile failures are announced separately. The demo adapter uses clearly labeled fictitious coordinates only for its demo stations.

`loadStationHistory(stationId)` awaits the station-history route and returns the response data. Its caller renders the returned fields dynamically because the history record schema is API-defined.

## Historical trends and reports

`initializeTrends()` in `js/trends.js` wires the inner tabs and forms, then calls `loadTrendParameters()`. That loader fetches `js/parameters.json`, validates the sixteen definitions, and fills the parameter selector. Station options load when the Trends & Reports panel is already open on initial load or when that main tab opens; `api.getStations()` fills searchable, alphabetically ordered checklist dropdowns for Historical Analysis and Reports.

The Historical Analysis form's submit callback validates the selected stations and year range, then calls `loadHistoricalAnalysis()`. It awaits `api.getAnnualTrends()`, which sends repeated `station_id` query parameters and the selected parameter to `GET /api/trends`. The caller renders the returned annual parameter values, classification counts, anomaly-vote counts, aggregation method, and limitations in tables and Chart.js charts. The UI does not fill missing years, interpolate values, aggregate records, or infer seasonal trends; absent observation years remain gaps.

The Reports form's submit callback calls `submitReport()`. It awaits `api.generateReport()` for `POST /api/reports` and displays only the returned report identifier, generated time, date range, summary, sections, and limitations. Failures remain visible in the report state; no report findings are created in the browser. The proposed request and response shapes are maintained in `docs/API_CONTRACT.md`.

## Sample list and detail

`loadSamples()` reads the current filter form and page state, awaits the paginated samples route, then renders dynamic table columns and pagination metadata. Filter, reset, and pagination callbacks start the same asynchronous loader.

When a row's Details button is clicked, `openSampleDetail(sampleId)` opens the Bootstrap Offcanvas drawer and awaits `loadSampleDetail()` and `loadInvestigation()` together. Each loader controls its own loading, empty, error, and success state. API fields are rendered as text rather than interpreted as HTML.

The review submit callback validates required review fields, sends `POST /api/investigations`, and reloads the investigation. Approve and Reject callbacks post to their respective publication routes, show the API response, and reload the sample details. Any 401/403 response is handled centrally by `js/api.js`; session mode clears access and returns to Overview through the access-change callback.

## Save-and-analyze and Analyze-only

The Add New Sample form composes `station_id`, `year`, and the sixteen parameter values into a flat object and sends it through `api.saveAndAnalyzeSample()` to `POST /api/samples`. The Analyze-only form sends only the sixteen parameter values through `api.analyzeOnly()` to `POST /api/analysis/predict`. The shared `renderAnalysisResults()` component presents classification, class probabilities, the three backend detector outputs, vote/consensus values, unusual parameters, screening, and data-quality warnings. It renders no results unless the API returns them.

CSV upload callbacks validate the selected filename/type and configured client size limit, then send `FormData` through `api.importSamples()`. The browser does not parse the CSV; the backend validates its contents.

## Optional session access

`ACCESS_MODE` in `js/config.js` defaults to `"open"`. The rest of the app uses the access-layer functions in `js/access.js`, not the mode value. Only in `"session"` mode does the access layer dynamically import `js/auth.js`, which creates the sign-in interface. The API client includes the session cookie for workspace and auth requests in that mode.

- `checkSession()` calls `GET /api/auth/me` and returns the current user or `null`; initialization uses it to set access.
- `login(email, password)` calls `POST /api/auth/login` and returns the user; the modal submit callback passes it to the access layer.
- `logout()` calls `POST /api/auth/logout` and returns after the API confirms sign-out; the navbar callback then clears the access state.
- `onAccessChange(callback)` immediately calls the subscriber with the current access snapshot and calls it again after access changes.

Frontend gating is for user experience only. The backend must enforce access on every workspace endpoint.
