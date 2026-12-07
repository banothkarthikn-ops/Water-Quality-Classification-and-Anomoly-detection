import { api } from "./api.js?v=trends-implementation-2";
import { config } from "./config.js?v=jalpragya-api-1";
import { hasWorkspaceAccess, onAccessChange } from "./access.js?v=access-layer-3";
import { WaterCursor } from "./effects/waterCursor.js?v=water-effects-3";
import { initializeWorkspace } from "./workspace.js?v=recent-db-1";
import { initializeTrends } from "./trends.js?v=readable-picker-6";

const elements = {
  kpiGrid: document.querySelector("#kpi-grid"),
  overviewError: document.querySelector("#overview-error"),
  overviewErrorMessage: document.querySelector("#overview-error-message"),
  recordsBody: document.querySelector("#records-body"),
  resultCount: document.querySelector("#result-count"),
  pageSummary: document.querySelector("#page-summary"),
  pageIndicator: document.querySelector("#page-indicator"),
  pagePrevious: document.querySelector("#page-prev"),
  pageNext: document.querySelector("#page-next"),
  filtersForm: document.querySelector("#filters-form"),
  query: document.querySelector("#filter-query"),
  year: document.querySelector("#filter-year"),
  qualityClass: document.querySelector("#filter-quality"),
  sourceType: document.querySelector("#filter-source-type"),
  periodLabel: document.querySelector("#period-label"),
  themeToggle: document.querySelector("#theme-toggle"),
  waterEffectsToggle: document.querySelector("#water-effects-toggle"),
  devAccessBadge: document.querySelector("#dev-access-badge")
};

const state = { page: 1, totalPages: 1 };
const numberFormatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const OPENING_INTRO_START_DELAY_MS = 180;

function showDemoBanner() {
  document.querySelector("#mock-banner").hidden = !config.demoMode;
}

function setKpiValue(name, value) {
  const target = document.querySelector(`[data-kpi="${name}"] [data-value]`);
  if (!target) return;

  if (typeof value !== "number" || !Number.isFinite(value)) {
    target.textContent = "—";
    return;
  }

  if (name === "latestYear") {
    target.textContent = String(value);
    return;
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion || value === 0) {
    target.textContent = numberFormatter.format(value);
    return;
  }

  const duration = 650;
  const start = performance.now();
  function draw(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - (1 - progress) ** 3;
    target.textContent = numberFormatter.format(Math.round(value * eased));
    if (progress < 1) window.requestAnimationFrame(draw);
  }
  window.requestAnimationFrame(draw);
}

function renderOverviewError(message) {
  elements.overviewErrorMessage.textContent = message;
  elements.overviewError.hidden = false;
}

function clearOverviewError() {
  elements.overviewError.hidden = true;
}

function formatYearRange(yearRange) {
  if (!yearRange || typeof yearRange.from !== "number" || typeof yearRange.to !== "number") {
    return "Reporting period unavailable";
  }
  return yearRange.from === yearRange.to
    ? `Reporting year ${yearRange.from}`
    : `Reporting years ${yearRange.from}–${yearRange.to}`;
}

function updateFilterOptions(qualityClasses, yearRange, sourceTypes = []) {
  const currentQuality = elements.qualityClass.value;
  const safeClasses = Array.isArray(qualityClasses) ? qualityClasses : [];
  elements.qualityClass.replaceChildren(new Option("All quality classes", ""));
  safeClasses.forEach((qualityClass) => {
    if (typeof qualityClass === "string") {
      elements.qualityClass.add(new Option(displayWaterQualityClass(qualityClass), qualityClass));
    }
  });
  if (safeClasses.includes(currentQuality)) elements.qualityClass.value = currentQuality;

  const currentYear = elements.year.value;
  elements.year.replaceChildren(new Option("All years", ""));
  if (
    yearRange &&
    Number.isInteger(yearRange.from) &&
    Number.isInteger(yearRange.to) &&
    yearRange.to >= yearRange.from
  ) {
    for (let year = yearRange.to; year >= yearRange.from; year -= 1) {
      elements.year.add(new Option(String(year), String(year)));
    }
  }
  if ([...elements.year.options].some((option) => option.value === currentYear)) {
    elements.year.value = currentYear;
  }

  const currentSourceType = elements.sourceType.value;
  elements.sourceType.replaceChildren(new Option("All source types", ""));
  (Array.isArray(sourceTypes) ? sourceTypes : []).forEach((sourceType) => {
    if (typeof sourceType === "string") {
      const words = sourceType.replaceAll("_", " ");
      const label = words.toLowerCase() === "lake reservoir" ? "Lake / reservoir" : words.replace(/\b\w/g, (letter) => letter.toUpperCase());
      elements.sourceType.add(new Option(label, sourceType));
    }
  });
  if ([...elements.sourceType.options].some((option) => option.value === currentSourceType)) {
    elements.sourceType.value = currentSourceType;
  }
}

function renderOverview(data) {
  const summary = data?.summary || {};
  setKpiValue("datasetRecords", summary.datasetRecords);
  setKpiValue("stationCount", summary.stationCount);
  setKpiValue("latestYear", summary.latestYear);
  const latestYearFoot = document.querySelector('[data-kpi="latestYear"] .kpi-foot');
  if (latestYearFoot) {
    latestYearFoot.textContent = summary.latestYearSource === "mysql"
      ? "MySQL save year; historical records through " + (data?.yearRange?.to ?? "—")
      : "Latest year in historical records";
  }
  elements.periodLabel.textContent = formatYearRange(data?.yearRange);
  updateFilterOptions(data?.qualityClasses, data?.yearRange, data?.sourceTypes);
}

// Fetches historical dataset totals and filter values for the overview.
async function loadOverview() {
  elements.kpiGrid.setAttribute("aria-busy", "true");
  try {
    const response = await api.getDatasetOverview();
    renderOverview(response?.data);
  } catch (error) {
    renderOverviewError(error.message);
  } finally {
    elements.kpiGrid.setAttribute("aria-busy", "false");
  }
}

function currentFilters() {
  return {
    query: elements.query.value.trim(),
    year: elements.year.value,
    qualityClass: elements.qualityClass.value,
    sourceType: elements.sourceType.value,
    page: state.page,
    pageSize: config.pageSize
  };
}

function statusClass(value) {
  const normalized = String(value || "").toLowerCase();
  if (normalized === "approved" || normalized === "reviewed") return "approved";
  if (normalized === "meets_assessed_limits") return "meets";
  if (normalized === "within_permissible_limits") return "permissible";
  if (normalized === "not_suitable") return "not-suitable";
  if (normalized === "insufficient_data") return "insufficient";
  return "";
}

function labelForStatus(value) {
  return String(value || "Not available")
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function displayWaterQualityClass(value) {
  return String(value || "Not available").trim().replace(/_/g, " ");
}

function displayReviewGroup(value) {
  return String(value || "Not available").trim().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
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

function renderRows(records) {
  elements.recordsBody.replaceChildren();
  if (!Array.isArray(records) || records.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = `<td colspan="4" class="empty-cell">
      <span class="empty-state-icon"><i class="bi bi-water" aria-hidden="true"></i></span>
      <p class="empty-state-title">No historical dataset records match these filters</p>
      <p class="empty-state-copy">Try adjusting the filters, or check back when reviewed records are available.</p>
    </td>`;
    elements.recordsBody.append(row);
    return;
  }

  records.forEach((record) => {
    const row = document.createElement("tr");
    const stationCell = document.createElement("td");
    const station = document.createElement("div");
    const stationName = document.createElement("strong");
    const stationId = document.createElement("span");
    station.className = "station-cell";
    stationName.textContent = displayStationName(record.station?.name) || "Station name unavailable";
    stationId.textContent = record.station?.id || record.sampleId || "ID unavailable";
    station.append(stationName, stationId);
    stationCell.append(station);

    const yearCell = document.createElement("td");
    yearCell.textContent = Number.isInteger(record.year) ? String(record.year) : "—";

    const qualityCell = document.createElement("td");
    const quality = document.createElement("span");
    const qualityText = displayWaterQualityClass(record.qualityClass);
    quality.className = `quality-pill ${qualityText.toLowerCase() === "good" ? "good" : qualityText.toLowerCase() === "poor" ? "poor" : ""}`;
    quality.textContent = qualityText;
    qualityCell.append(quality);

    const reviewCell = document.createElement("td");
    const review = document.createElement("span");
    review.className = "status-pill";
    review.textContent = labelForStatus(record.reviewGroup);
    reviewCell.append(review);

    row.append(stationCell, yearCell, qualityCell, reviewCell);
    elements.recordsBody.append(row);
  });
}

function renderTableError(message) {
  const row = document.createElement("tr");
  const cell = document.createElement("td");
  cell.colSpan = 4;
  cell.className = "empty-cell";
  const icon = document.createElement("span");
  icon.className = "empty-state-icon";
  icon.innerHTML = '<i class="bi bi-exclamation-circle" aria-hidden="true"></i>';
  const title = document.createElement("p");
  title.className = "empty-state-title";
  title.textContent = "Records could not be loaded";
  const copy = document.createElement("p");
  copy.className = "empty-state-copy";
  copy.textContent = message;
  cell.append(icon, title, copy);
  row.append(cell);
  elements.recordsBody.replaceChildren(row);
}

function updatePagination(pagination = {}) {
  const page = Number.isInteger(pagination.page) ? pagination.page : state.page;
  const pageSize = Number.isInteger(pagination.pageSize) ? pagination.pageSize : config.pageSize;
  const total = Number.isInteger(pagination.total) ? pagination.total : 0;
  state.totalPages = Number.isInteger(pagination.totalPages) ? Math.max(1, pagination.totalPages) : 1;
  state.page = page;
  elements.resultCount.textContent = `${numberFormatter.format(total)} ${total === 1 ? "record" : "records"}`;
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  elements.pageSummary.textContent = total === 0
    ? "No records to display"
    : `Showing ${numberFormatter.format(first)}–${numberFormatter.format(last)} of ${numberFormatter.format(total)} records`;
  elements.pageIndicator.textContent = `${page} / ${state.totalPages}`;
  elements.pagePrevious.disabled = page <= 1;
  elements.pageNext.disabled = page >= state.totalPages || total === 0;
}

// Fetches the current public sample page with active filters; the caller renders approved fields, counts, and pagination.
async function loadSamples() {
  elements.recordsBody.setAttribute("aria-busy", "true");
  elements.resultCount.textContent = "Loading records…";
  try {
    const response = await api.getDatasetSamples(currentFilters());
    renderRows(response?.data);
    updatePagination(response?.pagination);
  } catch (error) {
    renderTableError(error.message);
    elements.resultCount.textContent = "Records unavailable";
    elements.pageSummary.textContent = "Pagination unavailable";
    elements.pageIndicator.textContent = "—";
    elements.pagePrevious.disabled = true;
    elements.pageNext.disabled = true;
  } finally {
    elements.recordsBody.setAttribute("aria-busy", "false");
  }
}

function setWorkspaceTabs() {
  const allowed = hasWorkspaceAccess();
  document.querySelectorAll(".workspace-tab").forEach((tab) => {
    tab.disabled = !allowed;
    tab.setAttribute("aria-disabled", String(!allowed));
    tab.title = allowed ? "" : "Sign in to open the scientist workspace.";
    tab.querySelector(".nav-lock").hidden = allowed;
  });
}

function watchAccessChanges() {
  onAccessChange((accessState) => {
    elements.devAccessBadge.hidden = !accessState.isDev;
    setWorkspaceTabs();
    if (!accessState.hasAccess) activateTab("overview");
  });
}

let activeMainTab = "overview";

function closeMobileNavigation() {
  const navigation = document.querySelector("#main-navigation");
  if (!navigation.classList.contains("show")) return;

  const collapse = window.bootstrap?.Collapse;
  if (collapse) {
    collapse.getOrCreateInstance(navigation).hide();
    return;
  }

  navigation.classList.remove("show");
  document.querySelector(".nav-menu-toggle")?.setAttribute("aria-expanded", "false");
}

function scrollToPanelHeading(panel, shouldFocus = true) {
  const topbar = document.querySelector(".topbar");
  const topOffset = topbar?.getBoundingClientRect().height || 0;
  const panelTop = panel.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({ top: Math.max(0, panelTop - topOffset), behavior: "auto" });

  if (shouldFocus) {
    const heading = panel.querySelector("h1, h2");
    if (heading) {
      if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
  }
}

function activateTab(name, { updateHash = true, focusPanel = true } = {}) {
  const knownTab = [...document.querySelectorAll(".nav-tab")]
    .some((tab) => tab.dataset.tab === name);
  const nextTab = knownTab && (name === "overview" || hasWorkspaceAccess())
    ? name
    : "overview";
  const changed = activeMainTab !== nextTab;

  document.querySelectorAll(".nav-tab").forEach((tab) => {
    const active = tab.dataset.tab === nextTab;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  let activePanel = null;
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    const active = panel.dataset.panel === nextTab;
    panel.hidden = !active;
    panel.classList.toggle("is-active", active);
    if (active) activePanel = panel;
  });

  if (updateHash && window.location.hash !== `#${nextTab}`) {
    window.history.pushState({ jalpragyaTab: nextTab }, "", `#${nextTab}`);
  }

  activeMainTab = nextTab;
  closeMobileNavigation();
  if (activePanel) scrollToPanelHeading(activePanel, focusPanel);
  if (changed) {
    window.dispatchEvent(new CustomEvent("jalpragya:main-tab-activated", { detail: { tab: nextTab } }));
  }
}

function syncMainTabFromLocation() {
  const requestedTab = window.location.hash.slice(1);
  const knownTab = [...document.querySelectorAll(".nav-tab")]
    .some((tab) => tab.dataset.tab === requestedTab);
  const nextTab = knownTab && (requestedTab === "overview" || hasWorkspaceAccess())
    ? requestedTab
    : "overview";

  if (window.location.hash !== `#${nextTab}`) {
    window.history.replaceState(window.history.state, "", `#${nextTab}`);
  }
  activateTab(nextTab, { updateHash: false, focusPanel: true });
}

function setupMainNavigation() {
  const tabs = [...document.querySelectorAll(".nav-tab")];
  tabs.forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab.dataset.tab));
    tab.addEventListener("keydown", (event) => {
      const availableTabs = tabs.filter((item) => !item.disabled);
      const currentIndex = availableTabs.indexOf(tab);
      let nextIndex = currentIndex;
      if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % availableTabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (currentIndex - 1 + availableTabs.length) % availableTabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = availableTabs.length - 1;
      else return;

      event.preventDefault();
      activateTab(availableTabs[nextIndex].dataset.tab);
    });
  });

  document.querySelector(".brand").addEventListener("click", (event) => {
    event.preventDefault();
    activateTab("overview");
  });

  window.addEventListener("hashchange", syncMainTabFromLocation);
  window.addEventListener("popstate", syncMainTabFromLocation);
  syncMainTabFromLocation();
}
function setupTheme() {
  const savedTheme = localStorage.getItem("jalpragya-theme");
  const theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "light";
  document.documentElement.dataset.theme = theme;
  updateThemeButton(theme);
  elements.themeToggle.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem("jalpragya-theme", nextTheme);
    updateThemeButton(nextTheme);
  });
}

// Sets the user's water-effects preference, creates the canvas only when enabled, and stops it for reduced motion.
function setupWaterEffects() {
  const mediaPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const storedPreference = localStorage.getItem("jalpragya-water-effects");
  let enabled = storedPreference !== "off";
  let waterCursor = null;

  if (storedPreference === null) {
    localStorage.setItem("jalpragya-water-effects", "on");
  }

  // Called at setup and on preference changes; updates button state and creates or stops the canvas.
  const update = () => {
    const reducedMotion = mediaPreference.matches;
    const active = enabled && !reducedMotion;
    elements.waterEffectsToggle.disabled = reducedMotion;
    elements.waterEffectsToggle.setAttribute("aria-pressed", String(active));
    elements.waterEffectsToggle.setAttribute(
      "aria-label",
      reducedMotion ? "Water effects disabled by reduced-motion preference" : "Water effects"
    );
    elements.waterEffectsToggle.title = reducedMotion
      ? "Water effects disabled by reduced-motion preference"
      : `Water effects ${active ? "on" : "off"}`;

    if (active && !waterCursor) {
      waterCursor = new WaterCursor();
      waterCursor.start();
    } else if (!active && waterCursor) {
      waterCursor.stop();
      waterCursor = null;
    }
  };

  elements.waterEffectsToggle.addEventListener("click", () => {
    if (mediaPreference.matches) return;
    enabled = !enabled;
    localStorage.setItem("jalpragya-water-effects", enabled ? "on" : "off");
    update();
  });
  mediaPreference.addEventListener("change", update);
  update();
}

function updateThemeButton(theme) {
  const lightTheme = theme === "light";
  elements.themeToggle.innerHTML = `<i class="bi bi-${lightTheme ? "moon" : "sun"}" aria-hidden="true"></i>`;
  elements.themeToggle.setAttribute("aria-label", `Switch to ${lightTheme ? "dark" : "light"} theme`);
  elements.themeToggle.title = `Switch to ${lightTheme ? "dark" : "light"} theme`;
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue("--page").trim();
}

function bindEvents() {
  elements.filtersForm.addEventListener("submit", (event) => {
    event.preventDefault();
    state.page = 1;
    loadSamples();
  });
  [elements.year, elements.qualityClass, elements.sourceType].forEach((filter) => {
    filter.addEventListener("change", () => {
      state.page = 1;
      loadSamples();
    });
  });
  elements.query.addEventListener("search", () => {
    state.page = 1;
    loadSamples();
  });
  elements.pagePrevious.addEventListener("click", () => {
    if (state.page > 1) {
      state.page -= 1;
      loadSamples();
    }
  });
  elements.pageNext.addEventListener("click", () => {
    if (state.page < state.totalPages) {
      state.page += 1;
      loadSamples();
    }
  });
  document.querySelector("#reset-filters").addEventListener("click", () => {
    elements.filtersForm.reset();
    state.page = 1;
    loadSamples();
  });
  document.querySelector("#retry-overview").addEventListener("click", () => {
    clearOverviewError();
    loadOverview();
    loadSamples();
  });
}

// Starts the first-session opening after the page is ready; user input skips it and the final transform transition completes it.
function setupOpeningIntro() {
  const root = document.documentElement;
  if (root.dataset.openingIntro !== "pending") return;

  if (
    document.visibilityState !== "visible" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    root.removeAttribute("data-opening-intro");
    return;
  }

  const records = document.querySelector(".records-section");
  let startTimer;
  let fallbackTimer;

  // Called on click, key press, final transition, or timeout; restores normal styles without affecting layout.
  const finishOpeningIntro = () => {
    root.removeAttribute("data-opening-intro");
    window.removeEventListener("click", finishOpeningIntro);
    window.removeEventListener("keydown", finishOpeningIntro);
    root.removeEventListener("transitionend", handleOpeningTransition);
    window.clearTimeout(startTimer);
    window.clearTimeout(fallbackTimer);
  };

  // Watches only the records section's final transform so the full stagger completes before cleanup.
  const handleOpeningTransition = (event) => {
    if (event.target === records && event.propertyName === "transform") {
      finishOpeningIntro();
    }
  };

  window.addEventListener("click", finishOpeningIntro);
  window.addEventListener("keydown", finishOpeningIntro);
  root.addEventListener("transitionend", handleOpeningTransition);

  // The short hold lets the page settle; CSS transitions then bring each section forward without delaying data requests.
  window.requestAnimationFrame(() => {
    if (root.dataset.openingIntro !== "pending") return;
    startTimer = window.setTimeout(() => {
      if (root.dataset.openingIntro !== "pending") return;
      root.dataset.openingIntro = "running";
      fallbackTimer = window.setTimeout(finishOpeningIntro, 1300);
    }, OPENING_INTRO_START_DELAY_MS);
  });
}

function initialize() {
  setupOpeningIntro();
  showDemoBanner();
  setupTheme();
  setWorkspaceTabs();
  setupMainNavigation();
  bindEvents();
  watchAccessChanges();
  initializeWorkspace();
  initializeTrends();
  setupWaterEffects();
  loadOverview();
  loadSamples();
}

initialize();












