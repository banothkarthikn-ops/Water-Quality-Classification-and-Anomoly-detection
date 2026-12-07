# Backend findings for JALPRAGYA

## Implemented and connected routes

- `GET /health` — reports API/model state and MySQL connectivity.
- `GET /api/dataset/overview` — historical year range, WQI classes, water-body types, and review groups.
- `GET /api/dataset/samples` — historical records; filters are `station_id`, `year`, `source_type`, `quality_class`, `review_group`, `query`, `page`, and `page_size`. Years are limited to 2011 through the latest year in `nwmp_model_ready.csv`.
- `GET /api/dataset/samples/{sample_id}` — historical record details.
- `GET /api/stations` and `GET /api/stations/{station_id}/history` — historical station records. `latest_quality_class` is derived from each station's latest observed CSV year.
- `GET /api/trends` and `POST /api/reports` — historical annual summaries.
- `POST /predict` — existing classification, anomaly detection, drinking-suitability screening, SHAP result, and MySQL save; both scientist analysis forms use this route. `microbiological_verified` remains a Boolean.
- `POST /samples/import` — CSV upload, maximum 5 MiB and 1,000 rows, exact sixteen feature headers plus optional station metadata/year/lab-verification fields. Imported predictions use the same pipeline and `prediction_records.source = 'csv_import'`.

## Routes in `js/api.js` without a matching backend route

- `POST /investigations` and `GET /investigations/{sample_id}` are not implemented. Review controls are disabled and the drawer explains that historical CSV records cannot store review notes.
- `POST /publication/{sample_id}/approve` and `POST /publication/{sample_id}/reject` are not implemented. Publication controls are disabled with an explanation.
- `POST /auth/login`, `POST /auth/logout`, and `GET /auth/me` are not implemented. `ACCESS_MODE` is `open`, so these routes are not called. Session authentication is not available in this backend.
- `GET /samples` is no longer used by the frontend; the Samples screen calls the implemented historical route `/api/dataset/samples`.
- There is no `/api/analysis/predict` route. The AI Analysis screen calls `/predict`, which saves the result to MySQL if connected.

## Data and display limitations

- The data dictionary says Nitrate is treated as nitrate-N but labels that basis an assumption. The UI therefore displays `mg/L` and shows: “Unit basis (as N or as NO3) not stated in the source dataset.” Confirm the basis before interpreting Nitrate limits.
- Station spelling cleanup is display-only. Original API station names and verified-coordinate matching data remain unchanged.
- Map marker colors use `latest_quality_class` from the latest observed year per station. Only verified coordinates are mapped; no coordinates are inferred or geocoded.
- The historical CSV is read-only and remains unchanged.
- Prediction errors now return a generic server message instead of exposing exception text. CSV validation errors include row numbers and specific field-level reasons.
