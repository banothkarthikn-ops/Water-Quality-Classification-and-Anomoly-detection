import { config } from "./config.js?v=jalpragya-api-1";

export const ROUTES = Object.freeze({
  datasetOverview: "/api/dataset/overview",
  datasetSamples: "/api/dataset/samples",
  stations: "/api/stations",
  stationHistory: (stationId) => `/api/stations/${encodeURIComponent(stationId)}/history`,
  trends: "/api/trends",
  recentPredictions: "/api/predictions/recent",
  reports: "/api/reports",
  samples: "/api/dataset/samples",
  sample: (sampleId) => `/api/dataset/samples/${encodeURIComponent(sampleId)}`,
  sampleImport: "/samples/import",
  predict: "/predict",
  investigations: "/investigations",
  investigation: (sampleId) => `/investigations/${encodeURIComponent(sampleId)}`,
  publicationApprove: (sampleId) => `/publication/${encodeURIComponent(sampleId)}/approve`,
  publicationReject: (sampleId) => `/publication/${encodeURIComponent(sampleId)}/reject`,
  authLogin: "/auth/login",
  authLogout: "/auth/logout",
  authMe: "/auth/me"
});

// Requests one configured API resource and returns its response; screen loaders render it or surface a safe error.
async function request(path, searchParams = new URLSearchParams(), options = {}) {
  if (config.demoMode) {
    const { mockRequest } = await import("./mock.js");
    return mockRequest(path, searchParams, options, ROUTES);
  }

  const url = new URL(`${config.apiBaseUrl}${path}`);
  searchParams.forEach((value, key) => {
    if (value !== "") url.searchParams.append(key, value);
  });

  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers = { Accept: "application/json", ...options.headers };
  if (options.body && !isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let response;
  try {
    const requestOptions = {
      ...options,
      credentials: options.credentials || config.apiCredentials,
      headers
    };
    response = await fetch(url, requestOptions);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error("Unable to reach the JALPRAGYA API. Check the service URL and try again.");
    }
    throw error;
  }

  if (response.status === 401 || response.status === 403) {
    window.dispatchEvent(new CustomEvent("jalpragya:api-unauthorized", {
      detail: { status: response.status }
    }));
    const error = new Error("You don't have permission for this action.");
    error.status = response.status;
    throw error;
  }

  if (!response.ok) {
    const message = response.status === 404 || response.status === 405
      ? "This feature isn't available on the server yet."
      : "The service could not complete this request.";
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) return null;
  try {
    return await response.json();
  } catch {
    throw new Error("The service returned an unexpected response.");
  }
}

export const api = Object.freeze({
  request(path, options = {}) {
    return request(path, new URLSearchParams(), options);
  },
  getStations(sourceType = "") {
    const params = new URLSearchParams();
    if (sourceType) params.set("source_type", sourceType);
    return request(ROUTES.stations, params);
  },
  getStationHistory(stationId) {
    return request(ROUTES.stationHistory(stationId));
  },
  getRecentPredictions(limit = 10) {
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    return request(ROUTES.recentPredictions, params);
  },
  getAnnualTrends(filters) {
    const params = new URLSearchParams();
    (filters.stationIds || []).forEach((stationId) => params.append("station_id", stationId));
    params.set("from_year", String(filters.fromYear));
    params.set("to_year", String(filters.toYear));
    params.set("parameter", filters.parameter);
    if (filters.sourceType) params.set("source_type", filters.sourceType);
    return request(ROUTES.trends, params);
  },
  generateReport(payload) {
    return request(ROUTES.reports, new URLSearchParams(), {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  async getSamples(filters = {}) {
    // The scientist sample list shows historical CSV rows, not saved predictions.
    const params = new URLSearchParams();
    if (filters.station) params.set("station_id", filters.station);
    if (filters.year) params.set("year", String(filters.year));
    if (filters.source_type) params.set("source_type", filters.source_type);
    if (filters.quality_class) params.set("quality_class", filters.quality_class);
    if (filters.review_group) params.set("review_group", filters.review_group);

    params.set("page", String(filters.page || 1));
    params.set("page_size", String(filters.page_size || 10));

    const response = await request(ROUTES.datasetSamples, params);
    const records = (response.data || []).map((record) => ({
      sample_id: record.sampleId,
      station_id: record.station?.id,
      station_name: record.station?.name,
      year: record.year,
      wqi_class: record.qualityClass,
      cpcb_class: record.cpcClass,
      source_type: record.sourceType,
      review_group: record.reviewGroup
    }));
    const pagination = response.pagination || {};
    return {
      data: records,
      pagination: {
        page: pagination.page,
        page_size: pagination.pageSize,
        total: pagination.total,
        total_pages: pagination.totalPages
      }
    };
  },
  getSample(sampleId) {
    return request(ROUTES.sample(sampleId));
  },
  importSamples(file, onProgress = () => {}) {
    if (config.demoMode) {
      return Promise.reject(new Error("CSV import is unavailable in demo mode."));
    }
    const body = new FormData();
    body.append("file", file, file.name);
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${config.apiBaseUrl}${ROUTES.sampleImport}`);
      xhr.withCredentials = config.apiCredentials === "include";
      xhr.setRequestHeader("Accept", "application/json");
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
      });
      xhr.addEventListener("error", () => reject(new Error("Unable to reach the JALPRAGYA API. Check the service URL and try again.")));
      xhr.addEventListener("load", () => {
        let response;
        try { response = JSON.parse(xhr.responseText); } catch { response = null; }
        if (xhr.status === 401 || xhr.status === 403) {
          window.dispatchEvent(new CustomEvent("jalpragya:api-unauthorized", { detail: { status: xhr.status } }));
          reject(new Error("You don't have permission for this action."));
          return;
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          const message = xhr.status === 404 || xhr.status === 405
            ? "This feature isn't available on the server yet."
            : response?.detail || "The service could not complete this request.";
          reject(new Error(message));
          return;
        }
        resolve(response);
      });
      xhr.send(body);
    });
  },
  saveAndAnalyzeSample(payload) {
    return request(ROUTES.predict, new URLSearchParams(), {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  analyzeOnly(payload) {
    return request(ROUTES.predict, new URLSearchParams(), {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  createInvestigation(payload) {
    return request(ROUTES.investigations, new URLSearchParams(), {
      method: "POST",
      body: JSON.stringify(payload)
    });
  },
  getInvestigation(sampleId) {
    return request(ROUTES.investigation(sampleId));
  },
  approvePublication(sampleId) {
    return request(ROUTES.publicationApprove(sampleId), new URLSearchParams(), {
      method: "POST"
    });
  },
  rejectPublication(sampleId) {
    return request(ROUTES.publicationReject(sampleId), new URLSearchParams(), {
      method: "POST"
    });
  },
  getDatasetOverview() {
    return request(ROUTES.datasetOverview);
  },
  getDatasetSamples(filters) {
    const params = new URLSearchParams();
    const queryNames = {
      query: "query",
      year: "year",
      qualityClass: "quality_class",
      sourceType: "source_type",
      page: "page",
      pageSize: "page_size"
    };
    Object.entries(queryNames).forEach(([key, queryName]) => {
      const value = filters[key];
      if (value !== "" && value !== undefined && value !== null) params.set(queryName, String(value));
    });
    return request(ROUTES.datasetSamples, params);
  }
});



