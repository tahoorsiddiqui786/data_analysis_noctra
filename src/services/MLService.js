// MLService.js
// Lightweight browser-side ML utility for background model creation, scoring, and simple time-based forecasting.
// No external dependencies. Page components should call these helpers instead of keeping ML logic inline.

export function inferFieldTask(rows = [], targetField = "") {
  const values = rows
    .map((row) => row?.[targetField])
    .filter((value) => value !== undefined && value !== null && String(value) !== "");
  if (!values.length) return "classification";
  const numericCount = values.filter((value) => Number.isFinite(Number(value))).length;
  const uniqueCount = new Set(values.map((value) => String(value))).size;
  if (
    numericCount / values.length >= 0.8 &&
    uniqueCount > Math.min(12, Math.max(4, Math.floor(values.length * 0.2)))
  ) {
    return "prediction";
  }
  return "classification";
}

export function inferMLTasks(rows = [], columns = []) {
  return columns.map((col) => ({
    field: col.field,
    headerName: col.headerName || titleCase(col.field),
    suggestedTask: inferFieldTask(rows, col.field),
  }));
}

export function crossValidateModels({ rows = [], columns = [], targetField = "", featureFields = [], task = "auto", folds = 5 }) {
  const cleanRows = Array.isArray(rows) ? rows.filter((row) => row && row[targetField] !== undefined && row[targetField] !== null && String(row[targetField]) !== "") : [];
  const selectedTask = task === "auto" ? inferFieldTask(cleanRows, targetField) : task;
  const safeFeatures = (featureFields && featureFields.length ? featureFields : columns.map((c) => c.field)).filter((field) => field && field !== targetField);
  if (cleanRows.length < 4 || !targetField || !safeFeatures.length) return { targetField, task: selectedTask, bestAlgorithm: "Not enough data", metricName: selectedTask === "prediction" ? "MAE" : "Accuracy", leaderboard: [] };
  const k = Math.max(2, Math.min(Number(folds) || 5, cleanRows.length));
  const shuffled = stableShuffle(cleanRows);
  const algorithms = selectedTask === "prediction" ? ["Mean Baseline", "Linear Prediction", "Recent Trend"] : ["Majority Class", "Centroid Classifier"];
  const leaderboard = algorithms.map((algorithm) => {
    const scores = [];
    for (let fold = 0; fold < k; fold += 1) {
      const test = shuffled.filter((_, idx) => idx % k === fold);
      const train = shuffled.filter((_, idx) => idx % k !== fold);
      if (!test.length || !train.length) continue;
      const model = trainAlgorithmVariant({ rows: train, targetField, featureFields: safeFeatures, task: selectedTask, algorithm });
      const actuals = test.map((row) => selectedTask === "prediction" ? Number(row[targetField]) : String(row[targetField]));
      const preds = test.map((row) => predictAlgorithmVariant(model, row));
      scores.push(selectedTask === "prediction" ? meanAbsoluteError(actuals, preds) : accuracyScore(actuals, preds));
    }
    const score = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : 0;
    return { algorithm, metricName: selectedTask === "prediction" ? "MAE" : "Accuracy", score: round4(score), displayScore: selectedTask === "prediction" ? `MAE ${round4(score)}` : `${Math.round(score * 100)}% accuracy`, folds: scores.length, better: selectedTask === "prediction" ? "lower" : "higher" };
  }).sort((a, b) => selectedTask === "prediction" ? a.score - b.score : b.score - a.score);
  return { targetField, task: selectedTask, bestAlgorithm: leaderboard[0]?.algorithm || "", metricName: leaderboard[0]?.metricName || "", leaderboard };
}

export function trainModel({
  datasetId = "",
  datasetName = "Dataset",
  rows = [],
  columns = [],
  targetField = "",
  featureFields = [],
  task = "auto",
}) {
  const cleanRows = Array.isArray(rows)
    ? rows.filter(
        (row) =>
          row &&
          row[targetField] !== undefined &&
          row[targetField] !== null &&
          String(row[targetField]) !== ""
      )
    : [];
  const selectedTask = task === "auto" ? inferFieldTask(cleanRows, targetField) : task;
  const safeFeatureFields = (featureFields && featureFields.length ? featureFields : columns.map((c) => c.field))
    .filter((field) => field && field !== targetField);
  if (!cleanRows.length || !targetField || !safeFeatureFields.length) {
    return buildModelShell({
      datasetId,
      datasetName,
      targetField,
      featureFields: safeFeatureFields,
      task: selectedTask,
      status: "skipped",
      reason: "Not enough data or fields to train.",
    });
  }
  const profile = profileFeatures(cleanRows, safeFeatureFields);
  const dateFields = Object.entries(profile)
    .filter(([, p]) => p.type === "date")
    .map(([field]) => field);
  const model =
    selectedTask === "prediction"
      ? trainPredictionModel(cleanRows, targetField, safeFeatureFields, profile)
      : trainClassificationModel(cleanRows, targetField, safeFeatureFields, profile);
  return {
    ...buildModelShell({
      datasetId,
      datasetName,
      targetField,
      featureFields: safeFeatureFields,
      task: selectedTask,
      status: "trained",
    }),
    ...model,
    profile,
    dateFields,
    trainedAt: new Date().toISOString(),
  };
}

export function predictWithModel(model, row = {}) {
  if (!model || model.status !== "trained") return null;
  if (model.task === "prediction") {
    let score = Number(model.intercept || 0);
    (model.featureFields || []).forEach((field) => {
      score += encodeFeatureValue(row[field], model.profile?.[field]) * Number(model.weights?.[field] || 0);
    });
    return round4(score);
  }
  const vector = vectorizeRow(row, model.featureFields || [], model.profile || {});
  let best = null;
  (model.labels || []).forEach((label) => {
    const centroid = model.centroids?.[label] || [];
    const distance = euclideanDistance(vector, centroid);
    if (!best || distance < best.distance) best = { label, distance };
  });
  return best?.label ?? model.defaultLabel ?? null;
}

export function getPredictionColumnName(model) {
  const prefix = model?.task === "prediction" ? "Predicted" : "Classified";
  return `${prefix}_${sanitizeFieldName(model?.targetField || "value")}`;
}

export function getForecastMetaColumnName() {
  return "Prediction_Row_Type";
}

export function applyModelToRows(model, rows = []) {
  const predictionField = getPredictionColumnName(model);
  return rows.map((row, idx) => ({
    id: row?.id ?? idx + 1,
    ...row,
    [getForecastMetaColumnName()]: row?.[getForecastMetaColumnName()] || "Existing Data",
    [predictionField]: predictWithModel(model, row),
  }));
}

export function applyModelToRowsWithFuture(model, rows = [], columns = [], options = {}) {
  const predictionField = getPredictionColumnName(model);
  const existingRows = applyModelToRows(model, rows);
  const futureRows = buildFuturePredictionRows(model, rows, columns, options);
  const hasPredictionColumn = columns.some((col) => col.field === predictionField);
  const hasMetaColumn = columns.some((col) => col.field === getForecastMetaColumnName());
  const nextColumns = [
    ...columns,
    ...(hasMetaColumn ? [] : [{ field: getForecastMetaColumnName(), headerName: "Prediction Row Type", flex: 1, minWidth: 160 }]),
    ...(hasPredictionColumn ? [] : [{ field: predictionField, headerName: titleCase(predictionField), flex: 1, minWidth: 160, type: model?.task === "prediction" ? "numericColumn" : undefined }]),
  ];
  return {
    rows: [...existingRows, ...futureRows],
    columns: nextColumns,
    futureCount: futureRows.length,
    dateField: futureRows[0]?.__forecastDateField || "",
  };
}

export function applyModelToDataset(model, dataset = {}, options = {}) {
  const rows = Array.isArray(dataset.rows) ? dataset.rows : [];
  const columns = Array.isArray(dataset.columns) ? dataset.columns : [];
  const predictionField = getPredictionColumnName(model);
  const scored = applyModelToRowsWithFuture(model, rows, columns, options);
  return {
    ...dataset,
    id: `${dataset.id || "dataset"}_${predictionField}_${Date.now()}`,
    name: `${dataset.name || "Dataset"} - ${model.task === "prediction" ? "Predicted" : "Classified"}`,
    source: dataset.source || "model-scoring",
    rows: scored.rows.map(({ __forecastDateField, ...row }) => row),
    columns: scored.columns,
    forecastInfo: {
      futureCount: scored.futureCount,
      dateField: scored.dateField,
    },
  };
}

export function applyModelToFutureRange(model, options = {}) {
  const rows = buildFutureRowsFromModel(model, options).map(({ __forecastDateField, ...row }) => row);
  const predictionField = getPredictionColumnName(model);
  const featureColumns = (model?.featureFields || []).map((field) => ({ field, headerName: titleCase(field), flex: 1, minWidth: 140, type: model?.profile?.[field]?.type === "numeric" ? "numericColumn" : undefined }));
  const columns = uniqueColumns([...featureColumns, { field: model?.targetField || "target", headerName: titleCase(model?.targetField || "Target"), flex: 1, minWidth: 140 }, { field: getForecastMetaColumnName(), headerName: "Prediction Row Type", flex: 1, minWidth: 160 }, { field: "Forecast_Step", headerName: "Forecast Step", flex: 1, minWidth: 120, type: "numericColumn" }, { field: predictionField, headerName: titleCase(predictionField), flex: 1, minWidth: 160, type: model?.task === "prediction" ? "numericColumn" : undefined }]);
  return { rows, columns, futureCount: rows.length, dateField: options.dateField || (model?.dateFields || [])[0] || "" };
}
export function buildFutureRowsFromModel(model, options = {}) {
  if (!model || model.status !== "trained") return [];
  const predictionField = getPredictionColumnName(model);
  const dateField = options.dateField || (model.dateFields || [])[0] || "forecast_date";
  const start = parseDateValue(options.fromDate) || addDays(new Date(), 1);
  const end = parseDateValue(options.toDate) || addDays(start, Math.max(0, Number(options.horizon || 30) - 1));
  const stepDays = Math.max(1, Number(options.stepDays || 1));
  const featureOverrides = options.featureOverrides || {};
  const rows = [];
  let cur = new Date(start); let step = 1;
  while (cur <= end && rows.length < 366) {
    const row = { id: `future_${step}`, [getForecastMetaColumnName()]: "Future Prediction", Forecast_Step: step, [model.targetField]: "", __forecastDateField: dateField };
    (model.featureFields || []).forEach((field) => { const profile = model.profile?.[field] || {}; if (field === dateField || profile.type === "date") row[field] = formatDateLike(options.dateFormatSample || "YYYY-MM-DD", cur); else if (featureOverrides[field] !== undefined && featureOverrides[field] !== "") row[field] = coerceFeatureOverride(featureOverrides[field], profile); else if (profile.type === "numeric") row[field] = round4(profile.mean || 0); else if (profile.type === "category") row[field] = profile.mode || profile.categories?.[0] || ""; else row[field] = ""; });
    if (!(dateField in row)) row[dateField] = formatDateLike(options.dateFormatSample || "YYYY-MM-DD", cur);
    row[predictionField] = predictWithModel(model, row);
    rows.push(row); cur = addDays(cur, stepDays); step += 1;
  }
  return rows;
}
export function buildFuturePredictionRows(model, rows = [], columns = [], options = {}) {
  if (!model || model.status !== "trained" || model.task !== "prediction") return [];
  const horizon = Math.max(0, Math.min(365, Number(options.horizon || 30)));
  if (!horizon) return [];
  const dateField = options.dateField || detectBestDateField(model, rows, columns);
  if (!dateField) return [];
  const sorted = rows
    .map((row, idx) => ({ row, idx, date: parseDateValue(row?.[dateField]) }))
    .filter((item) => item.date)
    .sort((a, b) => a.date - b.date);
  if (!sorted.length) return [];
  const last = sorted[sorted.length - 1];
  const stepDays = inferStepDays(sorted.map((item) => item.date));
  const template = buildFutureTemplateRow(model, rows);
  const predictionField = getPredictionColumnName(model);
  const metaField = getForecastMetaColumnName();
  return Array.from({ length: horizon }, (_, idx) => {
    const d = addDays(last.date, stepDays * (idx + 1));
    const futureRow = {
      ...template,
      id: `future_${idx + 1}`,
      [dateField]: formatDateLike(rows[last.idx]?.[dateField], d),
      [model.targetField]: "",
      [metaField]: "Future Prediction",
      Forecast_Step: idx + 1,
      Forecast_Basis: `Last known row + ${stepDays}-day interval`,
      __forecastDateField: dateField,
    };
    futureRow[predictionField] = predictWithModel(model, futureRow);
    return futureRow;
  });
}

export function makeModelCard(model) {
  return {
    id: model.id,
    name: model.name,
    datasetName: model.datasetName,
    task: model.task,
    targetField: model.targetField,
    featureCount: model.featureFields?.length || 0,
    featureFields: model.featureFields || [],
    status: model.status,
    algorithm: model.algorithm || model.bestAlgorithm || "Auto",
    qualityLabel: model.qualityLabel || "Ready",
    trainedAt: model.trainedAt,
  };
}

function stableShuffle(rows) { return [...rows].map((row, idx) => ({ row, key: Math.sin(idx + 1) })).sort((a, b) => a.key - b.key).map((item) => item.row); }
function trainAlgorithmVariant({ rows, targetField, featureFields, task, algorithm }) {
  if (task === "prediction") {
    if (algorithm === "Mean Baseline") { const values = rows.map((row) => Number(row[targetField])).filter(Number.isFinite); return { task, algorithm, mean: values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0 }; }
    if (algorithm === "Recent Trend") { const dateField = featureFields.find((field) => rows.filter((row) => parseDateValue(row?.[field])).length / Math.max(1, rows.length) >= 0.6); if (dateField) { const ordered = rows.map((row) => ({ row, d: parseDateValue(row?.[dateField]) })).filter((x) => x.d && Number.isFinite(Number(x.row[targetField]))).sort((a, b) => a.d - b.d); const last = ordered.slice(-Math.max(2, Math.min(7, ordered.length))).map((x) => Number(x.row[targetField])); return { task, algorithm, mean: last.length ? last.reduce((s, v) => s + v, 0) / last.length : 0 }; } }
    const profile = profileFeatures(rows, featureFields); return { task, algorithm, profile, ...trainPredictionModel(rows, targetField, featureFields, profile), targetField, featureFields };
  }
  if (algorithm === "Majority Class") return { task, algorithm, label: mostFrequent(rows.map((row) => row[targetField])) };
  const profile = profileFeatures(rows, featureFields); return { task, algorithm, profile, ...trainClassificationModel(rows, targetField, featureFields, profile), targetField, featureFields };
}
function predictAlgorithmVariant(model, row) { if (model.algorithm === "Mean Baseline" || model.algorithm === "Recent Trend") return round4(model.mean || 0); if (model.algorithm === "Majority Class") return model.label || ""; return predictWithModel({ ...model, status: "trained" }, row); }
function accuracyScore(actuals, preds) { if (!actuals.length) return 0; return actuals.filter((actual, idx) => String(actual) === String(preds[idx])).length / actuals.length; }
function uniqueColumns(columns) { const seen = new Set(); return columns.filter((col) => { if (!col?.field || seen.has(col.field)) return false; seen.add(col.field); return true; }); }
function coerceFeatureOverride(value, profile = {}) { if (profile.type === "numeric") { const n = Number(value); return Number.isFinite(n) ? n : round4(profile.mean || 0); } return value; }
function buildModelShell({ datasetId, datasetName, targetField, featureFields, task, status, reason = "" }) {
  const targetLabel = titleCase(targetField);
  const taskLabel = task === "prediction" ? "Prediction" : "Classification";
  return {
    id: `model_${slugify(datasetName)}_${slugify(targetField)}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: `${taskLabel}: ${targetLabel}`,
    datasetId,
    datasetName,
    targetField,
    featureFields,
    task,
    status,
    reason,
  };
}

function trainPredictionModel(rows, targetField, featureFields, profile) {
  const yValues = rows.map((row) => Number(row[targetField])).filter(Number.isFinite);
  const meanY = yValues.length ? yValues.reduce((sum, value) => sum + value, 0) / yValues.length : 0;
  const weights = {};
  featureFields.forEach((field) => {
    const xs = rows.map((row) => encodeFeatureValue(row[field], profile[field]));
    const ys = rows.map((row) => Number(row[targetField]));
    weights[field] = simpleSlope(xs, ys);
  });
  const intercept =
    meanY - featureFields.reduce((sum, field) => sum + (weights[field] || 0) * (profile[field]?.encodedMean || 0), 0);
  const predictions = rows.map((row) => {
    let score = intercept;
    featureFields.forEach((field) => {
      score += encodeFeatureValue(row[field], profile[field]) * (weights[field] || 0);
    });
    return score;
  });
  const actuals = rows.map((row) => Number(row[targetField]));
  const mae = meanAbsoluteError(actuals, predictions);
  return {
    algorithm: "background-linear-prediction",
    intercept: round4(intercept),
    weights: Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, round4(v)])),
    metricName: "MAE",
    metricValue: round4(mae),
    qualityLabel: Number.isFinite(mae) ? `MAE ${round4(mae)}` : "Ready",
  };
}

function trainClassificationModel(rows, targetField, featureFields, profile) {
  const labelRows = new Map();
  rows.forEach((row) => {
    const label = String(row[targetField]);
    if (!labelRows.has(label)) labelRows.set(label, []);
    labelRows.get(label).push(row);
  });
  const centroids = {};
  labelRows.forEach((items, label) => {
    const vectors = items.map((row) => vectorizeRow(row, featureFields, profile));
    centroids[label] = averageVector(vectors).map(round4);
  });
  const labels = Array.from(labelRows.keys());
  const defaultLabel = labels.sort((a, b) => labelRows.get(b).length - labelRows.get(a).length)[0] || "";
  const correct = rows.filter(
    (row) => String(predictNearest(row, featureFields, profile, centroids, defaultLabel)) === String(row[targetField])
  ).length;
  const accuracy = rows.length ? correct / rows.length : 0;
  return {
    algorithm: "background-centroid-classification",
    labels,
    defaultLabel,
    centroids,
    metricName: "Training accuracy",
    metricValue: round4(accuracy),
    qualityLabel: `${Math.round(accuracy * 100)}% training fit`,
  };
}

function profileFeatures(rows, featureFields) {
  const profile = {};
  featureFields.forEach((field) => {
    const values = rows.map((row) => row[field]).filter((value) => value !== undefined && value !== null && String(value) !== "");
    const dateValues = values.map(parseDateValue).filter(Boolean);
    if (dateValues.length / Math.max(1, values.length) >= 0.75) {
      const encoded = dateValues.map((d) => d.getTime() / 86400000);
      const mean = encoded.reduce((sum, value) => sum + value, 0) / Math.max(1, encoded.length);
      profile[field] = { type: "date", mean, encodedMean: mean };
      return;
    }
    const numericValues = values.map(Number).filter(Number.isFinite);
    if (numericValues.length / Math.max(1, values.length) >= 0.75) {
      const mean = numericValues.reduce((sum, value) => sum + value, 0) / Math.max(1, numericValues.length);
      profile[field] = { type: "numeric", mean, encodedMean: mean };
    } else {
      const categories = Array.from(new Set(values.map((value) => String(value)))).slice(0, 50);
      const encoded = values.map((value) => categories.indexOf(String(value))).filter((idx) => idx >= 0);
      const encodedMean = encoded.length ? encoded.reduce((sum, value) => sum + value, 0) / encoded.length : 0;
      const mode = mostFrequent(values);
      profile[field] = { type: "category", categories, encodedMean, mode };
    }
  });
  return profile;
}

function encodeFeatureValue(value, fieldProfile = {}) {
  if (fieldProfile.type === "date") {
    const d = parseDateValue(value);
    return d ? d.getTime() / 86400000 : Number(fieldProfile.mean || 0);
  }
  if (fieldProfile.type === "numeric") {
    const n = Number(value);
    return Number.isFinite(n) ? n : Number(fieldProfile.mean || 0);
  }
  const categories = fieldProfile.categories || [];
  const idx = categories.indexOf(String(value));
  return idx >= 0 ? idx : 0;
}

function vectorizeRow(row, featureFields, profile) {
  return featureFields.map((field) => encodeFeatureValue(row[field], profile[field]));
}

function predictNearest(row, featureFields, profile, centroids, defaultLabel) {
  const vector = vectorizeRow(row, featureFields, profile);
  let best = null;
  Object.entries(centroids).forEach(([label, centroid]) => {
    const distance = euclideanDistance(vector, centroid);
    if (!best || distance < best.distance) best = { label, distance };
  });
  return best?.label || defaultLabel;
}

function buildFutureTemplateRow(model, rows) {
  const latest = rows[rows.length - 1] || {};
  const out = { ...latest };
  (model.featureFields || []).forEach((field) => {
    const p = model.profile?.[field] || {};
    if (p.type === "numeric" && !Number.isFinite(Number(out[field]))) out[field] = round4(p.mean || 0);
    if (p.type === "category" && (out[field] === undefined || out[field] === null || out[field] === "")) out[field] = p.mode || p.categories?.[0] || "";
  });
  return out;
}

function detectBestDateField(model, rows, columns) {
  const modelDate = (model.dateFields || [])[0];
  if (modelDate) return modelDate;
  const fields = columns.map((c) => c.field).filter(Boolean);
  return fields.find((field) => rows.filter((row) => parseDateValue(row?.[field])).length / Math.max(1, rows.length) >= 0.6) || "";
}

function inferStepDays(dates) {
  if (dates.length < 2) return 1;
  const diffs = [];
  for (let i = 1; i < dates.length; i += 1) {
    const diff = Math.round((dates[i] - dates[i - 1]) / 86400000);
    if (diff > 0) diffs.push(diff);
  }
  if (!diffs.length) return 1;
  return Math.max(1, Math.round(median(diffs)));
}

function parseDateValue(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "number") return null;
  const raw = String(value).trim();
  if (!/[\-\/]|\b\d{4}\b/.test(raw)) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateLike(sample, date) {
  const raw = String(sample || "");
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${yyyy}-${mm}-${dd}`;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) return `${dd}/${mm}/${yyyy}`;
  return `${yyyy}-${mm}-${dd}`;
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function mostFrequent(values) {
  const counts = new Map();
  values.forEach((v) => counts.set(String(v), (counts.get(String(v)) || 0) + 1));
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function simpleSlope(xs, ys) {
  const pairs = xs.map((x, i) => [Number(x), Number(ys[i])]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (!pairs.length) return 0;
  const meanX = pairs.reduce((sum, [x]) => sum + x, 0) / pairs.length;
  const meanY = pairs.reduce((sum, [, y]) => sum + y, 0) / pairs.length;
  const numerator = pairs.reduce((sum, [x, y]) => sum + (x - meanX) * (y - meanY), 0);
  const denominator = pairs.reduce((sum, [x]) => sum + (x - meanX) ** 2, 0);
  return denominator ? numerator / denominator : 0;
}

function meanAbsoluteError(actuals, predictions) {
  const pairs = actuals.map((actual, idx) => [actual, predictions[idx]]).filter(([a, p]) => Number.isFinite(a) && Number.isFinite(p));
  if (!pairs.length) return 0;
  return pairs.reduce((sum, [a, p]) => sum + Math.abs(a - p), 0) / pairs.length;
}

function averageVector(vectors) {
  if (!vectors.length) return [];
  const width = vectors[0].length;
  return Array.from({ length: width }, (_, idx) => vectors.reduce((sum, vector) => sum + Number(vector[idx] || 0), 0) / vectors.length);
}

function euclideanDistance(a = [], b = []) {
  const width = Math.max(a.length, b.length);
  let sum = 0;
  for (let i = 0; i < width; i += 1) {
    sum += (Number(a[i] || 0) - Number(b[i] || 0)) ** 2;
  }
  return Math.sqrt(sum);
}

function round4(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function sanitizeFieldName(value) {
  return String(value || "value")
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "") || "value";
}

function slugify(v) {
  return String(v || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function titleCase(value) {
  return String(value || "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (m) => m.toUpperCase());
}


export const ML_API_BASE_URL = "http://127.0.0.1:8000/api";

async function apiPost(path, payload) {
  const response = await fetch(`${ML_API_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!response.ok) {
    const detail = data?.detail || data?.message || text || `HTTP ${response.status}`;
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return data;
}

export async function trainXGBoostBackend({
  datasetId = "",
  datasetName = "Prepared Dataset",
  rows = [],
  columns = [],
  targetField = "",
  featureFields = [],
  dateField = "",
  categoricalCols = [],
  embeddingCols = [],
  groupCols = [],
  useEmbeddings = true,
  xgbParams = {},
}) {
  return apiPost("/ml/xgboost/train", {
    dataset_id: datasetId || null,
    dataset_name: datasetName,
    rows,
    columns,
    date_col: dateField || null,
    target_col: targetField,
    feature_cols: featureFields,
    categorical_cols: categoricalCols,
    embedding_cols: embeddingCols,
    group_cols: groupCols,
    use_embeddings: useEmbeddings,
    xgb_params: xgbParams,
  });
}

export async function predictXGBoostBackend({ modelId, rows = [], columns = [], historyRows = [], includeInput = true }) {
  return apiPost("/ml/xgboost/predict", {
    model_id: modelId,
    rows,
    columns,
    history_rows: historyRows,
    include_input: includeInput,
  });
}
