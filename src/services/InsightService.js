// InsightService.js
// Browser-side, dependency-free insight discovery helpers.

export function runInsightAnalysis({ type = "impact-discovery", rows = [], columns = [], title = "Dataset", factorField = "", targetField = "" }) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const safeColumns = Array.isArray(columns) ? columns : inferColumns(safeRows);
  if (!safeRows.length || !safeColumns.length) return emptyResult(type, title);

  if (type === "segmentation") return runSegmentation(safeRows, safeColumns, title);
  if (type === "similarity-discovery") return runSimilarityDiscovery(safeRows, safeColumns, title);
  if (type === "anomaly-detection") return runAnomalyDetection(safeRows, safeColumns, title);
  if (type === "basket-analysis") return runBasketAnalysis(safeRows, safeColumns, title);
  if (type === "seasonality") return runSeasonalityDiscovery(safeRows, safeColumns, title);
  if (type === "event-impact") return runEventImpactAnalysis(safeRows, safeColumns, title);
  return runImpactDiscovery(safeRows, safeColumns, title, { factorField, targetField });
}

function runImpactDiscovery(rows, columns, title, options = {}) {
  const numeric = numericFields(rows, columns);
  const categorical = categoricalFields(rows, columns);
  const target = options.targetField && numeric.includes(options.targetField) ? options.targetField : numeric[0];
  const fields = options.factorField ? [options.factorField] : categorical.slice(0, 8);
  if (!target) return emptyResult("impact-discovery", title, "Select a numeric target field for impact discovery.");
  if (!fields.length || !fields[0]) return emptyResult("impact-discovery", title, "Select a factor field first.");
  const results = [];
  fields.forEach((field) => {
    const stats = Array.from(groupBy(rows, field).entries())
      .map(([value, bucket]) => ({ value, count: bucket.length, avg: avg(bucket.map((r) => Number(r[target])).filter(Number.isFinite)) }))
      .filter((x) => Number.isFinite(x.avg))
      .sort((a, b) => b.avg - a.avg);
    const overallAvg = avg(rows.map((r) => Number(r[target])).filter(Number.isFinite));
    stats.forEach((item, idx) => {
      results.push({
        id: results.length + 1,
        factorField: field,
        factorValue: item.value,
        targetField: target,
        rows: item.count,
        average: round4(item.avg),
        liftVsOverall: round4(item.avg - overallAvg),
        liftPct: overallAvg ? round4(((item.avg - overallAvg) / overallAvg) * 100) : 0,
        rank: idx + 1,
        insight: `${titleCase(field)}=${item.value} has average ${titleCase(target)} ${round4(item.avg)}`,
      });
    });
  });
  return gridResult(`${title} - Impact Discovery`, results, [
    col("insight", "Insight"), col("factorField", "Factor Field"), col("factorValue", "Factor Value"), col("targetField", "Target Field"),
    numCol("rows", "Rows"), numCol("average", "Target Avg"), numCol("liftVsOverall", "Lift vs Overall"), numCol("liftPct", "Lift %"), numCol("rank", "Rank"),
  ]);
}

function runEventImpactAnalysis(rows, columns, title) {
  const numeric = numericFields(rows, columns)[0];
  const eventField = columns.map((c) => c.field).find((f) => /event|match|holiday|festival|campaign|promotion|promo|sport|ipl/i.test(f));
  if (!numeric || !eventField) return emptyResult("event-impact", title, "No numeric measure and event-like field found.");
  const groups = Array.from(groupBy(rows, eventField).entries()).map(([event, bucket], idx) => ({
    id: idx + 1,
    event,
    rows: bucket.length,
    measure: numeric,
    average: round4(avg(bucket.map((r) => Number(r[numeric])).filter(Number.isFinite))),
  })).sort((a, b) => b.average - a.average);
  return gridResult(`${title} - Event Impact Analysis`, groups, [col("event", titleCase(eventField)), col("measure", "Measure"), numCol("average", "Average"), numCol("rows", "Rows")]);
}

function runSeasonalityDiscovery(rows, columns, title) {
  const dateField = detectDateField(rows, columns);
  const measure = numericFields(rows, columns)[0];
  if (!dateField || !measure) return emptyResult("seasonality", title, "No date and numeric measure found.");
  const buckets = new Map();
  rows.forEach((row) => {
    const d = parseDate(row[dateField]);
    if (!d) return;
    const key = `${d.toLocaleString("en", { month: "short" })}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  });
  const out = Array.from(buckets.entries()).map(([period, bucket], idx) => ({
    id: idx + 1,
    period,
    measure,
    average: round4(avg(bucket.map((r) => Number(r[measure])).filter(Number.isFinite))),
    rows: bucket.length,
  })).sort((a, b) => b.average - a.average);
  return gridResult(`${title} - Seasonality Discovery`, out, [col("period", "Period"), col("measure", "Measure"), numCol("average", "Average"), numCol("rows", "Rows")]);
}

function runSegmentation(rows, columns, title) {
  const nums = numericFields(rows, columns).slice(0, 3);
  const cats = categoricalFields(rows, columns).slice(0, 2);
  if (!nums.length && !cats.length) return emptyResult("segmentation", title, "No usable fields found.");
  const scored = rows.map((row, idx) => ({ row, idx, score: nums.reduce((s, f) => s + z(row[f], rows.map((r) => Number(r[f])).filter(Number.isFinite)), 0) }));
  const sorted = scored.sort((a, b) => a.score - b.score);
  const out = sorted.map((item, pos) => {
    const segment = pos < sorted.length / 3 ? "Low" : pos < (2 * sorted.length) / 3 ? "Medium" : "High";
    return { id: item.idx + 1, segment, rows: 1, profile: cats.map((f) => `${titleCase(f)}=${item.row[f] ?? ""}`).join(", "), score: round4(item.score), ...pickFields(item.row, [...cats, ...nums]) };
  });
  const summary = Array.from(groupBy(out, "segment").entries()).map(([segment, bucket], idx) => ({
    id: idx + 1,
    segment,
    recordCount: bucket.length,
    avgScore: round4(avg(bucket.map((r) => r.score))),
    profile: mostCommonProfile(bucket, cats),
  }));
  return gridResult(`${title} - Segmentation`, summary, [col("segment", "Segment"), numCol("recordCount", "Records"), numCol("avgScore", "Avg Score"), col("profile", "Dominant Profile")]);
}

function runSimilarityDiscovery(rows, columns, title) {
  const fields = [...numericFields(rows, columns).slice(0, 4), ...categoricalFields(rows, columns).slice(0, 3)];
  if (rows.length < 2 || !fields.length) return emptyResult("similarity-discovery", title, "Need at least two records and comparable fields.");
  const profiles = buildProfiles(rows, fields);
  const out = [];
  for (let i = 0; i < rows.length; i += 1) {
    let best = null;
    for (let j = 0; j < rows.length; j += 1) {
      if (i === j) continue;
      const sim = similarity(rows[i], rows[j], fields, profiles);
      if (!best || sim > best.similarity) best = { rowA: i + 1, rowB: j + 1, similarity: sim };
    }
    if (best) out.push({ id: i + 1, ...best, similarityPct: Math.round(best.similarity * 100), comparedFields: fields.join(", ") });
  }
  return gridResult(`${title} - Similarity Discovery`, out.sort((a, b) => b.similarity - a.similarity).slice(0, 50), [numCol("rowA", "Row"), numCol("rowB", "Most Similar Row"), numCol("similarityPct", "Similarity %"), col("comparedFields", "Compared Fields")]);
}

function runAnomalyDetection(rows, columns, title) {
  const nums = numericFields(rows, columns);
  if (!nums.length) return emptyResult("anomaly-detection", title, "No numeric fields found.");
  const out = [];
  rows.forEach((row, idx) => {
    nums.forEach((field) => {
      const values = rows.map((r) => Number(r[field])).filter(Number.isFinite);
      const mean = avg(values);
      const sd = std(values, mean);
      const val = Number(row[field]);
      const zScore = sd ? Math.abs((val - mean) / sd) : 0;
      if (Number.isFinite(val) && zScore >= 2) {
        out.push({ id: out.length + 1, rowNumber: idx + 1, field, value: val, expectedAverage: round4(mean), zScore: round4(zScore), severity: zScore >= 3 ? "High" : "Medium" });
      }
    });
  });
  return gridResult(`${title} - Anomaly Detection`, out.sort((a, b) => b.zScore - a.zScore), [numCol("rowNumber", "Row"), col("field", "Field"), numCol("value", "Value"), numCol("expectedAverage", "Expected Avg"), numCol("zScore", "Z Score"), col("severity", "Severity")]);
}

function runBasketAnalysis(rows, columns, title) {
  const basketField = columns.map((c) => c.field).find((f) => /order|invoice|basket|transaction|txn|cart/i.test(f));
  const itemField = columns.map((c) => c.field).find((f) => /product|item|sku|article|category/i.test(f) && f !== basketField);
  if (!basketField || !itemField) return emptyResult("basket-analysis", title, "Need a transaction/order field and a product/item field.");
  const baskets = groupBy(rows, basketField);
  const itemCounts = new Map();
  const pairCounts = new Map();
  baskets.forEach((bucket) => {
    const items = Array.from(new Set(bucket.map((r) => String(r[itemField] ?? "")).filter(Boolean)));
    items.forEach((item) => itemCounts.set(item, (itemCounts.get(item) || 0) + 1));
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const pair = [items[i], items[j]].sort();
        const key = pair.join(" || ");
        pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
      }
    }
  });
  const total = baskets.size || 1;
  const out = Array.from(pairCounts.entries()).map(([key, count], idx) => {
    const [itemA, itemB] = key.split(" || ");
    return {
      id: idx + 1,
      itemA,
      itemB,
      basketCount: count,
      supportPct: round4((count / total) * 100),
      confidenceAtoB: round4((count / (itemCounts.get(itemA) || 1)) * 100),
      confidenceBtoA: round4((count / (itemCounts.get(itemB) || 1)) * 100),
    };
  }).sort((a, b) => b.basketCount - a.basketCount).slice(0, 50);
  return gridResult(`${title} - Basket Analysis`, out, [col("itemA", "Item A"), col("itemB", "Item B"), numCol("basketCount", "Basket Count"), numCol("supportPct", "Support %"), numCol("confidenceAtoB", "Confidence A→B %"), numCol("confidenceBtoA", "Confidence B→A %")]);
}

function emptyResult(type, title, reason = "No data available for this insight.") {
  return gridResult(`${title} - ${titleCase(type)}`, [{ id: 1, message: reason }], [col("message", "Message")]);
}
function gridResult(title, rows, columns) { return { title, rows: rows.length ? rows : [{ id: 1, message: "No insight found." }], columns: rows.length ? columns : [col("message", "Message")] }; }
function inferColumns(rows) { return Object.keys(rows[0] || {}).map((field) => ({ field, headerName: titleCase(field) })); }
function col(field, headerName) { return { field, headerName, flex: 1, minWidth: 140 }; }
function numCol(field, headerName) { return { field, headerName, flex: 1, minWidth: 120, type: "numericColumn" }; }
function numericFields(rows, columns) { return columns.map((c) => c.field).filter((f) => rows.some((r) => Number.isFinite(Number(r[f])))); }
function categoricalFields(rows, columns) { return columns.map((c) => c.field).filter((f) => !numericFields(rows, columns).includes(f)); }
function detectDateField(rows, columns) { return columns.map((c) => c.field).find((f) => rows.filter((r) => parseDate(r[f])).length / Math.max(1, rows.length) >= 0.6) || ""; }
function parseDate(v) { if (!v || typeof v === "number") return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d; }
function groupBy(rows, field) { const m = new Map(); rows.forEach((r) => { const k = r[field] == null || r[field] === "" ? "(Blank)" : String(r[field]); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }); return m; }
function avg(values) { return values.length ? values.reduce((s, v) => s + Number(v || 0), 0) / values.length : 0; }
function std(values, mean = avg(values)) { return values.length ? Math.sqrt(avg(values.map((v) => (v - mean) ** 2))) : 0; }
function round4(v) { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0; }
function titleCase(value) { return String(value || "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (m) => m.toUpperCase()); }
function pickFields(row, fields) { return Object.fromEntries(fields.map((f) => [f, row[f]])); }
function z(v, values) { const mean = avg(values); const sd = std(values, mean); const n = Number(v); return sd && Number.isFinite(n) ? (n - mean) / sd : 0; }
function mostCommonProfile(bucket, catFields) { if (!catFields.length) return "Numeric profile based segmentation"; return catFields.map((f) => `${titleCase(f)}=${mode(bucket.map((r) => r[f]))}`).join(", "); }
function mode(values) { const m = new Map(); values.forEach((v) => m.set(String(v ?? ""), (m.get(String(v ?? "")) || 0) + 1)); return Array.from(m.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || ""; }
function buildProfiles(rows, fields) { const out = {}; fields.forEach((f) => { const vals = rows.map((r) => Number(r[f])).filter(Number.isFinite); out[f] = vals.length / Math.max(1, rows.length) >= 0.75 ? { type: "numeric", min: Math.min(...vals), max: Math.max(...vals) } : { type: "category" }; }); return out; }
function similarity(a, b, fields, profiles) { if (!fields.length) return 0; const scores = fields.map((f) => { const p = profiles[f]; if (p.type === "numeric") { const range = p.max - p.min || 1; return 1 - Math.min(1, Math.abs(Number(a[f] || 0) - Number(b[f] || 0)) / range); } return String(a[f] ?? "") === String(b[f] ?? "") ? 1 : 0; }); return avg(scores); }
