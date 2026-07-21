import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AgGridReact } from "ag-grid-react";
import "ag-grid-community/styles/ag-theme-quartz.css";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from "recharts";
import AggregationOperationCard from "../components/AggregationOperationCard";
import ChartOperationCard from "../components/ChartOperationCard";
import NlpDataChatPanel from "../components/NlpDataChatPanel";
import { applyModelToRowsWithFuture, applyModelToFutureRange, predictXGBoostBackend } from "../services/MLService";
import { runInsightAnalysis } from "../services/InsightService";

const LEFT_PANEL_WIDTH = 320;
const RIGHT_PANEL_DEFAULT_WIDTH = 360;
const RIGHT_PANEL_MIN_WIDTH = 280;
const RIGHT_PANEL_MAX_WIDTH = 640;
const CHART_COLORS = [
  "#1677ff",
  "#52c41a",
  "#faad14",
  "#ff7a00",
  "#722ed1",
  "#13c2c2",
  "#eb2f96",
  "#2f54eb",
  "#a0d911",
  "#fa541c",
];
const OPERATION_TILES = [
  { type: "aggregation", icon: "∑", label: "Aggregation", mime: "application/x-agg-tile" },
  { type: "chart", icon: "📊", label: "Chart", mime: "application/x-chart-tile" },
];
const INSIGHT_TILES = [
  { type: "impact-discovery", icon: "🔎", label: "Impact Discovery", mime: "application/x-insight-tile" },
  { type: "event-impact", icon: "🏟️", label: "Event Impact Analysis", mime: "application/x-insight-tile" },
  { type: "seasonality", icon: "📅", label: "Seasonality Discovery", mime: "application/x-insight-tile" },
  { type: "segmentation", icon: "🧩", label: "Segmentation", mime: "application/x-insight-tile" },
  { type: "similarity-discovery", icon: "🪞", label: "Similarity Discovery", mime: "application/x-insight-tile" },
  { type: "anomaly-detection", icon: "⚠️", label: "Anomaly Detection", mime: "application/x-insight-tile" },
  { type: "basket-analysis", icon: "🛒", label: "Basket Analysis", mime: "application/x-insight-tile" },
];

function HeaderWithContextMenu(props) {
  const { displayName, column, enableSorting, progressSort } = props;
  const [sortState, setSortState] = React.useState(column.getSort());

  React.useEffect(() => {
    const updateSortState = () => setSortState(column.getSort());
    column.addEventListener("sortChanged", updateSortState);
    return () => column.removeEventListener("sortChanged", updateSortState);
  }, [column]);

  return (
    <div
      onClick={(e) => {
        if (e.button === 0 && enableSorting) progressSort(e.shiftKey);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const field = column.getColId();
        if (props.context?.onFieldContextMenu) {
          props.context.onFieldContextMenu({ field, headerName: displayName || field, x: e.clientX, y: e.clientY });
          return;
        }
        if (props.context?.onAddExternalFactor) props.context.onAddExternalFactor(field);
      }}
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        cursor: "pointer",
        userSelect: "none",
        fontWeight: 600,
        paddingRight: 6,
      }}
      title="Left click to sort. Right click for sort, transform, custom formula, remove, or external factor. Drag the field header into an embedded operation card."
    >
      <span
        draggable
        onDragStart={(e) => {
          const payload = {
            field: column.getColId(),
            headerName: displayName || column.getColId(),
            type: "field",
          };
          e.dataTransfer.setData("application/json", JSON.stringify(payload));
          e.dataTransfer.setData("text/plain", payload.field);
          e.dataTransfer.effectAllowed = "copy";
        }}
        style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "grab" }}
      >
        {displayName}
        {sortState === "asc" ? " 🔼" : sortState === "desc" ? " 🔽" : ""}
      </span>
    </div>
  );
}

function SectionCard({ title, collapsed, onToggle, rightExtra, children }) {
  return (
    <div style={sectionCardStyle}>
      <div style={panelHeaderStyle}>
        <div style={{ fontWeight: 700 }}>{title}</div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {rightExtra}
          {typeof onToggle === "function" && (
            <button onClick={onToggle} style={iconBtnStyle}>
              {collapsed ? "+" : "−"}
            </button>
          )}
        </div>
      </div>
      {!collapsed && <div style={{ padding: 14 }}>{children}</div>}
    </div>
  );
}

function NotebookAddButton({ onChoose }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={notebookAddWrapStyle}>
      {open && (
        <div style={notebookAddMenuStyle}>
          <button onClick={() => { onChoose("grid"); setOpen(false); }} style={menuButtonStyle}>Grid-like output</button>
          <button onClick={() => { onChoose("visual"); setOpen(false); }} style={menuButtonStyle}>Visual output</button>
        </div>
      )}
      <button onClick={() => setOpen((prev) => !prev)} style={notebookAddButtonStyle} title="Add notebook cell">+</button>
    </div>
  );
}

function ChartCanvas({ chartResult, height = 420 }) {
  if (!chartResult?.rows?.length) {
    return <div style={{ ...emptyStateStyle, minHeight: height }}>Chart output will appear here.</div>;
  }
  const color = chartResult.selectedColor || CHART_COLORS[0];
  return (
    <div style={{ border: "1px solid #eaecf0", borderRadius: 12, padding: 12, background: "#fff", height }}>
      <ResponsiveContainer width="100%" height="100%">
        {chartResult.chartType === "pie" ? (
          <PieChart>
            <Tooltip />
            <Legend />
            <Pie data={chartResult.rows} dataKey="value" nameKey="category" cx="50%" cy="50%" outerRadius={Math.min(140, Math.max(70, height / 3.2))} label>
              {chartResult.rows.map((_, idx) => (
                <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
              ))}
            </Pie>
          </PieChart>
        ) : chartResult.chartType === "horizontal-bar" ? (
          <BarChart data={chartResult.rows} layout="vertical" margin={{ top: 10, right: 20, left: 30, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" />
            <YAxis type="category" dataKey="category" width={140} />
            <Tooltip />
            <Legend />
            <Bar dataKey="value" fill={color} radius={[0, 6, 6, 0]} />
          </BarChart>
        ) : chartResult.chartType === "line" ? (
          <LineChart data={chartResult.rows} margin={{ top: 10, right: 20, left: 10, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={chartResult.rows[0]?.xValue !== undefined ? "xValue" : "category"} angle={-20} textAnchor="end" interval={0} height={70} />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey={chartResult.rows[0]?.yValue !== undefined ? "yValue" : "value"} stroke={color} strokeWidth={2} dot={{ r: 3 }} />
          </LineChart>
        ) : (
          <BarChart data={chartResult.rows} margin={{ top: 10, right: 20, left: 10, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="category" angle={-20} textAnchor="end" interval={0} height={70} />
            <YAxis />
            <Tooltip />
            <Legend />
            <Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}

function EmbeddedOperationSection({ children }) {
  return <div style={embeddedOperationsWrapStyle}>{children}</div>;
}

export default function AggregationPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const navState = location.state || {};

  const datasets = useMemo(() => {
    const incomingDatasets = Array.isArray(navState.importedDatasets) ? navState.importedDatasets : [];
    const incomingRows = navState.importedRows || navState.rowData || navState.rows || [];
    const incomingColumns = navState.importedColumns || navState.columnDefs || navState.columns || [];
    const incomingName = navState.previewTitle || navState.datasetName || navState.tableName || "Current Dataset";
    const incomingSource = navState.sourceType || navState.source || "workspace";
    const base = incomingDatasets.map(normalizeDataset);
    if (!incomingRows.length || !incomingColumns.length) return dedupeDatasets(base);
    return dedupeDatasets([
      ...base,
      normalizeDataset({
        id: `nav_${incomingName}`.replace(/\W+/g, "_"),
        name: incomingName,
        source: incomingSource,
        rows: incomingRows,
        columns: incomingColumns,
      }),
    ]);
  }, [navState]);

  const mlModels = useMemo(() => (Array.isArray(navState.mlModels) ? navState.mlModels : []), [navState.mlModels]);

  const [loadedDataset, setLoadedDataset] = useState(null);
  const [allRows, setAllRows] = useState([]);
  const [columnDefs, setColumnDefs] = useState([]);
  const [expandedDatasets, setExpandedDatasets] = useState({});
  const [insightsCollapsed, setInsightsCollapsed] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [status, setStatus] = useState(
    datasets.length ? "Load a dataset into Main Data Grid, then drag Aggregation or Chart onto a working pane." : "No datasets available in current navigation context."
  );

  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [rightDetached, setRightDetached] = useState(false);
  const [rightWidth, setRightWidth] = useState(RIGHT_PANEL_DEFAULT_WIDTH);

  const [mainCollapsed, setMainCollapsed] = useState(false);
  const [resultCollapsed, setResultCollapsed] = useState(false);
  const [mainHeight, setMainHeight] = useState(520);
  const [resultHeight, setResultHeight] = useState(300);
  const [cells, setCells] = useState([]);
  const [cellHeights, setCellHeights] = useState({});

  const [resultTitle, setResultTitle] = useState("");
  const [resultKind, setResultKind] = useState("");
  const [resultRowData, setResultRowData] = useState([]);
  const [resultColumnDefs, setResultColumnDefs] = useState([]);

  const [aggWidget, setAggWidget] = useState({ visible: false, minimized: false, func: "avg", measureField: "", groupByFields: [], host: "main", sourceDatasetId: "", sourceDatasetName: "" });
  const [chartWidget, setChartWidget] = useState({ visible: false, minimized: false, chartType: "bar", categoryField: "", measureField: "", aggFunc: "count", topN: 8, color: CHART_COLORS[0], host: "main", sourceGrid: "main", sourceDatasetId: "", sourceDatasetName: "", filterFields: [], selectedFilterValues: {}, chartResult: null });
  const [externalFactorModal, setExternalFactorModal] = useState({
    open: false,
    hostKey: "main",
    anchorField: "",
    dateField: "",
    factorName: "weather_condition",
    factorValue: "Rain",
    fromDate: "",
    toDate: "",
    applyToAllRows: false,
  });
  const [impactConfigModal, setImpactConfigModal] = useState({
    open: false,
    hostKey: "main",
    label: "Impact Discovery",
    factorField: "",
    targetField: "",
  });

  const [cellMenu, setCellMenu] = useState({ visible: false, x: 0, y: 0, cellId: null });
  const [fieldMenu, setFieldMenu] = useState({ visible: false, x: 0, y: 0, hostKey: "main", field: "", headerName: "" });
  const [transformModal, setTransformModal] = useState({
    open: false,
    hostKey: "main",
    field: "",
    headerName: "",
    operation: "lower",
    saveAsNew: false,
    newField: "",
    delimiter: ",",
    splitIndex: 0,
    regexPattern: "",
    regexReplacement: "",
    regexGroup: 0,
    start: 0,
    length: 5,
  });
  const [formulaModal, setFormulaModal] = useState({
    open: false,
    hostKey: "main",
    newField: "new_field",
    formulaMode: "custom",
    expression: "",
  });
  const [gridFilters, setGridFilters] = useState({});
  const [filterModal, setFilterModal] = useState({ open: false, hostKey: "main", field: "", headerName: "", mode: "contains", value: "" });
  const [replaceModal, setReplaceModal] = useState({ open: false, hostKey: "main", field: "", headerName: "", searchValue: "", replaceValue: "", matchCase: false });
  const [forecastModal, setForecastModal] = useState({ open: false, hostKey: "", model: null, dateField: "", fromDate: "", toDate: "", stepDays: 1, featureOverrides: {} });
  const cellMenuRef = useRef(null);
  const fieldMenuRef = useRef(null);
  const resizeRef = useRef({ active: false, kind: null, id: null, y: 0, h: 0 });
  const chatResizeRef = useRef(false);

  const visibleColumns = useMemo(() => columnDefs.filter((c) => !c.hide), [columnDefs]);
  const detectedDateField = useMemo(
    () => columnDefs.find((c) => String(c.field || "").toLowerCase().includes("date"))?.field || "",
    [columnDefs]
  );
  const displayedRows = useMemo(() => {
    const dateFiltered = !detectedDateField ? allRows : allRows.filter((row) => {
      const d = row[detectedDateField];
      if (!d) return true;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    });
    return applyGridFiltersToRows(dateFiltered, gridFilters.main || {});
  }, [allRows, fromDate, toDate, detectedDateField, gridFilters]);
  const filteredResultRows = useMemo(() => applyGridFiltersToRows(resultRowData, gridFilters.result || {}), [resultRowData, gridFilters]);

  const defaultColDef = useMemo(
    () => ({ sortable: true, filter: true, floatingFilter: true, resizable: true, flex: 1, minWidth: 110, headerComponent: HeaderWithContextMenu }),
    []
  );

  const getDatasetById = useCallback((datasetId) => datasets.find((d) => d.id === datasetId) || null, [datasets]);

  const getGridContext = useCallback(
    (target) => {
      if (target === "main") return { rows: displayedRows, columns: visibleColumns, title: loadedDataset?.name || "Main Data Grid" };
      if (target === "result") return { rows: filteredResultRows, columns: resultColumnDefs, title: resultTitle || "Result Grid" };
      if (String(target || "").startsWith("cell:")) {
        const id = String(target).slice(5);
        const cell = cells.find((c) => c.id === id);
        if (!cell) return { rows: [], columns: [], title: "Cell" };
        if (cell.kind === "grid") return { rows: cell.rows || [], columns: cell.columns || [], title: cell.title || "Grid Cell" };
        return {
          rows: cell.chartResult?.rows || [],
          columns:
            cell.chartResult?.categoryLabel || cell.chartResult?.valueLabel
              ? [
                  { field: "category", headerName: cell.chartResult?.categoryLabel || "Category" },
                  { field: "value", headerName: cell.chartResult?.valueLabel || "Value" },
                  { field: "recordCount", headerName: "Rows" },
                ]
              : [],
          title: cell.title || "Visual Cell",
        };
      }
      return { rows: [], columns: [], title: "Grid" };
    },
    [displayedRows, visibleColumns, loadedDataset, filteredResultRows, resultColumnDefs, resultTitle, cells]
  );

  const getMutableGridContext = useCallback(
    (target) => {
      if (target === "main") return { rows: allRows, columns: columnDefs, title: loadedDataset?.name || "Main Data Grid" };
      if (target === "result") return { rows: resultRowData, columns: resultColumnDefs, title: resultTitle || "Result Grid" };
      if (String(target || "").startsWith("cell:")) {
        const id = String(target).slice(5);
        const cell = cells.find((c) => c.id === id);
        return { rows: cell?.rows || [], columns: cell?.columns || [], title: cell?.title || "Grid Cell" };
      }
      return { rows: [], columns: [], title: "Grid" };
    },
    [allRows, columnDefs, loadedDataset, resultRowData, resultColumnDefs, resultTitle, cells]
  );

  const updateGridHost = useCallback((hostKey, rows, columns, title = "") => {
    const normalizedRows = rows.map((row, idx) => ({ id: row?.id ?? idx + 1, ...row }));
    const normalizedColumns = columns.map((col) => ({
      ...col,
      field: col.field,
      headerName: col.headerName || titleCase(col.field),
      minWidth: col.minWidth || 120,
      editable: col.editable !== false,
    }));
    if (hostKey === "main") {
      setAllRows(normalizedRows);
      setColumnDefs(normalizedColumns);
      return;
    }
    if (hostKey === "result") {
      setResultRowData(normalizedRows);
      setResultColumnDefs(normalizedColumns);
      return;
    }
    if (String(hostKey).startsWith("cell:")) {
      const cellId = String(hostKey).slice(5);
      setCells((prev) => prev.map((cell) => cell.id === cellId ? { ...cell, kind: "grid", title: title || cell.title, rows: normalizedRows, columns: normalizedColumns } : cell));
    }
  }, []);

  const openFieldMenu = useCallback(({ hostKey = "main", field = "", headerName = "", x = 0, y = 0 }) => {
    if (!field) return;
    setFieldMenu({ visible: true, x, y, hostKey, field, headerName: headerName || titleCase(field) });
  }, []);

  const sortHostByField = useCallback((hostKey, field, direction = "asc") => {
    const source = getMutableGridContext(hostKey);
    const sorted = [...source.rows].sort((a, b) => compareValues(a?.[field], b?.[field], direction));
    updateGridHost(hostKey, sorted, source.columns, source.title);
    setFieldMenu((prev) => ({ ...prev, visible: false }));
    setStatus(`${titleCase(field)} sorted ${direction === "asc" ? "ascending" : "descending"}.`);
  }, [getMutableGridContext, updateGridHost]);

  const removeFieldFromHost = useCallback((hostKey, field) => {
    if (field === "id") {
      setStatus("The id field is required and cannot be removed.");
      setFieldMenu((prev) => ({ ...prev, visible: false }));
      return;
    }
    const source = getMutableGridContext(hostKey);
    const nextRows = source.rows.map((row) => {
      const next = { ...row };
      delete next[field];
      return next;
    });
    const nextColumns = source.columns.filter((col) => col.field !== field);
    updateGridHost(hostKey, nextRows, nextColumns, source.title);
    setFieldMenu((prev) => ({ ...prev, visible: false }));
    setStatus(`Field "${titleCase(field)}" removed from ${source.title}.`);
  }, [getMutableGridContext, updateGridHost]);

  const openFilterModal = useCallback((hostKey, field, headerName = "") => {
    const current = gridFilters?.[hostKey]?.[field] || { mode: "contains", value: "" };
    setFilterModal({ open: true, hostKey, field, headerName: headerName || titleCase(field), mode: current.mode || "contains", value: current.value || "" });
    setFieldMenu((prev) => ({ ...prev, visible: false }));
  }, [gridFilters]);
  const applyFieldFilter = useCallback(() => { const cfg = filterModal; if (!cfg.field) return; setGridFilters((prev) => ({ ...prev, [cfg.hostKey]: { ...(prev[cfg.hostKey] || {}), [cfg.field]: { mode: cfg.mode, value: cfg.value } } })); setFilterModal((prev) => ({ ...prev, open: false })); setStatus(`Filter applied on ${titleCase(cfg.field)}.`); }, [filterModal]);
  const clearFieldFilter = useCallback((hostKey, field) => { setGridFilters((prev) => { const nextHost = { ...(prev[hostKey] || {}) }; delete nextHost[field]; return { ...prev, [hostKey]: nextHost }; }); setFilterModal((prev) => ({ ...prev, open: false })); setFieldMenu((prev) => ({ ...prev, visible: false })); setStatus(`Filter cleared on ${titleCase(field)}.`); }, []);
  const openReplaceModal = useCallback((hostKey, field, headerName = "") => {
    setReplaceModal({ open: true, hostKey, field, headerName: headerName || titleCase(field), searchValue: "", replaceValue: "", matchCase: false });
    setFieldMenu((prev) => ({ ...prev, visible: false }));
  }, []);
  const applyReplaceAll = useCallback(() => {
    const cfg = replaceModal;
    const source = getMutableGridContext(cfg.hostKey);
    if (!cfg.field || cfg.searchValue === "") return;
    const search = String(cfg.searchValue);
    const replacement = String(cfg.replaceValue ?? "");
    let count = 0;
    const nextRows = source.rows.map((row, idx) => {
      const raw = String(row?.[cfg.field] ?? "");
      const haystack = cfg.matchCase ? raw : raw.toLowerCase();
      const needle = cfg.matchCase ? search : search.toLowerCase();
      if (!needle || !haystack.includes(needle)) return { id: row?.id ?? idx + 1, ...row };
      count += haystack.split(needle).length - 1;
      const replaced = cfg.matchCase ? raw.split(search).join(replacement) : raw.replace(new RegExp(escapeRegExp(search), "gi"), replacement);
      return { id: row?.id ?? idx + 1, ...row, [cfg.field]: replaced };
    });
    updateGridHost(cfg.hostKey, nextRows, source.columns, source.title);
    setReplaceModal((prev) => ({ ...prev, open: false }));
    setStatus(`Replaced ${count} occurrence(s) in ${titleCase(cfg.field)}.`);
  }, [replaceModal, getMutableGridContext, updateGridHost]);
  const openFutureForecastModal = useCallback((model, hostKey) => { const dateField = (model?.dateFields || [])[0] || (model?.featureFields || []).find((field) => model?.profile?.[field]?.type === "date") || "forecast_date"; const tomorrow = formatDateInput(addDaysLocal(new Date(), 1)); const to = formatDateInput(addDaysLocal(new Date(), 30)); const featureOverrides = {}; (model?.featureFields || []).forEach((field) => { const profile = model?.profile?.[field] || {}; if (profile.type === "numeric") featureOverrides[field] = round4(profile.mean || 0); else if (profile.type === "category") featureOverrides[field] = profile.mode || profile.categories?.[0] || ""; else featureOverrides[field] = ""; }); setForecastModal({ open: true, hostKey, model, dateField, fromDate: tomorrow, toDate: to, stepDays: 1, featureOverrides }); }, []);
  const runFutureForecastToCell = useCallback(() => { if (!forecastModal.model || !forecastModal.hostKey) return; const result = applyModelToFutureRange(forecastModal.model, { dateField: forecastModal.dateField, fromDate: forecastModal.fromDate, toDate: forecastModal.toDate, stepDays: forecastModal.stepDays, featureOverrides: forecastModal.featureOverrides }); const targetId = String(forecastModal.hostKey).startsWith("cell:") ? String(forecastModal.hostKey).slice(5) : ""; if (targetId) { setCells((prev) => prev.map((cell) => cell.id === targetId ? { ...cell, kind: "grid", title: `${forecastModal.model.name} - Future Forecast`, rows: result.rows, columns: result.columns } : cell)); setCellHeights((prev) => ({ ...prev, [targetId]: Math.max(prev[targetId] || 280, 320) })); setStatus(`Future forecast created with ${result.futureCount} rows.`); } setForecastModal((prev) => ({ ...prev, open: false })); }, [forecastModal]);
  const openTransformModal = useCallback((hostKey, field, headerName = "") => {
    setTransformModal({
      open: true,
      hostKey,
      field,
      headerName: headerName || titleCase(field),
      operation: "lower",
      saveAsNew: false,
      newField: `${sanitizeFieldName(field)}_transformed`,
      delimiter: ",",
      splitIndex: 0,
      regexPattern: "",
      regexReplacement: "",
      regexGroup: 0,
      start: 0,
      length: 5,
    });
    setFieldMenu((prev) => ({ ...prev, visible: false }));
  }, []);

  const applyFieldTransform = useCallback(() => {
    const cfg = transformModal;
    const source = getMutableGridContext(cfg.hostKey);
    if (!cfg.field || !source.rows.length) {
      setStatus("No rows available for transformation.");
      return;
    }
    const outField = cfg.saveAsNew ? sanitizeFieldName(cfg.newField || `${cfg.field}_${cfg.operation}`) : cfg.field;
    const nextRows = source.rows.map((row, idx) => ({ id: row?.id ?? idx + 1, ...row, [outField]: applyTransformValue(row?.[cfg.field], cfg) }));
    const hasColumn = source.columns.some((col) => col.field === outField);
    const nextColumns = hasColumn
      ? source.columns
      : [...source.columns, { field: outField, headerName: titleCase(outField), flex: 1, minWidth: 140 }];
    updateGridHost(cfg.hostKey, nextRows, nextColumns, source.title);
    setTransformModal((prev) => ({ ...prev, open: false }));
    setStatus(`${titleCase(cfg.field)} transformed using ${transformLabel(cfg.operation)}${cfg.saveAsNew ? ` into ${titleCase(outField)}` : ""}.`);
  }, [transformModal, getMutableGridContext, updateGridHost]);

  const openFormulaModal = useCallback((hostKey, field = "") => {
    const source = getMutableGridContext(hostKey);
    const cols = source.columns.map((col) => col.field).filter(Boolean);
    const first = field || cols[0] || "";
    const second = cols.find((col) => col !== first) || "";
    setFormulaModal({
      open: true,
      hostKey,
      newField: `derived_${sanitizeFieldName(first || "field")}`,
      formulaMode: "custom",
      expression: second ? `CONCAT(${first}, " - ", ${second})` : `UPPER(${first})`,
    });
    setFieldMenu((prev) => ({ ...prev, visible: false }));
  }, [getMutableGridContext]);

  const applyFormulaField = useCallback(() => {
    const cfg = formulaModal;
    const source = getMutableGridContext(cfg.hostKey);
    const newField = sanitizeFieldName(cfg.newField || "new_field");
    if (!newField || !cfg.expression) {
      setStatus("Enter a new field name and custom formula expression.");
      return;
    }
    const nextRows = source.rows.map((row, idx) => ({ id: row?.id ?? idx + 1, ...row, [newField]: evaluateCustomFormula(cfg.expression, row) }));
    const hasColumn = source.columns.some((col) => col.field === newField);
    const nextColumns = hasColumn ? source.columns : [...source.columns, { field: newField, headerName: titleCase(newField), flex: 1, minWidth: 160 }];
    updateGridHost(cfg.hostKey, nextRows, nextColumns, source.title);
    setFormulaModal((prev) => ({ ...prev, open: false }));
    setStatus(`Custom formula field "${titleCase(newField)}" created.`);
  }, [formulaModal, getMutableGridContext, updateGridHost]);

  const activeAggColumns = useMemo(() => {
    const gridCtx = getGridContext(aggWidget.host);
    if (gridCtx.columns.length) return gridCtx.columns;
    const ds = aggWidget.sourceDatasetId ? getDatasetById(aggWidget.sourceDatasetId) : null;
    return ds?.columns || [];
  }, [aggWidget.host, aggWidget.sourceDatasetId, getGridContext, getDatasetById]);

  const chartSource = useMemo(() => {
    const gridCtx = getGridContext(chartWidget.sourceGrid);
    if (gridCtx.rows.length || gridCtx.columns.length) return gridCtx;
    const ds = chartWidget.sourceDatasetId ? getDatasetById(chartWidget.sourceDatasetId) : null;
    if (ds) return { rows: ds.rows, columns: ds.columns, title: ds.name };
    return gridCtx;
  }, [chartWidget.sourceGrid, chartWidget.sourceDatasetId, getGridContext, getDatasetById]);

  const chartNumericColumns = useMemo(() => chartSource.columns.filter((c) => isNumericField(c.field, chartSource.rows)), [chartSource]);
  const chartCategoricalColumns = useMemo(() => chartSource.columns.filter((c) => !isNumericField(c.field, chartSource.rows)), [chartSource]);
  const chartAvailableFilterValues = useMemo(() => {
    const out = {};
    (chartWidget.filterFields || []).forEach((field) => {
      out[field] = Array.from(new Set(chartSource.rows.map((row) => row?.[field]).filter((value) => value !== undefined && value !== null && String(value) !== ""))).slice(0, 100);
    });
    return out;
  }, [chartWidget.filterFields, chartSource.rows]);

  useEffect(() => {
    if (!loadedDataset && datasets.length === 1) loadDataset(datasets[0].id);
  }, [datasets]);

  useEffect(() => {
    const onMouseDown = (e) => {
      if (cellMenuRef.current && !cellMenuRef.current.contains(e.target)) {
        setCellMenu((prev) => ({ ...prev, visible: false }));
      }
      if (fieldMenuRef.current && !fieldMenuRef.current.contains(e.target)) {
        setFieldMenu((prev) => ({ ...prev, visible: false }));
      }
    };
    const onMove = (e) => {
      if (chatResizeRef.current) {
        const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1400;
        setRightWidth(Math.max(RIGHT_PANEL_MIN_WIDTH, Math.min(RIGHT_PANEL_MAX_WIDTH, viewportWidth - e.clientX - 16)));
      }
      if (resizeRef.current.active) {
        const next = Math.max(180, resizeRef.current.h + (e.clientY - resizeRef.current.y));
        if (resizeRef.current.kind === "main") setMainHeight(next);
        if (resizeRef.current.kind === "result") setResultHeight(next);
        if (resizeRef.current.kind === "cell") setCellHeights((prev) => ({ ...prev, [resizeRef.current.id]: next }));
      }
    };
    const onUp = () => {
      chatResizeRef.current = false;
      resizeRef.current.active = false;
    };

    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, []);

  const loadDataset = useCallback(
    (id) => {
      const ds = getDatasetById(id);
      if (!ds) return;
      setLoadedDataset(ds);
      setAllRows(ds.rows.map((row, idx) => ({ id: row.id ?? idx + 1, ...row })));
      setColumnDefs(ds.columns.map((col) => ({ field: col.field, headerName: col.headerName || titleCase(col.field), editable: true, minWidth: 120, type: maybeNumeric(col.field) ? "numericColumn" : undefined })));
      setStatus(`Dataset "${ds.name}" loaded into Main Data Grid.`);
    },
    [getDatasetById]
  );

  const insertCellAfter = useCallback(
    (anchor, kind) => {
      const id = `cell_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newCell = kind === "grid"
        ? { id, kind: "grid", title: `Data Grid ${cells.filter((c) => c.kind === "grid").length + 1}`, rows: [], columns: [] }
        : { id, kind: "visual", title: `Visual Output ${cells.filter((c) => c.kind === "visual").length + 1}`, chartResult: null };

      setCells((prev) => {
        if (!prev.length || anchor === "main") return [newCell, ...prev];
        const index = anchor === "result" ? 0 : prev.findIndex((c) => c.id === anchor) + 1;
        const safeIndex = index < 0 ? prev.length : index;
        return [...prev.slice(0, safeIndex), newCell, ...prev.slice(safeIndex)];
      });
      setCellHeights((prev) => ({ ...prev, [id]: kind === "grid" ? 280 : 440 }));
      setStatus(`${kind === "grid" ? "Grid" : "Visual"} output cell created.`);
    },
    [cells]
  );

  const createOutputCellAtHost = useCallback(
    (hostKey, kind, payload = null) => {
      const id = `cell_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const newCell = kind === "grid"
        ? { id, kind: "grid", title: payload?.title || `Data Grid ${cells.filter((c) => c.kind === "grid").length + 1}`, rows: payload?.rows || [], columns: payload?.columns || [] }
        : { id, kind: "visual", title: payload?.title || `Visual Output ${cells.filter((c) => c.kind === "visual").length + 1}`, chartResult: payload?.chartResult || null };

      setCells((prev) => {
        if (!prev.length || hostKey === "main") return [newCell, ...prev];
        if (hostKey === "result") return [newCell, ...prev];
        const rawId = String(hostKey || "").startsWith("cell:") ? String(hostKey).slice(5) : hostKey;
        const insertIndex = prev.findIndex((c) => c.id === rawId);
        if (insertIndex === -1) return [...prev, newCell];
        return [...prev.slice(0, insertIndex + 1), newCell, ...prev.slice(insertIndex + 1)];
      });
      setCellHeights((prev) => ({ ...prev, [id]: payload?.height || (kind === "grid" ? 280 : 440) }));
      return id;
    },
    [cells]
  );

  const openExternalFactorModal = useCallback((hostKey = "main", anchorField = "") => {
    const source = getMutableGridContext(hostKey);
    if (!source.rows.length || !source.columns.length) {
      setStatus("Load a dataset or use a grid cell before adding an external factor.");
      return;
    }
    const detected = detectDateFieldFromRows(source.rows, source.columns);
    setExternalFactorModal({
      open: true,
      hostKey,
      anchorField,
      dateField: detected || anchorField || "",
      factorName: "weather_condition",
      factorValue: "Rain",
      fromDate: "",
      toDate: "",
      applyToAllRows: !detected,
    });
  }, [getGridContext]);

  const applyExternalFactorToHost = useCallback(() => {
    const cfg = externalFactorModal;
    const source = getMutableGridContext(cfg.hostKey);
    if (!source.rows.length || !source.columns.length) {
      setStatus("No grid data available to enrich.");
      return;
    }
    const factorField = `external_${sanitizeFieldName(cfg.factorName || "factor")}`;
    const activeValue = cfg.factorValue || "Yes";
    const inactiveValue = `No ${activeValue}`;
    const from = cfg.fromDate || cfg.toDate || "";
    const to = cfg.toDate || cfg.fromDate || "";
    const nextRows = source.rows.map((row, idx) => {
      const rowDate = cfg.dateField ? normalizeDateOnly(row?.[cfg.dateField]) : "";
      const matches = cfg.applyToAllRows || !cfg.dateField || (rowDate && (!from || rowDate >= from) && (!to || rowDate <= to));
      return { id: row?.id ?? idx + 1, ...row, [factorField]: matches ? activeValue : inactiveValue };
    });
    const hasColumn = source.columns.some((col) => col.field === factorField);
    const nextColumns = hasColumn
      ? source.columns
      : [...source.columns, { field: factorField, headerName: titleCase(factorField), flex: 1, minWidth: 160 }];

    if (cfg.hostKey === "main") {
      setAllRows(nextRows);
      setColumnDefs(nextColumns.map((col) => ({ ...col, editable: true, minWidth: col.minWidth || 120 })));
    } else if (cfg.hostKey === "result") {
      setResultRowData(nextRows);
      setResultColumnDefs(nextColumns);
    } else if (String(cfg.hostKey).startsWith("cell:")) {
      const cellId = String(cfg.hostKey).slice(5);
      setCells((prev) => prev.map((cell) => cell.id === cellId ? { ...cell, kind: "grid", rows: nextRows, columns: nextColumns } : cell));
    }
    setExternalFactorModal((prev) => ({ ...prev, open: false }));
    setStatus(`External factor "${titleCase(factorField)}" added. Run Impact Discovery and select this factor against a target field.`);
  }, [externalFactorModal, getMutableGridContext]);

  const onDatasetDragStart = useCallback((dataset, e) => {
    e.dataTransfer.setData("application/x-dataset", JSON.stringify({ datasetId: dataset.id }));
    e.dataTransfer.effectAllowed = "copy";
  }, []);

  const onDatasetFieldDragStart = useCallback((dataset, fieldInfo, e) => {
    const payload = { field: fieldInfo.field, headerName: fieldInfo.headerName || titleCase(fieldInfo.field), type: "field", datasetId: dataset.id, datasetName: dataset.name };
    e.dataTransfer.setData("application/json", JSON.stringify(payload));
    e.dataTransfer.setData("text/plain", fieldInfo.field);
    e.dataTransfer.effectAllowed = "copy";
  }, []);

  const onTileDragStart = useCallback((tile, e) => {
    e.dataTransfer.setData(tile.mime, JSON.stringify({ type: tile.type }));
    e.dataTransfer.effectAllowed = "copy";
  }, []);

  const onModelDragStart = useCallback((model, e) => {
    e.dataTransfer.setData("application/x-ml-model", JSON.stringify({ modelId: model.id }));
    e.dataTransfer.effectAllowed = "copy";
  }, []);

  const getModelFromDrop = useCallback((e) => {
    const raw = e.dataTransfer.getData("application/x-ml-model");
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return mlModels.find((model) => model.id === parsed.modelId) || null;
    } catch {
      return null;
    }
  }, [mlModels]);

  const applyModelToHost = useCallback(async (model, hostKey) => {
    if (String(hostKey).startsWith("cell:")) {
      const targetId = String(hostKey).slice(5);
      const targetCell = cells.find((cell) => cell.id === targetId);
      const isBlankGridCell = !!targetCell && targetCell.kind === "grid" && !(targetCell.rows || []).length && !(targetCell.columns || []).length;
      if (isBlankGridCell) {
        openFutureForecastModal(model, hostKey);
        setStatus(`Select input feature values for "${model.name}". Predictions will be written into this empty cell.`);
        return;
      }
    }
    const source = getGridContext(hostKey);
    if (!source.rows.length || !source.columns.length) {
      setStatus("No grid data available to score with this model.");
      return;
    }
    if (model.backendModel && model.backendModelId) {
      try {
        setStatus(`Calling backend XGBoost service for "${model.name}"...`);
        const backendResult = await predictXGBoostBackend({ modelId: model.backendModelId, rows: source.rows, columns: source.columns, historyRows: source.rows, includeInput: true });
        createOutputCellAtHost(hostKey, "grid", {
          title: `${source.title || "Dataset"} - XGBoost Prediction`,
          rows: backendResult.rows || [],
          columns: backendResult.columns || [],
          height: 320,
        });
        setStatus(`Backend XGBoost model "${model.name}" applied. Scored dataset added as a new data-grid output cell.`);
      } catch (error) {
        setStatus(`Backend prediction failed: ${error.message}`);
      }
      return;
    }
    const scored = applyModelToRowsWithFuture(model, source.rows, source.columns, { horizon: 30 });
    const scoredRows = scored.rows.map(({ __forecastDateField, ...row }) => row);
    const scoredColumns = scored.columns;
    const nextTitle = `${source.title || "Dataset"} - ${model.task === "prediction" ? "Predicted" : "Classified"}`;
    const futureMsg = scored.futureCount ? ` with ${scored.futureCount} future prediction rows` : "";

    createOutputCellAtHost(hostKey, "grid", {
      title: nextTitle,
      rows: scoredRows,
      columns: scoredColumns,
      height: 300,
    });
    setStatus(`Model "${model.name}" applied. Scored dataset added as a new data-grid output cell${futureMsg}.`);
  }, [getGridContext, createOutputCellAtHost, cells, openFutureForecastModal]);

  const onInsightDragStart = useCallback((tile, e) => {
    e.dataTransfer.setData("application/x-insight-tile", JSON.stringify({ type: tile.type, label: tile.label }));
    e.dataTransfer.effectAllowed = "copy";
  }, []);

  const getInsightFromDrop = useCallback((e) => {
    const raw = e.dataTransfer.getData("application/x-insight-tile");
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  }, []);

  const writeInsightResultToHost = useCallback((result, hostKey, label = "Insight") => {
    if (String(hostKey).startsWith("cell:")) {
      const targetId = String(hostKey).slice(5);
      const targetCell = cells.find((cell) => cell.id === targetId);
      const isBlankGridCell = !!targetCell && targetCell.kind === "grid" && !(targetCell.rows || []).length && !(targetCell.columns || []).length;
      if (isBlankGridCell) {
        setCells((prev) => prev.map((cell) => cell.id === targetId ? { ...cell, kind: "grid", title: result.title, rows: result.rows, columns: result.columns } : cell));
        setCellHeights((prev) => ({ ...prev, [targetId]: Math.max(prev[targetId] || 280, 300) }));
        setStatus(`${label} completed. Result is shown in the same cell.`);
        return;
      }
    }
    createOutputCellAtHost(hostKey, "grid", { title: result.title, rows: result.rows, columns: result.columns, height: 320 });
    setStatus(`${label} completed. Result added as a new data-grid output cell.`);
  }, [cells, createOutputCellAtHost]);

  const applyInsightToHost = useCallback((insight, hostKey) => {
    const source = getGridContext(hostKey);
    if (!source.rows.length || !source.columns.length) {
      setStatus("No grid data available for insight discovery.");
      return;
    }
    if (insight.type === "impact-discovery") {
      const factorFields = source.columns.map((c) => c.field).filter((field) => !isNumericField(field, source.rows));
      const targetFields = source.columns.map((c) => c.field).filter((field) => isNumericField(field, source.rows));
      setImpactConfigModal({
        open: true,
        hostKey,
        label: insight.label || "Impact Discovery",
        factorField: factorFields.find((f) => /^external_/i.test(f)) || factorFields[0] || "",
        targetField: targetFields[0] || "",
      });
      setStatus("Select a factor and target field for Impact Discovery.");
      return;
    }
    const result = runInsightAnalysis({ type: insight.type, rows: source.rows, columns: source.columns, title: source.title || "Dataset" });
    writeInsightResultToHost(result, hostKey, insight.label || "Insight");
  }, [getGridContext, writeInsightResultToHost]);

  const runConfiguredImpactDiscovery = useCallback(() => {
    const source = getGridContext(impactConfigModal.hostKey);
    if (!source.rows.length || !source.columns.length) {
      setStatus("No grid data available for Impact Discovery.");
      return;
    }
    if (!impactConfigModal.factorField || !impactConfigModal.targetField) {
      setStatus("Select both a factor field and a numeric target field.");
      return;
    }
    const result = runInsightAnalysis({
      type: "impact-discovery",
      rows: source.rows,
      columns: source.columns,
      title: source.title || "Dataset",
      factorField: impactConfigModal.factorField,
      targetField: impactConfigModal.targetField,
    });
    setImpactConfigModal((prev) => ({ ...prev, open: false }));
    writeInsightResultToHost(result, impactConfigModal.hostKey, impactConfigModal.label || "Impact Discovery");
  }, [impactConfigModal, getGridContext, writeInsightResultToHost]);

  const extractDroppedFieldPayload = useCallback((e) => {
    try {
      const raw = e.dataTransfer.getData("application/json");
      if (raw) {
        const parsed = JSON.parse(raw);
        return { field: parsed.field || "", datasetId: parsed.datasetId || "", datasetName: parsed.datasetName || "" };
      }
    } catch {
      // ignore malformed drag payload
    }
    return { field: e.dataTransfer.getData("text/plain") || "", datasetId: "", datasetName: "" };
  }, []);

  const openAggCard = useCallback((host) => {
    setChartWidget((prev) => ({ ...prev, visible: false }));
    setAggWidget({ visible: true, minimized: false, func: "avg", measureField: "", groupByFields: [], host, sourceDatasetId: "", sourceDatasetName: "" });
    setStatus("Aggregation card embedded in the selected working pane.");
  }, []);

  const openChartCard = useCallback(
    (host, sourceGrid) => {
      const source = getGridContext(sourceGrid);
      const sourceNum = source.columns.filter((c) => isNumericField(c.field, source.rows));
      const sourceCat = source.columns.filter((c) => !isNumericField(c.field, source.rows));
      const existingVisualChart = String(host).startsWith("cell:") ? cells.find((c) => c.id === String(host).slice(5))?.chartResult || null : null;
      setAggWidget((prev) => ({ ...prev, visible: false }));
      setChartWidget((prev) => ({
        ...prev,
        visible: true,
        minimized: false,
        host,
        sourceGrid,
        sourceDatasetId: "",
        sourceDatasetName: "",
        categoryField: sourceCat[0]?.field || source.columns[0]?.field || "",
        measureField: sourceNum[0]?.field || "",
        chartResult: existingVisualChart,
        filterFields: [],
        selectedFilterValues: {},
      }));
      setStatus("Chart card embedded in the selected working pane.");
    },
    [getGridContext, cells]
  );

  const handleHostDrop = useCallback(
    (kind, id, e) => {
      e.preventDefault();
      const hostKey = kind === "main" ? "main" : kind === "result" ? "result" : `cell:${id}`;
      const droppedModel = getModelFromDrop(e);
      if (droppedModel) {
        if (kind === "visual") {
          setStatus("Models can be applied only on grid-like working panes.");
          return;
        }
        applyModelToHost(droppedModel, hostKey);
        return;
      }
      const droppedInsight = getInsightFromDrop(e);
      if (droppedInsight) {
        if (kind === "visual") {
          setStatus("Insights can be applied only on grid-like working panes.");
          return;
        }
        applyInsightToHost(droppedInsight, hostKey);
        return;
      }
      const datasetRaw = e.dataTransfer.getData("application/x-dataset");
      if (datasetRaw) {
        if (kind !== "main") {
          setStatus("Datasets can be dropped only into Main Data Grid.");
          return;
        }
        try {
          const parsed = JSON.parse(datasetRaw);
          if (parsed.datasetId) loadDataset(parsed.datasetId);
        } catch {
          // ignore bad dataset payload
        }
        return;
      }

      for (const tile of OPERATION_TILES) {
        if (!e.dataTransfer.getData(tile.mime)) continue;
        if (tile.type === "aggregation") {
          if (kind === "visual") {
            setStatus("Aggregation can be dropped only on a grid-like working pane.");
            return;
          }
          const sourceId = kind === "main" ? "main" : kind === "result" ? "result" : `cell:${id}`;
          openAggCard(sourceId);
          return;
        }
        if (tile.type === "chart") {
          const sourceId = kind === "main" ? "main" : kind === "result" ? "result" : kind === "grid" ? `cell:${id}` : "main";
          if (kind === "visual") {
            openChartCard(`cell:${id}`, sourceId);
            return;
          }
          openChartCard(sourceId, sourceId);
          return;
        }
      }
    },
    [loadDataset, openAggCard, openChartCard, getModelFromDrop, applyModelToHost, getInsightFromDrop, applyInsightToHost]
  );

  const buildChartFromGrid = useCallback((rows, columns, type, title) => {
    if (!rows.length || !columns.length) {
      setStatus("No grid data available for chart conversion.");
      return null;
    }
    const numeric = columns.filter((c) => isNumericField(c.field, rows));
    const categorical = columns.filter((c) => !isNumericField(c.field, rows));

    if (type === "line") {
      const xField = categorical[0]?.field || columns[0]?.field;
      const yField = numeric[0]?.field;
      if (!xField || !yField) {
        setStatus("Line chart needs one label/date field and one numeric field.");
        return null;
      }
      const lineRows = rows
        .map((row, idx) => ({ id: idx + 1, xValue: String(row?.[xField] ?? idx + 1), yValue: Number(row?.[yField]) }))
        .filter((item) => Number.isFinite(item.yValue));
      if (!lineRows.length) {
        setStatus("No numeric values available to build line chart.");
        return null;
      }
      return {
        chartType: "line",
        rows: lineRows,
        title: `${title || "Grid"} - Line Chart`,
        valueLabel: headerOf(yField, columns),
        selectedColor: CHART_COLORS[0],
      };
    }

    const categoryField = categorical[0]?.field || columns[0]?.field;
    const measureField = numeric[0]?.field;
    if (!categoryField || !measureField) {
      setStatus("This conversion needs one category column and one numeric column.");
      return null;
    }
    const buckets = new Map();
    rows.forEach((row) => {
      const key = row?.[categoryField] == null || row?.[categoryField] === "" ? "(Blank)" : String(row[categoryField]);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(row);
    });
    const chartRows = Array.from(buckets.entries()).map(([category, bucket]) => ({ category, value: round4(bucket.reduce((sum, row) => sum + (Number(row?.[measureField]) || 0), 0)), recordCount: bucket.length }));
    return {
      chartType: type,
      rows: chartRows,
      title: `${title || "Grid"} - ${toChartTitle(type)}`,
      valueLabel: headerOf(measureField, columns),
      categoryLabel: headerOf(categoryField, columns),
      selectedColor: CHART_COLORS[0],
    };
  }, []);

  const runAggregation = useCallback(() => {
    const base = getGridContext(aggWidget.host);
    const ds = aggWidget.sourceDatasetId ? getDatasetById(aggWidget.sourceDatasetId) : null;
    const rows = base.rows.length ? base.rows : ds?.rows || [];
    const columns = base.columns.length ? base.columns : ds?.columns || [];
    const title = base.rows.length || base.columns.length ? base.title : ds?.name || "Selected Dataset";
    const { func, measureField, groupByFields } = aggWidget;

    if (!rows.length || !columns.length) {
      setStatus("No rows available for aggregation.");
      return;
    }
    if (func !== "count" && !measureField) {
      setStatus("Drop a measure field first.");
      return;
    }
    if (["sum", "avg", "min", "max"].includes(func) && !isNumericField(measureField, rows)) {
      setStatus(`"${measureField}" must be numeric.`);
      return;
    }

    const working = func === "count" ? rows : rows.filter((row) => Number.isFinite(Number(row[measureField])));
    if (!working.length) {
      setStatus("No valid rows available for aggregation.");
      return;
    }

    let nextTitle = "";
    let nextCols = [];
    let nextRows = [];

    if (!groupByFields.length) {
      const value = aggregateValue(working, func, measureField);
      nextTitle = `${aggLabel(func)}${measureField ? ` of ${measureField}` : ""} (${title})`;
      nextCols = [
        { field: "groupLabel", headerName: "Group", flex: 1, minWidth: 180 },
        { field: "recordCount", headerName: "Rows", flex: 1, minWidth: 100, type: "numericColumn" },
        { field: "resultValue", headerName: func === "count" ? "Count" : `${aggLabel(func)}(${measureField})`, flex: 1, minWidth: 160, type: "numericColumn" },
      ];
      nextRows = [{ id: 1, groupLabel: "All Rows", recordCount: working.length, resultValue: formatAggregate(value, func) }];
    } else {
      const buckets = new Map();
      working.forEach((row) => {
        const keyObj = {};
        groupByFields.forEach((field) => {
          keyObj[field] = row[field] == null || row[field] === "" ? "(Blank)" : String(row[field]);
        });
        const key = JSON.stringify(keyObj);
        if (!buckets.has(key)) buckets.set(key, { ...keyObj, __rows: [] });
        buckets.get(key).__rows.push(row);
      });
      nextRows = Array.from(buckets.values()).map((entry, idx) => {
        const out = { id: idx + 1 };
        groupByFields.forEach((field) => {
          out[field] = entry[field];
        });
        out.recordCount = entry.__rows.length;
        out.resultValue = formatAggregate(aggregateValue(entry.__rows, func, measureField), func);
        return out;
      });
      nextTitle = `${aggLabel(func)} grouped by ${groupByFields.join(", ")}`;
      nextCols = [
        ...groupByFields.map((field) => ({ field, headerName: headerOf(field, columns), flex: 1, minWidth: 140 })),
        { field: "recordCount", headerName: "Rows", flex: 1, minWidth: 100, type: "numericColumn" },
        { field: "resultValue", headerName: func === "count" ? "Count" : `${aggLabel(func)}(${measureField})`, flex: 1, minWidth: 160, type: "numericColumn" },
      ];
    }

    const hostKey = aggWidget.host;
    if (String(hostKey).startsWith("cell:")) {
      const targetId = String(hostKey).slice(5);
      const targetCell = cells.find((cell) => cell.id === targetId);
      const isBlankGridCell = !!targetCell && targetCell.kind === "grid" && !(targetCell.rows || []).length && !(targetCell.columns || []).length;
      if (isBlankGridCell) {
        setCells((prev) => prev.map((cell) => cell.id === targetId ? { ...cell, kind: "grid", title: nextTitle, rows: nextRows, columns: nextCols } : cell));
        setCellHeights((prev) => ({ ...prev, [targetId]: Math.max(prev[targetId] || 280, 280) }));
        setStatus("Aggregation completed. Result is shown in the same cell.");
        return;
      }
    }

    createOutputCellAtHost(hostKey, "grid", {
      title: nextTitle,
      rows: nextRows,
      columns: nextCols,
      height: 280,
    });
    setStatus("Aggregation completed. Result added in a new data-grid output cell.");
  }, [aggWidget, getGridContext, getDatasetById, createOutputCellAtHost, cells]);

const runChart = useCallback(() => {
    const rows = chartSource.rows;
    const columns = chartSource.columns;
    const { chartType, categoryField, measureField, aggFunc, topN, host, color, filterFields, selectedFilterValues } = chartWidget;

    if (!rows.length || !columns.length) {
      setStatus("No rows available for charting.");
      return;
    }
    if (!categoryField) {
      setStatus("Select or drop a category field.");
      return;
    }
    if (aggFunc !== "count" && !measureField) {
      setStatus("Select or drop a measure field.");
      return;
    }
    if (aggFunc !== "count" && !isNumericField(measureField, rows)) {
      setStatus(`"${measureField}" must be numeric.`);
      return;
    }

    const filtered = rows.filter((row) => (filterFields || []).every((field) => {
      const selected = selectedFilterValues[field] || [];
      return !selected.length || selected.includes(row?.[field]);
    }));

    const groups = new Map();
    filtered.forEach((row) => {
      const key = row[categoryField] == null || row[categoryField] === "" ? "(Blank)" : String(row[categoryField]);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    });

    const chartRows = Array.from(groups.entries())
      .map(([category, bucket]) => ({ category, value: Number(aggregateValue(bucket, aggFunc, measureField) || 0), recordCount: bucket.length }))
      .filter((item) => Number.isFinite(item.value))
      .sort((a, b) => b.value - a.value)
      .slice(0, Math.max(1, Math.min(50, Number(topN) || 8)));

    if (!chartRows.length) {
      setStatus("No chart data available.");
      return;
    }

    const builtChart = {
      chartType,
      rows: chartRows,
      categoryLabel: headerOf(categoryField, columns),
      valueLabel: aggFunc === "count" ? "Count" : `${aggLabel(aggFunc)}(${headerOf(measureField, columns)})`,
      selectedColor: color || CHART_COLORS[0],
      title: `${toChartTitle(chartType)} - ${headerOf(categoryField, columns)}`,
    };

    if (String(host).startsWith("cell:")) {
      const cellId = String(host).slice(5);
      setCells((prev) => prev.map((cell) => (cell.id === cellId ? { ...cell, kind: "visual", chartResult: builtChart, title: cell.title || builtChart.title } : cell)));
      setChartWidget((prev) => ({ ...prev, chartResult: null }));
      setStatus("Chart created in the selected visual output pane.");
      return;
    }

    createOutputCellAtHost(host, "visual", {
      title: builtChart.title,
      chartResult: builtChart,
      height: 440,
    });
    setChartWidget((prev) => ({ ...prev, chartResult: null }));
    setStatus("Chart created. A new visual output cell has been added.");
  }, [chartSource, chartWidget, createOutputCellAtHost]);

  const applyChatResult = useCallback((payload) => {
    if (!payload?.pushToMainWindow) return;
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    const columns = Array.isArray(payload.columns) ? payload.columns : Object.keys(rows[0] || {}).map((field) => ({ field, headerName: titleCase(field) }));
    setResultTitle(payload.title || "Chat Result");
    setResultKind(payload.kind || "chat");
    setResultColumnDefs(columns.map((col) => ({ field: col.field, headerName: col.headerName || titleCase(col.field), flex: 1, minWidth: 140, type: col.type })));
    setResultRowData(rows.map((row, idx) => ({ id: row.id ?? idx + 1, ...row })));
    setStatus(payload.status || "Chat result moved to Result Grid.");
  }, []);

  const handleMeasureDrop = useCallback((e) => {
    e.preventDefault();
    const payload = extractDroppedFieldPayload(e);
    if (!payload.field) return;
    const exists = activeAggColumns.some((c) => c.field === payload.field);
    if (!exists && !payload.datasetId) {
      setStatus(`"${payload.field}" is not available.`);
      return;
    }
    setAggWidget((prev) => ({ ...prev, measureField: payload.field, groupByFields: prev.groupByFields.filter((group) => group !== payload.field), sourceDatasetId: payload.datasetId || prev.sourceDatasetId, sourceDatasetName: payload.datasetName || prev.sourceDatasetName }));
  }, [activeAggColumns, extractDroppedFieldPayload]);

  const handleGroupDrop = useCallback((e) => {
    e.preventDefault();
    const payload = extractDroppedFieldPayload(e);
    if (!payload.field) return;
    const exists = activeAggColumns.some((c) => c.field === payload.field);
    if (!exists && !payload.datasetId) {
      setStatus(`"${payload.field}" is not available.`);
      return;
    }
    setAggWidget((prev) => {
      if (prev.groupByFields.includes(payload.field) || prev.measureField === payload.field) return prev;
      return { ...prev, groupByFields: [...prev.groupByFields, payload.field], sourceDatasetId: payload.datasetId || prev.sourceDatasetId, sourceDatasetName: payload.datasetName || prev.sourceDatasetName };
    });
  }, [activeAggColumns, extractDroppedFieldPayload]);

  const clearAggregationCard = useCallback(() => {
    setAggWidget((prev) => ({ ...prev, visible: false, measureField: "", groupByFields: [], sourceDatasetId: "", sourceDatasetName: "" }));
  }, []);

  const clearChartCard = useCallback(() => {
    setChartWidget((prev) => ({ ...prev, visible: false, chartResult: null, categoryField: "", measureField: "", sourceDatasetId: "", sourceDatasetName: "", filterFields: [], selectedFilterValues: {} }));
  }, []);

  const renderEmbeddedOperations = useCallback((hostKey) => {
    const showAgg = aggWidget.visible && aggWidget.host === hostKey;
    const showChart = chartWidget.visible && chartWidget.host === hostKey;
    if (!showAgg && !showChart) return null;
    return (
      <EmbeddedOperationSection>
        {showAgg && (
          <div style={embeddedOperationItemStyle}>
            <AggregationOperationCard
              widget={aggWidget}
              columnDefs={activeAggColumns}
              containerStyle={{ width: "100%", minWidth: 0 }}
              onHeaderMouseDown={() => {}}
              onChangeFunc={(value) => setAggWidget((prev) => ({ ...prev, func: value }))}
              onMeasureDrop={handleMeasureDrop}
              onGroupDrop={handleGroupDrop}
              onRemoveGroup={(field) => setAggWidget((prev) => ({ ...prev, groupByFields: prev.groupByFields.filter((item) => item !== field) }))}
              onClear={() => setAggWidget((prev) => ({ ...prev, measureField: "", groupByFields: [], sourceDatasetId: "", sourceDatasetName: "" }))}
              onRun={runAggregation}
              onMinimize={() => setAggWidget((prev) => ({ ...prev, minimized: !prev.minimized }))}
              onRemove={clearAggregationCard}
            />
          </div>
        )}
        {showChart && (
          <div style={embeddedOperationItemStyle}>
            <ChartOperationCard
              widget={chartWidget}
              categoricalColumns={chartCategoricalColumns}
              numericColumns={chartNumericColumns}
              availableFilterValues={chartAvailableFilterValues}
              chartResult={chartWidget.chartResult}
              containerStyle={{ width: "100%", minWidth: 0 }}
              onHeaderMouseDown={() => {}}
              onChangeChartType={(value) => setChartWidget((prev) => ({ ...prev, chartType: value }))}
              onChangeCategoryField={(value) => setChartWidget((prev) => ({ ...prev, categoryField: value }))}
              onChangeMeasureField={(value) => setChartWidget((prev) => ({ ...prev, measureField: value }))}
              onChangeAggFunc={(value) => setChartWidget((prev) => ({ ...prev, aggFunc: value }))}
              onChangeTopN={(value) => setChartWidget((prev) => ({ ...prev, topN: value }))}
              onChangeColor={(value) => setChartWidget((prev) => ({ ...prev, color: value }))}
              onAddFilterField={(field) => setChartWidget((prev) => ({ ...prev, filterFields: prev.filterFields.includes(field) ? prev.filterFields : [...prev.filterFields, field] }))}
              onRemoveFilterField={(field) => setChartWidget((prev) => {
                const nextValues = { ...prev.selectedFilterValues };
                delete nextValues[field];
                return { ...prev, filterFields: prev.filterFields.filter((item) => item !== field), selectedFilterValues: nextValues };
              })}
              onToggleFilterValue={(field, value) => setChartWidget((prev) => {
                const current = Array.isArray(prev.selectedFilterValues[field]) ? prev.selectedFilterValues[field] : [];
                const next = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
                return { ...prev, selectedFilterValues: { ...prev.selectedFilterValues, [field]: next } };
              })}
              onClearFilters={() => setChartWidget((prev) => ({ ...prev, selectedFilterValues: {} }))}
              onRun={runChart}
              onMinimize={() => setChartWidget((prev) => ({ ...prev, minimized: !prev.minimized }))}
              onRemove={clearChartCard}
            />
          </div>
        )}
      </EmbeddedOperationSection>
    );
  }, [aggWidget, chartWidget, activeAggColumns, chartCategoricalColumns, chartNumericColumns, chartAvailableFilterValues, handleMeasureDrop, handleGroupDrop, runAggregation, runChart, clearAggregationCard, clearChartCard]);

  const hasEmbeddedOperation = useCallback(
    (hostKey) => (aggWidget.visible && aggWidget.host === hostKey) || (chartWidget.visible && chartWidget.host === hostKey),
    [aggWidget.visible, aggWidget.host, chartWidget.visible, chartWidget.host]
  );

  const renderHostWithSidebar = useCallback(
    (hostKey, body) => {
      if (!hasEmbeddedOperation(hostKey)) return body;
      return (
        <div style={hostSplitLayoutStyle}>
          <div style={hostSidebarStyle}>{renderEmbeddedOperations(hostKey)}</div>
          <div style={hostContentStyle}>{body}</div>
        </div>
      );
    },
    [hasEmbeddedOperation, renderEmbeddedOperations]
  );

  const openCellMenu = useCallback((cellId, event) => {
    event.preventDefault();
    event.stopPropagation();
    setCellMenu({ visible: true, x: event.clientX, y: event.clientY, cellId });
  }, []);

  const removeCell = useCallback((cellId) => {
    setCells((prev) => prev.filter((cell) => cell.id !== cellId));
    setCellMenu((prev) => ({ ...prev, visible: false }));
  }, []);

  const convertCellToChart = useCallback((type) => {
    const cell = cells.find((item) => item.id === cellMenu.cellId);
    if (!cell || cell.kind !== "grid") {
      setCellMenu((prev) => ({ ...prev, visible: false }));
      return;
    }
    const builtChart = buildChartFromGrid(cell.rows || [], cell.columns || [], type, cell.title || "Data Grid");
    if (!builtChart) {
      setCellMenu((prev) => ({ ...prev, visible: false }));
      return;
    }
    setCells((prev) => prev.map((item) => item.id === cell.id ? { ...item, kind: "visual", chartResult: builtChart, title: builtChart.title || item.title } : item));
    setCellHeights((prev) => ({ ...prev, [cell.id]: Math.max(prev[cell.id] || 280, 420) }));
    setCellMenu((prev) => ({ ...prev, visible: false }));
    setStatus(`${toChartTitle(type)} created inside the selected cell.`);
  }, [cells, cellMenu.cellId, buildChartFromGrid]);

  const convertVisualToGrid = useCallback(() => {
    const cell = cells.find((item) => item.id === cellMenu.cellId);
    if (!cell || cell.kind !== "visual") {
      setCellMenu((prev) => ({ ...prev, visible: false }));
      return;
    }
    const rows = visualCellToGridRows(cell);
    const columns = visualCellToGridColumns(cell);
    if (!rows.length || !columns.length) {
      setStatus("No visual data available to convert into a data grid.");
      setCellMenu((prev) => ({ ...prev, visible: false }));
      return;
    }
    setCells((prev) => prev.map((item) => item.id === cell.id ? { ...item, kind: "grid", rows, columns, title: cell.title || "Data Grid", chartResult: null } : item));
    setCellHeights((prev) => ({ ...prev, [cell.id]: Math.max(prev[cell.id] || 280, 280) }));
    setCellMenu((prev) => ({ ...prev, visible: false }));
    setStatus("Visual output converted into a data grid inside the same cell.");
  }, [cells, cellMenu.cellId]);
  const copyDataGridCell = useCallback(() => {
    const cell = cells.find((item) => item.id === cellMenu.cellId);
    if (!cell || cell.kind !== "grid") {
      setCellMenu((prev) => ({ ...prev, visible: false }));
      return;
    }
    createOutputCellAtHost(`cell:${cell.id}`, "grid", {
      title: `${cell.title || "Data Grid"} - Copy`,
      rows: (cell.rows || []).map((row, idx) => ({ id: idx + 1, ...row })),
      columns: (cell.columns || []).map((col) => ({ ...col })),
      height: Math.max(cellHeights[cell.id] || 280, 280),
    });
    setCellMenu((prev) => ({ ...prev, visible: false }));
    setStatus("A copy of the selected data grid was created in a new cell.");
  }, [cells, cellMenu.cellId, cellHeights, createOutputCellAtHost]);

  const restyleVisualCell = useCallback((type) => {
    const cell = cells.find((item) => item.id === cellMenu.cellId);
    if (!cell || cell.kind !== "visual" || !cell.chartResult) {
      setCellMenu((prev) => ({ ...prev, visible: false }));
      return;
    }
    const nextTitle = `${cell.title || "Visual Output"}`.replace(/(?: - )?(Bar Chart|Pie Chart|Line Chart|Horizontal Bar Chart)$/i, "");
    setCells((prev) => prev.map((item) => item.id === cell.id ? { ...item, chartResult: { ...item.chartResult, chartType: type, title: `${nextTitle} - ${toChartTitle(type)}` }, title: `${nextTitle} - ${toChartTitle(type)}` } : item));
    setCellMenu((prev) => ({ ...prev, visible: false }));
    setStatus(`${toChartTitle(type)} applied inside the selected visual cell.`);
  }, [cells, cellMenu.cellId]);

const pageShellGridStyle = useMemo(
    () => ({
      ...pageShellStyle,
      gridTemplateColumns: rightCollapsed || rightDetached
        ? `${leftCollapsed ? 72 : LEFT_PANEL_WIDTH}px minmax(0, 1fr)`
        : `${leftCollapsed ? 72 : LEFT_PANEL_WIDTH}px minmax(0, 1fr) ${Math.round(rightWidth)}px`,
    }),
    [rightCollapsed, rightDetached, leftCollapsed, rightWidth]
  );

  return (
    <div style={appShellStyle}>
      <div style={pageShellGridStyle}>
        <div style={leftPanelCardStyle}>
          <div style={panelHeaderStyle}>
            {!leftCollapsed ? (
              <div>
                <div style={{ fontWeight: 700 }}>Data</div>
                <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>Datasets + draggable fields</div>
              </div>
            ) : (
              <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontWeight: 700 }}>Data</div>
            )}
            <button onClick={() => setLeftCollapsed((prev) => !prev)} style={iconBtnStyle}>{leftCollapsed ? "⟵" : "⟶"}</button>
          </div>

          {!leftCollapsed && (
            <div style={{ padding: 14, display: "grid", gap: 14 }}>
              <div style={subPanelStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontWeight: 700 }}>Datasets</div>
                  <div style={{ fontSize: 12, color: "#667085" }}>Drag dataset to main grid</div>
                </div>
                <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                  {datasets.length ? datasets.map((dataset) => {
                    const open = !!expandedDatasets[dataset.id];
                    return (
                      <div key={dataset.id} style={datasetCardStyle}>
                        <div draggable onDragStart={(e) => onDatasetDragStart(dataset, e)} style={{ cursor: "grab" }}>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{dataset.name}</div>
                          <div style={{ fontSize: 12, color: "#667085", marginTop: 4 }}>{dataset.source}</div>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
                          <div style={{ fontSize: 12, color: "#667085" }}>{dataset.columns.length} fields</div>
                          <button onClick={() => setExpandedDatasets((prev) => ({ ...prev, [dataset.id]: !prev[dataset.id] }))} style={miniIconBtnStyle}>{open ? "−" : "+"}</button>
                        </div>
                        {open && (
                          <div style={datasetFieldWrapStyle}>
                            {dataset.columns.map((fieldInfo) => (
                              <div key={fieldInfo.field} draggable onDragStart={(e) => onDatasetFieldDragStart(dataset, fieldInfo, e)} style={datasetFieldChipStyle} title="Drag field into an embedded operation card">
                                {fieldInfo.headerName || fieldInfo.field}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  }) : <div style={emptyStateStyle}>No datasets available.</div>}
                </div>
              </div>

              <div style={subPanelStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div style={{ fontWeight: 700 }}>Insights</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ fontSize: 12, color: "#667085" }}>Drag onto grid</div>
                    <button onClick={() => setInsightsCollapsed((prev) => !prev)} style={miniIconBtnStyle} title={insightsCollapsed ? "Expand Insights" : "Minimize Insights"}>{insightsCollapsed ? "+" : "−"}</button>
                  </div>
                </div>
                {!insightsCollapsed && (
                  <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                    {INSIGHT_TILES.map((tile) => (
                      <button key={tile.type} draggable onDragStart={(e) => onInsightDragStart(tile, e)} style={insightCardStyle} title={`Drag ${tile.label} onto a grid-like pane`}>
                        <div style={{ fontSize: 20 }}>{tile.icon}</div>
                        <div style={{ fontSize: 12, fontWeight: 700, marginTop: 6 }}>{tile.label}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div style={subPanelStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontWeight: 700 }}>Models</div>
                  <div style={{ fontSize: 12, color: "#667085" }}>Drag onto grid</div>
                </div>
                <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                  {mlModels.length ? mlModels.map((model) => (
                    <div
                      key={model.id}
                      draggable
                      onDragStart={(e) => onModelDragStart(model, e)}
                      style={modelCardStyle}
                      title="Drag this model onto Main Grid, Result Grid, or any grid cell to score that data"
                    >
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{model.name}</div>
                      <div style={{ fontSize: 12, color: "#667085", marginTop: 4 }}>{model.datasetName}</div>
                      <div style={{ fontSize: 12, color: "#475467", marginTop: 8 }}>
                        {(model.task === "prediction" ? "Prediction" : "Classification")} • Target: {model.targetField}
                      </div>
                      <div style={{ fontSize: 12, color: "#1677ff", marginTop: 5 }}>{model.qualityLabel || "Ready"}</div>
                    </div>
                  )) : <div style={emptyStateStyle}>No trained models yet.</div>}
                </div>
              </div>

              <div style={subPanelStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ fontWeight: 700 }}>Operations</div>
                  <div style={{ fontSize: 12, color: "#667085" }}>Embedded in cell</div>
                </div>
                <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                  {OPERATION_TILES.map((tile) => (
                    <button key={tile.type} draggable onDragStart={(e) => onTileDragStart(tile, e)} style={tileStyle} title={tile.label}>
                      <div style={{ fontSize: 20 }}>{tile.icon}</div>
                      <div style={{ fontSize: 11, fontWeight: 600, marginTop: 6 }}>{tile.label}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <div>
              <h2 style={{ margin: 0 }}>Step 2 - Aggregation & Chart Notebook</h2>
              <div style={{ color: "#667085", fontSize: 14, marginTop: 6 }}>
                Drag an operation card to any working pane. Results from operations on an existing pane are written automatically into the next output cell. If aggregation is run on a newly created blank grid cell, the result is written into that same cell. Use the three-dot menu on notebook cells to convert a data grid into a chart or convert a visual back into a data grid in the same cell. 
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={() => navigate("/datasource", { state: { importedDatasets: datasets, workspaceTables: Array.isArray(navState.workspaceTables) ? navState.workspaceTables : [], joins: Array.isArray(navState.joins) ? navState.joins : [], selectedSource: navState.selectedSource || navState.sourceType || navState.source || "", mlModels } })} style={secondaryBtnStyle}>← Back to Data Source</button>
            </div>
          </div>

          <div style={statusBannerStyle}>{status}</div>

          <div style={notebookBlockWrapStyle}>
            <SectionCard title="Main Data Grid" collapsed={mainCollapsed} onToggle={() => setMainCollapsed((prev) => !prev)} rightExtra={<span style={{ fontSize: 12, color: "#666" }}>Drop dataset / aggregation / chart here</span>}>
              {renderHostWithSidebar("main", (
                <>
                  {loadedDataset && detectedDateField && (
                    <div style={{ display: "flex", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
                      <div style={{ minWidth: 170 }}>
                        <label style={fieldLabelStyle}>From Date</label>
                        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} style={inputStyle} />
                      </div>
                      <div style={{ minWidth: 170 }}>
                        <label style={fieldLabelStyle}>To Date</label>
                        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} style={inputStyle} />
                      </div>
                      <div style={{ display: "flex", alignItems: "end", gap: 8 }}>
                        <button onClick={() => { setFromDate(""); setToDate(""); }} style={secondaryBtnStyle}>Reset Dates</button>
                        <button onClick={() => openExternalFactorModal("main", detectedDateField)} style={secondaryBtnStyle}>+ External Factor</button>
                      </div>
                    </div>
                  )}
                  {loadedDataset && !detectedDateField && (
                    <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 10 }}>
                      <button onClick={() => openExternalFactorModal("main", "")} style={secondaryBtnStyle}>+ External Factor</button>
                    </div>
                  )}
                  <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleHostDrop("main", "main", e)}>
                    {!loadedDataset ? (
                      <div style={dropDatasetEmptyStateStyle}>Drag a dataset card here to load Main Data Grid.</div>
                    ) : (
                      <>
                        <div className="ag-theme-quartz" style={{ height: mainHeight, width: "100%" }}>
                          <AgGridReact rowData={displayedRows} columnDefs={columnDefs} defaultColDef={defaultColDef} context={{ onFieldContextMenu: (payload) => openFieldMenu({ ...payload, hostKey: "main" }) }} singleClickEdit pagination paginationPageSize={20} getRowId={(params) => String(params.data.id)} />
                        </div>
                        <div onMouseDown={(e) => { resizeRef.current = { active: true, kind: "main", id: null, y: e.clientY, h: mainHeight }; }} style={gridResizeHandleStyle} />
                      </>
                    )}
                  </div>
                </>
              ))}
            </SectionCard>
            <NotebookAddButton onChoose={(kind) => insertCellAfter("main", kind)} />
          </div>

          {!!resultRowData.length && !!resultColumnDefs.length && (
            <div style={notebookBlockWrapStyle}>
              <SectionCard title={resultTitle || "Result Grid"} collapsed={resultCollapsed} onToggle={() => setResultCollapsed((prev) => !prev)} rightExtra={<button onClick={() => { setResultTitle(""); setResultKind(""); setResultRowData([]); setResultColumnDefs([]); }} style={secondaryBtnStyle}>Clear</button>}>
                {renderHostWithSidebar("result", (
                  <>
                    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleHostDrop("result", "result", e)}>
                      <div className="ag-theme-quartz" style={{ height: resultHeight, width: "100%" }}>
                        <AgGridReact rowData={filteredResultRows} columnDefs={resultColumnDefs} context={{ onFieldContextMenu: (payload) => openFieldMenu({ ...payload, hostKey: "result" }) }} defaultColDef={{ sortable: true, filter: true, floatingFilter: true, resizable: true, flex: 1, minWidth: 120, headerComponent: HeaderWithContextMenu }} pagination paginationPageSize={10} getRowId={(params) => String(params.data.id)} />
                      </div>
                      <div onMouseDown={(e) => { resizeRef.current = { active: true, kind: "result", id: null, y: e.clientY, h: resultHeight }; }} style={gridResizeHandleStyle} />
                    </div>
                  </>
                ))}
              </SectionCard>
              <NotebookAddButton onChoose={(kind) => insertCellAfter("result", kind)} />
            </div>
          )}

          {cells.map((cell) => (
            <div key={cell.id} style={notebookBlockWrapStyle}>
              {cell.kind === "grid" ? (
                <SectionCard
                  title={cell.title || "Data Grid"}
                  collapsed={false}
                  onToggle={() => {}}
                  rightExtra={<button onClick={(e) => openCellMenu(cell.id, e)} style={iconBtnStyle} title="More options">⋯</button>}
                >
                  {renderHostWithSidebar(`cell:${cell.id}`, (
                    <>
                      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleHostDrop("grid", cell.id, e)}>
                        {(cell.rows || []).length && (cell.columns || []).length ? (
                          <>
                            <div className="ag-theme-quartz" style={{ height: cellHeights[cell.id] || 280, width: "100%" }}>
                              <AgGridReact rowData={applyGridFiltersToRows(cell.rows || [], gridFilters[`cell:${cell.id}`] || {})} columnDefs={cell.columns} context={{ onFieldContextMenu: (payload) => openFieldMenu({ ...payload, hostKey: `cell:${cell.id}` }) }} defaultColDef={{ sortable: true, filter: true, floatingFilter: true, resizable: true, flex: 1, minWidth: 120, headerComponent: HeaderWithContextMenu }} pagination paginationPageSize={10} getRowId={(params) => String(params.data.id)} />
                            </div>
                            <div onMouseDown={(e) => { resizeRef.current = { active: true, kind: "cell", id: cell.id, y: e.clientY, h: cellHeights[cell.id] || 280 }; }} style={gridResizeHandleStyle} />
                          </>
                        ) : (
                          <div style={emptyStateStyle}>Blank grid-like working pane. Drop Aggregation or Chart here and the operation card will appear side by side with this pane, like a left operation panel.</div>
                        )}
                      </div>
                    </>
                  ))}
                </SectionCard>
              ) : (
                <SectionCard
                  title={cell.title || "Visual Output"}
                  collapsed={false}
                  onToggle={() => {}}
                  rightExtra={<button onClick={(e) => openCellMenu(cell.id, e)} style={iconBtnStyle} title="More options">⋯</button>}
                >
                  {renderHostWithSidebar(`cell:${cell.id}`, (
                    <>
                      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleHostDrop("visual", cell.id, e)}>
                        {cell.chartResult ? (
                          <>
                            <ChartCanvas chartResult={cell.chartResult} height={cellHeights[cell.id] || 440} />
                            <div onMouseDown={(e) => { resizeRef.current = { active: true, kind: "cell", id: cell.id, y: e.clientY, h: cellHeights[cell.id] || 440 }; }} style={gridResizeHandleStyle} />
                          </>
                        ) : (
                          <>
                            <div style={{ ...emptyStateStyle, minHeight: cellHeights[cell.id] || 240 }}>
                              <div style={{ fontWeight: 700, marginBottom: 8 }}>Drop Chart here</div>
                              <div style={{ fontSize: 13, color: "#667085" }}>This is a notebook-style visual working pane. The chart card will appear side by side with this visual output, like a left operation panel, and can be closed after the visual is built.</div>
                            </div>
                            <div onMouseDown={(e) => { resizeRef.current = { active: true, kind: "cell", id: cell.id, y: e.clientY, h: cellHeights[cell.id] || 240 }; }} style={gridResizeHandleStyle} />
                          </>
                        )}
                      </div>
                    </>
                  ))}
                </SectionCard>
              )}
              <NotebookAddButton onChoose={(kind) => insertCellAfter(cell.id, kind)} />
            </div>
          ))}
        </div>

        {!rightCollapsed && !rightDetached && (
          <div style={rightPanelCardStyle}>
            <div onMouseDown={() => { chatResizeRef.current = true; }} style={rightPanelResizeHandleStyle} title="Resize chat panel" />
            <div style={panelHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700 }}>Data Chat</div>
                <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>Ask in NLP and move results to Result Grid</div>
              </div>
              <div style={rightPanelActionRowStyle}>
                <button onClick={() => setRightDetached(true)} style={iconBtnStyle}>↗</button>
                <button onClick={() => setRightCollapsed(true)} style={iconBtnStyle}>⟩</button>
              </div>
            </div>
            <div style={{ padding: 14, flex: 1, minHeight: 0 }}>
              <NlpDataChatPanel loadedDataset={loadedDataset} displayedRows={displayedRows} visibleColumns={visibleColumns} resultRowData={resultRowData} resultColumnDefs={resultColumnDefs} resultTitle={resultTitle} resultKind={resultKind} onStatus={setStatus} onApplyResult={applyChatResult} />
            </div>
          </div>
        )}

        {!rightCollapsed && rightDetached && (
          <div style={{ ...rightPanelFloatingStyle, width: rightWidth }}>
            <div onMouseDown={() => { chatResizeRef.current = true; }} style={rightPanelResizeHandleStyle} title="Resize chat panel" />
            <div style={panelHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700 }}>Data Chat</div>
                <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>Popped out from main layout</div>
              </div>
              <div style={rightPanelActionRowStyle}>
                <button onClick={() => setRightDetached(false)} style={iconBtnStyle}>↙</button>
                <button onClick={() => setRightCollapsed(true)} style={iconBtnStyle}>⟩</button>
              </div>
            </div>
            <div style={{ padding: 14, flex: 1, minHeight: 0 }}>
              <NlpDataChatPanel loadedDataset={loadedDataset} displayedRows={displayedRows} visibleColumns={visibleColumns} resultRowData={resultRowData} resultColumnDefs={resultColumnDefs} resultTitle={resultTitle} resultKind={resultKind} onStatus={setStatus} onApplyResult={applyChatResult} />
            </div>
          </div>
        )}

        {rightCollapsed && (
          <button onClick={() => setRightCollapsed(false)} style={rightPanelReopenHandleStyle}>
            <span style={{ fontSize: 16 }}>💬</span>
            <span>{rightDetached ? "Chat (Floating)" : "Open Chat"}</span>
          </button>
        )}
      </div>

      {filterModal.open && (<div style={modalBackdropStyle}><div style={modalCardStyle}><div style={modalHeaderStyle}><div><div style={{ fontWeight: 700, fontSize: 18 }}>Filter Field</div><div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>Apply a field-level filter on {filterModal.headerName || filterModal.field}.</div></div><button onClick={() => setFilterModal((prev) => ({ ...prev, open: false }))} style={iconBtnStyle}>✕</button></div><div style={{ display: "grid", gap: 12 }}><div><label style={fieldLabelStyle}>Filter type</label><select value={filterModal.mode} onChange={(e) => setFilterModal((prev) => ({ ...prev, mode: e.target.value }))} style={inputStyle}><option value="contains">Contains</option><option value="equals">Equals</option><option value="startsWith">Starts with</option><option value="endsWith">Ends with</option><option value="gt">Greater than</option><option value="lt">Less than</option></select></div><div><label style={fieldLabelStyle}>Value</label><input value={filterModal.value} onChange={(e) => setFilterModal((prev) => ({ ...prev, value: e.target.value }))} style={inputStyle} /></div></div><div style={modalFooterStyle}><button onClick={() => clearFieldFilter(filterModal.hostKey, filterModal.field)} style={secondaryBtnStyle}>Clear Filter</button><button onClick={() => setFilterModal((prev) => ({ ...prev, open: false }))} style={secondaryBtnStyle}>Cancel</button><button onClick={applyFieldFilter} style={primaryBtnStyle}>Apply Filter</button></div></div></div>)}
      {replaceModal.open && (<div style={modalBackdropStyle}><div style={modalCardStyle}><div style={modalHeaderStyle}><div><div style={{ fontWeight: 700, fontSize: 18 }}>Replace All Values</div><div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>Mass replace text inside {replaceModal.headerName || replaceModal.field}.</div></div><button onClick={() => setReplaceModal((prev) => ({ ...prev, open: false }))} style={iconBtnStyle}>✕</button></div><div style={{ display: "grid", gap: 12 }}><div><label style={fieldLabelStyle}>Search value</label><input value={replaceModal.searchValue} onChange={(e) => setReplaceModal((prev) => ({ ...prev, searchValue: e.target.value }))} style={inputStyle} /></div><div><label style={fieldLabelStyle}>Replace with</label><input value={replaceModal.replaceValue} onChange={(e) => setReplaceModal((prev) => ({ ...prev, replaceValue: e.target.value }))} style={inputStyle} /></div><label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}><input type="checkbox" checked={replaceModal.matchCase} onChange={(e) => setReplaceModal((prev) => ({ ...prev, matchCase: e.target.checked }))} />Match case</label></div><div style={modalFooterStyle}><button onClick={() => setReplaceModal((prev) => ({ ...prev, open: false }))} style={secondaryBtnStyle}>Cancel</button><button onClick={applyReplaceAll} style={primaryBtnStyle}>Replace All</button></div></div></div>)}
      {forecastModal.open && (<div style={modalBackdropStyle}><div style={{ ...modalCardStyle, width: "min(760px, 94vw)" }}><div style={modalHeaderStyle}><div><div style={{ fontWeight: 700, fontSize: 18 }}>Future Prediction Setup</div><div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>Select date range and input feature values. The empty cell will load input features plus the prediction column.</div></div><button onClick={() => setForecastModal((prev) => ({ ...prev, open: false }))} style={iconBtnStyle}>✕</button></div><div style={{ display: "grid", gap: 12 }}><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 120px", gap: 12 }}><div><label style={fieldLabelStyle}>From date</label><input type="date" value={forecastModal.fromDate} onChange={(e) => setForecastModal((prev) => ({ ...prev, fromDate: e.target.value }))} style={inputStyle} /></div><div><label style={fieldLabelStyle}>To date</label><input type="date" value={forecastModal.toDate} onChange={(e) => setForecastModal((prev) => ({ ...prev, toDate: e.target.value }))} style={inputStyle} /></div><div><label style={fieldLabelStyle}>Step days</label><input type="number" min="1" value={forecastModal.stepDays} onChange={(e) => setForecastModal((prev) => ({ ...prev, stepDays: Number(e.target.value) || 1 }))} style={inputStyle} /></div></div><div><label style={fieldLabelStyle}>Date feature</label><select value={forecastModal.dateField} onChange={(e) => setForecastModal((prev) => ({ ...prev, dateField: e.target.value }))} style={inputStyle}>{Array.from(new Set([forecastModal.dateField, ...(forecastModal.model?.featureFields || [])])).filter(Boolean).map((field) => <option key={field} value={field}>{titleCase(field)}</option>)}</select></div><div style={{ border: "1px solid #eaecf0", borderRadius: 12, padding: 10, background: "#fcfcfd" }}><div style={{ fontWeight: 700, marginBottom: 8 }}>Trained feature values</div><div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10, maxHeight: 260, overflow: "auto" }}>{(forecastModal.model?.featureFields || []).filter((field) => field !== forecastModal.dateField).map((field) => { const options = getFeatureOverrideOptions(forecastModal.model, field); return (<div key={field}><label style={fieldLabelStyle}>{titleCase(field)}</label><select value={forecastModal.featureOverrides?.[field] ?? ""} onChange={(e) => setForecastModal((prev) => ({ ...prev, featureOverrides: { ...prev.featureOverrides, [field]: e.target.value } }))} style={inputStyle}>{options.map((opt) => <option key={`${field}_${opt}`} value={opt}>{String(opt)}</option>)}</select><div style={{ fontSize: 11, color: "#667085", marginTop: 4 }}>{getModelFeatureTypeLabel(forecastModal.model, field)}</div></div>); })}</div></div></div><div style={modalFooterStyle}><button onClick={() => setForecastModal((prev) => ({ ...prev, open: false }))} style={secondaryBtnStyle}>Cancel</button><button onClick={runFutureForecastToCell} style={primaryBtnStyle}>Create Future Predictions</button></div></div></div>)}
      {fieldMenu.visible && (
        <div ref={fieldMenuRef} style={menuStyle(fieldMenu.x, fieldMenu.y, 280)}>
          <div style={menuTitleStyle}>{fieldMenu.headerName || fieldMenu.field}</div>
          <button onClick={() => sortHostByField(fieldMenu.hostKey, fieldMenu.field, "asc")} style={menuButtonStyle}>Sort Ascending</button>
          <button onClick={() => sortHostByField(fieldMenu.hostKey, fieldMenu.field, "desc")} style={menuButtonStyle}>Sort Descending</button>
          <button onClick={() => openFilterModal(fieldMenu.hostKey, fieldMenu.field, fieldMenu.headerName)} style={menuButtonStyle}>Filter Field...</button>
          <button onClick={() => openTransformModal(fieldMenu.hostKey, fieldMenu.field, fieldMenu.headerName)} style={menuButtonStyle}>Transform Field...</button>
          <button onClick={() => openReplaceModal(fieldMenu.hostKey, fieldMenu.field, fieldMenu.headerName)} style={menuButtonStyle}>Replace All Values...</button>
          <button onClick={() => openFormulaModal(fieldMenu.hostKey, fieldMenu.field)} style={menuButtonStyle}>Create New Field by Custom Formula...</button>
          <button onClick={() => openExternalFactorModal(fieldMenu.hostKey, fieldMenu.field)} style={menuButtonStyle}>Add External Factor...</button>
          <button onClick={() => removeFieldFromHost(fieldMenu.hostKey, fieldMenu.field)} style={{ ...menuButtonStyle, color: "#d92d20" }}>Remove Field</button>
        </div>
      )}
      {transformModal.open && (
        <div style={modalBackdropStyle}>
          <div style={modalCardStyle}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>Transform Field</div>
                <div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>Apply cleanup functions on {transformModal.headerName || transformModal.field}.</div>
              </div>
              <button onClick={() => setTransformModal((prev) => ({ ...prev, open: false }))} style={iconBtnStyle}>✕</button>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={fieldLabelStyle}>Function</label>
                <select value={transformModal.operation} onChange={(e) => setTransformModal((prev) => ({ ...prev, operation: e.target.value }))} style={inputStyle}>
                  <option value="lower">lower()</option>
                  <option value="upper">upper()</option>
                  <option value="trim">trim()</option>
                  <option value="title">title case</option>
                  <option value="split">split(delimiter, index)</option>
                  <option value="substring">substring(start, length)</option>
                  <option value="regexReplace">regex replace</option>
                  <option value="regexExtract">regex extract</option>
                </select>
              </div>
              {transformModal.operation === "split" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div><label style={fieldLabelStyle}>Delimiter</label><input value={transformModal.delimiter} onChange={(e) => setTransformModal((prev) => ({ ...prev, delimiter: e.target.value }))} style={inputStyle} /></div>
                  <div><label style={fieldLabelStyle}>Part index</label><input type="number" value={transformModal.splitIndex} onChange={(e) => setTransformModal((prev) => ({ ...prev, splitIndex: Number(e.target.value) || 0 }))} style={inputStyle} /></div>
                </div>
              )}
              {transformModal.operation === "substring" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div><label style={fieldLabelStyle}>Start</label><input type="number" value={transformModal.start} onChange={(e) => setTransformModal((prev) => ({ ...prev, start: Number(e.target.value) || 0 }))} style={inputStyle} /></div>
                  <div><label style={fieldLabelStyle}>Length</label><input type="number" value={transformModal.length} onChange={(e) => setTransformModal((prev) => ({ ...prev, length: Number(e.target.value) || 0 }))} style={inputStyle} /></div>
                </div>
              )}
              {transformModal.operation === "regexReplace" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div><label style={fieldLabelStyle}>Regex pattern</label><input value={transformModal.regexPattern} onChange={(e) => setTransformModal((prev) => ({ ...prev, regexPattern: e.target.value }))} placeholder="\s+" style={inputStyle} /></div>
                  <div><label style={fieldLabelStyle}>Replacement</label><input value={transformModal.regexReplacement} onChange={(e) => setTransformModal((prev) => ({ ...prev, regexReplacement: e.target.value }))} placeholder="_" style={inputStyle} /></div>
                </div>
              )}
              {transformModal.operation === "regexExtract" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div><label style={fieldLabelStyle}>Regex pattern</label><input value={transformModal.regexPattern} onChange={(e) => setTransformModal((prev) => ({ ...prev, regexPattern: e.target.value }))} placeholder="(\d+)" style={inputStyle} /></div>
                  <div><label style={fieldLabelStyle}>Group index</label><input type="number" value={transformModal.regexGroup} onChange={(e) => setTransformModal((prev) => ({ ...prev, regexGroup: Number(e.target.value) || 0 }))} style={inputStyle} /></div>
                </div>
              )}
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={transformModal.saveAsNew} onChange={(e) => setTransformModal((prev) => ({ ...prev, saveAsNew: e.target.checked }))} />
                Save as new field
              </label>
              {transformModal.saveAsNew && (
                <div><label style={fieldLabelStyle}>New field name</label><input value={transformModal.newField} onChange={(e) => setTransformModal((prev) => ({ ...prev, newField: e.target.value }))} style={inputStyle} /></div>
              )}
            </div>
            <div style={modalFooterStyle}>
              <button onClick={() => setTransformModal((prev) => ({ ...prev, open: false }))} style={secondaryBtnStyle}>Cancel</button>
              <button onClick={applyFieldTransform} style={primaryBtnStyle}>Apply Transform</button>
            </div>
          </div>
        </div>
      )}
      {formulaModal.open && (
        <div style={modalBackdropStyle}>
          <div style={{ ...modalCardStyle, width: "min(780px, 94vw)" }}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>Create New Field by Custom Formula</div>
                <div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>Use field names, operators, and functions to derive a new column.</div>
              </div>
              <button onClick={() => setFormulaModal((prev) => ({ ...prev, open: false }))} style={iconBtnStyle}>✕</button>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={fieldLabelStyle}>New field name</label>
                <input value={formulaModal.newField} onChange={(e) => setFormulaModal((prev) => ({ ...prev, newField: e.target.value }))} style={inputStyle} />
              </div>
              <div>
                <label style={fieldLabelStyle}>Custom formula</label>
                <textarea value={formulaModal.expression} onChange={(e) => setFormulaModal((prev) => ({ ...prev, expression: e.target.value }))} style={{ ...inputStyle, minHeight: 120, fontFamily: "Consolas, monospace" }} />
              </div>
              <div style={{ border: "1px solid #eaecf0", borderRadius: 12, padding: 10, background: "#fcfcfd", fontSize: 12, color: "#475467", lineHeight: 1.55 }}>
                <strong>Examples</strong><br />
                CONCAT(customer_name, " - ", region)<br />
                sales_amount * quantity<br />
                IF(region == "North", sales_amount * 1.1, sales_amount)<br />
                REGEX_EXTRACT(order_id, "(\d+)", 1)<br />
                ROUND((revenue - cost) / revenue * 100, 2)
              </div>
              <div style={{ fontSize: 12, color: "#667085", lineHeight: 1.5 }}>
                Supported: arithmetic operators, comparisons, CONCAT, SUBSTRING, LOWER, UPPER, TRIM, REPLACE, REGEX_EXTRACT, REGEX_REPLACE, IF, COALESCE, ROUND, ABS, NUMBER, STRING, CONTAINS, STARTS_WITH, ENDS_WITH, DATE_DIFF.
              </div>
            </div>
            <div style={modalFooterStyle}>
              <button onClick={() => setFormulaModal((prev) => ({ ...prev, open: false }))} style={secondaryBtnStyle}>Cancel</button>
              <button onClick={applyFormulaField} style={primaryBtnStyle}>Create Field</button>
            </div>
          </div>
        </div>
      )}
      {externalFactorModal.open && (
        <div style={modalBackdropStyle}>
          <div style={modalCardStyle}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>Add External Factor</div>
                <div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>
                  Add weather, rain, sporting event, holiday, campaign, or any external event against dates in this dataset.
                </div>
              </div>
              <button onClick={() => setExternalFactorModal((prev) => ({ ...prev, open: false }))} style={iconBtnStyle}>✕</button>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={fieldLabelStyle}>Date field</label>
                <select value={externalFactorModal.dateField} onChange={(e) => setExternalFactorModal((prev) => ({ ...prev, dateField: e.target.value }))} style={inputStyle}>
                  <option value="">No date field / apply manually</option>
                  {getGridContext(externalFactorModal.hostKey).columns.map((col) => (
                    <option key={col.field} value={col.field}>{col.headerName || col.field}</option>
                  ))}
                </select>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={fieldLabelStyle}>Factor name</label>
                  <input value={externalFactorModal.factorName} onChange={(e) => setExternalFactorModal((prev) => ({ ...prev, factorName: e.target.value }))} placeholder="weather_condition" style={inputStyle} />
                </div>
                <div>
                  <label style={fieldLabelStyle}>Factor value</label>
                  <input value={externalFactorModal.factorValue} onChange={(e) => setExternalFactorModal((prev) => ({ ...prev, factorValue: e.target.value }))} placeholder="Rain / IPL Match / Holiday" style={inputStyle} />
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label style={fieldLabelStyle}>From date</label>
                  <input type="date" value={externalFactorModal.fromDate} onChange={(e) => setExternalFactorModal((prev) => ({ ...prev, fromDate: e.target.value }))} style={inputStyle} />
                </div>
                <div>
                  <label style={fieldLabelStyle}>To date</label>
                  <input type="date" value={externalFactorModal.toDate} onChange={(e) => setExternalFactorModal((prev) => ({ ...prev, toDate: e.target.value }))} style={inputStyle} />
                </div>
              </div>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={externalFactorModal.applyToAllRows} onChange={(e) => setExternalFactorModal((prev) => ({ ...prev, applyToAllRows: e.target.checked }))} />
                Apply to all rows instead of matching by date
              </label>
            </div>
            <div style={modalFooterStyle}>
              <button onClick={() => setExternalFactorModal((prev) => ({ ...prev, open: false }))} style={secondaryBtnStyle}>Cancel</button>
              <button onClick={applyExternalFactorToHost} style={primaryBtnStyle}>Add Factor</button>
            </div>
          </div>
        </div>
      )}
      {impactConfigModal.open && (
        <div style={modalBackdropStyle}>
          <div style={modalCardStyle}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>Impact Discovery Setup</div>
                <div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>Select the external factor and target measure to quantify influence.</div>
              </div>
              <button onClick={() => setImpactConfigModal((prev) => ({ ...prev, open: false }))} style={iconBtnStyle}>✕</button>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <div>
                <label style={fieldLabelStyle}>Factor field</label>
                <select value={impactConfigModal.factorField} onChange={(e) => setImpactConfigModal((prev) => ({ ...prev, factorField: e.target.value }))} style={inputStyle}>
                  <option value="">Select factor</option>
                  {getGridContext(impactConfigModal.hostKey).columns.filter((col) => !isNumericField(col.field, getGridContext(impactConfigModal.hostKey).rows)).map((col) => (
                    <option key={col.field} value={col.field}>{col.headerName || col.field}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={fieldLabelStyle}>Target field</label>
                <select value={impactConfigModal.targetField} onChange={(e) => setImpactConfigModal((prev) => ({ ...prev, targetField: e.target.value }))} style={inputStyle}>
                  <option value="">Select target</option>
                  {getGridContext(impactConfigModal.hostKey).columns.filter((col) => isNumericField(col.field, getGridContext(impactConfigModal.hostKey).rows)).map((col) => (
                    <option key={col.field} value={col.field}>{col.headerName || col.field}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={modalFooterStyle}>
              <button onClick={() => setImpactConfigModal((prev) => ({ ...prev, open: false }))} style={secondaryBtnStyle}>Cancel</button>
              <button onClick={runConfiguredImpactDiscovery} style={primaryBtnStyle}>Run Impact Discovery</button>
            </div>
          </div>
        </div>
      )}
      {cellMenu.visible && (
        <div ref={cellMenuRef} style={menuStyle(cellMenu.x, cellMenu.y, 220)}>
          <div style={menuTitleStyle}>Cell options</div>
          {cells.find((cell) => cell.id === cellMenu.cellId)?.kind === "grid" ? (
            <>
              <button onClick={() => convertCellToChart("bar")} style={menuButtonStyle}>Convert to Bar Chart</button>
              <button onClick={() => convertCellToChart("pie")} style={menuButtonStyle}>Convert to Pie Chart</button>
              <button onClick={() => convertCellToChart("line")} style={menuButtonStyle}>Convert to Line Chart</button>
              <button onClick={copyDataGridCell} style={menuButtonStyle}>Copy Data Grid to New Cell</button>
              <button onClick={() => removeCell(cellMenu.cellId)} style={menuButtonStyle}>Remove Cell</button>
            </>
          ) : (
            <>
              <button onClick={convertVisualToGrid} style={menuButtonStyle}>Convert to Data Grid</button>
              <button onClick={() => restyleVisualCell("bar")} style={menuButtonStyle}>Change to Bar Chart</button>
              <button onClick={() => restyleVisualCell("pie")} style={menuButtonStyle}>Change to Pie Chart</button>
              <button onClick={() => restyleVisualCell("line")} style={menuButtonStyle}>Change to Line Chart</button>
              <button onClick={() => removeCell(cellMenu.cellId)} style={menuButtonStyle}>Remove Cell</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function normalizeDataset(dataset) {
  const rows = Array.isArray(dataset?.rows) ? dataset.rows : [];
  const columns = Array.isArray(dataset?.columns) ? dataset.columns : [];
  return {
    id: dataset?.id || `ds_${Date.now()}`,
    name: dataset?.name || "Dataset",
    source: dataset?.source || "workspace",
    rows: rows.map((row, idx) => ({ id: row.id ?? idx + 1, ...row })),
    columns: columns.map((col) => ({ field: col.field, headerName: col.headerName || titleCase(col.field) })),
  };
}

function dedupeDatasets(list) {
  const map = new Map();
  list.forEach((item) => {
    if (!item) return;
    map.set(`${item.name}__${item.source}`, item);
  });
  return Array.from(map.values());
}

function titleCase(value) {
  return String(value || "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (m) => m.toUpperCase());
}

function headerOf(field, columns) {
  return columns.find((c) => c.field === field)?.headerName || field;
}

function isNumericField(field, rows) {
  return rows.some((row) => Number.isFinite(Number(row?.[field])));
}

function maybeNumeric(field) {
  return /(amount|qty|quantity|price|cost|sales|revenue|score|count|value|age|total)/i.test(String(field || ""));
}

function round4(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 10000) / 10000 : 0;
}

function aggLabel(func) {
  if (func === "avg") return "Average";
  if (func === "sum") return "Sum";
  if (func === "count") return "Count";
  if (func === "min") return "Min";
  if (func === "max") return "Max";
  return String(func || "Aggregation");
}

function aggregateValue(rows, func, measureField) {
  const values = measureField ? rows.map((row) => Number(row?.[measureField])).filter(Number.isFinite) : [];
  if (func === "count") return measureField ? values.length : rows.length;
  if (func === "sum") return values.reduce((sum, value) => sum + value, 0);
  if (func === "avg") return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
  if (func === "min") return values.length ? Math.min(...values) : 0;
  if (func === "max") return values.length ? Math.max(...values) : 0;
  return 0;
}

function formatAggregate(value, func) {
  return func === "count" ? Number(value || 0) : round4(value);
}

function toChartTitle(type) {
  if (type === "pie") return "Pie Chart";
  if (type === "line") return "Line Chart";
  if (type === "horizontal-bar") return "Horizontal Bar Chart";
  return "Bar Chart";
}

function visualCellToGridRows(cell) {
  if (!cell?.chartResult?.rows?.length) return [];
  const rows = cell.chartResult.rows;
  if (rows[0]?.xValue !== undefined || rows[0]?.yValue !== undefined) {
    return rows.map((row, idx) => ({ id: idx + 1, xValue: row.xValue, yValue: row.yValue }));
  }
  return rows.map((row, idx) => ({ id: idx + 1, category: row.category, value: row.value, recordCount: row.recordCount }));
}

function visualCellToGridColumns(cell) {
  const rows = cell?.chartResult?.rows || [];
  if (!rows.length) return [];
  if (rows[0]?.xValue !== undefined || rows[0]?.yValue !== undefined) {
    return [
      { field: "xValue", headerName: cell.chartResult?.categoryLabel || "X Value", flex: 1, minWidth: 140 },
      { field: "yValue", headerName: cell.chartResult?.valueLabel || "Y Value", flex: 1, minWidth: 140, type: "numericColumn" },
    ];
  }
  return [
    { field: "category", headerName: cell.chartResult?.categoryLabel || "Category", flex: 1, minWidth: 160 },
    { field: "value", headerName: cell.chartResult?.valueLabel || "Value", flex: 1, minWidth: 140, type: "numericColumn" },
    { field: "recordCount", headerName: "Rows", flex: 1, minWidth: 100, type: "numericColumn" },
  ];
}

function applyGridFiltersToRows(rows = [], filters = {}) { const entries = Object.entries(filters || {}).filter(([, cfg]) => cfg && String(cfg.value ?? "") !== ""); if (!entries.length) return rows; return rows.filter((row) => entries.every(([field, cfg]) => matchFilter(row?.[field], cfg))); }
function matchFilter(value, cfg = {}) { const raw = value == null ? "" : String(value); const target = String(cfg.value ?? ""); const mode = cfg.mode || "contains"; if (mode === "equals") return raw.toLowerCase() === target.toLowerCase(); if (mode === "startsWith") return raw.toLowerCase().startsWith(target.toLowerCase()); if (mode === "endsWith") return raw.toLowerCase().endsWith(target.toLowerCase()); if (mode === "gt") return Number(raw) > Number(target); if (mode === "lt") return Number(raw) < Number(target); return raw.toLowerCase().includes(target.toLowerCase()); }
function addDaysLocal(date, days) { const d = new Date(date); d.setDate(d.getDate() + days); return d; }
function formatDateInput(date) { const yyyy = date.getFullYear(); const mm = String(date.getMonth() + 1).padStart(2, "0"); const dd = String(date.getDate()).padStart(2, "0"); return `${yyyy}-${mm}-${dd}`; }
function getFeatureOverrideOptions(model, field) {
  const profile = model?.profile?.[field] || {};
  if (profile.type === "category") {
    const values = profile.categories?.length ? profile.categories : [profile.mode || ""];
    return values.filter((value) => value !== undefined && value !== null).slice(0, 100);
  }
  if (profile.type === "numeric") {
    const mean = round4(profile.mean || 0);
    return Array.from(new Set([mean, 0, mean + 1, Math.max(0, mean - 1)].map((value) => String(round4(value)))));
  }
  if (profile.type === "date") return [formatDateInput(new Date()), formatDateInput(addDaysLocal(new Date(), 1))];
  return [""];
}
function getModelFeatureTypeLabel(model, field) {
  const type = model?.profile?.[field]?.type || "value";
  if (type === "category") return "Categorical feature - select one of the trained values.";
  if (type === "numeric") return "Numeric feature - choose a default/scenario value.";
  if (type === "date") return "Date feature - select a date value.";
  return "Input feature value used for prediction.";
}
function compareValues(a, b, direction = "asc") {
  const an = Number(a);
  const bn = Number(b);
  const result = Number.isFinite(an) && Number.isFinite(bn)
    ? an - bn
    : String(a ?? "").localeCompare(String(b ?? ""), undefined, { numeric: true, sensitivity: "base" });
  return direction === "desc" ? -result : result;
}
function transformLabel(operation) {
  return ({ lower: "lower()", upper: "upper()", trim: "trim()", title: "title case", split: "split()", substring: "substring()", regexReplace: "regex replace", regexExtract: "regex extract" })[operation] || operation;
}
function applyTransformValue(value, cfg = {}) {
  const text = value == null ? "" : String(value);
  if (cfg.operation === "lower") return text.toLowerCase();
  if (cfg.operation === "upper") return text.toUpperCase();
  if (cfg.operation === "trim") return text.trim();
  if (cfg.operation === "title") return text.toLowerCase().replace(/\b\w/g, (m) => m.toUpperCase());
  if (cfg.operation === "split") return text.split(cfg.delimiter === "" ? "," : cfg.delimiter)[Math.max(0, Number(cfg.splitIndex) || 0)] ?? "";
  if (cfg.operation === "substring") {
    const start = Math.max(0, Number(cfg.start) || 0);
    const length = Number(cfg.length) || 0;
    return length > 0 ? text.substring(start, start + length) : text.substring(start);
  }
  if (cfg.operation === "regexReplace") {
    try { return text.replace(new RegExp(cfg.regexPattern || "", "g"), cfg.regexReplacement || ""); } catch { return text; }
  }
  if (cfg.operation === "regexExtract") {
    try { const match = text.match(new RegExp(cfg.regexPattern || "")); return match?.[Number(cfg.regexGroup) || 0] ?? ""; } catch { return ""; }
  }
  return text;
}
function evaluateCustomFormula(expression, row = {}) {
  const expr = String(expression || "").trim();
  if (!expr) return "";
  if (!isFormulaSafe(expr)) return "#INVALID_FORMULA";
  const helpers = buildFormulaHelpers();
  const scope = new Proxy(row || {}, {
    has: () => true,
    get: (target, prop) => {
      if (prop in helpers) return helpers[prop];
      if (prop === Symbol.unscopables) return undefined;
      return target?.[prop] ?? "";
    },
  });
  try {
    // Purposefully scoped to current row + explicit helper functions for user-authored formulas.
    // Blocked keywords below prevent access to browser/global execution primitives.
    return Function("scope", `with(scope){ return (${expr}); }`)(scope);
  } catch {
    return "#ERROR";
  }
}
function isFormulaSafe(expr) {
  const blocked = /\b(window|document|globalThis|Function|eval|constructor|prototype|__proto__|import|fetch|XMLHttpRequest|localStorage|sessionStorage|process|require)\b/i;
  return !blocked.test(String(expr || ""));
}
function buildFormulaHelpers() {
  const helpers = {
    CONCAT: (...args) => args.map((x) => x == null ? "" : String(x)).join(""),
    SUBSTRING: (value, start = 0, length = undefined) => {
      const text = String(value ?? "");
      const s = Number(start) || 0;
      return length === undefined || length === "" ? text.substring(s) : text.substring(s, s + (Number(length) || 0));
    },
    LOWER: (value) => String(value ?? "").toLowerCase(),
    UPPER: (value) => String(value ?? "").toUpperCase(),
    TRIM: (value) => String(value ?? "").trim(),
    REPLACE: (value, search, replacement = "") => String(value ?? "").split(String(search ?? "")).join(String(replacement ?? "")),
    REGEX_EXTRACT: (value, pattern, group = 0) => {
      try { const match = String(value ?? "").match(new RegExp(pattern)); return match?.[Number(group) || 0] ?? ""; } catch { return ""; }
    },
    REGEX_REPLACE: (value, pattern, replacement = "") => {
      try { return String(value ?? "").replace(new RegExp(pattern, "g"), String(replacement ?? "")); } catch { return String(value ?? ""); }
    },
    IF: (condition, whenTrue, whenFalse = "") => condition ? whenTrue : whenFalse,
    COALESCE: (...args) => args.find((x) => x !== undefined && x !== null && x !== "") ?? "",
    ROUND: (value, digits = 0) => {
      const n = Number(value);
      const d = Number(digits) || 0;
      return Number.isFinite(n) ? Number(n.toFixed(d)) : 0;
    },
    ABS: (value) => Math.abs(Number(value) || 0),
    NUMBER: (value) => Number(value) || 0,
    STRING: (value) => String(value ?? ""),
    CONTAINS: (value, search) => String(value ?? "").includes(String(search ?? "")),
    STARTS_WITH: (value, search) => String(value ?? "").startsWith(String(search ?? "")),
    ENDS_WITH: (value, search) => String(value ?? "").endsWith(String(search ?? "")),
    DATE_DIFF: (dateA, dateB) => {
      const a = new Date(dateA);
      const b = new Date(dateB);
      if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return "";
      return Math.round((a - b) / 86400000);
    },
  };
  Object.entries({
    concat: helpers.CONCAT,
    substring: helpers.SUBSTRING,
    lower: helpers.LOWER,
    upper: helpers.UPPER,
    trim: helpers.TRIM,
    replace: helpers.REPLACE,
    regex_extract: helpers.REGEX_EXTRACT,
    regex_replace: helpers.REGEX_REPLACE,
    ifelse: helpers.IF,
    coalesce: helpers.COALESCE,
    round: helpers.ROUND,
    abs: helpers.ABS,
    number: helpers.NUMBER,
    string: helpers.STRING,
    contains: helpers.CONTAINS,
    starts_with: helpers.STARTS_WITH,
    ends_with: helpers.ENDS_WITH,
    date_diff: helpers.DATE_DIFF,
  }).forEach(([name, fn]) => { helpers[name] = fn; });
  return helpers;
}
function detectDateFieldFromRows(rows = [], columns = []) {
  const fields = columns.map((c) => c.field).filter(Boolean);
  return fields.find((field) => rows.filter((row) => normalizeDateOnly(row?.[field])).length / Math.max(1, rows.length) >= 0.6)
    || fields.find((field) => /date|day|dt/i.test(String(field || "")))
    || "";
}
function normalizeDateOnly(value) {
  if (!value || typeof value === "number") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}
function sanitizeFieldName(value) {
  return String(value || "factor").trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "factor";
}
function escapeRegExp(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function menuStyle(x, y, width) {
  return { position: "fixed", top: y, left: x, width, background: "#fff", border: "1px solid #d9d9d9", borderRadius: 10, boxShadow: "0 12px 28px rgba(0,0,0,0.18)", zIndex: 9999, overflow: "hidden" };
}

const appShellStyle = { minHeight: "100vh", background: "#f8fafc", padding: 16, fontFamily: "Segoe UI, Arial, sans-serif", color: "#101828" };
const pageShellStyle = { display: "grid", gap: 16, alignItems: "start" };
const sectionCardStyle = { background: "#fff", border: "1px solid #eaecf0", borderRadius: 18, boxShadow: "0 10px 30px rgba(16,24,40,0.06)", overflow: "hidden", marginBottom: 0 };
const leftPanelCardStyle = { ...sectionCardStyle, position: "sticky", top: 16, maxHeight: "calc(100vh - 32px)", overflowY: "auto", overflowX: "hidden" };
const rightPanelCardStyle = { ...sectionCardStyle, position: "sticky", top: 16, height: "calc(100vh - 32px)", minHeight: 560, display: "flex", flexDirection: "column", minWidth: 0, overflow: "visible" };
const rightPanelFloatingStyle = { ...sectionCardStyle, position: "fixed", top: 16, right: 16, height: "calc(100vh - 32px)", minHeight: 560, display: "flex", flexDirection: "column", minWidth: RIGHT_PANEL_MIN_WIDTH, zIndex: 13000, overflow: "visible" };
const rightPanelActionRowStyle = { display: "flex", alignItems: "center", gap: 8 };
const rightPanelResizeHandleStyle = { position: "absolute", left: -6, top: 0, bottom: 0, width: 12, cursor: "col-resize", zIndex: 4 };
const rightPanelReopenHandleStyle = { position: "fixed", right: 16, top: 96, zIndex: 13000, border: "1px solid #d0d5dd", background: "#fff", color: "#344054", borderRadius: 14, padding: "10px 12px", cursor: "pointer", fontWeight: 700, boxShadow: "0 12px 28px rgba(15,23,42,0.14)", display: "inline-flex", alignItems: "center", gap: 8 };
const panelHeaderStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, borderBottom: "1px solid #eaecf0", padding: "14px 16px", background: "#fcfcfd" };
const subPanelStyle = { border: "1px solid #eaecf0", borderRadius: 14, padding: 10, background: "#fcfcfd" };
const iconBtnStyle = { border: "1px solid #d0d5dd", borderRadius: 10, padding: "6px 10px", cursor: "pointer", background: "#fff" };
const miniIconBtnStyle = { border: "1px solid #d0d5dd", borderRadius: 8, width: 28, height: 28, cursor: "pointer", background: "#fff" };
const secondaryBtnStyle = { border: "1px solid #d0d5dd", background: "#fff", color: "#344054", borderRadius: 10, padding: "10px 14px", cursor: "pointer", fontWeight: 600 };
const tileStyle = { border: "1px solid #d0d5dd", background: "#fff", borderRadius: 12, minHeight: 76, padding: "10px 8px", cursor: "grab", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" };
const insightCardStyle = {
  border: "1px solid #d0d5dd",
  background: "#fff",
  borderRadius: 12,
  minHeight: 72,
  padding: "10px 8px",
  cursor: "grab",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  textAlign: "center",
};

const modelCardStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 12,
  padding: 10,
  background: "#fff",
  cursor: "grab",
};

const datasetCardStyle = { border: "1px solid #d9e2ef", borderRadius: 12, padding: 10, background: "#fff" };
const datasetFieldWrapStyle = { marginTop: 10, display: "flex", flexWrap: "wrap", gap: 8, maxHeight: 170, overflow: "auto" };
const datasetFieldChipStyle = { border: "1px solid #d0d5dd", background: "#f8fafc", borderRadius: 999, padding: "6px 10px", fontSize: 12, cursor: "grab", userSelect: "none" };
const gridResizeHandleStyle = { height: 10, cursor: "ns-resize", background: "linear-gradient(to bottom, transparent 0%, #d0d5dd 45%, #d0d5dd 55%, transparent 100%)", borderRadius: 8, marginTop: 6 };
const statusBannerStyle = { marginBottom: 12, border: "1px solid #cfe4ff", background: "#eef6ff", color: "#164c96", padding: "12px 14px", borderRadius: 12, fontSize: 13 };
const dropDatasetEmptyStateStyle = { minHeight: 220, display: "grid", placeItems: "center", textAlign: "center", border: "2px dashed #cbd5e1", borderRadius: 12, background: "#f8fafc", padding: 20 };
const emptyStateStyle = { minHeight: 140, display: "grid", placeItems: "center", textAlign: "center", border: "1px dashed #d0d5dd", borderRadius: 12, background: "#fcfcfd", color: "#667085", padding: 20 };
const fieldLabelStyle = { display: "block", fontSize: 12, fontWeight: 600, marginBottom: 6, color: "#344054" };
const inputStyle = { width: "100%", border: "1px solid #d0d5dd", borderRadius: 10, padding: "9px 10px", outline: "none", fontSize: 13, background: "#fff", boxSizing: "border-box" };
const notebookBlockWrapStyle = { marginBottom: 20 };
const notebookAddWrapStyle = { display: "flex", justifyContent: "center", position: "relative", marginTop: -2 };
const notebookAddButtonStyle = { width: 42, height: 42, borderRadius: 999, border: "1px solid #d0d5dd", background: "#fff", color: "#344054", fontSize: 28, lineHeight: 1, cursor: "pointer", boxShadow: "0 8px 18px rgba(15,23,42,0.08)" };
const notebookAddMenuStyle = { position: "absolute", bottom: 52, background: "#fff", border: "1px solid #d0d5dd", borderRadius: 12, boxShadow: "0 16px 40px rgba(15,23,42,0.16)", overflow: "hidden", zIndex: 20, minWidth: 180 };
const menuTitleStyle = { padding: "10px 12px", background: "#fafafa", borderBottom: "1px solid #eee", fontSize: 13, fontWeight: 700 };
const menuButtonStyle = { width: "100%", textAlign: "left", border: "none", background: "#fff", padding: "12px 14px", cursor: "pointer" };
const embeddedOperationsWrapStyle = { display: "grid", gap: 12, width: "100%" };
const embeddedOperationItemStyle = { width: "100%", maxWidth: "100%", overflow: "hidden" };
const hostSplitLayoutStyle = { display: "grid", gridTemplateColumns: "minmax(320px, 420px) minmax(0, 1fr)", gap: 14, alignItems: "start", width: "100%" };
const hostSidebarStyle = { alignSelf: "start", width: "100%", minWidth: 0 };
const hostContentStyle = { minWidth: 0, width: "100%" };
const primaryBtnStyle = { border: "1px solid #1677ff", background: "#1677ff", color: "#fff", borderRadius: 10, padding: "10px 14px", cursor: "pointer", fontWeight: 600 };
const modalBackdropStyle = { position: "fixed", inset: 0, background: "rgba(15,23,42,0.35)", display: "grid", placeItems: "center", zIndex: 20000, padding: 20 };
const modalCardStyle = { width: "min(620px, 94vw)", background: "#fff", borderRadius: 18, border: "1px solid #eaecf0", boxShadow: "0 30px 80px rgba(16,24,40,0.24)", padding: 18, display: "grid", gap: 16 };
const modalHeaderStyle = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 };
const modalFooterStyle = { display: "flex", justifyContent: "flex-end", gap: 10, flexWrap: "wrap" };
