# JALPRAGYA Project and Code Overview

A beginner-friendly guide to the project folders, the main code files, and how a water sample moves through the website.

## What the project does

JALPRAGYA is a web application for exploring historical water-quality records and analyzing a sample. The browser interface is served by a FastAPI backend. The backend loads saved machine-learning models, returns classification and anomaly results, performs preliminary drinking-water screening, and can save prediction results to MySQL.

Historical records are annual observations, not live sensor readings. A model prediction or screening result is not a laboratory or regulatory safety certificate.

## Top-level folders

| Folder | What is inside | How it helps |
|---|---|---|
| User Interface Jal Pragya | HTML, CSS, JavaScript, images, docs, and a CSV template | The browser website at /ui/ |
| Model_Comparison | Saved classifier models and model comparison reports | Contains the classifier loaded by the API |
| ML_Preprocessing | Imputers, scaler, label encoder, metadata, and preprocessing reports | Prepares inputs and class labels for model inference |
| Anomaly_Detection | Three saved anomaly models and evaluation reports | Provides Isolation Forest, Local Outlier Factor, and One-Class SVM |
| EDA_Results | Charts, summary tables, and a report | Explores data distributions and annual trends |
| Final_Model_Test_Evaluation | Reports and confusion matrices | Shows test-set model evaluation |
| Model_Explainability | SHAP and feature-importance outputs | Helps explain model behavior |
| Advanced_Features | Anomaly explanations and prediction uncertainty | Additional analysis outputs |
| Supervised_ML and Fast_Model_Optimization | Training outputs, model reports, and candidate models | Model-development and comparison material |
| Chemical_Analysis | Correlation tables and plots | Explores relationships between water parameters |
| docs | Backend findings | Project implementation notes |
| postman and .postman | Postman workspace files | API development support |

The model and analysis folders contain CSV, JSON, image, and saved-model files. The live API loads only the model and preprocessing files named in main.py. Reports and charts are useful for explanation, but are not loaded for every request.

## Important files in the project root

| File | Purpose |
|---|---|
| main.py | FastAPI application, input validation, model loading, prediction pipeline, API routes, and website serving |
| database.py | SQLAlchemy and PyMySQL setup, MySQL connection check, prediction storage, and recent-record query |
| wq_utils.py | Small shared water-quality helper module |
| requirements.txt | Python packages needed by the backend |
| .python-version and runtime.txt | Python runtime version settings |
| render.yaml | Render web-service settings, start command, health check, and private DB environment prompts |
| .gitignore | Excludes local secrets and generated/cache files from Git |
| data_dictionary.csv | Descriptions of dataset fields and measurement names |
| nwmp_model_ready.csv | Historical annual records used for overview, samples, station history, and trends |
| nwmp_cleaned.csv and nwmp_clean_unimputed.csv | Earlier cleaned data versions used during analysis |
| README.md | Project summary, local run steps, and deployment notes |
| JALPRAGYA_HANDOFF.md | Project handoff and implementation notes |
| water qulaity and anomoly detection.ipynb | Jupyter notebook for exploratory analysis and model development |
| project_file_inventory.csv | Generated inventory of project files |
| package-lock.json | Node package lock metadata; the website itself is served as plain HTML, CSS, and JavaScript |

The hidden .git folder stores Git version history. The __pycache__ folder contains generated Python bytecode. Neither is website feature code.

The local .env file contains private database configuration. Its contents are intentionally not included here. Keep it out of shared documents, screenshots, and Git pushes.

## Website files

### Page and design

- index.html — main page structure, four main tabs, forms, tables, labels, and script/style links.
- css/styles.css — layout, colors, typography, responsive behavior, and theme styles.
- css/waterCursor.css — optional water-cursor effect styling.
- assets/ — logos, favicon, and the sample CSV template.

### JavaScript modules

- js/app.js — initializes the interface and handles main navigation and Overview data.
- js/api.js — central API route names and HTTP requests.
- js/config.js — frontend API origin, demo mode, and access mode. Never put passwords here.
- js/workspace.js — stations, filters, history, map, AI forms, CSV upload, predictions, and recent saved MySQL analyses.
- js/trends.js — Trends & Reports filters, annual charts, and report generation.
- js/parameters.json — exact 16 model input names, labels, units, and feature order. Do not reorder without changing the trained model pipeline.
- js/station-coordinate-data.js — reviewed coordinates used by the map only when station matching meets the verification rule.
- js/access.js and js/auth.js — frontend access and sign-in behavior. Protected login requires matching backend authentication routes.
- js/mock.js — canned data for demo mode; real data mode is controlled by config.js.
- js/effects/waterCursor.js — optional visual effect; it does not analyze water.

The UI docs folder contains the API contract, backend findings, handoff notes, patch audit, async guide, and syllabus coverage.

## How a sample moves through the website

1. The user enters 16 measurements in AI Analysis or Add New Sample, or uploads a CSV template.
2. The browser code in workspace.js sends the request through api.js.
3. FastAPI validates the fields using the WaterSample model in main.py.
4. The backend preprocesses values in the feature order used during training and runs classification and anomaly detection.
5. The backend performs preliminary chemical screening. Lab verification must only be Yes when a laboratory confirmed coliform results.
6. The API returns predicted class, confidence, anomaly status, screening results, and data-quality notes.
7. If MySQL is connected, database.py saves the request and result in prediction_records.
8. Recent saved analyses requests a small summary from MySQL. It is separate from the historical CSV sample list.

## Main API routes

| Route | Purpose |
|---|---|
| GET / | Basic API landing response |
| GET /health | API/model status and MySQL connection status |
| GET /api/dataset/overview | Historical totals, filters, and latest-year summary |
| GET /api/dataset/samples | Paginated and filtered historical records |
| GET /api/dataset/samples/{sample_id} | One historical sample and its measurements |
| GET /api/stations | Station list and latest historical class |
| GET /api/stations/{station_id}/history | Annual history for one station |
| GET /api/trends | Annual summaries for charts |
| POST /api/reports | Report from available historical records |
| GET /api/predictions/recent | Bounded list of recent MySQL prediction summaries |
| POST /predict | Run analysis for one sample and attempt to save the result |
| POST /samples/import | Validate, analyze, and attempt to save CSV rows |

Some review, publication, or sign-in controls may not have matching backend routes. Check User Interface Jal Pragya/docs/BACKEND_FINDINGS.md before presenting those as working.

## Run locally

Start MySQL, then open Command Prompt:

    cd /d "C:\Water Quality and Anomolgy detetction\cleaned_files"
    python -m uvicorn main:app --host 127.0.0.1 --port 8001

Website: http://127.0.0.1:8001/ui/
Health status: http://127.0.0.1:8001/health
Interactive API docs: http://127.0.0.1:8001/docs

If port 8001 is already occupied, stop the existing Uvicorn process before starting another one. Two servers cannot bind to the same address and port.

## Render overview

Render runs FastAPI, which also serves the website. The service listens on Render's assigned port. Enter DB_HOST, DB_NAME, DB_USER, and DB_PASSWORD in Render's private environment settings. A MySQL server on your computer using localhost cannot be reached from Render; use a hosted MySQL server that permits a secure connection from Render.

A successful service start does not prove MySQL works. After deployment, check /health and confirm mysql_connected is true before demonstrating saved records. Automatic deployment is disabled in render.yaml.

## Short explanation for a project reviewer

“JALPRAGYA has a browser interface and a FastAPI backend. The website files are in User Interface Jal Pragya. The API routes and model pipeline are in main.py, and database.py handles MySQL. Historical annual records power the Overview, station history, and trend charts. When a user submits a sample, the backend validates it, runs the saved classification and anomaly models, screens it, and saves the result to MySQL when the connection is available. This is a screening aid, not a water-safety certification.”

## Important limitations

- Annual records are not live sensor readings; changing record counts may reflect monitoring coverage.
- An anomaly flag is not proof of pollution.
- A model class is not a safety certification.
- Preliminary screening does not replace laboratory or regulatory verification.
- The map uses only coordinates that meet the project verification rule.
- Never show or share the local .env values. Enter deployment secrets through Render's private settings.