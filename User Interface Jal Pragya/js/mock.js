const measurementKeys = [
  "pH", "DO", "BOD", "Cond", "Nitrate", "COD", "TotalColi", "FecalColi",
  "Turbidity", "TotAlk", "Chloride", "Sulphate", "Hardness", "TDS", "TSS", "Fluoride"
];

const demoMeasurements = Object.freeze({
  pH: 7.1,
  DO: 5.2,
  BOD: 3.1,
  Cond: 280,
  Nitrate: 1.2,
  COD: 12,
  TotalColi: 120,
  FecalColi: 18,
  Turbidity: 2.4,
  TotAlk: 110,
  Chloride: 23,
  Sulphate: 18,
  Hardness: 140,
  TDS: 220,
  TSS: 8,
  Fluoride: 0.4
});

const stations = [
  { station_id: "DEMO-001", station_name: "Demo Station A", water_body_type: "River", coordinates: { verified: true, latitude: 17.39, longitude: 78.48 } },
  { station_id: "DEMO-002", station_name: "Demo Station B", water_body_type: "Lake", coordinates: { verified: true, latitude: 16.50, longitude: 80.64 } },
  { station_id: "DEMO-003", station_name: "Demo Station C", water_body_type: "Reservoir", coordinates: { verified: true, latitude: 15.83, longitude: 78.03 } },
  { station_id: "DEMO-004", station_name: "Demo Station D", water_body_type: "River" },
  { station_id: "DEMO-005", station_name: "Demo Station E", water_body_type: "Pond" },
  { station_id: "DEMO-006", station_name: "Demo Station F", water_body_type: "Lake" },
  { station_id: "DEMO-007", station_name: "Demo Station G", water_body_type: "Reservoir" },
  { station_id: "DEMO-008", station_name: "Demo Station H", water_body_type: "River" }
];

const analysisFixtures = [
  {
    scenario: "normal",
    classification: {
      qualityClass: "Demo result: Class A",
      classProbabilities: { "Demo result: Class A": 0.76, "Demo result: Class B": 0.24 }
    },
    anomaly: {
      detectors: {
        isolationForest: { result: "Demo result: no vote" },
        lof: { result: "Demo result: no vote" },
        oneClassSvm: { result: "Demo result: no vote" }
      },
      voteCount: 0,
      consensus: "Demo result: no anomaly votes",
      topUnusualParameters: []
    }
  },
  {
    scenario: "one_vote_review_required",
    classification: {
      qualityClass: "Demo result: Class B",
      classProbabilities: { "Demo result: Class B": 0.61, "Demo result: Class C": 0.39 }
    },
    anomaly: {
      detectors: {
        isolationForest: { result: "Demo result: vote" },
        lof: { result: "Demo result: no vote" },
        oneClassSvm: { result: "Demo result: no vote" }
      },
      voteCount: 1,
      consensus: "Demo result: review required",
      topUnusualParameters: [{ parameter: "Nitrate", note: "Demo fixture only" }]
    }
  },
  {
    scenario: "two_vote_anomaly",
    classification: {
      qualityClass: "Demo result: Class C",
      classProbabilities: { "Demo result: Class C": 0.68, "Demo result: Class B": 0.32 }
    },
    anomaly: {
      detectors: {
        isolationForest: { result: "Demo result: vote" },
        lof: { result: "Demo result: vote" },
        oneClassSvm: { result: "Demo result: no vote" }
      },
      voteCount: 2,
      consensus: "Demo result: anomaly",
      topUnusualParameters: [
        { parameter: "Turbidity", note: "Demo fixture only" },
        { parameter: "DO", note: "Demo fixture only" }
      ]
    }
  },
  {
    scenario: "three_vote_anomaly",
    classification: {
      qualityClass: "Demo result: Class D",
      classProbabilities: { "Demo result: Class D": 0.83, "Demo result: Class C": 0.17 }
    },
    anomaly: {
      detectors: {
        isolationForest: { result: "Demo result: vote" },
        lof: { result: "Demo result: vote" },
        oneClassSvm: { result: "Demo result: vote" }
      },
      voteCount: 3,
      consensus: "Demo result: anomaly",
      topUnusualParameters: [
        { parameter: "FecalColi", note: "Demo fixture only" },
        { parameter: "TotalColi", note: "Demo fixture only" }
      ]
    }
  }
];

const invalidInputCase = {
  status: 422,
  message: "Demo result: invalid input was rejected. No sample was saved and no analysis was run.",
  code: "DEMO_INVALID_INPUT"
};

const sampleYearsByStation = [
  [2021, 2022, 2023, 2024, 2025],
  [2021, 2023, 2024],
  [2022, 2023, 2025],
  [2021, 2022, 2024, 2025],
  [2021, 2023, 2025],
  [2022, 2023, 2024],
  [2021, 2022, 2025],
  [2022]
];

let nextSampleOrdinal = 1;
let nextAnalysisFixture = 0;
let nextReportOrdinal = 1;
const samples = [];
const investigations = new Map();

function copy(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function apiError(status, message, code) {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
}

function getAnalysisFixture(index) {
  const fixture = analysisFixtures[index % analysisFixtures.length];
  return {
    classification: copy(fixture.classification),
    anomaly: copy(fixture.anomaly),
    screening: {
      status: "insufficient_data",
      note: "Canned demo result; screening is not a safety certification."
    },
    warnings: ["Demo result: canned interface example; not model output."]
  };
}

function statusForAnalysis(analysis) {
  if (analysis.anomaly.voteCount === 1) return "review_required";
  if (analysis.anomaly.voteCount > 1) return "anomaly";
  return "normal";
}

function createSample(station, year, measurements, ordinal, fixtureIndex) {
  const analysis = getAnalysisFixture(fixtureIndex);
  const publicationStatus = ordinal % 3 === 0 ? "approved" : "pending";
  const reviewStatus = publicationStatus === "approved"
    ? "reviewed"
    : analysis.anomaly.voteCount === 1 ? "review_required" : "pending";

  return {
    sample_id: `DEMO-SAMPLE-${String(ordinal).padStart(3, "0")}`,
    station_id: station.station_id,
    station_name: station.station_name,
    year,
    source_type: station.water_body_type,
    predicted_class: analysis.classification.qualityClass,
    anomaly_status: statusForAnalysis(analysis),
    review_status: reviewStatus,
    publication_status: publicationStatus,
    screening_status: analysis.screening.status,
    measurements: copy(measurements),
    analysis
  };
}

sampleYearsByStation.forEach((years, stationIndex) => {
  years.forEach((year) => {
    samples.push(createSample(
      stations[stationIndex],
      year,
      demoMeasurements,
      nextSampleOrdinal,
      nextSampleOrdinal - 1
    ));
    nextSampleOrdinal += 1;
  });
});

function readBody(body) {
  if (typeof body !== "string") return {};
  try {
    return JSON.parse(body);
  } catch {
    throw apiError(400, "The demo request body must be valid JSON.");
  }
}

function hasValidMeasurements(payload, includeSampleFields) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return false;
  const expectedKeys = includeSampleFields
    ? [...measurementKeys, "station_id", "year"]
    : measurementKeys;
  if (
    Object.keys(payload).length !== expectedKeys.length ||
    Object.keys(payload).some((key) => !expectedKeys.includes(key))
  ) {
    return false;
  }
  if (measurementKeys.some((key) =>
    typeof payload[key] !== "number" || !Number.isFinite(payload[key]) || payload[key] < 0
  )) {
    return false;
  }
  if (payload.pH < 0 || payload.pH > 14) return false;
  return !includeSampleFields ||
    (typeof payload.station_id === "string" && Number.isInteger(payload.year));
}

function projectSample(sample) {
  return {
    sample_id: sample.sample_id,
    station_id: sample.station_id,
    station_name: sample.station_name,
    year: sample.year,
    source_type: sample.source_type,
    predicted_class: sample.predicted_class,
    anomaly_status: sample.anomaly_status,
    review_status: sample.review_status,
    publication_status: sample.publication_status
  };
}

function paginate(records, searchParams, pageSizeKey) {
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const pageSize = Math.max(1, Number(searchParams.get(pageSizeKey)) || 10);
  const start = (page - 1) * pageSize;
  return {
    data: records.slice(start, start + pageSize),
    pagination: {
      page,
      [pageSizeKey]: pageSize,
      total: records.length,
      total_pages: Math.max(1, Math.ceil(records.length / pageSize))
    }
  };
}

function getPublicOverview() {
  const years = samples.map((sample) => sample.year);
  return {
    data: {
      summary: {
        datasetRecords: samples.length,
        stationCount: new Set(samples.map((sample) => sample.station_id)).size,
        latestYear: years.length ? Math.max(...years) : null
      },
      yearRange: years.length ? { from: Math.min(...years), to: Math.max(...years) } : { from: null, to: null },
      qualityClasses: [...new Set(samples.map((sample) => sample.predicted_class))],
      sourceTypes: [...new Set(stations.map((station) => station.water_body_type))]
    }
  };
}

function getPublicSamples(searchParams) {
  const query = (searchParams.get("query") || "").trim().toLowerCase();
  const year = searchParams.get("year");
  const qualityClass = searchParams.get("quality_class");
  const sourceType = searchParams.get("source_type");
  const records = samples
    .filter((sample) => {
      const searchable = `${sample.sample_id} ${sample.station_id} ${sample.station_name}`.toLowerCase();
      return (!query || searchable.includes(query)) &&
        (!year || String(sample.year) === year) &&
        (!qualityClass || sample.predicted_class === qualityClass) &&
        (!sourceType || sample.source_type === sourceType);
    })
    .map((sample) => ({
      sampleId: sample.sample_id,
      station: { id: sample.station_id, name: sample.station_name },
      year: sample.year,
      qualityClass: sample.predicted_class,
      sourceType: sample.source_type
    }));
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const pageSize = Math.max(1, Number(searchParams.get("page_size")) || 10);
  const start = (page - 1) * pageSize;
  return {
    data: records.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total: records.length,
      totalPages: Math.max(1, Math.ceil(records.length / pageSize))
    }
  };
}

function getSamples(searchParams) {
  const query = (searchParams.get("query") || "").trim().toLowerCase();
  const year = searchParams.get("year");
  const sourceType = searchParams.get("source_type");
  const qualityClass = searchParams.get("quality_class");
  const records = [...samples]
    .filter((sample) => {
      const searchable = `${sample.sample_id} ${sample.station_id} ${sample.station_name}`.toLowerCase();
      return (!query || searchable.includes(query)) &&
        (!year || String(sample.year) === year) &&
        (!sourceType || sample.source_type === sourceType) &&
        (!qualityClass || sample.predicted_class === qualityClass);
    })
    .map((sample) => ({
      sampleId: sample.sample_id,
      station: { id: sample.station_id, name: sample.station_name },
      year: sample.year,
      qualityClass: sample.predicted_class,
      sourceType: sample.source_type
    }));
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const pageSize = Math.max(1, Number(searchParams.get("page_size")) || 10);
  const start = (page - 1) * pageSize;
  return {
    data: records.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total: records.length,
      totalPages: Math.max(1, Math.ceil(records.length / pageSize))
    }
  };
}
function findSampleForRoute(path, routeBuilder) {
  return samples.find((sample) => routeBuilder(sample.sample_id) === path);
}

function getAnnualTrends(searchParams) {
  const stationIds = [...new Set(searchParams.getAll("station_id"))];
  const fromYear = Number(searchParams.get("from_year"));
  const toYear = Number(searchParams.get("to_year"));
  const parameter = searchParams.get("parameter");
  if (
    !stationIds.length ||
    !Number.isInteger(fromYear) ||
    !Number.isInteger(toYear) ||
    fromYear > toYear ||
    !measurementKeys.includes(parameter)
  ) {
    throw apiError(400, "Select stations, a valid annual range, and a known parameter.");
  }
  if (stationIds.some((stationId) => !stations.some((station) => station.station_id === stationId))) {
    throw apiError(404, "A selected demo station was not found.");
  }

  const selectedSamples = samples.filter((sample) =>
    stationIds.includes(sample.station_id) && sample.year >= fromYear && sample.year <= toYear
  );
  const years = [...new Set(selectedSamples.map((sample) => sample.year))].sort((a, b) => a - b);
  const stationSeries = stationIds.map((stationId) => {
    const station = stations.find((item) => item.station_id === stationId);
    const annualValues = years.flatMap((year) => {
      const yearSamples = selectedSamples.filter((sample) =>
        sample.station_id === stationId && sample.year === year
      );
      if (!yearSamples.length) return [];
      const mean = yearSamples.reduce((sum, sample) => sum + sample.measurements[parameter], 0) / yearSamples.length;
      return [{ year, value: mean }];
    });
    return {
      station_id: station.station_id,
      station_name: station.station_name,
      annual_values: annualValues
    };
  });

  const classificationDistribution = years.map((year) => {
    const yearSamples = selectedSamples.filter((sample) => sample.year === year);
    const classCounts = {};
    yearSamples.forEach((sample) => {
      classCounts[sample.predicted_class] = (classCounts[sample.predicted_class] || 0) + 1;
    });
    const observedClasses = new Set(selectedSamples.map((sample) => sample.predicted_class));
    observedClasses.forEach((className) => {
      if (!(className in classCounts)) classCounts[className] = 0;
    });
    return { year, class_counts: classCounts };
  });
  const anomalyDistribution = years.map((year) => {
    const yearSamples = selectedSamples.filter((sample) => sample.year === year);
    const voteCounts = { "0": 0, "1": 0, "2": 0, "3": 0 };
    yearSamples.forEach((sample) => {
      const votes = String(sample.analysis.anomaly.voteCount);
      voteCounts[votes] = (voteCounts[votes] || 0) + 1;
    });
    return { year, vote_counts: voteCounts };
  });

  return {
    data: {
      date_range: { from_year: fromYear, to_year: toYear },
      aggregation_method: "Arithmetic mean of demo fixture measurements for each station-year.",
      parameter,
      station_series: stationSeries,
      classification_distribution: classificationDistribution,
      anomaly_distribution: anomalyDistribution,
      limitations: [
        "Demo values are artificial interface fixtures, not real measurements or model output.",
        "Only years present in the in-memory demo samples are returned; missing years are not interpolated."
      ]
    }
  };
}

function createDemoReport(payload) {
  if (
    !Array.isArray(payload.station_ids) ||
    !payload.station_ids.length ||
    !Number.isInteger(payload.from_year) ||
    !Number.isInteger(payload.to_year) ||
    payload.from_year > payload.to_year ||
    payload.format !== "json"
  ) {
    throw apiError(400, "Choose stations, a valid annual range, and JSON report format.");
  }
  if (payload.station_ids.some((stationId) => !stations.some((station) => station.station_id === stationId))) {
    throw apiError(404, "A selected demo station was not found.");
  }

  const matchingSamples = samples.filter((sample) =>
    payload.station_ids.includes(sample.station_id) &&
    sample.year >= payload.from_year &&
    sample.year <= payload.to_year
  );
  const reportId = `DEMO-REPORT-${String(nextReportOrdinal).padStart(3, "0")}`;
  nextReportOrdinal += 1;
  return {
    data: {
      report_id: reportId,
      generated_at: new Date().toISOString(),
      date_range: { from_year: payload.from_year, to_year: payload.to_year },
      summary: `Demo result: ${matchingSamples.length} in-memory sample records match this station and year scope.`,
      limitations: [
        "Demo report only; values are artificial interface fixtures, not real measurements or model output.",
        "Annual observations do not support seasonal conclusions."
      ],
      sections: [
        {
          title: "Requested scope",
          content: `Demo result: ${payload.station_ids.length} station(s), ${payload.from_year}–${payload.to_year}.`
        },
        {
          title: "Annual records",
          content: `Demo result: ${matchingSamples.length} in-memory sample record(s) were found for the requested scope.`
        }
      ]
    }
  };
}

// Routes requests through the same route builders and response envelopes as the real API; all state stays in this module's memory.
export function mockRequest(path, searchParams, options = {}, routes) {
  if (!routes) throw new Error("Demo routes were not provided by the API client.");
  const method = (options.method || "GET").toUpperCase();

  if (method === "GET" && path === routes.datasetOverview) return getPublicOverview();
  if (method === "GET" && path === routes.datasetSamples) return getPublicSamples(searchParams);
  if (method === "GET" && path === routes.stations) {
    const stationRecords = stations.map((station) => {
      const stationSamples = samples.filter((sample) => sample.station_id === station.station_id);
      const years = stationSamples.map((sample) => sample.year);
      return {
        station_id: station.station_id,
        station_name: station.station_name,
        source_type: station.water_body_type,
        first_year: Math.min(...years),
        last_year: Math.max(...years),
        ...(station.coordinates ? { coordinates: copy(station.coordinates) } : {})
      };
    });
    const sourceType = searchParams.get("source_type");
    return { data: stationRecords.filter((station) => !sourceType || station.source_type === sourceType) };
  }  if (method === "GET" && path === routes.trends) return getAnnualTrends(searchParams);
  if (method === "POST" && path === routes.reports) return createDemoReport(readBody(options.body));

  if (method === "GET" && path === routes.datasetSamples) return getSamples(searchParams);

  if (method === "GET") {
    const station = stations.find((item) => routes.stationHistory(item.station_id) === path);
    if (station) {
      const history = samples
        .filter((sample) => sample.station_id === station.station_id)
        .map(projectSample);
      return { data: copy(history) };
    }
    const sample = findSampleForRoute(path, routes.sample);
    if (sample) return { data: copy(sample) };
    const investigationSample = findSampleForRoute(path, routes.investigation);
    if (investigationSample) return { data: copy(investigations.get(investigationSample.sample_id) || null) };
  }

  if (method === "POST" && path === routes.samples) {
    const payload = readBody(options.body);
    if (!hasValidMeasurements(payload, true)) {
      throw apiError(invalidInputCase.status, invalidInputCase.message, invalidInputCase.code);
    }
    const station = stations.find((item) => item.station_id === payload.station_id);
    if (!station) throw apiError(404, "The selected demo station was not found.");
    const sample = createSample(
      station,
      payload.year,
      Object.fromEntries(measurementKeys.map((key) => [key, payload[key]])),
      nextSampleOrdinal,
      nextAnalysisFixture
    );
    nextSampleOrdinal += 1;
    nextAnalysisFixture += 1;
    samples.push(sample);
    return { data: { sample_id: sample.sample_id, analysis: copy(sample.analysis) } };
  }

  if (method === "POST" && path === routes.predict) {
    const payload = readBody(options.body);
    if (!hasValidMeasurements(payload, false)) {
      throw apiError(invalidInputCase.status, invalidInputCase.message, invalidInputCase.code);
    }
    const analysis = getAnalysisFixture(nextAnalysisFixture);
    nextAnalysisFixture += 1;
    return { data: analysis };
  }

  if (method === "POST" && path === routes.sampleImport) {
    return {
      data: {
        demo_result: true,
        message: "Demo result: the CSV upload control was tested; no file rows were parsed or saved.",
        imported_count: 0
      }
    };
  }

  if (method === "POST" && path === routes.investigations) {
    const payload = readBody(options.body);
    const sample = samples.find((item) => item.sample_id === payload.sample_id);
    if (!sample) throw apiError(404, "The sample was not found in the demo data.");
    if (
      typeof payload.category !== "string" || !payload.category.trim() ||
      typeof payload.notes !== "string" || !payload.notes.trim() ||
      typeof payload.recommended_follow_up !== "string" || !payload.recommended_follow_up.trim()
    ) {
      throw apiError(422, "Complete the review category, notes, and recommended follow-up.");
    }
    const investigation = {
      sample_id: sample.sample_id,
      category: payload.category.trim(),
      notes: payload.notes.trim(),
      recommended_follow_up: payload.recommended_follow_up.trim(),
      reviewer_name: typeof payload.reviewer_name === "string" ? payload.reviewer_name.trim() : null,
      review_status: "reviewed"
    };
    investigations.set(sample.sample_id, investigation);
    sample.review_status = "reviewed";
    return { data: copy(investigation) };
  }

  if (method === "POST") {
    const approveSample = findSampleForRoute(path, routes.publicationApprove);
    if (approveSample) {
      approveSample.publication_status = "approved";
      return {
        data: {
          sample_id: approveSample.sample_id,
          publication_status: approveSample.publication_status
        }
      };
    }
    const rejectSample = findSampleForRoute(path, routes.publicationReject);
    if (rejectSample) {
      rejectSample.publication_status = "rejected";
      return {
        data: {
          sample_id: rejectSample.sample_id,
          publication_status: rejectSample.publication_status
        }
      };
    }
  }

  throw new Error(`No demo response is configured for ${method} ${path}.`);
}
