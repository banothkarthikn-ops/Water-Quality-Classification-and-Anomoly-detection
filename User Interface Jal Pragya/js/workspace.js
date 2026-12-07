import { api } from "./api.js?v=recent-db-1";
import { config } from "./config.js?v=jalpragya-api-1";
import { getCurrentUser, onAccessChange } from "./access.js?v=access-layer-3";
import { verifiedStationCoordinates, stationCoordinateSource } from "./station-coordinate-data.js";

const PARAMETER_FILE_URL = new URL("./parameters.json", import.meta.url);
let stationMap = null;
let stationMarkerLayer = null;
let stationTileLayer = null;

const state = {
  parameters: [],
  parametersLoaded: false,
  stations: [],
  stationsLoaded: false,
  stationsLoading: false,
  stationPage: 1,
  stationSearch: "",
  samplesLoading: false,
  recentPredictionsLoading: false,
  samplePage: 1,
  latestSampleYear: null,
  sampleTotalPages: 1,
  sampleTotal: 0,
  selectedSampleId: null,
  sampleDetailLoaded: false,
  sampleSubmitting: false,
  analysisSubmitting: false,
  csvImporting: false,
  reviewSubmitting: false,
  publicationSubmitting: false,
  sampleValidationShown: false,
  analysisValidationShown: false
};

const elements = {
  stationsTab: document.querySelector("#tab-samples"),
  analysisTab: document.querySelector("#tab-analysis"),
  stationSearch: document.querySelector("#station-search"),
  stationState: document.querySelector("#station-state"),
  stationResultCount: document.querySelector("#station-result-count"),
  stationTableHead: document.querySelector("#station-table-head"),
  stationTableBody: document.querySelector("#station-table-body"),
  stationPageSummary: document.querySelector("#station-page-summary"),
  stationPageIndicator: document.querySelector("#station-page-indicator"),
  stationPagePrevious: document.querySelector("#station-page-prev"),
  stationPageNext: document.querySelector("#station-page-next"),
  stationHistoryPanel: document.querySelector("#station-history-panel"),
  stationHistoryState: document.querySelector("#station-history-state"),
  stationHistoryRecord: document.querySelector("#station-history-record"),
  sampleFiltersForm: document.querySelector("#sample-filters-form"),
  sampleFilterStation: document.querySelector("#sample-filter-station"),
  sampleFilterYear: document.querySelector("#sample-filter-year"),
  sampleFilterYearError: document.querySelector("#sample-filter-year-error"),
  sampleFilterSourceType: document.querySelector("#sample-filter-source-type"),
  sampleFilterQuality: document.querySelector("#sample-filter-predicted-class"),
  sampleFilterReview: document.querySelector("#sample-filter-review"),
  samplesState: document.querySelector("#samples-state"),
  sampleResultCount: document.querySelector("#workspace-sample-count"),
  samplesTableHead: document.querySelector("#samples-table-head"),
  samplesTableBody: document.querySelector("#workspace-samples-body"),
  samplesPageSummary: document.querySelector("#samples-page-summary"),
  samplesPageIndicator: document.querySelector("#samples-page-indicator"),
  samplesPagePrevious: document.querySelector("#samples-page-prev"),
  samplesPageNext: document.querySelector("#samples-page-next"),
  recentPredictionsState: document.querySelector("#recent-predictions-state"),
  recentPredictionsCount: document.querySelector("#recent-predictions-count"),
  recentPredictionsBody: document.querySelector("#recent-predictions-body"),
  recentPredictionsRefresh: document.querySelector("#recent-predictions-refresh"),
  sampleForm: document.querySelector("#new-sample-form"),
  sampleStation: document.querySelector("#new-sample-station"),
  sampleYear: document.querySelector("#new-sample-year"),
  sampleMicrobiologicalVerified: document.querySelector("#sample-microbiological-verified"),
  analysisMicrobiologicalVerified: document.querySelector("#analysis-microbiological-verified"),
  sampleParameterSlots: document.querySelector("#sample-parameter-slots"),
  sampleValidationState: document.querySelector("#sample-validation-state"),
  sampleApiState: document.querySelector("#sample-api-state"),
  sampleSubmit: document.querySelector("#new-sample-submit"),
  sampleCsvFile: document.querySelector("#sample-csv-file"),
  sampleCsvImport: document.querySelector("#sample-csv-import"),
  sampleCsvState: document.querySelector("#sample-csv-state"),
  sampleCsvProgress: document.querySelector("#sample-csv-progress"),
  sampleCsvResults: document.querySelector("#sample-csv-results"),
  sampleAnalysisResults: document.querySelector("#sample-analysis-results"),
  mapState: document.querySelector("#map-state"),
  mapCanvas: document.querySelector("#station-map"),
  mapTileState: document.querySelector("#map-tile-state"),
  analysisForm: document.querySelector("#analysis-form"),
  analysisParameterSlots: document.querySelector("#analysis-parameter-slots"),
  analysisValidationState: document.querySelector("#analysis-validation-state"),
  analysisApiState: document.querySelector("#analysis-api-state"),
  analysisSubmit: document.querySelector("#analysis-submit"),
  analysisResults: document.querySelector("#analysis-results"),
  sampleDetailState: document.querySelector("#sample-detail-state"),
  sampleDetailSummary: document.querySelector("#sample-detail-summary"),
  sampleDetailRecord: document.querySelector("#sample-detail-record"),
  investigationState: document.querySelector("#investigation-state"),
  investigationRecord: document.querySelector("#investigation-record"),
  publicationState: document.querySelector("#publication-state"),
  publicationRecord: document.querySelector("#publication-record"),
  reviewForm: document.querySelector("#sample-review-form"),
  reviewerNameField: document.querySelector("#reviewer-name-field"),
  reviewerName: document.querySelector("#reviewer-name"),
  reviewCategory: document.querySelector("#review-category"),
  reviewNotes: document.querySelector("#review-notes"),
  reviewFollowUp: document.querySelector("#review-follow-up"),
  reviewState: document.querySelector("#review-state"),
  reviewSubmit: document.querySelector("#review-submit"),
  publicationApprove: document.querySelector("#publication-approve"),
  publicationReject: document.querySelector("#publication-reject")
};

function setState(element, type, message, retry) {
  element.replaceChildren();
  element.dataset.state = type;
  element.setAttribute("aria-busy", String(type === "loading"));
  element.hidden = !message;
  if (!message) return;

  const text = document.createElement("span");
  text.textContent = message;
  element.append(text);

  if (retry) {
    const button = document.createElement("button");
    button.className = "btn btn-sm btn-outline-secondary state-retry";
    button.type = "button";
    button.textContent = "Try again";
    button.addEventListener("click", retry);
    element.append(button);
  }
}

function getResponseData(response) {
  if (response && typeof response === "object" && Object.prototype.hasOwnProperty.call(response, "data")) {
    return response.data;
  }
  return response;
}

function getResponseRecords(response, screenName) {
  const data = getResponseData(response);
  const records = Array.isArray(data) ? data : null;
  if (!records || records.some((record) => !record || typeof record !== "object" || Array.isArray(record))) {
    throw new Error(`The API returned an unexpected ${screenName} response. Check docs/API_CONTRACT.md.`);
  }
  return records;
}

function formatValue(value) {
  if (value === undefined) return "Not returned by API";
  if (value === null) return "Not reported by API";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

// Clean station spelling only in visible labels; IDs and original names stay unchanged for API and map matching.
function displayStationName(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\bB\s*\/\s*w\b/gi, "Borewell")
    .replace(/\bBore\s+well\b/gi, "Borewell")
    .replace(/\bBorwell\b/gi, "Borewell")
    .replace(/\bBrowell\b/gi, "Borewell")
    .replace(/\bBroewell\b/gi, "Borewell")
    .replace(/\bBro\s+L\b/gi, "Borewell")
    .replace(/\bBrovel\b/gi, "Borewell")
    .replace(/\bBorvel\b/gi, "Borewell");
}

function displayWaterQualityClass(value) {
  return String(value || "Not available").trim().replace(/_/g, " ");
}

function displayCpcbClass(value) {
  const labels = {
    A: "A — drinking water after disinfection",
    B: "B — organized outdoor bathing",
    C: "C — drinking water after conventional treatment",
    D_E: "D/E (merged)"
  };
  const code = String(value || "").trim();
  return labels[code] || (code || "Not available");
}

function displaySourceType(value) {
  const words = String(value || "Not available").trim().replace(/_/g, " ");
  if (words.toLowerCase() === "lake reservoir") return "Lake / reservoir";
  return words.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function displayReviewGroup(value) {
  return String(value || "Not available").trim().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatApiValue(key, value) {
  if (["source_type", "sourceType"].includes(key) && typeof value === "string") {
    return displaySourceType(value);
  }
  if (["review_group", "reviewGroup"].includes(key) && typeof value === "string") {
    return displayReviewGroup(value);
  }
  if (["station_name", "stationName", "station"].includes(key) && typeof value === "string") {
    return displayStationName(value);
  }
  if (["latest_quality_class", "wqi_class", "quality_class", "qualityClass"].includes(key) && typeof value === "string") {
    return displayWaterQualityClass(value);
  }
  if (["cpcb_class", "cpcClass"].includes(key) && typeof value === "string") {
    return displayCpcbClass(value);
  }
  return formatValue(value);
}

const API_FIELD_LABELS = Object.freeze({
  sample_id: "Sample ID",
  sampleId: "Sample ID",
  station_id: "Station ID",
  stationId: "Station ID",
  station_name: "Station name",
  stationName: "Station name",
  source_type: "Source type",
  sourceType: "Source type",
  first_year: "First year",
  firstYear: "First year",
  last_year: "Last year",
  lastYear: "Last year",
  wqi_class: "Water Quality class",
  qualityClass: "Water Quality class",
  cpcb_class: "CPCB class",
  cpcClass: "CPCB class",
  review_group: "Review group",
  reviewGroup: "Review group",
  year: "Year"
});

function labelForApiField(key) {
  if (API_FIELD_LABELS[key]) return API_FIELD_LABELS[key];
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function getRecordKeys(records) {
  return [...new Set(records.flatMap((record) => Object.keys(record)))];
}

function renderEmptyTable(head, body, message, actionLabel = "") {
  head.replaceChildren();
  body.replaceChildren();
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = Math.max(1, actionLabel ? 2 : 1);
  cell.className = "empty-cell";
  const title = document.createElement("p");
  title.className = "empty-state-title";
  title.textContent = message;
  cell.append(title);
  row.append(cell);
  body.append(row);
}

function renderDynamicTable(head, body, records, idField, actionLabel, actionAttribute) {
  const keys = getRecordKeys(records);
  const headerRow = document.createElement("tr");
  keys.forEach((key) => {
    const heading = document.createElement("th");
    heading.scope = "col";
    heading.textContent = labelForApiField(key);
    headerRow.append(heading);
  });
  const actionHeading = document.createElement("th");
  actionHeading.scope = "col";
  actionHeading.textContent = "ACTIONS";
  headerRow.append(actionHeading);
  head.replaceChildren(headerRow);
  body.replaceChildren();

  records.forEach((record) => {
    const row = document.createElement("tr");
    keys.forEach((key) => {
      const cell = document.createElement("td");
      cell.textContent = formatApiValue(key, record[key]);
      row.append(cell);
    });

    const actionCell = document.createElement("td");
    const actionButton = document.createElement("button");
    actionButton.className = "btn btn-sm btn-outline-primary";
    actionButton.type = "button";
    actionButton.textContent = actionLabel;
    actionButton.disabled = typeof record[idField] !== "string" || record[idField] === "";
    if (!actionButton.disabled) actionButton.dataset[actionAttribute] = record[idField];
    actionCell.append(actionButton);
    row.append(actionCell);
    body.append(row);
  });
}

function renderDynamicRecord(container, record) {
  container.replaceChildren();
  if (!record || typeof record !== "object") return;

  const records = Array.isArray(record) ? record : [record];
  records.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const list = document.createElement("dl");
    list.className = "dynamic-record-list";
    Object.entries(item).forEach(([key, value]) => {
      const entry = document.createElement("div");
      const term = document.createElement("dt");
      term.textContent = labelForApiField(key);
      const description = document.createElement("dd");
      description.textContent = formatApiValue(key, value);
      entry.append(term, description);
      list.append(entry);
    });
    container.append(list);
  });
}

function addResultCard(container, label, value) {
  const card = document.createElement("article");
  card.className = "analysis-result-item";
  const heading = document.createElement("h3");
  heading.textContent = label;
  const content = document.createElement("p");
  content.textContent = value;
  card.append(heading, content);
  container.append(card);
}

function renderShapExplanation(container, explanation) {
  const card = document.createElement("article");
  card.className = "analysis-result-item shap-explanation";
  const heading = document.createElement("h3");
  heading.textContent = "SHAP explanation";
  card.append(heading);

  const note = document.createElement("p");
  if (!explanation || explanation.status !== "AVAILABLE") {
    note.textContent = explanation?.note || "No SHAP explanation was returned.";
    card.append(note);
    container.append(card);
    return;
  }

  note.textContent = `${explanation.note} Predicted class: ${explanation.predicted_class}. ` +
    `Baseline probability: ${explanation.baseline_probability}; sample probability: ${explanation.predicted_probability}.`;
  card.append(note);

  const table = document.createElement("table");
  table.className = "table table-sm";
  const headings = ["Measurement", "Input value", "SHAP contribution", "Effect"];
  const header = document.createElement("tr");
  headings.forEach((label) => {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    header.append(cell);
  });
  const tableHead = document.createElement("thead");
  tableHead.append(header);
  table.append(tableHead);

  const tableBody = document.createElement("tbody");
  explanation.features.forEach((feature) => {
    const row = document.createElement("tr");
    [feature.parameter, feature.measured_value, feature.contribution, feature.direction]
      .forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = String(value);
        row.append(cell);
      });
    tableBody.append(row);
  });
  table.append(tableBody);
  card.append(table);
  container.append(card);
}

function appendResultSummary(container, response, { historicalRecord = false } = {}) {
  const data = getResponseData(response);
  const lines = [];
  const waterQuality = data?.water_quality;
  const legacyClassification = data?.classification || data?.analysis?.classification;
  const predictedClass = waterQuality?.predicted_class ?? legacyClassification?.qualityClass;
  const probabilities = waterQuality?.class_probabilities ?? legacyClassification?.classProbabilities;
  const confidence = waterQuality?.confidence;

  if (typeof predictedClass === "string" && predictedClass.trim()) {
    const confidenceText = Number.isFinite(confidence)
      ? ` (model confidence score: ${confidence})`
      : "";    lines.push(`Predicted dataset class: ${predictedClass}${confidenceText}.`);
  } else if (historicalRecord && typeof data?.wqi_class === "string") {
    lines.push(`Historical dataset WQI label: ${displayWaterQualityClass(data.wqi_class)}.`);
  }

  if (probabilities && typeof probabilities === "object" && !Array.isArray(probabilities)) {
    const entries = Object.entries(probabilities)
      .filter(([, value]) => Number.isFinite(value))
      .map(([label, value]) => `${label} ${value}`);
    if (entries.length) lines.push(`Class probabilities returned: ${entries.join(", ")}.`);
  }

  const anomaly = data?.anomaly_detection || data?.anomaly || data?.analysis?.anomaly;
  const votes = anomaly?.consensus_votes ?? anomaly?.voteCount;
  const consensus = anomaly?.status ?? anomaly?.consensus;
  if (Number.isFinite(votes) || (typeof consensus === "string" && consensus)) {
    const parts = [];
    if (Number.isFinite(votes)) parts.push(`${votes} vote${votes === 1 ? "" : "s"}`);
    if (typeof consensus === "string" && consensus) parts.push(`status: ${consensus}`);
    lines.push(`Anomaly result returned: ${parts.join("; ")}.`);
  }

  const screeningStatus = data?.drinking_suitability?.status ?? data?.screening?.status;
  if (typeof screeningStatus === "string" && screeningStatus) {
    lines.push(`Drinking suitability status: ${screeningStatus}.`);
  }

  const warningLists = [data?.drinking_suitability?.warnings, data?.data_quality?.warnings, data?.warnings]
    .filter(Array.isArray);
  if (warningLists.length) {
    const warningLabels = [...new Set(warningLists.flat().map((warning) => {
      if (typeof warning === "string") return warning;
      return typeof warning?.parameter === "string" ? warning.parameter : "";
    }).filter(Boolean))];
    lines.push(warningLabels.length
      ? `Warnings returned: ${warningLabels.join(", ")}.`
      : "The API returned no named warnings.");
  }

  if (!lines.length) lines.push("No summary fields were returned for this record.");
  lines.push("This is a screening result, not a laboratory or regulatory certification.");

  const card = document.createElement("article");
  card.className = "analysis-result-item analysis-result-summary";
  card.setAttribute("aria-labelledby", `result-summary-heading-${container.id}`);
  const heading = document.createElement("h3");
  heading.id = `result-summary-heading-${container.id}`;
  heading.textContent = "Result summary";
  card.append(heading);
  lines.forEach((line) => {
    const paragraph = document.createElement("p");
    paragraph.textContent = line;
    card.append(paragraph);
  });
  container.replaceChildren(card);
}
function renderAnalysisResults(container, response) {
  const responseData = getResponseData(response);
  if (responseData === null || responseData === undefined) {
    setState(container, "empty", "No analysis results were returned by the API.");
    return;
  }
  if (typeof responseData !== "object" || Array.isArray(responseData)) {
    throw new Error("The API returned an unexpected analysis response.");
  }

  // The FastAPI /predict response uses these fields directly.
  if (responseData.water_quality || responseData.anomaly_detection) {
    const waterQuality = responseData.water_quality || {};
    const anomaly = responseData.anomaly_detection || {};
    const drinking = responseData.drinking_suitability || {};
    const dataQuality = responseData.data_quality || {};
    container.replaceChildren();
    container.dataset.state = "ready";
    container.hidden = false;
    container.setAttribute("aria-busy", "false");
    appendResultSummary(container, responseData);
    addResultCard(container, "Classification", formatValue(waterQuality.predicted_class ?? waterQuality.prediction_status));
    addResultCard(container, "Confidence", formatValue(waterQuality.confidence));
    addResultCard(container, "Class probabilities", formatValue(waterQuality.class_probabilities));
    addResultCard(container, "Anomaly status", formatValue(anomaly.status));
    addResultCard(container, "Anomaly votes", formatValue(anomaly.consensus_votes));
    addResultCard(container, "Anomaly models", formatValue(anomaly.models));
    addResultCard(container, "Chemical deviations", formatValue(anomaly.chemical_deviation_explanation));
    renderShapExplanation(container, responseData.shap_explanation);
    addResultCard(container, "Drinking-water screening", formatValue(drinking.status));
    addResultCard(container, "Microbiologically verified by a lab", drinking.microbiological_verified === true ? "Yes" : drinking.microbiological_verified === false ? "No" : "Not returned");
    addResultCard(container, "Screening warnings", formatValue(drinking.warnings));
    addResultCard(container, "Data quality", formatValue(dataQuality.status));
    addResultCard(container, "Saved to MySQL", responseData.mysql_saved === true ? "Yes" : "No");
    return;
  }

  const result = responseData && Object.prototype.hasOwnProperty.call(responseData, "analysis")
    ? responseData.analysis
    : responseData;
  if (result === null || result === undefined) {
    setState(container, "empty", "No analysis results were returned by the API.");
    return;
  }
  if (typeof result !== "object" || Array.isArray(result)) {
    throw new Error("The API returned an unexpected analysis response. Check docs/API_CONTRACT.md.");
  }
  if (!Object.keys(result).length) {
    setState(container, "empty", "No analysis results were returned by the API.");
    return;
  }

  const classification = result.classification;
  const anomaly = result.anomaly;
  const screening = result.screening;
  const detectors = anomaly?.detectors;
  const probabilities = classification?.classProbabilities;
  const unusualParameters = anomaly?.topUnusualParameters;
  const warnings = result.warnings;

  container.replaceChildren();
  container.dataset.state = "ready";
  container.hidden = false;
  container.setAttribute("aria-busy", "false");
  if (config.demoMode) {
    const demoLabel = document.createElement("p");
    demoLabel.className = "text-warning fw-semibold";
    demoLabel.textContent = "Demo result — canned interface example; no model was run.";
    container.append(demoLabel);
  }
  appendResultSummary(container, result);
  addResultCard(container, "Classification", formatValue(classification?.qualityClass));
  addResultCard(container, "Class probabilities", formatValue(probabilities));
  addResultCard(container, "Isolation Forest", formatValue(detectors?.isolationForest));
  addResultCard(container, "LOF", formatValue(detectors?.lof));
  addResultCard(container, "One-Class SVM", formatValue(detectors?.oneClassSvm));
  addResultCard(container, "Anomaly vote count", formatValue(anomaly?.voteCount));
  addResultCard(container, "Anomaly consensus", formatValue(anomaly?.consensus));
  addResultCard(container, "Top unusual parameters", formatValue(unusualParameters));
  addResultCard(container, "Drinking-water screening", formatValue(screening));
  addResultCard(
    container,
    "Data-quality warnings",
    warnings === undefined ? "Not returned by API" : formatValue(warnings)
  );
}

function hasAnalysisPayload(response) {
  const responseData = getResponseData(response);
  const result = responseData && Object.prototype.hasOwnProperty.call(responseData, "analysis")
    ? responseData.analysis
    : responseData;
  return Boolean(result && typeof result === "object" && !Array.isArray(result) && Object.keys(result).length);
}

function createParameterInput(parameter, formKind, index) {
  const slot = document.createElement("div");
  slot.className = "parameter-slot";

  const label = document.createElement("label");
  label.htmlFor = `${formKind}-parameter-${index}`;
  label.textContent = parameter.label;

  const input = document.createElement("input");
  input.id = label.htmlFor;
  input.name = parameter.key;
  input.className = "form-control";
  input.type = "number";
  input.min = "0";
  input.step = "any";
  input.required = true;
  input.dataset.parameterKey = parameter.key;
  input.dataset.parameterLabel = parameter.label;
  if (parameter.key === "pH") input.max = "14";

  const unit = document.createElement("span");
  unit.className = "parameter-unit";
  unit.textContent = parameter.unit;
  if (parameter.unitTooltip) {
    const info = document.createElement("abbr");
    info.className = "parameter-assumption";
    info.title = parameter.unitTooltip;
    info.setAttribute("aria-label", parameter.unitTooltip);
    info.textContent = " ⓘ";
    unit.append(info);
  }

  const error = document.createElement("span");
  error.className = "parameter-error";
  error.id = `${formKind}-parameter-error-${index}`;
  input.setAttribute("aria-describedby", error.id);
  slot.append(label, input, unit, error);
  input.addEventListener("input", updateFormControls);
  return slot;
}

function renderParameterInputs() {
  const sampleFragment = document.createDocumentFragment();
  const analysisFragment = document.createDocumentFragment();

  state.parameters.forEach((parameter, index) => {
    sampleFragment.append(createParameterInput(parameter, "sample", index));
    analysisFragment.append(createParameterInput(parameter, "analysis", index));
  });
  elements.sampleParameterSlots.replaceChildren(sampleFragment);
  elements.analysisParameterSlots.replaceChildren(analysisFragment);
  updateFormControls();
}

function validateParameterForm(form, stateElement, showMessages = false) {
  const missing = [];
  const invalid = [];
  const inputs = [...form.querySelectorAll("[data-parameter-key]")];

  inputs.forEach((input) => {
    const rawValue = input.value.trim();
    const value = input.valueAsNumber;
    let message = "";
    if (rawValue === "" && !input.validity.badInput) {
      missing.push(input.dataset.parameterLabel);
      message = "Required";
    } else if (
      input.validity.badInput ||
      !Number.isFinite(value) ||
      value < 0 ||
      (input.dataset.parameterKey === "pH" && value > 14)
    ) {
      invalid.push(input.dataset.parameterLabel);
      message = input.dataset.parameterKey === "pH" && Number.isFinite(value) && (value < 0 || value > 14)
        ? "pH must be between 0 and 14."
        : "Enter a non-negative number.";
    }

    input.setAttribute("aria-invalid", String(showMessages && Boolean(message)));
    const error = document.getElementById(input.getAttribute("aria-describedby"));
    error.textContent = showMessages ? message : "";
  });

  const valid = inputs.length === 16 && missing.length === 0 && invalid.length === 0;
  if (showMessages && (missing.length || invalid.length)) {
    const messages = [];
    if (missing.length) messages.push(`Missing: ${missing.join(", ")}.`);
    if (invalid.length) messages.push(`Invalid: ${invalid.join(", ")}.`);
    setState(stateElement, "error", messages.join(" "));
  } else if (showMessages && valid) {
    setState(stateElement, "ready", "All required parameter values are valid.");
  } else {
    setState(stateElement, "", "");
  }
  return { valid, missing, invalid };
}

function validateSampleMetadata() {
  const missing = [];
  const invalid = [];
  const stationId = elements.sampleStation.value;
  const yearValue = elements.sampleYear.value.trim();
  const year = elements.sampleYear.valueAsNumber;
  if (!stationId) missing.push("Station");
  if (!yearValue) missing.push("Year");
  else if (!Number.isInteger(year)) invalid.push("Year");
  return { valid: missing.length === 0 && invalid.length === 0, missing, invalid, stationId, year };
}

function updateFormControls() {
  if (!state.parametersLoaded) {
    elements.sampleSubmit.disabled = true;
    elements.analysisSubmit.disabled = true;
    return;
  }

  const sampleMeasurements = validateParameterForm(
    elements.sampleForm,
    elements.sampleValidationState,
    state.sampleValidationShown
  );
  const sampleMetadata = validateSampleMetadata();
  const sampleValid = sampleMeasurements.valid && sampleMetadata.valid;
  elements.sampleSubmit.disabled = !sampleValid || state.sampleSubmitting;
  if (state.sampleValidationShown) {
    const summary = formatValidationSummary(sampleMeasurements, sampleMetadata);
    setState(
      elements.sampleValidationState,
      sampleValid ? "ready" : "error",
      summary
    );
  }

  const analysisValid = validateParameterForm(
    elements.analysisForm,
    elements.analysisValidationState,
    state.analysisValidationShown
  ).valid;
  elements.analysisSubmit.disabled = !analysisValid || state.analysisSubmitting;
}

function collectMeasurements(form) {
  return Object.fromEntries(
    [...form.querySelectorAll("[data-parameter-key]")]
      .map((input) => [input.dataset.parameterKey, input.valueAsNumber])
  );
}

function formatValidationSummary(validation, metadata) {
  const missing = [...validation.missing, ...metadata.missing];
  const invalid = [...validation.invalid, ...metadata.invalid];
  const messages = [];
  if (missing.length) messages.push(`Missing: ${missing.join(", ")}.`);
  if (invalid.length) messages.push(`Invalid: ${invalid.join(", ")}.`);
  if (!messages.length) messages.push("All required values are valid.");
  return messages.join(" ");
}

function showFormValidation(form, stateElement, includeSampleMetadata) {
  if (includeSampleMetadata) state.sampleValidationShown = true;
  else state.analysisValidationShown = true;
  const parameterValidation = validateParameterForm(form, stateElement, true);
  const metadata = includeSampleMetadata ? validateSampleMetadata() : { valid: true, missing: [], invalid: [] };
  const summary = formatValidationSummary(parameterValidation, metadata);
  if (parameterValidation.missing.length || parameterValidation.invalid.length || metadata.missing.length || metadata.invalid.length) {
    setState(stateElement, "error", summary);
  } else {
    setState(stateElement, "ready", summary);
  }
  return parameterValidation.valid && metadata.valid;
}


async function loadSampleFilterOptions() {
  try {
    const data = getResponseData(await api.getDatasetOverview());
    const sourceTypes = data?.sourceTypes || [];
    const qualityClasses = data?.qualityClasses || [];
    const reviewGroups = data?.reviewGroups || [];
    const readableOptionLabel = (value, kind) => {
      if (kind === "quality") return displayWaterQualityClass(value);
      const words = String(value || "").trim().replace(/_/g, " ");
      if (kind === "source" && words.toLowerCase() === "lake reservoir") return "Lake / reservoir";
      return words.replace(/\b\w/g, (letter) => letter.toUpperCase());
    };
    const fillSelect = (select, firstLabel, values, kind) => {
      const previous = select.value;
      select.replaceChildren(new Option(firstLabel, ""), ...values.map((value) => new Option(readableOptionLabel(value, kind), value)));
      if ([...select.options].some((option) => option.value === previous)) select.value = previous;
    };
    fillSelect(elements.sampleFilterSourceType, "All types", sourceTypes, "source");
    fillSelect(elements.sampleFilterQuality, "All classes", qualityClasses, "quality");
    fillSelect(elements.sampleFilterReview, "All review groups", reviewGroups, "review");
    const latestYear = data?.yearRange?.to;
    state.latestSampleYear = Number.isInteger(latestYear) ? latestYear : null;
    if (state.latestSampleYear !== null) elements.sampleFilterYear.max = String(state.latestSampleYear);
  } catch {
    // Sample records remain usable if filter option metadata cannot be loaded.
  }
}

function renderStateForList(element, records, emptyMessage) {
  if (records.length) setState(element, "", "");
  else setState(element, "empty", emptyMessage);
}

function renderStationOptions() {
  const selects = [elements.sampleStation, elements.sampleFilterStation];
  selects.forEach((select, index) => {
    const currentValue = select.value;
    const initialLabel = index === 0 ? "Select a station" : "All stations";
    const fragment = document.createDocumentFragment();
    fragment.append(new Option(initialLabel, ""));
    state.stations.forEach((station) => {
      if (typeof station.station_id !== "string" || station.station_id === "") return;
      const stationLabel = `${displayStationName(station.station_name)} (${station.station_id})`;
      fragment.append(new Option(stationLabel, station.station_id));
    });
    select.replaceChildren(fragment);
    if ([...select.options].some((option) => option.value === currentValue)) {
      select.value = currentValue;
    }
  });
}

function getStationPage() {
  const query = state.stationSearch.trim().toLowerCase();
  const matching = query
    ? state.stations.filter((station) => JSON.stringify(station).toLowerCase().includes(query))
    : state.stations;
  const pageSize = config.pageSize;
  const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
  state.stationPage = Math.min(state.stationPage, totalPages);
  const start = (state.stationPage - 1) * pageSize;
  return { records: matching.slice(start, start + pageSize), total: matching.length, totalPages, start };
}

function renderStationTable() {
  const page = getStationPage();
  elements.stationResultCount.textContent = `${page.total} ${page.total === 1 ? "station" : "stations"}`;
  if (!page.records.length) {
    renderEmptyTable(elements.stationTableHead, elements.stationTableBody, "No stations match this search.", "History");
  } else {
    renderDynamicTable(
      elements.stationTableHead,
      elements.stationTableBody,
      page.records,
      "station_id",
      "History",
      "stationHistory"
    );
  }
  elements.stationPageSummary.textContent = page.total
    ? `Showing ${page.start + 1}–${Math.min(page.start + config.pageSize, page.total)} of ${page.total}`
    : "No stations to display";
  elements.stationPageIndicator.textContent = `${state.stationPage} / ${page.totalPages}`;
  elements.stationPagePrevious.disabled = state.stationPage <= 1;
  elements.stationPageNext.disabled = state.stationPage >= page.totalPages;
}

// Fetches station records and returns them; the caller fills selectors, renders the table, and checks verified coordinates.
async function loadStations(force = false) {
  if (state.stationsLoading || (state.stationsLoaded && !force)) return state.stations;
  state.stationsLoading = true;
  setState(elements.stationState, "loading", "Loading station records…");
  setState(elements.sampleApiState, "loading", "Loading available station options…");
  setState(elements.mapState, "loading", "Checking for verified station coordinates…");
  elements.stationTableBody.setAttribute("aria-busy", "true");

  try {
    const response = await api.getStations();
    state.stations = getResponseRecords(response, "stations");
    state.stationsLoaded = true;
    renderStationOptions();
    renderStationTable();
    renderStateForList(elements.stationState, state.stations, "No stations were returned by the API.");
    setState(
      elements.sampleApiState,
      state.stations.length ? "" : "empty",
      state.stations.length ? "" : "No stations were returned by the API; a sample cannot be submitted."
    );
    updateMapState();
    updateFormControls();
    return state.stations;
  } catch (error) {
    state.stationsLoaded = false;
    state.stations = [];
    renderStationOptions();
    setState(elements.stationState, "error", error.message, () => loadStations(true));
    setState(elements.sampleApiState, "error", error.message, () => loadStations(true));
    setState(elements.mapState, "error", error.message, () => loadStations(true));
    elements.stationResultCount.textContent = "Stations unavailable";
    elements.stationPageSummary.textContent = "Station pagination unavailable";
    renderEmptyTable(elements.stationTableHead, elements.stationTableBody, error.message, "History");
    updateFormControls();
    return null;
  } finally {
    state.stationsLoading = false;
    elements.stationTableBody.setAttribute("aria-busy", "false");
  }
}

function getVerifiedCoordinates(station) {
  const coordinates = station?.coordinates;
  if (coordinates) {
    if (coordinates.verified !== true) return null;
    const { latitude, longitude } = coordinates;
    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return null;
    }
    return { latitude, longitude, source: "Verified coordinates from the JALPRAGYA API." };
  }

  const stationName = String(station?.station_name || "").trim().toLocaleLowerCase();
  const verifiedLocation = verifiedStationCoordinates.get(stationName);
  if (!verifiedLocation) return null;
  return {
    latitude: verifiedLocation.latitude,
    longitude: verifiedLocation.longitude,
    source: "Exact station-name match in Government of Telangana GIS.",
    governmentStationCode: verifiedLocation.government_station_code
  };
}

function createStationMapPopup(station, coordinates) {
  const popup = document.createElement("div");
  popup.className = "station-map-popup";
  if (config.demoMode) {
    const demoLabel = document.createElement("p");
    demoLabel.className = "demo-map-label";
    demoLabel.textContent = "DEMO DATA — coordinates are fictitious.";
    popup.append(demoLabel);
  }

  [
    ["Station", displayStationName(station.station_name)],
    ["Source type", station.source_type],
    ["First year", station.first_year],
    ["Last year", station.last_year],
    ["Latest Water Quality class", displayWaterQualityClass(station.latest_quality_class || "No class")]
  ].forEach(([label, value]) => {
    const line = document.createElement("p");
    line.textContent = `${label}: ${value ?? "Not provided"}`;
    popup.append(line);
  });

  const sourceLine = document.createElement("p");
  sourceLine.textContent = coordinates.source;
  popup.append(sourceLine);
  if (coordinates.governmentStationCode) {
    const codeLine = document.createElement("p");
    codeLine.textContent = `Government station code: ${coordinates.governmentStationCode}`;
    popup.append(codeLine);
    const sourceLink = document.createElement("a");
    sourceLink.href = stationCoordinateSource;
    sourceLink.target = "_blank";
    sourceLink.rel = "noopener noreferrer";
    sourceLink.textContent = "View Government of Telangana GIS source";
    popup.append(sourceLink);
  }

  const historyButton = document.createElement("button");
  historyButton.className = "btn btn-sm btn-outline-primary";
  historyButton.type = "button";
  historyButton.textContent = "Open station History";
  historyButton.setAttribute("aria-label", `Open History for ${displayStationName(station.station_name) || station.station_id}`);
  historyButton.addEventListener("click", async () => {
    document.querySelector("#sample-view-stations-tab").click();
    await loadStationHistory(String(station.station_id));
    elements.stationHistoryPanel.scrollIntoView({ block: "nearest" });
  });
  popup.append(historyButton);
  return popup;
}

function updateMapState() {
  if (!state.stationsLoaded) return;
  const verifiedStations = state.stations
    .map((station) => ({ station, coordinates: getVerifiedCoordinates(station) }))
    .filter((entry) => entry.coordinates);
  const countMessage = `${verifiedStations.length} of ${state.stations.length} stations have verified coordinates.`;
  const governmentMatches = verifiedStations.filter(({ coordinates }) =>
    coordinates.source === "Exact station-name match in Government of Telangana GIS."
  ).length;
  const explanation = !verifiedStations.length
    ? "Verified station coordinates are not available yet. A station name must match a trusted location source before it can be placed on the map."
    : governmentMatches
      ? `${governmentMatches} locations were matched by exact station name against the Government of Telangana GIS layer; unmatched stations remain unplaced.`
      : "Station locations use coordinates verified by the API.";
  const demoNote = config.demoMode && verifiedStations.length
    ? "DEMO DATA: shown coordinates are fictitious examples for interface testing."
    : "";
  setState(elements.mapState, verifiedStations.length ? "ready" : "empty", [countMessage, explanation, demoNote].filter(Boolean).join(" "));
  setState(elements.mapTileState, "", "");

  if (!verifiedStations.length) {
    if (stationMarkerLayer) stationMarkerLayer.clearLayers();
    if (stationTileLayer) {
      stationTileLayer.remove();
      stationTileLayer = null;
    }
    return;
  }

  if (!window.L) {
    setState(elements.mapTileState, "error", "The map library could not be loaded. Check the connection and try again.");
    return;
  }

  if (!stationMap) {
    stationMap = window.L.map(elements.mapCanvas, { scrollWheelZoom: false });
    stationMarkerLayer = window.L.layerGroup().addTo(stationMap);
  }
  if (!stationTileLayer) {
    stationTileLayer = window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(stationMap);
    stationTileLayer.on("tileerror", () => {
      setState(elements.mapTileState, "error", "Map tiles could not be loaded. Check your internet connection; verified station coordinates remain available.");
    });
  }

  stationMarkerLayer.clearLayers();
  const mapPoints = [];
  verifiedStations.forEach(({ station, coordinates }) => {
    const point = [coordinates.latitude, coordinates.longitude];
    mapPoints.push(point);
    const classNames = {
      Excellent: "excellent",
      Good: "good",
      Poor: "poor",
      Very_poor: "very-poor",
      Unfit: "unfit"
    };
    const classKey = String(station.latest_quality_class || "").trim().replace(/\s+/g, "_");
    const markerClass = classNames[classKey] || "no-class";
    const markerIcon = window.L.divIcon({
      className: "water-quality-marker",
      html: `<span class="map-class-pin ${markerClass}" role="img" aria-label="${displayWaterQualityClass(station.latest_quality_class || "No class")} water quality"></span>`,
      iconSize: [28, 38],
      iconAnchor: [14, 36],
      popupAnchor: [0, -34]
    });
    window.L.marker(point, { icon: markerIcon })
      .bindPopup(createStationMapPopup(station, coordinates))
      .addTo(stationMarkerLayer);
  });
  if (mapPoints.length === 1) stationMap.setView(mapPoints[0], 8);
  else stationMap.fitBounds(window.L.latLngBounds(mapPoints), { padding: [20, 20], maxZoom: 8 });
  window.requestAnimationFrame(() => stationMap?.invalidateSize());
}
function setSamplePagination(pagination = {}) {
  const page = Number.isInteger(pagination.page) ? pagination.page : state.samplePage;
  const pageSize = Number.isInteger(pagination.page_size) && pagination.page_size > 0
    ? pagination.page_size
    : config.pageSize;
  const total = Number.isInteger(pagination.total) && pagination.total >= 0
    ? pagination.total
    : state.sampleTotal;
  const totalPages = Number.isInteger(pagination.total_pages) && pagination.total_pages > 0
    ? pagination.total_pages
    : Math.max(1, Math.ceil(total / pageSize));

  state.samplePage = page;
  state.sampleTotal = total;
  state.sampleTotalPages = totalPages;
  elements.sampleResultCount.textContent = `${total} ${total === 1 ? "sample" : "samples"}`;
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  elements.samplesPageSummary.textContent = total
    ? `Showing ${first}–${last} of ${total} samples`
    : "No samples to display";
  elements.samplesPageIndicator.textContent = `${page} / ${totalPages}`;
  elements.samplesPagePrevious.disabled = page <= 1;
  elements.samplesPageNext.disabled = page >= totalPages || total === 0;
}

function validateSampleYearFilter() {
  const rawYear = elements.sampleFilterYear.value.trim();
  let message = "";
  if (rawYear) {
    const year = Number(rawYear);
    const maximum = state.latestSampleYear;
    if (!Number.isInteger(year)) message = "Enter a whole-number year.";
    else if (year < 2011) message = "Year must be 2011 or later.";
    else if (maximum !== null && year > maximum) message = `Year cannot be later than ${maximum}.`;
  }
  elements.sampleFilterYear.setCustomValidity(message);
  elements.sampleFilterYear.setAttribute("aria-invalid", String(Boolean(message)));
  elements.sampleFilterYearError.textContent = message;
  return !message;
}

function collectSampleFilters() {
  const values = Object.fromEntries(new FormData(elements.sampleFiltersForm).entries());
  return {
    ...values,
    page: state.samplePage,
    page_size: config.pageSize
  };
}

// Fetches filtered sample records and returns them; the caller renders dynamic columns, result counts, and pagination.
async function loadSamples() {
  if (state.samplesLoading) return null;
  state.samplesLoading = true;
  setState(elements.samplesState, "loading", "Loading samples…");
  elements.samplesTableBody.setAttribute("aria-busy", "true");
  elements.sampleResultCount.textContent = "Loading samples…";

  try {
    const response = await api.getSamples(collectSampleFilters());
    const records = getResponseRecords(response, "samples");
    const pagination = response?.pagination || {};
    renderStateForList(elements.samplesState, records, "No samples match the selected filters.");
    if (records.length) {
      renderDynamicTable(
        elements.samplesTableHead,
        elements.samplesTableBody,
        records,
        "sample_id",
        "Details",
        "openSample"
      );
    } else {
      renderEmptyTable(elements.samplesTableHead, elements.samplesTableBody, "No samples match the selected filters.", "Details");
    }
    setSamplePagination({ ...pagination, total: pagination.total ?? records.length });
    return records;
  } catch (error) {
    setState(elements.samplesState, "error", error.message, () => loadSamples());
    elements.sampleResultCount.textContent = "Samples unavailable";
    elements.samplesPageSummary.textContent = "Sample pagination unavailable";
    elements.samplesPageIndicator.textContent = "—";
    elements.samplesPagePrevious.disabled = true;
    elements.samplesPageNext.disabled = true;
    renderEmptyTable(elements.samplesTableHead, elements.samplesTableBody, error.message, "Details");
    return null;
  } finally {
    state.samplesLoading = false;
    elements.samplesTableBody.setAttribute("aria-busy", "false");
  }
}

function formatStoredStatus(value) {
  if (!value) return "—";
  const readable = String(value).replaceAll("_", " ").toLowerCase();
  if (readable === "very poor") return "Very poor";
  return readable.replace(/^\w/, (letter) => letter.toUpperCase());
}

function formatSavedDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

function renderRecentPredictionRow(record) {
  const row = document.createElement("tr");
  const source = record.source === "csv_import" ? "CSV import" : (record.source ? "AI analysis" : "Saved prediction");
  const station = record.station_name || record.station_id || "Unspecified station";
  const stationWithYear = record.year ? station + " (" + record.year + ")" : station;
  const confidence = record.confidence == null ? NaN : Number(record.confidence);
  const values = [
    record.id ?? "—",
    formatSavedDate(record.created_at),
    stationWithYear,
    formatStoredStatus(record.predicted_class),
    Number.isFinite(confidence) ? (confidence * 100).toFixed(2) + "%" : "—",
    formatStoredStatus(record.anomaly_status),
    formatStoredStatus(record.drinking_suitability_status),
    source
  ];

  values.forEach((value) => {
    const cell = document.createElement("td");
    cell.textContent = String(value);
    row.append(cell);
  });
  return row;
}

async function loadRecentPredictions() {
  if (state.recentPredictionsLoading) return;
  state.recentPredictionsLoading = true;
  elements.recentPredictionsRefresh.disabled = true;
  elements.recentPredictionsCount.textContent = "Loading…";
  elements.recentPredictionsBody.replaceChildren();
  setState(elements.recentPredictionsState, "loading", "Loading recent saved analyses…");

  try {
    if (config.demoMode) {
      elements.recentPredictionsCount.textContent = "Database records hidden in demo mode";
      setState(elements.recentPredictionsState, "empty", "Demo mode does not read or write MySQL records.");
      return;
    }

    const response = await api.getRecentPredictions(10);
    const records = Array.isArray(response?.data) ? response.data : [];
    elements.recentPredictionsCount.textContent =
      records.length + (records.length === 1 ? " recent record" : " recent records");

    if (!records.length) {
      setState(elements.recentPredictionsState, "empty", "No saved analyses yet. New analyses will appear here after they are stored in MySQL.");
      return;
    }

    setState(elements.recentPredictionsState, "", "");
    elements.recentPredictionsBody.replaceChildren(
      ...records.map(renderRecentPredictionRow)
    );
  } catch {
    elements.recentPredictionsCount.textContent = "Records unavailable";
    setState(
      elements.recentPredictionsState,
      "error",
      "Recent saved analyses could not be loaded. Check the API and MySQL connection, then try again.",
      loadRecentPredictions
    );
  } finally {
    state.recentPredictionsLoading = false;
    elements.recentPredictionsRefresh.disabled = false;
  }
}

function handleWorkspaceViewClick(event) {
  const tab = event.currentTarget;
  const tabs = [...document.querySelectorAll("[data-workspace-view]")];
  tabs.forEach((item) => {
    const selected = item === tab;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute("aria-controls"));
    panel.hidden = !selected;
    panel.classList.toggle("is-active", selected);
  });

  if (tab.dataset.workspaceView === "stations" || tab.dataset.workspaceView === "add" || tab.dataset.workspaceView === "map") {
    loadStations();
  }
  if (tab.dataset.workspaceView === "samples") {
    state.samplePage = 1;
    loadSamples();
    loadRecentPredictions();
  }
  if (tab.dataset.workspaceView === "map") updateMapState();
}

function handleWorkspaceViewKeydown(event) {
  const tabs = [...document.querySelectorAll("[data-workspace-view]")];
  const currentIndex = tabs.indexOf(event.currentTarget);
  let nextIndex = currentIndex;
  if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
  if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  if (event.key === "Home") nextIndex = 0;
  if (event.key === "End") nextIndex = tabs.length - 1;
  if (nextIndex === currentIndex) return;
  event.preventDefault();
  tabs[nextIndex].focus();
  tabs[nextIndex].click();
}

window.addEventListener("jalpragya:main-tab-activated", (event) => {
  if (event.detail?.tab !== "samples") return;
  const mapTab = document.querySelector('[data-workspace-view="map"]');
  if (mapTab?.classList.contains("active")) {
    loadStations().then(() => window.requestAnimationFrame(() => stationMap?.invalidateSize()));
  }
});
function setupWorkspaceTabs() {
  document.querySelectorAll("[data-workspace-view]").forEach((tab) => {
    tab.addEventListener("click", handleWorkspaceViewClick);
    tab.addEventListener("keydown", handleWorkspaceViewKeydown);
  });
  elements.stationsTab.addEventListener("click", () => loadStations());
  elements.analysisTab.addEventListener("click", () => {
    if (!state.parametersLoaded) loadParameters();
  });
}

function setupStationEvents() {
  elements.stationSearch.addEventListener("input", () => {
    state.stationSearch = elements.stationSearch.value;
    state.stationPage = 1;
    renderStationTable();
  });
  elements.stationPagePrevious.addEventListener("click", () => {
    if (state.stationPage > 1) {
      state.stationPage -= 1;
      renderStationTable();
    }
  });
  elements.stationPageNext.addEventListener("click", () => {
    const page = getStationPage();
    if (state.stationPage < page.totalPages) {
      state.stationPage += 1;
      renderStationTable();
    }
  });
  elements.stationTableBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-station-history]");
    if (button) loadStationHistory(button.dataset.stationHistory);
  });
}

// Fetches annual history and returns its records; the caller renders every returned field without assuming a history schema.
async function loadStationHistory(stationId) {
  elements.stationHistoryPanel.hidden = false;
  setState(elements.stationHistoryState, "loading", "Loading annual station history…");
  elements.stationHistoryRecord.replaceChildren();
  try {
    const response = await api.getStationHistory(stationId);
    const data = getResponseData(response);
    if (
      !data ||
      (Array.isArray(data) && data.length === 0) ||
      (typeof data === "object" && !Array.isArray(data) && !Object.keys(data).length)
    ) {
      setState(elements.stationHistoryState, "empty", "No annual history was returned for this station.");
      return null;
    }
    if (typeof data !== "object") {
      throw new Error("The API returned an unexpected station history response. Check docs/API_CONTRACT.md.");
    }
    setState(elements.stationHistoryState, "", "");
    renderDynamicRecord(elements.stationHistoryRecord, data);
    return data;
  } catch (error) {
    setState(elements.stationHistoryState, "error", error.message, () => loadStationHistory(stationId));
    return null;
  }
}

function setupSampleEvents() {
  elements.recentPredictionsRefresh.addEventListener("click", loadRecentPredictions);
  elements.sampleFiltersForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!validateSampleYearFilter()) return;
    state.samplePage = 1;
    loadSamples();
  });
  elements.sampleFilterYear.addEventListener("input", validateSampleYearFilter);
  elements.sampleFiltersForm.addEventListener("reset", () => {
    state.samplePage = 1;
  });
  document.querySelector("#reset-sample-filters").addEventListener("click", () => {
    elements.sampleFiltersForm.reset();
    state.samplePage = 1;
    validateSampleYearFilter();
    loadSamples();
  });
  elements.samplesPagePrevious.addEventListener("click", () => {
    if (state.samplePage > 1) {
      state.samplePage -= 1;
      loadSamples();
    }
  });
  elements.samplesPageNext.addEventListener("click", () => {
    if (state.samplePage < state.sampleTotalPages) {
      state.samplePage += 1;
      loadSamples();
    }
  });
  elements.samplesTableBody.addEventListener("click", (event) => {
    const button = event.target.closest("[data-open-sample]");
    if (button) openSampleDetail(button.dataset.openSample);
  });
}

function updateReviewerField() {
  const hasUser = getCurrentUser() !== null;
  elements.reviewerNameField.hidden = hasUser;
  if (hasUser) elements.reviewerName.value = "";
  updateReviewButton();
}

function updateReviewButton() {
  const reason = "Review saving is unavailable because the backend has no review-storage route.";
  [elements.reviewerName, elements.reviewCategory, elements.reviewNotes, elements.reviewFollowUp, elements.reviewSubmit]
    .forEach((control) => {
      control.disabled = true;
      control.title = reason;
      control.setAttribute("aria-describedby", "workflow-availability-help");
    });
}
function populateReviewForm(investigation) {
  const data = getResponseData(investigation);
  const record = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  elements.reviewCategory.value = typeof record.category === "string" ? record.category : "";
  elements.reviewNotes.value = typeof record.notes === "string" ? record.notes : "";
  elements.reviewFollowUp.value = typeof record.recommended_follow_up === "string"
    ? record.recommended_follow_up
    : "";
  elements.reviewerName.value = typeof record.reviewer_name === "string" ? record.reviewer_name : "";
  updateReviewerField();
}

// Fetches a sample detail record and returns it; the caller displays all API fields and enables review/publication actions.
async function loadSampleDetail(sampleId) {
  setState(elements.sampleDetailState, "loading", "Loading sample details…");
  elements.sampleDetailRecord.replaceChildren();
  state.sampleDetailLoaded = false;
  updatePublicationButtons();
  try {
    const response = await api.getSample(sampleId);
    const data = getResponseData(response);
    if (data === null || data === undefined) {
      setState(elements.sampleDetailState, "empty", "No sample detail was returned by the API.");
      return null;
    }
    if (typeof data !== "object" || Array.isArray(data)) {
      throw new Error("The API returned an unexpected sample detail response. Check docs/API_CONTRACT.md.");
    }
    if (!Object.keys(data).length) {
      setState(elements.sampleDetailState, "empty", "No sample detail was returned by the API.");
      return null;
    }
    setState(elements.sampleDetailState, "", "");
    appendResultSummary(elements.sampleDetailSummary, data, { historicalRecord: true });
    renderDynamicRecord(elements.sampleDetailRecord, data);
    state.sampleDetailLoaded = true;
    updatePublicationButtons();
    updateReviewButton();
    return data;
  } catch (error) {
    setState(elements.sampleDetailState, "error", error.message, () => loadSampleDetail(sampleId));
    return null;
  }
}

// Shows that investigation storage is not connected, without requesting a missing API route.
async function loadInvestigation(sampleId) {
  elements.investigationRecord.replaceChildren();
  populateReviewForm(null);
  setState(
    elements.investigationState,
    "empty",
    "Review notes are not connected to this historical CSV dataset yet."
  );
  return null;
}

// Opens the drawer and returns both detail/investigation results; the caller relies on each panel's own state.
async function openSampleDetail(sampleId) {
  state.selectedSampleId = sampleId;
  state.sampleDetailLoaded = false;
  setState(elements.publicationState, "", "");
  elements.publicationRecord.replaceChildren();
  elements.reviewForm.reset();
  elements.sampleDetailSummary.replaceChildren();
  updateReviewerField();
  updatePublicationButtons();
  const drawer = window.bootstrap?.Offcanvas;
  if (!drawer) {
    setState(elements.sampleDetailState, "error", "Sample details cannot be opened because the interface component did not load.");
    return null;
  }
  drawer.getOrCreateInstance(document.querySelector("#sample-detail-drawer")).show();
  return Promise.all([loadSampleDetail(sampleId), loadInvestigation(sampleId)]);
}

function updatePublicationButtons() {
  const reason = "Publication actions are unavailable because the backend has no publication routes.";
  [elements.publicationApprove, elements.publicationReject].forEach((button) => {
    button.disabled = true;
    button.title = reason;
    button.setAttribute("aria-describedby", "workflow-availability-help");
  });
}
function setupSampleDrawer() {
  elements.reviewForm.addEventListener("input", updateReviewButton);
  elements.reviewForm.addEventListener("change", updateReviewButton);
  elements.reviewForm.addEventListener("submit", submitInvestigation);
  elements.publicationApprove.addEventListener("click", () => performPublicationAction("approve"));
  elements.publicationReject.addEventListener("click", () => performPublicationAction("reject"));
  onAccessChange(updateReviewerField);
}

// Prevents review submission because this backend has no investigation storage route.
async function submitInvestigation(event) {
  event.preventDefault();
  setState(
    elements.reviewState,
    "empty",
    "Review saving is unavailable because this backend has no review-storage route."
  );
  return null;
}
// Prevents publication requests because this backend has no publication routes.
async function performPublicationAction(action) {
  setState(
    elements.publicationState,
    "empty",
    `Publication action ${action} is unavailable because this backend has no publication route.`
  );
  return null;
}
// Builds a JSON payload from the selected sample station, year, and sixteen validated measurements.
function collectSamplePayload() {
  return {
    station_id: elements.sampleStation.value,
    year: elements.sampleYear.valueAsNumber,
    ...collectMeasurements(elements.sampleForm),
    microbiological_verified: elements.sampleMicrobiologicalVerified.value === "true"
  };
}

// Posts a sample and returns the API response; the caller renders backend analysis or an explicit loading/error state.
async function submitSaveAndAnalyze(event) {
  event.preventDefault();
  if (!showFormValidation(elements.sampleForm, elements.sampleValidationState, true)) return;

  state.sampleSubmitting = true;
  elements.sampleSubmit.disabled = true;
  setState(elements.sampleApiState, "loading", "Saving sample and requesting analysis…");
  setState(elements.sampleAnalysisResults, "loading", "Waiting for analysis results…");
  try {
    const response = await api.saveAndAnalyzeSample(collectSamplePayload());
    const data = getResponseData(response);
    if (!data || typeof data !== "object" || Array.isArray(data) || !data.water_quality) {
      throw new Error("The API did not return a prediction result.");
    }
    renderAnalysisResults(elements.sampleAnalysisResults, response);
    const savedMessage = data.mysql_saved === true
      ? "Sample analyzed and saved to MySQL."
      : "Analysis completed, but MySQL did not confirm that the sample was saved.";
    setState(elements.sampleApiState, "ready", savedMessage);
    return data;
  } catch (error) {
    setState(elements.sampleApiState, "error", error.message);
    setState(elements.sampleAnalysisResults, "error", error.message);
    return null;
  } finally {
    state.sampleSubmitting = false;
    updateFormControls();
  }
}

// Posts sixteen validated values for analysis and MySQL storage; the caller renders the API response.
async function submitAnalysisOnly(event) {
  event.preventDefault();
  if (!showFormValidation(elements.analysisForm, elements.analysisValidationState, false)) return;

  state.analysisSubmitting = true;
  elements.analysisSubmit.disabled = true;
  setState(elements.analysisApiState, "loading", "Requesting analysis…");
  setState(elements.analysisResults, "loading", "Analysis is running…");
  try {
    const response = await api.analyzeOnly({
      ...collectMeasurements(elements.analysisForm),
      microbiological_verified: elements.analysisMicrobiologicalVerified.value === "true"
    });
    const data = getResponseData(response);
    const hasResult = hasAnalysisPayload(response);
    renderAnalysisResults(elements.analysisResults, response);
    setState(
      elements.analysisApiState,
      hasResult ? "ready" : "empty",
      hasResult
        ? config.demoMode ? "Demo result displayed; it was not saved." : response?.mysql_saved === true ? "Analysis complete and saved to MySQL." : "Analysis complete, but the API did not confirm the MySQL save."
        : "No analysis data was returned by the API."
    );
    return data;
  } catch (error) {
    setState(elements.analysisApiState, "error", error.message);
    setState(elements.analysisResults, "error", error.message);
    return null;
  } finally {
    state.analysisSubmitting = false;
    updateFormControls();
  }
}



function updateCsvControl(preserveStatus = false) {
  const file = elements.sampleCsvFile.files?.[0];
  const validFile = file && file.name.toLowerCase().endsWith(".csv") && file.size <= 5 * 1024 * 1024;
  elements.sampleCsvImport.disabled = !validFile || state.csvImporting;
  elements.sampleCsvImport.title = validFile
    ? "Upload and analyze the selected CSV file."
    : "Choose a .csv file no larger than 5 MB.";
  if (!preserveStatus) {
    if (!file) {
      setState(elements.sampleCsvState, "", "");
    } else if (!file.name.toLowerCase().endsWith(".csv")) {
      setState(elements.sampleCsvState, "error", "Choose a .csv file.");
    } else if (file.size > 5 * 1024 * 1024) {
      setState(elements.sampleCsvState, "error", "CSV files must be 5 MB or smaller.");
    } else {
      setState(elements.sampleCsvState, "ready", `${file.name} is ready to upload.`);
    }
  }
}

function renderCsvImportResults(result) {
  elements.sampleCsvResults.replaceChildren();
  const summary = document.createElement("p");
  summary.textContent = `Rows: ${result.total_rows}; imported: ${result.imported}; rejected: ${result.rejected}.`;
  elements.sampleCsvResults.append(summary);

  const rows = [
    ...(result.results || []).map((item) => ({
      "CSV row": item.row_number,
      "Predicted class": item.predicted_class ?? "Not assigned",
      Confidence: item.confidence ?? "Not returned",
      "Anomaly status": item.anomaly_status ?? "Not returned",
      Error: ""
    })),
    ...(result.row_errors || []).map((item) => ({
      "CSV row": item.row_number,
      "Predicted class": "—",
      Confidence: "—",
      "Anomaly status": "—",
      Error: item.reason
    }))
  ];
  if (!rows.length) return;

  const table = document.createElement("table");
  table.className = "table table-sm";
  const headings = Object.keys(rows[0]);
  const head = document.createElement("thead");
  const headerRow = document.createElement("tr");
  headings.forEach((heading) => {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = heading;
    headerRow.append(cell);
  });
  head.append(headerRow);
  const body = document.createElement("tbody");
  rows.forEach((item) => {
    const row = document.createElement("tr");
    headings.forEach((heading) => {
      const cell = document.createElement("td");
      cell.textContent = String(item[heading]);
      row.append(cell);
    });
    body.append(row);
  });
  table.append(head, body);
  elements.sampleCsvResults.append(table);
}

async function uploadCsv() {
  const file = elements.sampleCsvFile.files?.[0];
  if (!file || !file.name.toLowerCase().endsWith(".csv") || file.size > 5 * 1024 * 1024) {
    updateCsvControl();
    return null;
  }

  state.csvImporting = true;
  elements.sampleCsvImport.disabled = true;
  elements.sampleCsvProgress.hidden = false;
  elements.sampleCsvProgress.value = 0;
  elements.sampleCsvResults.replaceChildren();
  setState(elements.sampleCsvState, "loading", "Uploading CSV… 0%");
  try {
    const result = await api.importSamples(file, (percent) => {
      elements.sampleCsvProgress.value = percent;
      setState(elements.sampleCsvState, "loading", `Uploading CSV… ${percent}%`);
    });
    renderCsvImportResults(result);
    setState(elements.sampleCsvState, result.rejected ? "ready" : "ready", "CSV analysis finished.");
    elements.sampleCsvProgress.value = 100;
    return result;
  } catch (error) {
    setState(elements.sampleCsvState, "error", error.message);
    return null;
  } finally {
    state.csvImporting = false;
    elements.sampleCsvProgress.hidden = true;
    updateCsvControl(true);
  }
}

// Fetches local parameter metadata and returns sixteen entries; the caller builds and enables both parameter forms.
async function loadParameters() {
  state.parametersLoaded = false;
  setState(elements.sampleValidationState, "loading", "Loading parameter definitions…");
  setState(elements.analysisValidationState, "loading", "Loading parameter definitions…");
  try {
    const response = await fetch(PARAMETER_FILE_URL, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("The parameter definitions could not be loaded.");
    const parameters = await response.json();
    if (!Array.isArray(parameters)) {
      throw new Error("The parameter file must contain a list of sixteen parameter definitions.");
    }
    const keys = parameters.map((parameter) => parameter?.key);
    if (
      parameters.length !== 16 ||
      keys.some((key) => typeof key !== "string" || key === "") ||
      new Set(keys).size !== 16 ||
      parameters.some((parameter) =>
        typeof parameter.label !== "string" ||
        typeof parameter.unit !== "string" ||
        (parameter.unitTooltip !== undefined && typeof parameter.unitTooltip !== "string")
      )
    ) {
      throw new Error("The parameter file must contain sixteen unique, labeled parameters with units.");
    }

    state.parameters = parameters;
    state.parametersLoaded = true;
    renderParameterInputs();
    setState(elements.sampleValidationState, "", "");
    setState(elements.analysisValidationState, "", "");
    return parameters;
  } catch (error) {
    state.parameters = [];
    state.parametersLoaded = false;
    setState(elements.sampleValidationState, "error", error.message);
    setState(elements.analysisValidationState, "error", error.message);
    updateFormControls();
    return null;
  }
}

function setupFormEvents() {
  elements.sampleForm.addEventListener("submit", submitSaveAndAnalyze);
  elements.sampleStation.addEventListener("change", updateFormControls);
  elements.sampleYear.addEventListener("input", updateFormControls);
  elements.analysisForm.addEventListener("submit", submitAnalysisOnly);
  elements.sampleCsvFile.addEventListener("change", updateCsvControl);
  elements.sampleCsvImport.addEventListener("click", uploadCsv);
}

// Initializes event handlers and initial states; the caller does not await this synchronous setup.
export function initializeWorkspace() {
  if (config.demoMode) {
    document.querySelector("#workspace-data-source-notice").textContent =
      "Demo data enabled: sample values and canned results are for testing only; no model was run.";
    document.querySelector("#analysis-source-description").textContent =
      "Demo mode displays canned results for interface testing; no backend model runs.";
    document.querySelector("#analysis-source-notice").textContent =
      "Demo result only; no model is run. Analyze only: nothing is saved. An anomaly is not proof of pollution; screening is not a safety certification.";
    document.querySelector("#sample-input-count").textContent = "16 parameter values";
    document.querySelector("#analysis-input-count").textContent = "16 parameter values";
    document.querySelector("#sample-results-source").textContent = "DEMO RESULT";
    document.querySelector("#analysis-results-source").textContent = "DEMO RESULT";
  }
  setupWorkspaceTabs();
  setupStationEvents();
  setupSampleEvents();
  setupSampleDrawer();
  setupFormEvents();
  loadSampleFilterOptions();
  loadStations();
  updateCsvControl();
  renderAnalysisResults(elements.sampleAnalysisResults, null);
  renderAnalysisResults(elements.analysisResults, null);
  loadParameters();
}


