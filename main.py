import csv
import io
import math
import re
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from database import check_database_connection, get_recent_prediction_records, save_prediction_record

BASE = Path(__file__).resolve().parent
PREP = BASE / "ML_Preprocessing"
MODEL_DIR = BASE / "Model_Comparison"
ANOMALY_DIR = BASE / "Anomaly_Detection"

FEATURES = [
    "pH", "DO", "BOD", "Cond", "Nitrate", "COD", "TotalColi",
    "FecalColi", "Turbidity", "TotAlk", "Chloride", "Sulphate",
    "Hardness", "TDS", "TSS", "Fluoride"
]

BIS_LIMITS = {
    "pH": {"acceptable_min": 6.5, "acceptable_max": 8.5,
           "permissible_max": 8.5, "unit": ""},
    "Turbidity": {"acceptable_max": 1, "permissible_max": 5, "unit": "NTU"},
    "TDS": {"acceptable_max": 500, "permissible_max": 2000, "unit": "mg/L"},
    "Chloride": {"acceptable_max": 250, "permissible_max": 1000, "unit": "mg/L"},
    "Fluoride": {"acceptable_max": 1.0, "permissible_max": 1.5, "unit": "mg/L"},
    "Nitrate": {"acceptable_max": 45, "permissible_max": 45, "unit": "mg/L"},
    "Sulphate": {"acceptable_max": 200, "permissible_max": 400, "unit": "mg/L"},
    "Hardness": {"acceptable_max": 200, "permissible_max": 600, "unit": "mg/L as CaCO3"},
    "TotAlk": {"acceptable_max": 200, "permissible_max": 600, "unit": "mg/L as CaCO3"},
}

app = FastAPI(
    title="Water Quality Classification and Anomaly Detection API",
    description=(
        "API for water-quality classification, drinking-water screening "
        "and anomaly detection."
    ),
    version="1.0.0",
)

class WaterSample(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

    pH: float = Field(..., title="pH — Acidity / Alkalinity")
    DO: float = Field(..., title="DO — Dissolved Oxygen")
    BOD: float = Field(..., title="BOD — Biochemical Oxygen Demand")
    Cond: float = Field(..., title="Cond — Electrical Conductivity")
    Nitrate: float = Field(..., title="Nitrate — Nitrate Concentration")
    COD: float = Field(..., title="COD — Chemical Oxygen Demand")
    TotalColi: float = Field(..., title="TotalColi — Total Coliform Count")
    FecalColi: float = Field(..., title="FecalColi — Faecal Coliform Count")
    Turbidity: float = Field(..., title="Turbidity — Water Cloudiness")
    TotAlk: float = Field(..., title="TotAlk — Total Alkalinity")
    Chloride: float = Field(..., title="Chloride — Chloride Concentration")
    Sulphate: float = Field(..., title="Sulphate — Sulphate Concentration")
    Hardness: float = Field(..., title="Hardness — Total Water Hardness")
    TDS: float = Field(..., title="TDS — Total Dissolved Solids")
    TSS: float = Field(..., title="TSS — Total Suspended Solids")
    Fluoride: float = Field(..., title="Fluoride — Fluoride Concentration")
    station_id: str | None = None
    station_name: str | None = None
    year: int | None = Field(default=None, ge=1900, le=2100)
    microbiological_verified: bool = Field(
        default=False,
        title="Microbiological Verification — Confirmed Laboratory Verification",
    )


# Load the exact saved objects used by the notebook.
classification_model = joblib.load(MODEL_DIR / "best_classification_model.pkl")
rf_imputer = joblib.load(PREP / "rf_imputer.pkl")
label_encoder = joblib.load(PREP / "label_encoder.pkl")
if_imputer = joblib.load(PREP / "if_imputer.pkl")
if_scaler = joblib.load(PREP / "if_scaler.pkl")
isolation_forest = joblib.load(ANOMALY_DIR / "isolation_forest_model.pkl")
lof_model = joblib.load(ANOMALY_DIR / "local_outlier_factor_model.pkl")
ocsvm_model = joblib.load(ANOMALY_DIR / "one_class_svm_model.pkl")

# Rebuild the training-reference statistics used for anomaly explanations.
raw_df = pd.read_csv(BASE / "nwmp_model_ready.csv")
train_metadata = pd.read_csv(PREP / "train_metadata.csv")

for frame in (raw_df, train_metadata):
    frame["station_id"] = pd.to_numeric(
        frame["station_id"], errors="raise"
    ).astype("Int64")
    frame["year"] = pd.to_numeric(
        frame["year"], errors="raise"
    ).astype("Int64")

raw_lookup = raw_df[["station_id", "year"] + FEATURES].copy()
train_raw = train_metadata.merge(
    raw_lookup,
    on=["station_id", "year"],
    how="left",
    validate="many_to_one",
)
train_reference = train_raw[FEATURES].apply(pd.to_numeric, errors="coerce")
train_median = train_reference.median()
train_iqr = (
    train_reference.quantile(0.75) - train_reference.quantile(0.25)
).replace(0, np.nan)

# Empirical training-domain bounds. Values outside these bounds are
# extrapolations and should be reviewed rather than trusted automatically.
train_min = train_reference.min()
train_max = train_reference.max()

@lru_cache(maxsize=1)
def _get_sample_shap_explainer():
    """Create the sample explainer only when a valid sample is analyzed."""
    import shap

    background_rows = train_reference.sample(
        n=min(20, len(train_reference)),
        random_state=42,
    )
    background_values = rf_imputer.transform(background_rows)
    masker = shap.maskers.Independent(
        background_values,
        max_samples=len(background_values),
    )
    return shap.Explainer(
        _predict_class_probabilities_for_shap,
        masker,
        algorithm="permutation",
        feature_names=FEATURES,
    )


def _predict_class_probabilities_for_shap(values):
    """Return class probabilities using the same model and feature names."""
    frame = pd.DataFrame(values, columns=FEATURES)
    return classification_model.predict_proba(frame)


def explain_sample_class_probability(
    model_values,
    sample_values,
    predicted_encoded,
    predicted_class,
    predicted_probability,
):
    """Explain the predicted class probability for one valid sample."""
    try:
        explainer = _get_sample_shap_explainer()
        explanation = explainer(
            model_values,
            max_evals=2 * len(FEATURES) + 1,
        )
        class_index = list(classification_model.classes_).index(predicted_encoded)
        contributions = np.asarray(explanation.values)[0, :, class_index]
        baseline = float(np.asarray(explanation.base_values)[0, class_index])

        feature_results = []
        for index, parameter in enumerate(FEATURES):
            contribution = float(contributions[index])
            if contribution > 0:
                direction = "increased predicted-class probability"
            elif contribution < 0:
                direction = "decreased predicted-class probability"
            else:
                direction = "no change"

            feature_results.append({
                "parameter": parameter,
                "measured_value": float(sample_values[parameter]),
                "contribution": round(contribution, 6),
                "direction": direction,
            })

        feature_results.sort(
            key=lambda item: abs(item["contribution"]),
            reverse=True,
        )
        return {
            "status": "AVAILABLE",
            "predicted_class": str(predicted_class),
            "baseline_probability": round(baseline, 6),
            "predicted_probability": round(float(predicted_probability), 6),
            "features": feature_results,
            "note": (
                "Positive contributions raise the model's probability for this class; "
                "negative contributions lower it. SHAP describes model behavior, "
                "not causation or water safety."
            ),
        }
    except Exception:
        # Keep the existing prediction response working if explainability fails.
        return {
            "status": "UNAVAILABLE",
            "predicted_class": str(predicted_class),
            "features": [],
            "note": "The classifier returned a result, but SHAP could not explain this sample.",
        }


def assess_drinking_suitability(measurements, microbiological_verified=False):
    failed_parameters = []
    warnings = []
    invalid_parameters = []
    missing_parameters = []

    for parameter, limits in BIS_LIMITS.items():
        value = measurements.get(parameter)

        if value is None:
            missing_parameters.append(parameter)
            continue

        try:
            value = float(value)
        except (TypeError, ValueError):
            invalid_parameters.append(parameter)
            continue

        if not math.isfinite(value) or value < 0:
            invalid_parameters.append(parameter)
            continue

        if parameter == "pH":
            if value < limits["acceptable_min"] or value > limits["acceptable_max"]:
                failed_parameters.append({
                    "parameter": parameter,
                    "value": value,
                    "reason": "Outside pH range 6.5–8.5",
                })
        elif value > limits["permissible_max"]:
            failed_parameters.append({
                "parameter": parameter,
                "value": value,
                "permissible_limit": limits["permissible_max"],
                "unit": limits["unit"],
            })
        elif value > limits["acceptable_max"]:
            warnings.append({
                "parameter": parameter,
                "value": value,
                "acceptable_limit": limits["acceptable_max"],
                "permissible_limit": limits["permissible_max"],
                "unit": limits["unit"],
            })

    if failed_parameters:
        status = "NOT_SUITABLE"
        message = "One or more assessed parameters exceed the applicable permissible limit."
    elif invalid_parameters or missing_parameters:
        status = "INSUFFICIENT_DATA"
        message = "Some required drinking-water measurements are missing or invalid."
    elif not microbiological_verified:
        status = "INSUFFICIENT_DATA"
        message = (
            "Chemical screening completed, but microbiological laboratory "
            "verification is required."
        )
    elif warnings:
        status = "WITHIN_PERMISSIBLE_LIMITS"
        message = (
            "Some parameters exceed acceptable limits but remain within "
            "permissible limits."
        )
    else:
        status = "MEETS_ASSESSED_LIMITS"
        message = "All assessed chemical parameters meet the selected acceptable limits."

    return {
        "status": status,
        "message": message,
        "parameters_checked": (
            len(BIS_LIMITS) - len(missing_parameters) - len(invalid_parameters)
        ),
        "failed_parameters": failed_parameters,
        "warnings": warnings,
        "missing_parameters": missing_parameters,
        "invalid_parameters": invalid_parameters,
        "microbiological_verified": bool(microbiological_verified),
        "disclaimer": (
            "Preliminary chemical screening only. This does not certify "
            "drinking-water safety or complete BIS compliance."
        ),
    }


@app.get("/")
def home():
    return {
        "message": "Water Quality API is running",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {
        "api_status": "running",
        "classification_model": "loaded",
        "anomaly_models": "loaded",
        "mongodb_connected": False,
        "mysql_connected": check_database_connection(),
    }


@app.get("/api/predictions/recent")
def recent_prediction_records(limit: int = Query(default=10, ge=1, le=100)):
    """List a small set of recent MySQL prediction summaries."""
    try:
        saved_rows = get_recent_prediction_records(limit)
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Recent saved analyses are currently unavailable.",
        ) from None

    records = []
    for saved_row in saved_rows:
        sample = saved_row.get("sample_json")
        prediction = saved_row.get("prediction_json")
        sample = sample if isinstance(sample, dict) else {}
        prediction = prediction if isinstance(prediction, dict) else {}
        drinking_screen = prediction.get("drinking_suitability")
        drinking_screen = drinking_screen if isinstance(drinking_screen, dict) else {}

        records.append({
            "id": saved_row.get("id"),
            "created_at": saved_row.get("created_at"),
            "station_id": sample.get("station_id"),
            "station_name": sample.get("station_name"),
            "year": sample.get("year"),
            "predicted_class": saved_row.get("predicted_class"),
            "confidence": saved_row.get("confidence"),
            "anomaly_status": saved_row.get("anomaly_status"),
            "drinking_suitability_status": drinking_screen.get("status"),
            "source": saved_row.get("source"),
        })

    return {"count": len(records), "data": records}

@app.get("/api/dataset/overview")
def dataset_overview():
    """Summarize historical records from the model-ready project CSV."""
    years = pd.to_numeric(raw_df["year"], errors="coerce").dropna()
    year_from = int(years.min()) if not years.empty else None
    year_to = int(years.max()) if not years.empty else None
    latest_year = year_to
    latest_year_source = "historical"
    try:
        latest_saved = get_recent_prediction_records(limit=1)
        if latest_saved and latest_saved[0].get("created_at"):
            saved_at = pd.to_datetime(latest_saved[0]["created_at"], errors="coerce", utc=True)
            if not pd.isna(saved_at):
                saved_year = int(saved_at.year)
                if latest_year is None or saved_year > latest_year:
                    latest_year = saved_year
                    latest_year_source = "mysql"
    except Exception:
        # Keep the historical overview available when MySQL is offline.
        pass
    quality_classes = sorted(raw_df["wqi_class"].dropna().astype(str).unique().tolist())
    source_types = sorted(raw_df["source_type"].dropna().astype(str).unique().tolist())
    review_groups = sorted(raw_df["review_group"].dropna().astype(str).unique().tolist())
    return {
        "data": {
            "summary": {
                "datasetRecords": int(len(raw_df)),
                "stationCount": int(raw_df["station_id"].nunique()),
                "latestYear": latest_year,
                "latestYearSource": latest_year_source,
            },
            "yearRange": {"from": year_from, "to": year_to},
            "qualityClasses": quality_classes,
            "sourceTypes": source_types,
            "reviewGroups": review_groups,
            "sourceFile": "nwmp_model_ready.csv",
        }
    }


@app.get("/api/dataset/samples")
def dataset_samples(
    query: str = "",
    year: int | None = None,
    quality_class: str | None = None,
    source_type: str | None = None,
    review_group: str | None = None,
    station_id: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
):
    """Return a filtered, paginated view of historical CSV records."""
    filtered = raw_df
    if query.strip():
        search = re.escape(query.strip())
        station_names = filtered["station_name"].fillna("").astype(str)
        station_ids = filtered["station_id"].fillna("").astype(str)
        filtered = filtered[
            station_names.str.contains(search, case=False, regex=True)
            | station_ids.str.contains(search, case=False, regex=True)
        ]
    if station_id:
        filtered = filtered[filtered["station_id"].astype(str) == station_id]
    if year is not None:
        latest_dataset_year = int(pd.to_numeric(raw_df["year"], errors="raise").max())
        if year < 2011 or year > latest_dataset_year:
            raise HTTPException(
                status_code=422,
                detail=f"Year must be between 2011 and {latest_dataset_year}.",
            )
        filtered = filtered[pd.to_numeric(filtered["year"], errors="coerce") == year]
    if quality_class:
        filtered = filtered[filtered["wqi_class"].astype(str) == quality_class]
    if source_type:
        filtered = filtered[filtered["source_type"].astype(str) == source_type]
    if review_group:
        filtered = filtered[filtered["review_group"].astype(str).str.casefold() == review_group.casefold()]

    total = int(len(filtered))
    total_pages = max(1, math.ceil(total / page_size))
    page = min(page, total_pages)
    first = (page - 1) * page_size
    records = []
    for row_id, row in filtered.iloc[first:first + page_size].iterrows():
        records.append({
            "sampleId": str(row_id),
            "station": {
                "id": str(row["station_id"]),
                "name": str(row["station_name"]),
            },
            "year": int(row["year"]),
            "qualityClass": str(row["wqi_class"]),
            "cpcClass": str(row["cpcb_class"]),
            "sourceType": str(row["source_type"]),
            "reviewGroup": str(row["review_group"]),
        })
    return {
        "data": records,
        "pagination": {
            "page": page,
            "pageSize": page_size,
            "total": total,
            "totalPages": total_pages,
        },
    }


@app.get("/api/dataset/samples/{sample_id}")
def dataset_sample_detail(sample_id: str):
    """Return one historical CSV record by its dataset row identifier."""
    if not sample_id.isdigit():
        raise HTTPException(status_code=404, detail="Sample was not found.")
    row_number = int(sample_id)
    if row_number < 0 or row_number >= len(raw_df):
        raise HTTPException(status_code=404, detail="Sample was not found.")

    row = raw_df.iloc[row_number]
    measurements = {}
    for feature in FEATURES:
        value = pd.to_numeric(pd.Series([row[feature]]), errors="coerce").iloc[0]
        measurements[feature] = float(value) if pd.notna(value) else None

    return {"data": {
        "sample_id": sample_id,
        "station_id": str(int(row["station_id"])),
        "station_name": str(row["station_name"]),
        "year": int(row["year"]),
        "wqi_class": str(row["wqi_class"]),
        "cpcb_class": str(row["cpcb_class"]),
        "source_type": str(row["source_type"]),
        "review_group": str(row["review_group"]),
        "measurements": measurements,
    }}


class TrendReportRequest(BaseModel):
    from_year: int
    to_year: int
    station_ids: list[str]
    source_type: str | None = None
    format: str = "json"


def _filter_historical_records(station_ids, from_year, to_year, source_type=None):
    """Select historical CSV rows for one station/year/source scope."""
    selected = raw_df[
        raw_df["station_id"].astype(str).isin(station_ids)
        & (pd.to_numeric(raw_df["year"], errors="coerce") >= from_year)
        & (pd.to_numeric(raw_df["year"], errors="coerce") <= to_year)
    ]
    if source_type:
        selected = selected[selected["source_type"].astype(str) == source_type]
    return selected


def _check_trend_scope(from_year, to_year, station_ids, source_type=None):
    if from_year > to_year:
        raise HTTPException(status_code=400, detail="The start year must not be later than the end year.")
    if not station_ids:
        raise HTTPException(status_code=400, detail="Select at least one station.")
    known_station_ids = set(raw_df["station_id"].dropna().astype(int).astype(str))
    unknown_ids = sorted(set(station_ids) - known_station_ids)
    if unknown_ids:
        raise HTTPException(status_code=404, detail="One or more selected stations were not found.")
    known_sources = set(raw_df["source_type"].dropna().astype(str))
    if source_type and source_type not in known_sources:
        raise HTTPException(status_code=400, detail="The selected water-body type was not found.")


@app.get("/api/stations")
def list_stations(source_type: str | None = None):
    """Return station choices and the years available in the historical CSV."""
    records = raw_df
    if source_type:
        records = records[records["source_type"].astype(str) == source_type]
    stations = []
    for station_id, station_rows in records.groupby("station_id", sort=True):
        years = pd.to_numeric(station_rows["year"], errors="coerce").dropna()
        if years.empty:
            continue
        names = station_rows["station_name"].dropna().astype(str)
        sources = station_rows["source_type"].dropna().astype(str)
        stations.append({
            "station_id": str(int(station_id)),
            "station_name": names.iloc[0] if not names.empty else str(int(station_id)),
            "source_type": sources.iloc[0] if not sources.empty else "unknown",
            "first_year": int(years.min()),
            "last_year": int(years.max()),
            "latest_quality_class": str(
                station_rows.loc[pd.to_numeric(station_rows["year"], errors="coerce").idxmax(), "wqi_class"]
            ) if pd.notna(station_rows.loc[pd.to_numeric(station_rows["year"], errors="coerce").idxmax(), "wqi_class"]) else None,
        })
    return {"data": stations}

@app.get("/api/stations/{station_id}/history")
def station_history(station_id: str):
    """Return observed annual CSV records for one station."""
    if not station_id.isdigit():
        raise HTTPException(status_code=404, detail="Station was not found.")

    selected = raw_df[raw_df["station_id"] == int(station_id)].sort_values("year")
    if selected.empty:
        raise HTTPException(status_code=404, detail="Station was not found.")

    records = []
    for row_index, row in selected.iterrows():
        measurements = {}
        for feature in FEATURES:
            value = pd.to_numeric(pd.Series([row[feature]]), errors="coerce").iloc[0]
            measurements[feature] = float(value) if pd.notna(value) else None

        records.append({
            "sample_id": str(row_index),
            "station_id": str(int(row["station_id"])),
            "station_name": str(row["station_name"]),
            "year": int(row["year"]),
            "wqi_class": str(row["wqi_class"]),
            "cpcb_class": str(row["cpcb_class"]),
            "source_type": str(row["source_type"]),
            "review_group": str(row["review_group"]),
            "measurements": measurements,
        })

    return {"data": records}

@app.get("/api/trends")
def annual_trends(
    station_id: list[str] = Query(..., min_length=1),
    from_year: int = Query(...),
    to_year: int = Query(...),
    parameter: str = Query(...),
    source_type: str | None = None,
):
    """Calculate annual descriptive trends from the historical model-ready CSV."""
    _check_trend_scope(from_year, to_year, station_id, source_type)
    if parameter not in FEATURES:
        raise HTTPException(status_code=400, detail="Select one of the sixteen water-quality parameters.")

    selected = _filter_historical_records(station_id, from_year, to_year, source_type)
    selected = selected.copy()
    selected["year"] = pd.to_numeric(selected["year"], errors="coerce")
    selected[parameter] = pd.to_numeric(selected[parameter], errors="coerce")
    selected = selected.dropna(subset=["year"])
    classes = sorted(raw_df["wqi_class"].dropna().astype(str).unique().tolist())

    record_counts = [
        {"year": int(year), "sample_count": int(count)}
        for year, count in selected.groupby("year", sort=True).size().items()
    ]

    parameter_summary = []
    for year, rows in selected.groupby("year", sort=True):
        values = rows[parameter].dropna()
        parameter_summary.append({
            "year": int(year),
            "median": float(values.median()) if not values.empty else None,
            "q1": float(values.quantile(0.25)) if not values.empty else None,
            "q3": float(values.quantile(0.75)) if not values.empty else None,
            "sample_count": int(values.count()),
        })

    station_series = []
    for selected_station_id, rows in selected.groupby("station_id", sort=True):
        station_names = rows["station_name"].dropna().astype(str)
        annual_values = []
        for year, year_rows in rows.groupby("year", sort=True):
            values = year_rows[parameter].dropna()
            annual_values.append({
                "year": int(year),
                "value": float(values.median()) if not values.empty else None,
            })
        station_series.append({
            "station_id": str(int(selected_station_id)),
            "station_name": station_names.iloc[0] if not station_names.empty else str(int(selected_station_id)),
            "annual_values": annual_values,
        })

    classification_distribution = []
    class_rows = selected.dropna(subset=["wqi_class"])
    for year, year_rows in class_rows.groupby("year", sort=True):
        counts = year_rows["wqi_class"].astype(str).value_counts()
        denominator = int(counts.sum())
        class_counts = {name: int(counts.get(name, 0)) for name in classes}
        class_percentages = {
            name: round(class_counts[name] * 100 / denominator, 2) if denominator else 0.0
            for name in classes
        }
        classification_distribution.append({
            "year": int(year),
            "sample_count": denominator,
            "class_counts": class_counts,
            "class_percentages": class_percentages,
        })

    anomaly_distribution = []
    anomaly_path = BASE / "Advanced_Features" / "explainable_anomaly_results.csv"
    limitations = [
        "These are annual historical observations, not live or seasonal measurements.",
        "Record counts vary by year; a change in sampling coverage is not by itself a change in water quality.",
        "Parameter summaries show the median and interquartile range (25th–75th percentiles) across selected station records. Missing station-years are left as gaps.",
        "WQI/CPCB classes are dataset labels and do not certify drinking-water safety.",
    ]
    if anomaly_path.exists():
        try:
            anomaly_rows = pd.read_csv(anomaly_path)
            required = {"station_id", "year", "source_type", "suggested_split", "consensus_votes"}
            if required.issubset(anomaly_rows.columns):
                anomaly_rows = anomaly_rows[anomaly_rows["suggested_split"].astype(str) == "test"]
                anomaly_rows = anomaly_rows[
                    anomaly_rows["station_id"].astype(str).isin(station_id)
                    & (pd.to_numeric(anomaly_rows["year"], errors="coerce") >= from_year)
                    & (pd.to_numeric(anomaly_rows["year"], errors="coerce") <= to_year)
                ]
                if source_type:
                    anomaly_rows = anomaly_rows[anomaly_rows["source_type"].astype(str) == source_type]
                for year, rows in anomaly_rows.groupby("year", sort=True):
                    votes = pd.to_numeric(rows["consensus_votes"], errors="coerce").dropna().astype(int)
                    anomaly_distribution.append({
                        "year": int(year),
                        "sample_count": int(votes.count()),
                        "vote_counts": {str(vote): int((votes == vote).sum()) for vote in range(4)},
                    })
        except (OSError, ValueError, KeyError):
            anomaly_distribution = []
    if anomaly_distribution:
        anomaly_years = [entry["year"] for entry in anomaly_distribution]
        limitations.append(
            "Anomaly votes use held-out test rows only and are available only for "
            f"{min(anomaly_years)}–{max(anomaly_years)} in the supplied evaluation file; they do not describe full historical anomaly prevalence."
        )
    else:
        limitations.append(
            "No held-out anomaly evaluation rows were available for this station, source type, and year range; no anomaly trend is shown."
        )

    return {
        "data": {
            "date_range": {"from_year": from_year, "to_year": to_year},
            "aggregation_method": "Annual median and interquartile range across the selected station records; class percentages use the year's labeled records.",
            "parameter": parameter,
            "parameter_summary": parameter_summary,
            "record_counts": record_counts,
            "station_series": station_series,
            "classification_distribution": classification_distribution,
            "anomaly_distribution": anomaly_distribution,
            "limitations": limitations,
        }
    }

@app.post("/api/reports")
def generate_annual_report(request: TrendReportRequest):
    """Return a short, data-backed summary for the selected stations and years."""
    _check_trend_scope(request.from_year, request.to_year, request.station_ids, request.source_type)
    if request.format.lower() != "json":
        raise HTTPException(status_code=400, detail="Only JSON reports are supported.")
    selected = _filter_historical_records(
        request.station_ids, request.from_year, request.to_year, request.source_type
    )
    if selected.empty:
        raise HTTPException(status_code=404, detail="No historical records match this scope.")

    yearly_counts = selected.groupby("year", sort=True).size()
    classes = selected["wqi_class"].dropna().astype(str).value_counts()
    class_total = int(classes.sum())
    class_summary = ", ".join(
        f"{name}: {count} ({count * 100 / class_total:.1f}%)"
        for name, count in classes.sort_index().items()
    ) if class_total else "No WQI class labels were available."
    source_label = request.source_type or "all water-body types"
    limitations = [
        "The source is nwmp_model_ready.csv and contains annual historical records, not live measurements.",
        "Yearly record counts reflect sampling coverage and should be considered when comparing class percentages.",
        "WQI/CPCB classes are dataset labels, not drinking-water safety certifications.",
        "No missing years or station records were interpolated.",
    ]
    return {
        "data": {
            "report_id": "WQ-" + datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ"),
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "date_range": {"from_year": request.from_year, "to_year": request.to_year},
            "summary": (
                f"Found {len(selected)} historical records across "
                f"{selected['station_id'].nunique()} stations for {source_label}."
            ),
            "limitations": limitations,
            "sections": [
                {
                    "title": "Yearly sampling coverage",
                    "content": "; ".join(f"{int(year)}: {int(count)} records" for year, count in yearly_counts.items()),
                },
                {
                    "title": "WQI class profile",
                    "content": class_summary,
                },
            ],
        }
    }

def _run_prediction(sample: WaterSample, source: str = "api"):
    try:
        sample_dict = sample.model_dump()
        microbiological_verified = sample_dict.pop("microbiological_verified")

        sample_df = pd.DataFrame(
            [[sample_dict[feature] for feature in FEATURES]],
            columns=FEATURES,
        )

        # 1. Validate clearly invalid input before running ML models.
        # Zero is valid for some individual measurements (for example,
        # a verified zero coliform count), so only an all-zero sample is
        # rejected by this rule. Negative values and pH outside 0-14 are
        # also rejected as invalid measurements.
        invalid_input_reasons = []
        if all(float(sample_dict[feature]) == 0.0 for feature in FEATURES):
            invalid_input_reasons.append("ALL_MEASUREMENTS_ZERO")
        negative_inputs = [
            feature for feature in FEATURES if float(sample_dict[feature]) < 0
        ]
        if negative_inputs:
            invalid_input_reasons.append("NEGATIVE_MEASUREMENTS")
        if not 0.0 <= float(sample_dict["pH"]) <= 14.0:
            invalid_input_reasons.append("PH_OUTSIDE_PHYSICAL_SCALE")

        # Always run the preliminary chemical screen, but do not ask the
        # classifier to label a clearly invalid sample.
        drinking_result = assess_drinking_suitability(
            sample_dict, microbiological_verified
        )

        outside_training_range = []
        for feature in FEATURES:
            value = float(sample_dict[feature])
            lower = train_min[feature]
            upper = train_max[feature]
            if pd.notna(lower) and pd.notna(upper):
                if value < float(lower) or value > float(upper):
                    outside_training_range.append({
                        "parameter": feature,
                        "value": value,
                        "training_min": float(lower),
                        "training_max": float(upper),
                    })

        if invalid_input_reasons:
            invalid_messages = {
                "ALL_MEASUREMENTS_ZERO": (
                    "All 16 measurements are zero. This is not accepted as a "
                    "valid water sample; verify the laboratory readings."
                ),
                "NEGATIVE_MEASUREMENTS": (
                    "One or more measurements are negative; verify the input."
                ),
                "PH_OUTSIDE_PHYSICAL_SCALE": (
                    "pH must be within the conventional 0-14 scale."
                ),
            }
            response = {
                "success": True,
                "water_quality": {
                    "prediction_status": "INVALID_INPUT",
                    "predicted_class": None,
                    "confidence": None,
                    "class_probabilities": {},
                    "review_required": True,
                    "review_reasons": invalid_input_reasons,
                    "message": (
                        "Classification was not performed because the input "
                        "failed basic validation. Correct the measurements and retry."
                    ),
                    "model_output_note": (
                        "No water-quality class was assigned. Invalid input must "
                        "not be interpreted as Excellent, Good, Poor, Unfit, or Very_poor."
                    ),
                },
                "drinking_suitability": drinking_result,
                "anomaly_detection": {
                    "status": "NOT_EVALUATED",
                    "consensus_votes": None,
                    "models": {
                        "isolation_forest": "NOT_EVALUATED",
                        "local_outlier_factor": "NOT_EVALUATED",
                        "one_class_svm": "NOT_EVALUATED",
                    },
                    "chemical_deviation_explanation": [],
                },
                "shap_explanation": {
                    "status": "NOT_RUN",
                    "predicted_class": None,
                    "features": [],
                    "note": "SHAP was not run because the sample failed input validation.",
                },
                "data_quality": {
                    "status": "INVALID_INPUT",
                    "warnings": [invalid_messages[key] for key in invalid_input_reasons],
                    "invalid_input_reasons": invalid_input_reasons,
                    "outside_training_range": outside_training_range,
                },
                "mongodb_saved": False,
            }
            response["mysql_saved"] = save_prediction_record(sample_dict, response, source=source)
            return response

        # 2. Supervised water-quality classification.
        X_classification = rf_imputer.transform(sample_df)
        predicted_encoded = classification_model.predict(X_classification)[0]
        predicted_class = label_encoder.inverse_transform(
            np.array([int(predicted_encoded)])
        )[0]
        probabilities = classification_model.predict_proba(X_classification)[0]

        class_probabilities = {}
        for class_id, probability in zip(
            classification_model.classes_, probabilities
        ):
            class_name = label_encoder.inverse_transform(
                np.array([int(class_id)])
            )[0]
            class_probabilities[str(class_name)] = round(float(probability), 4)

        top_probability = float(max(probabilities))
        sorted_probabilities = sorted(probabilities, reverse=True)
        margin = (
            sorted_probabilities[0] - sorted_probabilities[1]
            if len(sorted_probabilities) > 1 else 1.0
        )

        shap_explanation = explain_sample_class_probability(
            X_classification,
            sample_dict,
            predicted_encoded,
            predicted_class,
            top_probability,
        )

        # 3. Three-model anomaly consensus.
        X_anomaly = if_imputer.transform(sample_df)
        X_anomaly = if_scaler.transform(X_anomaly)

        if_flag = isolation_forest.predict(X_anomaly)[0] == -1
        lof_flag = lof_model.predict(X_anomaly)[0] == -1
        svm_flag = ocsvm_model.predict(X_anomaly)[0] == -1
        votes = sum([if_flag, lof_flag, svm_flag])

        if votes >= 2:
            anomaly_status = "ANOMALY"
        elif votes == 1:
            anomaly_status = "REVIEW_REQUIRED"
        else:
            anomaly_status = "NORMAL"

        # 4. Explain largest deviations from training median in IQR units.
        sample_series = pd.Series(sample_dict)[FEATURES]
        deviations = (
            (sample_series - train_median).abs() / train_iqr
        )
        deviations = pd.to_numeric(
            deviations, errors="coerce"
        ).replace([np.inf, -np.inf], np.nan)
        top_deviations = deviations.dropna().nlargest(5)

        explanation = [
            {
                "parameter": str(name),
                "deviation_score": round(float(value), 4),
            }
            for name, value in top_deviations.items()
        ]

        # 5. Input and training-domain checks.
        warnings = []

        negative = [feature for feature in FEATURES if sample_dict[feature] < 0]
        if negative:
            warnings.append("Negative measurements: " + ", ".join(negative))

        if sample_dict["BOD"] > sample_dict["COD"]:
            warnings.append("BOD is greater than COD; verify input.")

        # pH is expected to be within the conventional 0-14 scale.
        if not 0 <= sample_dict["pH"] <= 14:
            warnings.append("pH is outside the conventional 0-14 measurement scale.")

        # A value outside the training range is a model-domain limitation,
        # not automatically a data-quality error. Keep it visible separately
        # so legitimate individual zero measurements are not labelled invalid.
        model_domain_notes = []
        if outside_training_range:
            for item in outside_training_range:
                model_domain_notes.append(
                    f"{item['parameter']}={item['value']} is outside the observed "
                    f"training range ({item['training_min']} to {item['training_max']}). "
                    "This may be a valid laboratory measurement; interpret the model "
                    "prediction cautiously."
                )

        # The classifier output is retained for transparency, but an
        # out-of-domain, anomalous, or chemically unsuitable sample is flagged
        # for human review. This does not turn an ML class into a safety verdict.
        review_reasons = []
        if outside_training_range:
            review_reasons.append("OUTSIDE_TRAINING_RANGE")
        if anomaly_status == "ANOMALY":
            review_reasons.append("ANOMALY_DETECTED")
        if drinking_result["status"] == "NOT_SUITABLE":
            review_reasons.append("CHEMICAL_SCREENING_NOT_SUITABLE")
        if drinking_result["status"] == "INSUFFICIENT_DATA":
            review_reasons.append("DRINKING_SUITABILITY_INSUFFICIENT_DATA")
        if negative:
            review_reasons.append("NEGATIVE_MEASUREMENTS")
        if sample_dict["BOD"] > sample_dict["COD"]:
            review_reasons.append("BOD_GREATER_THAN_COD")

        confidence_review = bool(
            top_probability < 0.60 or margin < 0.15
        )
        if confidence_review:
            review_reasons.append("LOW_MODEL_CONFIDENCE_OR_MARGIN")

        review_required = bool(review_reasons)

        response = {
            "success": True,
            "water_quality": {
                "predicted_class": str(predicted_class),
                "confidence": round(top_probability, 4),
                "class_probabilities": class_probabilities,
                "review_required": review_required,
                "review_reasons": review_reasons,
                "model_output_note": (
                    "The predicted class is the classifier output, not a drinking-water "
                    "safety certification. Review is required when input is outside the "
                    "training range, anomaly detection flags the sample, or chemical "
                    "screening is unsuitable or incomplete."
                ),
            },
            "shap_explanation": shap_explanation,
            "drinking_suitability": drinking_result,
            "anomaly_detection": {
                "status": anomaly_status,
                "consensus_votes": int(votes),
                "models": {
                    "isolation_forest": "ANOMALY" if if_flag else "NORMAL",
                    "local_outlier_factor": "ANOMALY" if lof_flag else "NORMAL",
                    "one_class_svm": "ANOMALY" if svm_flag else "NORMAL",
                },
                "chemical_deviation_explanation": explanation,
            },
            "data_quality": {
                "status": "REQUIRES_REVIEW" if warnings else "PASS",
                "warnings": warnings,
                "outside_training_range": outside_training_range,
                "model_domain_status": (
                    "OUTSIDE_TRAINING_RANGE" if outside_training_range else "WITHIN_TRAINING_RANGE"
                ),
                "model_domain_note": (
                    "One or more values are outside the observed training-data range. "
                    "This is a model extrapolation warning, not proof that the laboratory "
                    "measurement is invalid." if outside_training_range else
                    "All values are within the observed training-data range."
                ),
                "model_domain_notes": model_domain_notes,
            },
            "mongodb_saved": False,
        }
        response["mysql_saved"] = save_prediction_record(sample_dict, response, source=source)
        return response
    except Exception:
        raise HTTPException(status_code=500, detail="The prediction could not be completed.")


@app.post("/predict")
def predict_water_quality(sample: WaterSample):
    """Run the existing classifier, anomaly detectors, screening, and save pipeline."""
    return _run_prediction(sample, source="api")


MAX_IMPORT_BYTES = 5 * 1024 * 1024
MAX_IMPORT_ROWS = 1000


def _parse_csv_boolean(value: str, row_number: int) -> bool:
    normalized = value.strip().casefold()
    if normalized in {"true", "1", "yes"}:
        return True
    if normalized in {"false", "0", "no", ""}:
        return False
    raise ValueError(f"row {row_number}: microbiological_verified must be true or false")


@app.post("/samples/import")
async def import_samples(file: UploadFile = File(...)):
    """Validate a small CSV and run each accepted row through the prediction pipeline."""
    if not file.filename or Path(file.filename).suffix.casefold() != ".csv":
        raise HTTPException(status_code=400, detail="Upload a .csv file.")

    contents = await file.read(MAX_IMPORT_BYTES + 1)
    if len(contents) > MAX_IMPORT_BYTES:
        raise HTTPException(status_code=413, detail="CSV files must be 5 MB or smaller.")
    try:
        decoded = contents.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(decoded, newline=""))
    except (UnicodeDecodeError, csv.Error):
        raise HTTPException(status_code=400, detail="The CSV file could not be read as UTF-8.")

    headers = reader.fieldnames or []
    optional_columns = {"station_id", "station_name", "year", "microbiological_verified"}
    missing_headers = [feature for feature in FEATURES if feature not in headers]
    unexpected_headers = [header for header in headers if header not in set(FEATURES) | optional_columns]
    if len(headers) != len(set(headers)):
        raise HTTPException(status_code=400, detail="CSV column names must be unique.")
    if missing_headers:
        raise HTTPException(status_code=400, detail="CSV is missing required model parameter columns.")
    if unexpected_headers:
        raise HTTPException(status_code=400, detail="CSV has unsupported column names.")

    rows = list(reader)
    if len(rows) > MAX_IMPORT_ROWS:
        raise HTTPException(status_code=413, detail="CSV files may contain at most 1,000 rows.")

    row_errors = []
    row_results = []
    imported = 0
    current_year = datetime.now().year
    for row_number, row in enumerate(rows, start=2):
        try:
            if None in row:
                raise ValueError("row contains more values than the header")
            input_data = {}
            for feature in FEATURES:
                raw_value = (row.get(feature) or "").strip()
                if not raw_value:
                    raise ValueError(f"{feature} is required")
                value = float(raw_value)
                if not math.isfinite(value):
                    raise ValueError(f"{feature} must be a finite number")
                if value < 0:
                    raise ValueError(f"{feature} cannot be negative")
                input_data[feature] = value

            if row.get("year", "").strip():
                raw_year = row["year"].strip()
                if not re.fullmatch(r"\d{4}", raw_year):
                    raise ValueError("year must be an integer")
                year = int(raw_year)
                if year < 2011 or year > current_year:
                    raise ValueError(f"year must be between 2011 and {current_year}")
                input_data["year"] = year
            if row.get("station_id", "").strip():
                input_data["station_id"] = row["station_id"].strip()
            if row.get("station_name", "").strip():
                input_data["station_name"] = row["station_name"].strip()
            input_data["microbiological_verified"] = _parse_csv_boolean(
                row.get("microbiological_verified", ""), row_number
            )
            sample = WaterSample.model_validate(input_data)
            prediction = _run_prediction(sample, source="csv_import")
            if prediction.get("mysql_saved") is not True:
                raise ValueError("prediction could not be saved to MySQL")
            imported += 1
            row_results.append({
                "row_number": row_number,
                "predicted_class": prediction.get("water_quality", {}).get("predicted_class"),
                "confidence": prediction.get("water_quality", {}).get("confidence"),
                "anomaly_status": prediction.get("anomaly_detection", {}).get("status"),
            })
        except Exception as error:
            message = str(error) if isinstance(error, ValueError) else "prediction could not be completed"
            row_errors.append({"row_number": row_number, "reason": message})

    return {
        "total_rows": len(rows),
        "imported": imported,
        "rejected": len(row_errors),
        "row_errors": row_errors,
        "results": row_results,
    }

FRONTEND_DIR = BASE / "User Interface Jal Pragya"
app.mount("/ui", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
