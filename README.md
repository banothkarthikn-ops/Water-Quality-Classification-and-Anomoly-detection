# JALPRAGYA — Water Quality Analysis

## Project overview

JALPRAGYA is a local web application for exploring historical water-quality records and analyzing a new sample. The browser interface sends requests to a FastAPI service. The service runs the saved classification and anomaly models, performs a preliminary drinking-water screen, and can save prediction results to MySQL.

The historical charts show annual records. They are not live sensor readings or a water-safety certificate.

## Folder guide

- `main.py` — FastAPI app, API routes, request validation, model predictions, anomaly checks, screening, and historical-data endpoints.
- `database.py` — SQLAlchemy connection setup and prediction-result storage for MySQL.
- `requirements.txt` — Python packages needed by the backend.
- `.env` — local database configuration. Keep it private; do not put its values in a demo, screenshot, or shared archive.
- `data_dictionary.csv` — names and descriptions used to interpret the measurement fields.
- `User Interface Jal Pragya/` — the website served under `/ui/`:
  - `index.html` contains the page structure and visible text.
  - `css/` contains layout, colors, and responsive styles.
  - `js/app.js` connects the main tabs and overview to the API.
  - `js/api.js` defines frontend API requests.
  - `js/workspace.js` handles stations, sample forms, maps, prediction results, and imports.
  - `js/trends.js` handles annual charts and reports.
  - `js/parameters.json` defines the sixteen model input fields and their order.
  - `js/station-coordinate-data.js` contains the reviewed coordinate lookup used only for exact station-name matches.
- `EDA_Results/`, `Anomaly_Detection/`, `Chemical_Analysis/`, `Model_Explainability/`, `Model_Comparison/`, `Fast_Model_Optimization/`, `Final_Model_Test_Evaluation/`, `ML_Preprocessing/`, `Supervised_ML/`, and `Advanced_Features/` — analysis, evaluation, and model-development materials.
- `docs/` — API contract, implementation notes, and project documentation.

Keep the model and historical-data folders in their current locations. The backend loads project assets from the project tree.

## How a sample moves through the app

1. A user enters the sixteen measurements in **AI Analysis** or **Add New Sample**.
2. The browser sends a JSON request to `POST /predict`.
3. FastAPI validates the request and builds the model input in the required feature order.
4. The backend returns the predicted Water Quality class, anomaly-detector results, preliminary drinking-water screening, and data-quality information.
5. When MySQL is connected, the backend saves the prediction record. The browser displays the returned result.

The lab-verification Yes/No control records whether laboratory confirmation exists. It does not replace missing chemical measurements. The screening result is preliminary and is not laboratory or regulatory certification.

## Main website areas

- **Overview** — summary figures and historical sample records.
- **Water Bodies & Samples** — station list, sample records, annual station history, sample entry, and map. Map pins use the latest recorded Water Quality class and only verified coordinates.
- **AI Analysis** — submits the sixteen measurements for model output, anomaly checks, and preliminary chemical screening.
- **Trends & Reports** — descriptive annual trends. Missing years remain gaps, and changes in annual record counts can reflect sampling coverage.

## API routes used by the website

- `GET /health` — service and database status.
- `GET /api/dataset/overview` — summary values and available filters.
- `GET /api/dataset/samples` — historical sample records and filters.
- `GET /api/dataset/samples/{sample_id}` — one sample record.
- `GET /api/stations` — station list and latest recorded class.
- `GET /api/stations/{station_id}/history` — annual records for one station.
- `GET /api/trends` — annual historical summaries.
- `POST /predict` — analyze one sample and save its result when MySQL is available.
- `POST /samples/import` — validate, analyze, and save rows from a CSV upload.
- `POST /api/reports` — generate a report from available historical data.

## Run it locally

Start the MySQL Server service first. Then open Command Prompt and run:

```cmd
cd /d "C:\Water Quality and Anomolgy detetction\cleaned_files"
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

Open the website at `http://127.0.0.1:8001/ui/`. Check service and MySQL status at `http://127.0.0.1:8001/health`. Interactive API documentation is at `http://127.0.0.1:8001/docs`.

## Simple reviewer walkthrough

1. Open `/health` and show that the API is running and MySQL is connected.
2. Open `/ui/` and explain the four main sections.
3. In **Water Bodies & Samples**, open **Map** and explain that each colored pin uses the station’s latest recorded class and verified location.
4. In **AI Analysis**, enter all required measurements, choose the lab-verification answer, and submit. Explain the classification, anomaly result, screening status, and limits.
5. In **Trends & Reports**, explain that the charts summarize historical annual observations, not live measurements.
6. If asked to show storage, use MySQL Workbench to view recent rows in the `prediction_records` table. Never show the local configuration values.

## Notes for the presentation

- An anomaly flag is not proof of pollution.
- A predicted class is a model output, not a safety certification.
- Annual record counts describe the available sample coverage.
- The map only places stations whose coordinates meet the project’s verification rule.
## Deploy on Render

The repository includes a render.yaml Blueprint for the FastAPI app. In Render, create a Blueprint from this repository and provide the database settings when prompted. Render builds the Python dependencies and starts the API on Render's assigned port; the website is served by the same service at /ui/.

Set DB_HOST, DB_NAME, DB_USER, and DB_PASSWORD to the values for a MySQL server that Render can reach. DB_PORT defaults to 3306. Enter these values in Render's Environment settings; do not upload the local .env file. A MySQL server running on your personal computer with host localhost or 127.0.0.1 is not reachable from Render. Use a hosted MySQL provider and its externally reachable host, port, and credentials. Confirm that provider permits connections from Render and use its recommended network security settings.

After the service is created, check /health, then open /ui/. The API health response reports MySQL connection status. A successful app deploy does not mean MySQL is connected; confirm mysql_connected is true before demonstrating saved predictions.
