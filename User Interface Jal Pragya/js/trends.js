import { api } from "./api.js?v=trends-implementation-2";
import { config } from "./config.js?v=jalpragya-api-1";

const PARAMETER_FILE_URL = new URL("./parameters.json", import.meta.url);
const CHART_COLORS = ["#168fca", "#14b8a6", "#f0a94b", "#8b77d4", "#e36c83", "#5d9b6b"];

const state = {
  parameters: [],
  stations: [],
  charts: {}
};

const elements = {
  historyForm: document.querySelector("#historical-filter-form"),
  historyStations: document.querySelector("#history-stations"),
  historySourceType: document.querySelector("#history-source-type"),
  historyFromYear: document.querySelector("#history-from-year"),
  historyToYear: document.querySelector("#history-to-year"),
  historyParameter: document.querySelector("#history-parameter"),
  historyButton: document.querySelector("#history-load-button"),
  historyState: document.querySelector("#history-state"),
  stationState: document.querySelector("#history-stations-state"),
  parameterState: document.querySelector("#history-parameters-state"),
  historyOutput: document.querySelector("#history-output"),
  dateRange: document.querySelector("#history-date-range"),
  aggregation: document.querySelector("#history-aggregation"),
  limitations: document.querySelector("#history-limitations"),
  chartState: document.querySelector("#history-chart-state"),
  parameterTable: document.querySelector("#parameter-values-table"),
  classTable: document.querySelector("#classification-values-table"),
  countTable: document.querySelector("#record-count-values-table"),
  anomalyTable: document.querySelector("#anomaly-values-table"),
  anomalyNote: document.querySelector("#anomaly-coverage-note"),
  reportForm: document.querySelector("#report-form"),
  reportStations: document.querySelector("#report-stations"),
  reportSourceType: document.querySelector("#report-source-type"),
  reportFromYear: document.querySelector("#report-from-year"),
  reportToYear: document.querySelector("#report-to-year"),
  reportButton: document.querySelector("#report-generate-button"),
  reportStationState: document.querySelector("#report-stations-state"),
  reportState: document.querySelector("#report-state"),
  reportOutput: document.querySelector("#report-output"),
  reportSummary: document.querySelector("#report-summary"),
  reportLimitations: document.querySelector("#report-limitations"),
  reportSections: document.querySelector("#report-sections")
};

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

function showMessage(element, text, status = "") {
  element.textContent = text;
  element.dataset.state = status;
  element.hidden = !text;
}

function getResponseData(response) {
  return response && response.data !== undefined ? response.data : response;
}

function updateButtons() {
  elements.historyButton.disabled =
    !state.stations.length ||
    !state.parameters.length ||
    !elements.historyStations.selectedOptions.length;

  elements.reportButton.disabled =
    !state.stations.length || !elements.reportStations.selectedOptions.length;
}

function displayWaterQualityClass(value) {
  return String(value || "Not available").trim().replace(/_/g, " ");
}

function displayWaterBodyType(type) {
  const words = String(type || "").trim().replace(/_/g, " ");
  if (words.toLowerCase() === "lake reservoir") return "Lake / reservoir";
  return words.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function fillWaterBodyTypes(select) {
  const previousChoice = select.value;
  const waterBodyTypes = [...new Set(
    state.stations.map((station) => station.source_type).filter(Boolean)
  )].sort();

  const options = [new Option("All types", "")];
  waterBodyTypes.forEach((type) => options.push(new Option(displayWaterBodyType(type), type)));
  select.replaceChildren(...options);

  if (waterBodyTypes.includes(previousChoice)) {
    select.value = previousChoice;
  }
}

function fillStationList(stationSelect, sourceSelect) {
  const previouslySelected = new Set(
    [...stationSelect.selectedOptions].map((option) => option.value)
  );
  const matchingStations = state.stations
    .filter((station) => !sourceSelect.value || station.source_type === sourceSelect.value)
    .sort((first, second) =>
      String(first.station_name || "").localeCompare(String(second.station_name || ""), undefined, { sensitivity: "base" })
    );

  const options = matchingStations.map((station) => {
    const label = `${displayStationName(station.station_name)} (${station.station_id})`;
    const option = new Option(label, station.station_id);
    option.selected = previouslySelected.has(station.station_id);
    return option;
  });

  stationSelect.replaceChildren(...options);
  renderStationPicker(stationSelect);
  updateButtons();
}

function getStationPicker(stationSelect) {
  return document.querySelector(`[data-station-select="${stationSelect.id}"]`);
}

function updateStationPickerLabel(picker, stationSelect) {
  const selected = [...stationSelect.selectedOptions];
  const summary = picker.querySelector("summary");
  summary.textContent = selected.length === 1
    ? selected[0].textContent
    : selected.length ? `${selected.length} stations selected` : "Select stations";
  summary.setAttribute("aria-label", selected.length
    ? `${selected.length} station${selected.length === 1 ? "" : "s"} selected. Change station selection.`
    : "Select stations.");
}

function renderStationPicker(stationSelect) {
  const picker = getStationPicker(stationSelect);
  if (!picker) return;
  const list = picker.querySelector("[data-station-options]");
  const labels = [...stationSelect.options].map((option) => {
    const label = document.createElement("label");
    label.className = "station-picker-option";
    label.dataset.searchText = option.textContent.toLocaleLowerCase();
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = option.selected;
    checkbox.value = option.value;
    checkbox.addEventListener("change", () => {
      option.selected = checkbox.checked;
      updateStationPickerLabel(picker, stationSelect);
      updateButtons();
    });
    const name = document.createElement("span");
    name.textContent = option.textContent;
    label.append(checkbox, name);
    return label;
  });
  list.replaceChildren(...labels);
  updateStationPickerLabel(picker, stationSelect);
}

function setupStationPicker(stationSelect) {
  const picker = getStationPicker(stationSelect);
  if (!picker) return;
  picker.addEventListener("toggle", () => {
    const menu = picker.querySelector(".station-picker-menu");
    if (!picker.open || !menu) return;
    menu.classList.remove("opens-above");
    const pickerBounds = picker.getBoundingClientRect();
    const availableBelow = window.innerHeight - pickerBounds.bottom;
    const neededHeight = Math.min(menu.scrollHeight, window.innerHeight * 0.75);
    if (availableBelow < neededHeight && pickerBounds.top > neededHeight) {
      menu.classList.add("opens-above");
    }
  });
  const search = picker.querySelector("[data-station-search]");
  search.addEventListener("input", () => {
    const query = search.value.trim().toLocaleLowerCase();
    picker.querySelectorAll(".station-picker-option").forEach((label) => {
      label.hidden = !label.dataset.searchText.includes(query);
    });
  });
  picker.querySelector("[data-select-visible]").addEventListener("click", () => {
    picker.querySelectorAll(".station-picker-option:not([hidden]) input[type=checkbox]").forEach((checkbox) => {
      checkbox.checked = true;
      const option = [...stationSelect.options].find((item) => item.value === checkbox.value);
      if (option) option.selected = true;
    });
    updateStationPickerLabel(picker, stationSelect);
    updateButtons();
  });
  picker.querySelector("[data-clear-selection]").addEventListener("click", () => {
    [...stationSelect.options].forEach((option) => { option.selected = false; });
    picker.querySelectorAll("input[type=checkbox]").forEach((checkbox) => { checkbox.checked = false; });
    updateStationPickerLabel(picker, stationSelect);
    updateButtons();
  });
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && picker.open) {
      picker.open = false;
      picker.querySelector("summary").focus();
    }
  });
}

function readSelectedStationIds(select) {
  return [...select.selectedOptions].map((option) => option.value);
}

function readFilters(stationSelect, sourceSelect, fromInput, toInput, parameter) {
  const stationIds = readSelectedStationIds(stationSelect);
  const fromYear = Number(fromInput.value);
  const toYear = Number(toInput.value);

  if (!stationIds.length) throw new Error("Select at least one station.");
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear)) {
    throw new Error("Enter whole-number years.");
  }
  if (fromYear > toYear) {
    throw new Error("The start year must be earlier than or equal to the end year.");
  }

  return {
    stationIds,
    sourceType: sourceSelect.value || "",
    fromYear,
    toYear,
    parameter
  };
}

function renderTable(container, headings, rows) {
  const table = document.createElement("table");
  table.className = "table table-sm";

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
  const visibleRows = rows.length ? rows : [["No observations in this range."]];
  visibleRows.forEach((values) => {
    const row = document.createElement("tr");
    values.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value == null ? "—" : String(value);
      row.append(cell);
    });
    tableBody.append(row);
  });

  table.append(tableBody);
  container.replaceChildren(table);
}

function clearOldCharts() {
  Object.values(state.charts).forEach((chart) => chart.destroy());
  state.charts = {};
}

function makeChartOptions(fromYear, toYear, verticalAxisLabel, maxValue) {
  const styles = getComputedStyle(document.documentElement);
  const textColor = styles.getPropertyValue("--text-secondary").trim();

  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { labels: { color: textColor } } },
    scales: {
      x: {
        type: "linear",
        min: fromYear,
        max: toYear,
        title: { display: true, text: "Year" },
        ticks: { precision: 0 }
      },
      y: {
        beginAtZero: true,
        max: maxValue,
        title: { display: true, text: verticalAxisLabel }
      }
    }
  };
}

function addChart(canvasSelector, chartType, datasets, options) {
  if (!window.Chart) return null;
  return new window.Chart(document.querySelector(canvasSelector), {
    type: chartType,
    data: { datasets },
    options
  });
}

function makeGapAwareLine(label, rows, valueName, color, extra = {}) {
  return {
    label,
    data: rows.map((row) => ({ x: row.year, y: row[valueName] })),
    borderColor: color,
    pointRadius: label === "25th percentile" ? 0 : 3,
    ...extra,
    // Do not draw a line across years with no observations.
    segment: {
      borderColor: (context) =>
        context.p1.parsed.x - context.p0.parsed.x > 1 ? "transparent" : color
    }
  };
}

function renderCharts(data, filters) {
  clearOldCharts();

  const selectedYears = (rows) => rows.filter(
    (row) => row.year >= filters.fromYear && row.year <= filters.toYear
  );
  const parameterRows = selectedYears(data.parameter_summary);
  const classRows = selectedYears(data.classification_distribution);
  const recordRows = selectedYears(data.record_counts);
  const anomalyRows = selectedYears(data.anomaly_distribution);
  const parameter = state.parameters.find((item) => item.key === filters.parameter);
  const parameterOptions = makeChartOptions(
    filters.fromYear,
    filters.toYear,
    parameter?.unit || "Measurement units"
  );

  // The shaded band covers values from the 25th to the 75th percentile.
  state.charts.parameter = addChart("#parameter-trend-chart", "line", [
    makeGapAwareLine("25th percentile", parameterRows, "q1", "rgba(20,184,166,.18)"),
    makeGapAwareLine("Middle 50% range", parameterRows, "q3", "#14b8a6", {
      backgroundColor: "rgba(20,184,166,.18)",
      fill: "-1"
    }),
    makeGapAwareLine("Median", parameterRows, "median", "#168fca")
  ], parameterOptions);

  const classNames = [...new Set(
    classRows.flatMap((row) => Object.keys(row.class_percentages || {}))
  )];
  const percentageOptions = makeChartOptions(
    filters.fromYear,
    filters.toYear,
    "Share of labeled samples (%)",
    100
  );
  percentageOptions.scales.x.stacked = true;
  percentageOptions.scales.y.stacked = true;

  state.charts.classification = addChart(
    "#classification-distribution-chart",
    "bar",
    classNames.map((className, index) => ({
      label: displayWaterQualityClass(className),
      data: classRows.map((row) => ({
        x: row.year,
        y: row.class_percentages?.[className] ?? 0
      })),
      backgroundColor: CHART_COLORS[index % CHART_COLORS.length],
      barThickness: 12
    })),
    percentageOptions
  );

  state.charts.recordCounts = addChart(
    "#record-count-chart",
    "bar",
    [{
      label: "Records collected",
      data: recordRows.map((row) => ({ x: row.year, y: row.sample_count })),
      backgroundColor: "#168fca",
      barThickness: 14
    }],
    makeChartOptions(filters.fromYear, filters.toYear, "Records collected")
  );

  const voteOptions = makeChartOptions(
    filters.fromYear,
    filters.toYear,
    "Held-out evaluation records"
  );
  voteOptions.scales.x.stacked = true;
  voteOptions.scales.y.stacked = true;
  state.charts.anomalies = addChart(
    "#anomaly-distribution-chart",
    "bar",
    [0, 1, 2, 3].map((voteCount, index) => ({
      label: `${voteCount} votes`,
      data: anomalyRows.map((row) => ({
        x: row.year,
        y: row.vote_counts[String(voteCount)]
      })),
      backgroundColor: CHART_COLORS[index],
      barThickness: 12
    })),
    voteOptions
  );

  showMessage(
    elements.chartState,
    window.Chart ? "" : "Chart.js did not load. The data tables remain available."
  );
}

function renderTrendResults(data, filters) {
  const parameter = state.parameters.find((item) => item.key === filters.parameter);

  elements.dateRange.textContent =
    `Historical annual records, ${data.date_range.from_year}–${data.date_range.to_year}`;
  elements.aggregation.textContent =
    `${parameter?.label || filters.parameter}: yearly median and middle 50% range ` +
    "(25th–75th percentiles). Counts show available records.";

  elements.limitations.replaceChildren(...data.limitations.map((text) => {
    const item = document.createElement("li");
    item.textContent = cleanReportText(text);
    return item;
  }));

  renderTable(elements.parameterTable,
    ["Year", "Median", "25th percentile", "75th percentile", "Measurements"],
    data.parameter_summary.map((row) => [
      row.year, row.median, row.q1, row.q3, row.sample_count
    ])
  );
  renderTable(elements.classTable,
    ["Year", "WQI class", "Share (%)", "Labeled records"],
    data.classification_distribution.flatMap((row) =>
      Object.entries(row.class_percentages || {}).map(([name, share]) => [
        row.year, displayWaterQualityClass(name), share, row.sample_count
      ])
    )
  );
  renderTable(elements.countTable,
    ["Year", "Records collected"],
    data.record_counts.map((row) => [row.year, row.sample_count])
  );
  renderTable(elements.anomalyTable,
    ["Year", "Consensus votes", "Held-out records"],
    data.anomaly_distribution.flatMap((row) =>
      Object.entries(row.vote_counts).map(([votes, count]) => [
        row.year, votes, count
      ])
    )
  );

  const anomalyCaveat = data.limitations.find((text) =>
    text.toLowerCase().includes("held-out anomaly")
  );
  showMessage(
    elements.anomalyNote,
    anomalyCaveat || "Anomaly counts appear only where held-out evaluation records exist."
  );

  elements.historyOutput.hidden = false;
  renderCharts(data, filters);
}

async function loadHistoricalStations() {
  showMessage(elements.stationState, "Loading historical station list…", "loading");
  showMessage(elements.reportStationState, "Loading historical station list…", "loading");

  try {
    state.stations = getResponseData(await api.getStations());
    if (!Array.isArray(state.stations)) {
      throw new Error("The API returned an invalid station list.");
    }

    fillWaterBodyTypes(elements.historySourceType);
    fillWaterBodyTypes(elements.reportSourceType);
    fillStationList(elements.historyStations, elements.historySourceType);
    fillStationList(elements.reportStations, elements.reportSourceType);

    const years = state.stations.flatMap((station) => [
      station.first_year,
      station.last_year
    ]).filter(Number.isInteger);
    if (years.length) {
      [elements.historyFromYear, elements.reportFromYear].forEach((input) => {
        if (!input.value) input.value = String(Math.min(...years));
      });
      [elements.historyToYear, elements.reportToYear].forEach((input) => {
        if (!input.value) input.value = String(Math.max(...years));
      });
    }

    showMessage(elements.stationState, "");
    showMessage(elements.reportStationState, "");
  } catch (error) {
    showMessage(elements.stationState, error.message, "error");
    showMessage(elements.reportStationState, error.message, "error");
  }

  updateButtons();
}

async function loadParameterDefinitions() {
  try {
    const response = await fetch(PARAMETER_FILE_URL);
    if (!response.ok) throw new Error("Parameter descriptions could not be loaded.");

    state.parameters = await response.json();
    const options = state.parameters.map((parameter) => {
      const option = new Option(`${parameter.label} — ${parameter.unit}`, parameter.key);
      if (parameter.unitTooltip) option.title = parameter.unitTooltip;
      return option;
    });
    elements.historyParameter.replaceChildren(...options);
    showMessage(elements.parameterState, "");
  } catch (error) {
    showMessage(elements.parameterState, error.message, "error");
  }

  updateButtons();
}

async function submitHistoricalAnalysis(event) {
  event.preventDefault();
  elements.historyOutput.hidden = true;
  showMessage(elements.historyState, "Loading annual summaries…", "loading");

  try {
    const filters = readFilters(
      elements.historyStations,
      elements.historySourceType,
      elements.historyFromYear,
      elements.historyToYear,
      elements.historyParameter.value
    );
    const data = getResponseData(await api.getAnnualTrends(filters));
    const expectedLists = [
      "parameter_summary", "record_counts", "classification_distribution",
      "anomaly_distribution", "limitations"
    ];

    if (!data || expectedLists.some((key) => !Array.isArray(data[key]))) {
      throw new Error("The API returned an incomplete Trends response.");
    }

    renderTrendResults(data, filters);
    showMessage(elements.historyState, "");
  } catch (error) {
    showMessage(elements.historyState, error.message, "error");
  }
}

function cleanReportText(value) {
  return String(value ?? "").replace(/The source is nwmp_model_ready\.csv and contains annual historical records, not live measurements\./gi, "These reports use annual historical records, not live measurements.").replace(/nwmp_model_ready\.csv/gi, "the historical dataset");
}

function addReportSummary(label, value) {
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = label;
  description.textContent = value;
  elements.reportSummary.append(term, description);
}

async function submitHistoricalReport(event) {
  event.preventDefault();
  elements.reportOutput.hidden = true;
  showMessage(elements.reportState, "Generating report…", "loading");

  try {
    const filters = readFilters(
      elements.reportStations,
      elements.reportSourceType,
      elements.reportFromYear,
      elements.reportToYear,
      ""
    );
    const report = getResponseData(await api.generateReport({
      from_year: filters.fromYear,
      to_year: filters.toYear,
      station_ids: filters.stationIds,
      source_type: filters.sourceType || null,
      format: "json"
    }));

    elements.reportSummary.replaceChildren();
    addReportSummary("Report ID", report.report_id);
    addReportSummary("Generated", report.generated_at);
    addReportSummary("Years", `${report.date_range.from_year}–${report.date_range.to_year}`);
    addReportSummary("Summary", cleanReportText(report.summary));

    elements.reportLimitations.replaceChildren(...report.limitations.map((text) => {
      const item = document.createElement("li");
      item.textContent = cleanReportText(text);
      return item;
    }));
    elements.reportSections.replaceChildren(...report.sections.map((section) => {
      const article = document.createElement("article");
      const heading = document.createElement("h4");
      const paragraph = document.createElement("p");
      heading.textContent = section.title;
      paragraph.textContent = cleanReportText(section.content);
      article.append(heading, paragraph);
      return article;
    }));

    elements.reportOutput.hidden = false;
    showMessage(elements.reportState, "Historical report generated.", "success");
  } catch (error) {
    showMessage(elements.reportState, error.message, "error");
  }
}

function activateTrendsTab(tab) {
  document.querySelectorAll("[data-trends-tab]").forEach((item) => {
    const selected = item === tab;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-selected", String(selected));
    item.tabIndex = selected ? 0 : -1;
    const panel = document.getElementById(item.getAttribute("aria-controls"));
    panel.hidden = !selected;
    panel.classList.toggle("is-active", selected);
  });
}

function setupTrendsTabs() {
  const tabs = [...document.querySelectorAll("[data-trends-tab]")];
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => activateTrendsTab(tab));
    tab.addEventListener("keydown", (event) => {
      const currentIndex = tabs.indexOf(tab);
      let nextIndex = currentIndex;
      if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      else return;

      event.preventDefault();
      const nextTab = tabs[nextIndex];
      activateTrendsTab(nextTab);
      nextTab.focus();
    });
  });
}
export function initializeTrends() {
  elements.historyForm.addEventListener("submit", submitHistoricalAnalysis);
  elements.reportForm.addEventListener("submit", submitHistoricalReport);
  elements.historySourceType.addEventListener("change", () =>
    fillStationList(elements.historyStations, elements.historySourceType)
  );
  elements.reportSourceType.addEventListener("change", () =>
    fillStationList(elements.reportStations, elements.reportSourceType)
  );

  [
    elements.historyStations,
    elements.reportStations,
    elements.historyFromYear,
    elements.historyToYear,
    elements.reportFromYear,
    elements.reportToYear
  ].forEach((control) => control.addEventListener("change", updateButtons));

  setupStationPicker(elements.historyStations);
  setupStationPicker(elements.reportStations);
  setupTrendsTabs();
  window.addEventListener("jalpragya:main-tab-activated", (event) => {
    if (event.detail?.tab === "trends") loadHistoricalStations();
  });
  if (!document.querySelector("#panel-trends").hidden) loadHistoricalStations();
  if (config.demoMode) {
    document.querySelector("#trend-data-source-note").textContent =
      "Demo mode uses example records; results are not loaded from the historical CSV.";
  }

  loadParameterDefinitions();
  updateButtons();
}






