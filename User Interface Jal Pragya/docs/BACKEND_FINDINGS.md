# Backend findings for frontend integration

Source inspected: `main.py` and the frontend client. A read-only check of the running API on 2026-12-04 confirmed `/health` returned `api_status: running` and `mysql_connected: true`; no database write was performed during this UI update.

## Routes the frontend has declared but this backend does not implement

These controls are disabled in the UI and do not send requests:

- `POST /samples/import` — CSV import.
- `POST /investigations` and `GET /investigations/{sample_id}` — review/investigation storage.
- `POST /publication/{sample_id}/approve` and `POST /publication/{sample_id}/reject` — publication actions.
- `GET /api/dataset/samples` does not accept a `review_group` query parameter; the frontend disables that filter.

The client also retains optional auth route names `POST /auth/login`, `POST /auth/logout`, and `GET /auth/me`. `ACCESS_MODE` is `"open"`, so the current UI does not call them. The `/samples` route constant is unused by the live UI.

## Implemented routes used by the frontend

`GET /api/dataset/overview`, `GET /api/dataset/samples`, `GET /api/dataset/samples/{sample_id}`, `GET /api/stations`, `GET /api/stations/{station_id}/history`, `GET /api/trends`, `POST /api/reports`, and `POST /predict` appear in `main.py`.

## Fields needed by the frontend

- Result summary from `POST /predict`: `water_quality.predicted_class`, `water_quality.confidence`, `water_quality.class_probabilities`, `anomaly_detection.consensus_votes`, `anomaly_detection.status`, `drinking_suitability.status`, `drinking_suitability.warnings`, and `data_quality.warnings`. Missing fields are omitted from the summary. The required screening disclaimer is always shown.
- Sample detail from `GET /api/dataset/samples/{sample_id}` is a historical CSV row; it does not provide a prediction, anomaly, or screening result. The drawer labels `wqi_class` as a historical dataset label when present.
- Map markers need `coordinates.verified` equal to `true`, numeric `coordinates.latitude`, and numeric `coordinates.longitude` on each `/api/stations` record. The implemented station response currently returns `station_id`, `station_name`, `source_type`, `first_year`, and `last_year`, but no `coordinates` object.

## Coordinates source

The live `GET /api/stations` response contains no coordinate fields. To fulfill the request to verify station names, the frontend now supplements missing API coordinates using only unique, exact station-name matches (trimmed and case-insensitive; no fuzzy matching) against the Government of Telangana GIS `Water_Quality_Monitoring_Station_Locations` layer. The source layer contains 217 features; 35 of 298 live station names matched, and only those locations are plotted from `js/station-coordinate-data.js`. The matching government station code and source link appear in each popup. All unmatched stations remain unplaced. If the GIS source is updated, regenerate and review this lookup. The frontend's three fictitious demo points still exist only in `js/mock.js` and are labeled DEMO DATA.

## Error details and authentication

`main.py` catches prediction exceptions and raises `HTTPException(status_code=500, detail=str(error))`, which can expose internal exception text. The frontend now hides server-provided error details and uses safe 404/405, network, and generic failure messages.

No authentication routes or route-level authorization dependency were found in `main.py`. The frontend is in `ACCESS_MODE = "open"`; its client-side gate is not server security. If scientist actions are restricted before deployment, enforce authorization in the backend and implement the auth endpoints the client expects.

## Prediction storage behavior

Both frontend prediction forms call `POST /predict`. The backend saves its result through `save_prediction_record(...)` and returns `mysql_saved`. The frontend displays save status from that returned field. The read-only health response showed MySQL connected; no prediction was submitted as part of this map and UI update.