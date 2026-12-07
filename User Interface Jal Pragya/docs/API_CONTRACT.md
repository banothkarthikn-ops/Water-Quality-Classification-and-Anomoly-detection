# JALPRAGYA API contract (frontend proposal)

This is the frontend's proposed contract for backend coordination. The frontend does not generate monitoring records, analysis output, or coordinates. Implementations should return real backend data only. Route suffixes are centralized in `js/api.js` (`ROUTES`) and combined with the configurable base URL in `js/config.js`.

## Conventions

- The current local API origin is `http://127.0.0.1:8001`; the exact prefixes shown on each route are part of the path.
- In `session` mode, API requests include the session cookie; `open` and `dev` use same-origin credential behavior. Auth calls explicitly include credentials.
- JSON responses use `{ "data": ... }`. List responses also use `pagination` where noted.
- Errors use a safe JSON body such as `{ "message": "User-safe explanation", "code": "BACKEND_DEFINED_CODE" }`.
- `401` and `403` responses are handled by the shared API client. In session access mode they also re-lock the workspace; with open access they remain ordinary error states.
- Values and field names described as backend-defined must be returned consistently by the API; the UI displays response fields dynamically when their names are not specified here.
- Observations are annual. An anomaly is not proof of pollution. Screening is not a safety certification.


## Local implementation status

The FastAPI application in `main.py` is served from `http://127.0.0.1:8001`. Implemented local routes are `GET /health`, `GET /api/predictions/recent`, `GET /api/dataset/overview`, `GET /api/dataset/samples`, `GET /api/dataset/samples/{sample_id}`, `GET /api/stations`, `GET /api/stations/{station_id}/history`, `GET /api/trends`, `POST /api/reports`, `POST /predict`, and `POST /samples/import`. The frontend's Samples list uses `/api/dataset/samples`; it does not use a separate `/samples` list route. The AI Analysis form also uses `/predict`, which saves when MySQL is connected.

Review/investigation, publication, and authentication routes listed in the proposed sections below are not implemented in this local backend. Their controls remain disabled or are not called in the current `open` access mode. See `docs/BACKEND_FINDINGS.md` for exact gaps and limitations.

## Existing Overview routes

### `GET /api/public/overview`

Returns aggregate values calculated from records approved for publication:

```json
{
  "data": {
    "summary": {
      "publishedSamples": "integer",
      "stationCount": "integer",
      "latestYear": "integer or null"
    },
    "yearRange": {
      "from": "integer or null",
      "to": "integer or null"
    },
    "qualityClasses": ["backend-defined class strings"]
  }
}
```

These are field-type descriptions, not literal data. Empty results use zero counts, null years, and an empty class list.

### `GET /api/public/samples`

Query parameters: `query`, `year`, `qualityClass`, `screeningStatus`, `reviewStatus`, `page`, `pageSize`. The backend must enforce publication policy and return only approved records. The frontend displays only the designated summary fields.

Response envelope:

```json
{
  "data": [
    {
      "sampleId": "backend sample identifier",
      "station": {
        "id": "backend station identifier",
        "name": "backend station name"
      },
      "year": "integer",
      "qualityClass": "backend-defined class",
      "screeningStatus": "backend-defined status",
      "reviewStatus": "backend-defined status"
    }
  ],
  "pagination": {
    "page": "integer",
    "pageSize": "integer",
    "total": "integer",
    "totalPages": "integer"
  }
}
```

The strings above are field descriptions only. Suggested statuses: `200` including empty results; `400` invalid filters; `500` server failure.

## Routes

| Method | Proposed route | Purpose |
|---|---|---|
| `GET` | `/api/stations` | Stations list; coordinates are usable on the map only when explicitly verified |
| `GET` | `/api/stations/{station_id}/history` | Annual station history |
| `GET` | `/api/trends` | Backend-computed annual parameter and distribution trends |
| `POST` | `/api/reports` | Generate a JSON report for selected stations and years |
| `GET` | `/api/samples` | Filtered, paginated sample list |
| `POST` | `/api/samples` | Save a sample and run analysis |
| `GET` | `/api/samples/{sample_id}` | Sample detail, including current status fields |
| `POST` | `/api/samples/import` | CSV upload (`multipart/form-data`) |
| `POST` | `/api/analysis/predict` | Analyze measurements only; save nothing |
| `POST` | `/api/investigations` | Save sample review notes |
| `GET` | `/api/investigations/{sample_id}` | Get the sample investigation |
| `POST` | `/api/publication/{sample_id}/approve` | Approve publication |
| `POST` | `/api/publication/{sample_id}/reject` | Reject publication |

### `GET /api/stations`

Returns `{ "data": [station, ...] }`. Each station includes `station_id`, `station_name`, `source_type`, `first_year`, and `last_year`. The list is derived from the historical annual dataset; optional `source_type` can limit it.

Map coordinates are optional. If returned, use this shape; the frontend displays them only if `verified` is exactly `true` and both values are valid numeric latitude/longitude:

```json
{
  "type": "object",
  "properties": {
    "coordinates": {
      "type": "object",
      "required": ["verified", "latitude", "longitude"],
      "properties": {
        "verified": { "const": true },
        "latitude": { "type": "number", "minimum": -90, "maximum": 90 },
        "longitude": { "type": "number", "minimum": -180, "maximum": 180 }
      }
    }
  }
}
```

This is a JSON Schema shape, not a station or coordinate record. Omit coordinates or return `verified: false` until they have been verified.

Suggested statuses: `200` with an empty or populated `data` array; `500` on server failure.

### `GET /api/stations/{station_id}/history`

Implemented response: `{ "data": [annual station record, ...] }`. Each record includes the station identifiers and name, year, WQI/CPCB classes, source type, review group, and sixteen measurements. Only years present in the historical CSV are returned. An unknown station returns `404`.

Returns `{ "data": [...] }` or `{ "data": { ... } }`. History fields are supplied by the backend and rendered dynamically. Do not return or imply seasonal observations when the underlying records are annual.

Suggested statuses: `200`; `404` for an unknown station; `500` on server failure.

### `GET /api/trends` — annual historical analysis

Query parameters: repeat `station_id` for each selected station, plus `from_year`, `to_year`, `parameter` (one key from `js/parameters.json`), and optional `source_type`. This route is implemented by the FastAPI backend and reads historical annual observations from `nwmp_model_ready.csv`.

```json
{
  "data": {
    "date_range": {
      "from_year": "integer",
      "to_year": "integer"
    },
    "aggregation_method": "annual median and interquartile range for measurements",
    "parameter_summary": [{ "year": "integer", "median": "number or null", "q1": "number or null", "q3": "number or null", "sample_count": "integer" }],
    "record_counts": [{ "year": "integer", "sample_count": "integer" }],
    "parameter": "one parameter key from js/parameters.json",
    "station_series": [
      {
        "station_id": "string",
        "station_name": "string",
        "annual_values": [
          {
            "year": "integer",
            "value": "number or null"
          }
        ]
      }
    ],
    "classification_distribution": [
      {
        "year": "integer",
        "sample_count": "integer",
        "class_percentages": { "backend-defined class": "percentage of labeled samples" },
        "class_counts": {
          "backend-defined class": "non-negative integer; include zero counts for observed years"
        }
      }
    ],
    "anomaly_distribution": [
      {
        "year": "integer",
        "vote_counts": {
          "0": "non-negative integer",
          "1": "non-negative integer",
          "2": "non-negative integer",
          "3": "non-negative integer"
        }
      }
    ],
    "limitations": ["backend-provided limitation strings"]
  }
}
```

Echo the requested year bounds in `date_range` and the requested parameter key in `parameter`. Return one `station_series` item per requested station, including an empty `annual_values` array if it has no observations. Only years with observations belong in the annual arrays and distributions; do not synthesize missing years or interpolate values. For years with observations, include zero counts for represented classification classes and all four anomaly vote buckets. `aggregation_method` names the backend's calculation, and the frontend does not aggregate, infer seasonal trends, or run analysis. Anomaly votes come only from held-out test rows in `Advanced_Features/explainable_anomaly_results.csv`; they may cover only a subset of the years and stations (the supplied file contains evaluation rows for 2024–2025). They do not describe full historical anomaly prevalence. Missing years stay absent. Historical records are not live readings, and WQI labels are not safety certification. Suggested statuses: `200` including empty arrays; `400` invalid year range, station selection, or parameter; `404` unknown station; `401`/`403` access failure; `500` server failure.

### `POST /api/reports` — generate JSON report

Request JSON:

```json
{
  "from_year": "integer",
  "to_year": "integer",
  "station_ids": ["station identifier strings"],
  "source_type": "optional water-body type string or null",
  "format": "json"
}
```

The backend generates the report from its records and returns:

```json
{
  "data": {
    "report_id": "string",
    "generated_at": "ISO 8601 date-time string",
    "date_range": {
      "from_year": "integer",
      "to_year": "integer"
    },
    "summary": "string",
    "limitations": ["backend-provided limitation strings"],
    "sections": [
      {
        "title": "string",
        "content": "string"
      }
    ]
  }
}
```

The response's date range and limitations must be presented with the report. An empty `sections` array is valid when the backend has no report content for the requested scope. The frontend does not create report findings. Suggested statuses: `200` or `201` success; `400` invalid station scope, date range, or format; `401`/`403` access failure; `404` unknown station; `500` report-generation failure.

### `GET /api/dataset/samples`

The local API serves historical CSV rows at this route. Supported query parameters: `query`, `station_id`, `year`, `source_type`, `quality_class`, `review_group`, `page`, and `page_size`. Year values must be from 2011 through the latest year in the dataset.

Supported query parameters (names are exact): `station`, `year`, `source_type`, `predicted_class`, `anomaly_status`, `review_status`, `page`, `page_size`.

Response shape:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "page_size": 10,
    "total": 0,
    "total_pages": 1
  }
}
```

The sample fields are backend-defined and displayed dynamically. Include `sample_id` as a string so the detail drawer can open. Suggested statuses: `200` including empty results; `400` for invalid filters; `401`/`403` when access is required; `500` on server failure.

### `POST /api/samples` — Save and analyze

The request is a flat JSON object: `station_id`, integer `year`, and the sixteen numeric parameter properties listed in order in `js/parameters.json`. Do not wrap the parameters in a `measurements` object.

```json
{
  "type": "object",
  "required": ["station_id", "year", "pH", "DO", "BOD", "Cond", "Nitrate", "COD", "TotalColi", "FecalColi", "Turbidity", "TotAlk", "Chloride", "Sulphate", "Hardness", "TDS", "TSS", "Fluoride"],
  "properties": {
    "station_id": { "type": "string" },
    "year": { "type": "integer" },
    "pH": { "type": "number" },
    "DO": { "type": "number" },
    "BOD": { "type": "number" },
    "Cond": { "type": "number" },
    "Nitrate": { "type": "number" },
    "COD": { "type": "number" },
    "TotalColi": { "type": "number" },
    "FecalColi": { "type": "number" },
    "Turbidity": { "type": "number" },
    "TotAlk": { "type": "number" },
    "Chloride": { "type": "number" },
    "Sulphate": { "type": "number" },
    "Hardness": { "type": "number" },
    "TDS": { "type": "number" },
    "TSS": { "type": "number" },
    "Fluoride": { "type": "number" }
  },
  "additionalProperties": false
}
```

This is a JSON Schema shape, not a sample request. The client blocks missing/non-numeric/negative inputs and pH outside 0–14. It does not impose scientific ranges; unusual-but-valid values and data-quality warnings come from the API.

Return the created record and its analysis:

```json
{
  "type": "object",
  "required": ["data"],
  "properties": {
    "data": {
      "type": "object",
      "required": ["sample_id", "analysis"],
      "properties": {
        "sample_id": { "type": "string" },
        "analysis": { "$ref": "#/definitions/analysis" }
      }
    }
  },
  "definitions": {
    "analysis": {
      "type": "object",
      "required": ["classification", "anomaly", "screening", "warnings"],
      "properties": {
        "classification": {
          "type": "object",
          "required": ["qualityClass", "classProbabilities"],
          "properties": {
            "qualityClass": { "type": ["string", "null"] },
            "classProbabilities": { "type": ["object", "null"], "additionalProperties": { "type": "number" } }
          }
        },
        "anomaly": {
          "type": "object",
          "required": ["detectors", "voteCount", "consensus", "topUnusualParameters"],
          "properties": {
            "detectors": {
              "type": "object",
              "required": ["isolationForest", "lof", "oneClassSvm"],
              "properties": {
                "isolationForest": {},
                "lof": {},
                "oneClassSvm": {}
              }
            },
            "voteCount": { "type": ["integer", "null"] },
            "consensus": {},
            "topUnusualParameters": { "type": "array", "items": { "type": "object" } }
          }
        },
        "screening": { "type": "object" },
        "warnings": { "type": "array", "items": {} }
      }
    }
  }
}
```

The response schema intentionally leaves detector values, screening fields, warning item shapes, and unusual-parameter item properties backend-defined; the UI renders those values without guessing. For a successful operation use `201`; failures may include `400` malformed request, `401` unauthenticated, `403` unauthorized, `404` station not found, `409` conflict, `422` validation failure, or `500` server/model failure. Return a safe error body and never turn a failed analysis into a success-shaped response.

### `POST /api/analysis/predict` — Analyze only

Accept exactly the sixteen numeric properties from `js/parameters.json` as a flat JSON object, without `station_id`, `year`, or a nested `measurements` object. This operation must not save or mutate a sample.

Return a JSON object with `{ "data": { ...analysis fields... } }` using the `analysis` definition documented for `POST /api/samples`. The result fields and model enums are owned by the backend. Suggested statuses: `200` for a completed prediction, including a backend-defined insufficient-data result; `400`, `401`, `403`, `422`, or `500` for failures.

### `POST /samples/import` — CSV import

Accept `multipart/form-data` with one file part named `file`. The frontend accepts `.csv` files up to 5 MiB and displays transfer progress. The backend requires the sixteen exact model feature headers from `js/parameters.json`, allows optional `station_id`, `station_name`, `year`, and `microbiological_verified`, and validates each record. Files may contain at most 1,000 rows.

Return `{ "data": ... }` with backend-defined import counts/results and warnings. Suggested statuses: `200` or `201` success; `400` invalid file; `401`/`403` access failure; `413` file too large; `422` invalid CSV content; `500` server failure.

### `GET /api/samples/{sample_id}`

Return a `data` object containing the sample identifier, current analysis, review status, and publication status:

```json
{
  "type": "object",
  "required": ["data"],
  "properties": {
    "data": {
      "type": "object",
      "required": ["sample_id", "analysis", "review_status", "publication_status"],
      "properties": {
        "sample_id": { "type": "string" },
        "analysis": { "type": ["object", "null"] },
        "review_status": { "type": ["string", "null"] },
        "publication_status": { "type": ["string", "null"] }
      }
    }
  }
}
```

Additional detail fields and all status values are backend-defined. The drawer displays returned fields without inventing values.

Suggested statuses: `200`; `401`/`403` access failure; `404` unknown sample; `500` server failure.

### `POST /api/investigations` and `GET /api/investigations/{sample_id}`

Create request JSON Schema:

```json
{
  "type": "object",
  "required": ["sample_id", "category", "notes", "recommended_follow_up"],
  "properties": {
    "sample_id": { "type": "string" },
    "category": { "type": "string" },
    "notes": { "type": "string" },
    "recommended_follow_up": { "type": "string" },
    "reviewer_name": { "type": ["string", "null"] }
  }
}
```

This is the JSON request shape; `reviewer_name` may be omitted when a user session supplies reviewer identity. The backend defines accepted category values.

Both routes return the investigation using these fields:

```json
{
  "type": "object",
  "required": ["data"],
  "properties": {
    "data": {
      "type": ["object", "null"],
      "required": ["sample_id", "category", "notes", "recommended_follow_up", "review_status"],
      "properties": {
        "sample_id": { "type": "string" },
        "category": { "type": "string" },
        "notes": { "type": "string" },
        "recommended_follow_up": { "type": "string" },
        "reviewer_name": { "type": ["string", "null"] },
        "review_status": { "type": ["string", "null"] }
      }
    }
  }
}
```

Return null `data` or `404` when no investigation exists. The frontend sends the POST request to `/api/investigations` and reads the sample identifier from the body; it fetches existing investigations with the sample-specific GET route.

Suggested statuses: POST `201` or `200`; GET `200` including an empty result; `401`/`403` access failure; `404` for an unknown sample; `422` invalid review fields; `500` server failure.

### Publication actions

`POST /api/publication/{sample_id}/approve` and `POST /api/publication/{sample_id}/reject` take no request body. The backend enforces authorization and valid state transitions. A JSON success response has this shape:

```json
{
  "type": "object",
  "required": ["data"],
  "properties": {
    "data": {
      "type": "object",
      "required": ["sample_id", "publication_status"],
      "properties": {
        "sample_id": { "type": "string" },
        "publication_status": { "type": ["string", "null"] }
      }
    }
  }
}
```

Alternatively, return `204` with no body.

Suggested statuses: `200` or `204` success; `401`/`403` access failure; `404` unknown sample; `409` invalid state transition; `500` server failure.

## Optional session authentication

These routes are used only when `ACCESS_MODE` is `"session"`. The frontend sends `credentials: "include"` for each request. Workspace API calls also include the session cookie in that mode.

### `POST /api/auth/login`

Request JSON:

```json
{
  "type": "object",
  "required": ["email", "password"],
  "properties": {
    "email": { "type": "string", "format": "email" },
    "password": { "type": "string" }
  }
}
```

On `200`, set the session cookie and return this response JSON Schema; user properties are backend-defined:

```json
{
  "type": "object",
  "required": ["data"],
  "properties": {
    "data": {
      "type": "object",
      "required": ["user"],
      "properties": {
        "user": { "type": "object" }
      }
    }
  }
}
```

Return `400` for malformed input, `401` for invalid credentials with a generic message that does not reveal whether the email exists, `403` when access is not allowed, and `500` for server failure. Return safe error bodies.

### `POST /api/auth/logout`

No request body is required. Revoke the session and clear its cookie. Return `204` on success; `401`/`403` for a session that cannot be revoked under the backend policy; `500` for server failure.

### `GET /api/auth/me`

Return the same response JSON Schema as login on `200`; user properties are backend-defined. Return `401` when there is no valid session, `403` when the session is not permitted, and `500` on server failure.

For cross-origin requests:

- Allow only the deployed frontend origin(s); return that explicit origin in `Access-Control-Allow-Origin`, never `*`, and send `Vary: Origin`.
- Send `Access-Control-Allow-Credentials: true`.
- Handle `OPTIONS` preflight and allow the required `GET`/`POST` methods and `Content-Type` request header.
- Set the cookie `HttpOnly` and `Secure` on HTTPS. Use `SameSite=Lax` for compatible same-site deployment, or `SameSite=None; Secure` when cross-site cookies are required.
- Protect state-changing session requests against CSRF and verify the deployed frontend/API origin pair in a browser.

## Frontend access boundary

Frontend gating is user experience only. Before real use, the backend must enforce permissions on every workspace endpoint, regardless of `ACCESS_MODE`.




### `POST /predict` — sample-specific SHAP explanation

For a valid sample, the response includes `shap_explanation`. Its feature contributions explain the predicted class probability for that submitted sample, using the imputed model inputs and the classifier's probability output. Positive contributions raise that class probability relative to the training-background baseline; negative contributions lower it. The explanation is not causal evidence or a water-safety certification. Invalid inputs return `status: "NOT_RUN"`. If explanation calculation fails, the existing classification response is retained and SHAP reports `status: "UNAVAILABLE"`.



### Scientist Workspace route alignment

The historical Samples list and detail view read from `/api/dataset/samples` and `/api/dataset/samples/{sample_id}`. The Add New Sample form posts measurements plus station/year metadata to `/predict`; successful predictions continue to use the existing MySQL storage function. The CSV import button is disabled because no import route exists. Investigation and publication buttons are disabled because this backend has no review/publication storage routes. These are intentionally reported as unavailable, not as successful empty operations.
## Recent saved analyses from MySQL

GET /api/predictions/recent returns at most 10 newest records by default. The optional limit query parameter is an integer from 1 through 100. The response contains count and data; each data item contains id, created_at, station_id, station_name, year, predicted_class, confidence, anomaly_status, drinking_suitability_status, and source. It returns summary fields only and does not expose stored measurement or prediction JSON. A missing prediction table returns an empty data list. Database failures return HTTP 503 with a user-safe message.
