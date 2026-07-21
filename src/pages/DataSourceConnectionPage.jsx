import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { inferFieldTask, inferMLTasks, trainModel, makeModelCard, applyModelToDataset, crossValidateModels, trainXGBoostBackend } from "../services/MLService";
import { runInsightAnalysis } from "../services/InsightService";

const GRID_SIZE = 20;
const DEFAULT_CARD_W = 320;
const DEFAULT_CARD_H = 320;
const MIN_CARD_W = 240;
const MIN_CARD_H = 140;

const SOURCE_OPTIONS = [
  { key: "csv", title: "CSV", subtitle: "Upload one or more local CSV files and preview rows", icon: "📄" },
  { key: "oracle", title: "Oracle", subtitle: "Connect using host, port, service, and credentials", icon: "🛢️" },
  { key: "s3", title: "S3", subtitle: "Read objects from bucket / folder path", icon: "☁️" },
  { key: "salesforce", title: "Salesforce", subtitle: "Placeholder for CRM object import", icon: "🌩️", placeholder: true },
  { key: "mysql", title: "MySQL", subtitle: "Placeholder for relational database import", icon: "🗄️", placeholder: true },
  { key: "azure", title: "Azure Object Storage", subtitle: "Placeholder for blob / object storage import", icon: "🧊", placeholder: true },
  { key: "postgres", title: "Postgres", subtitle: "Placeholder for Postgres database import", icon: "🐘", placeholder: true },
];

const INSIGHT_TILES = [
  { type: "impact-discovery", icon: "🔎", label: "Impact Discovery" },
  { type: "event-impact", icon: "🏟️", label: "Event Impact Analysis" },
  { type: "seasonality", icon: "📅", label: "Seasonality Discovery" },
  { type: "segmentation", icon: "🧩", label: "Segmentation" },
  { type: "similarity-discovery", icon: "🪞", label: "Similarity Discovery" },
  { type: "anomaly-detection", icon: "⚠️", label: "Anomaly Detection" },
  { type: "basket-analysis", icon: "🛒", label: "Basket Analysis" },
];
const ML_MODEL_TILES = [
  {
    task: "deep-learning-prediction",
    icon: "🧬",
    title: "Deep Learning Prediction",
    subtitle: "Runs backend XGBoost with neural embeddings enabled for categorical fields.",
    backendService: "xgboost",
    useEmbeddings: true,
  },
];
const EXTERNAL_FACTOR_OPTIONS = [
  { key: "weather_condition", label: "Weather conditions", values: ["Sunny", "Cloudy", "Rain", "Heatwave", "Cold Wave"] },
  { key: "holiday_flag", label: "Holiday", values: ["No Holiday", "Public Holiday"] },
  { key: "festival_time", label: "Festival time", values: ["No Festival", "Diwali", "Eid", "Christmas", "New Year"] },
  { key: "sporting_event", label: "Sporting event", values: ["No Event", "IPL", "World Cup", "Football League", "Marathon"] },
  { key: "geo_political_situation", label: "Geo-political situation", values: ["Stable", "Election", "Policy Change", "Trade Tension"] },
  { key: "market_situation", label: "Market situation", values: ["Normal", "Price Inflation", "Discounting", "Supply Constraint"] },
];

export default function DataSourceConnectionPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state || {};

  const [selectedSource, setSelectedSource] = useState("");
  const [configPopupOpen, setConfigPopupOpen] = useState(false);
  const [playgroundPopupOpen, setPlaygroundPopupOpen] = useState(false);
  const [mlModelPopupOpen, setMlModelPopupOpen] = useState(false);
  const [mlSelectedTask, setMlSelectedTask] = useState("");

  const [leftPanelCollapsed, setLeftPanelCollapsed] = useState(false);
  const [dataSectionCollapsed, setDataSectionCollapsed] = useState(false);
  const [modelSectionCollapsed, setModelSectionCollapsed] = useState(false);
  const [insightSectionCollapsed, setInsightSectionCollapsed] = useState(false);
  const [sourcePanelCollapsed, setSourcePanelCollapsed] = useState(false);

  // In-memory only: starts blank and does not survive browser refresh
  const [importedDatasets, setImportedDatasets] = useState([]);
  const [workspaceTables, setWorkspaceTables] = useState([]);
  const [joins, setJoins] = useState([]);
  const [mlModels, setMlModels] = useState([]);
  const [mlExternalFactors, setMlExternalFactors] = useState([]);
  const [mlTrainingDatasetId, setMlTrainingDatasetId] = useState("");
  const [mlConfig, setMlConfig] = useState({ enabled: false, crossValidate: false, targets: [], taskByField: {}, featureFieldsByTarget: {} });
  const [mlValidationResults, setMlValidationResults] = useState([]);

  const [hoverJoinId, setHoverJoinId] = useState(null);
  const [activeJoinId, setActiveJoinId] = useState(null);

  const [joinContextMenu, setJoinContextMenu] = useState({
    open: false,
    joinId: null,
    x: 0,
    y: 0,
  });

  const [joinTypePopup, setJoinTypePopup] = useState({
    open: false,
    joinId: null,
    x: 180,
    y: 140,
    width: 300,
    height: 230,
    drag: false,
    resize: false,
    offsetX: 0,
    offsetY: 0,
  });

  const [previewPopup, setPreviewPopup] = useState({
    open: false,
    x: 220,
    y: 100,
    width: 980,
    height: 420,
    drag: false,
    resize: false,
    offsetX: 0,
    offsetY: 0,
    title: "Preview",
  });

  const [previewRows, setPreviewRows] = useState([]);
  const [previewColumns, setPreviewColumns] = useState([]);
  const [previewTransformMenu, setPreviewTransformMenu] = useState({ open: false, field: "", headerName: "", x: 0, y: 0 });

  const [csvConfig, setCsvConfig] = useState({
    fileName: "sales_upload.csv",
    delimiter: ",",
    hasHeader: true,
    encoding: "UTF-8",
    targetTable: "stg_sales_upload",
  });
  const [csvFileEntries, setCsvFileEntries] = useState([]);

  const [oracleConfig, setOracleConfig] = useState({
    connectionName: "Finance Oracle",
    host: "oracle-prod.company.local",
    port: "1521",
    serviceName: "ORCLPDB1",
    schema: "FINANCE",
    tableName: "SALES_FACT",
    username: "finance_reader",
    password: "",
  });

  const [s3Config, setS3Config] = useState({
    connectionName: "Marketing S3",
    bucket: "analytics-bucket",
    region: "ap-south-1",
    folderPath: "marketing/",
    objectName: "campaign_metrics.parquet",
    accessKey: "",
    secretKey: "",
    format: "parquet",
  });

  const handleCsvFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []).filter((file) => file.name.toLowerCase().endsWith(".csv"));
    if (!files.length) {
      setCsvFileEntries([]);
      return;
    }

    const entries = [];
    for (const file of files) {
      try {
        const content = await file.text();
        const parsed = parseCsvFileText(content, file.name, {
          delimiter: csvConfig.delimiter || ",",
          hasHeader: csvConfig.hasHeader,
        });
        if (parsed.rows.length) entries.push(parsed);
      } catch {
        // ignore unreadable files
      }
    }

    setCsvFileEntries(entries);
    setCsvConfig((prev) => ({
      ...prev,
      fileName: entries.length ? entries.map((entry) => entry.fileName).join(", ") : prev.fileName,
    }));
  };

  const selectedSourceMeta = useMemo(
    () => SOURCE_OPTIONS.find((x) => x.key === selectedSource),
    [selectedSource]
  );

  const workspaceRef = useRef(null);
  const tableRefs = useRef({});
  const fieldRefs = useRef({});
  const [linkLines, setLinkLines] = useState([]);

  const [tableDrag, setTableDrag] = useState({
    tableId: null,
    offsetX: 0,
    offsetY: 0,
  });

  const [tableResize, setTableResize] = useState({
    tableId: null,
    startX: 0,
    startY: 0,
    startW: 0,
    startH: 0,
  });
  useEffect(() => {
    if (Array.isArray(navState.importedDatasets)) {
      setImportedDatasets(navState.importedDatasets);
    }
    if (Array.isArray(navState.workspaceTables)) {
      setWorkspaceTables(navState.workspaceTables);
    }
    if (Array.isArray(navState.joins)) {
      setJoins(navState.joins);
    }
    if (Array.isArray(navState.mlModels)) {
      setMlModels(navState.mlModels);
    }
    if (Array.isArray(navState.mlValidationResults)) {
      setMlValidationResults(navState.mlValidationResults);
    }
    if (typeof navState.selectedSource === "string") {
      setSelectedSource(navState.selectedSource);
    }
  }, [navState]);

  useEffect(() => {
    const closeMenus = () => {
      setJoinContextMenu({ open: false, joinId: null, x: 0, y: 0 });
      setPreviewTransformMenu({ open: false, field: "", headerName: "", x: 0, y: 0 });
    };
    window.addEventListener("click", closeMenus);
    return () => window.removeEventListener("click", closeMenus);
  }, []);

  const joinPathData = useMemo(() => buildJoinPathData(joins), [joins]);

  const openSourcePopup = (sourceKey) => {
    setSelectedSource(sourceKey);
    setConfigPopupOpen(true);
  };

    const getDraftDatasetsForSelectedSource = () => {
    const sourceLabel = selectedSourceMeta?.title || selectedSource;
    if (selectedSource === "csv") {
      if (!csvFileEntries.length) return [];
      return csvFileEntries.map((entry, idx) =>
        makeDatasetFromRows(
          sourceLabel,
          entry.datasetName || `${slugify(csvConfig.targetTable || "csv_upload")}_${idx + 1}`,
          entry.rows
        )
      );
    }
    if (selectedSource === "oracle") {
      return [buildOracleDemoDataset(sourceLabel, oracleConfig)];
    }
    if (selectedSource === "s3") {
      return [buildS3DemoDataset(sourceLabel, s3Config)];
    }
    return [];
  };

  const handleConnect = () => {
    setConfigPopupOpen(false);
  };

  const handlePreviewSourceData = () => {
    const draftDatasets = getDraftDatasetsForSelectedSource();
    if (!draftDatasets.length) return;

    const first = draftDatasets[0];
    openPreviewWithRows(
      first.rows,
      first.columns.map((c) => ({ field: c.field, headerName: c.headerName })),
      `${first.name} Preview`
    );
  };

  // Only Import adds source datasets to left panel
  const handleImport = () => {
    const datasetsToAdd = getDraftDatasetsForSelectedSource();
    if (!datasetsToAdd.length) return;

    setImportedDatasets((prev) => mergeDatasets(prev, datasetsToAdd));
    setConfigPopupOpen(false);
    setDataSectionCollapsed(false);
  };
  const navigateToAggregation = (modelsOverride = mlModels) => {
    const rows = joins.length > 0 ? buildJoinedRows(workspaceTables, joins) : workspaceTables[0]?.rows || [];

    const columns =
      joins.length > 0
        ? Object.keys(rows[0] || {}).map((field) => ({
            field,
            headerName: toTitle(field),
          }))
        : (workspaceTables[0]?.columns || []).map((c) => ({
            field: c.field,
            headerName: c.headerName,
          }));

    navigate("/aggregation", {
      state: {
        importedRows: rows,
        importedColumns: columns,
        sourceType: joins.length > 0 ? "joined" : workspaceTables[0]?.source || selectedSource,
        previewTitle: joins.length > 0 ? "Joined Dataset" : workspaceTables[0]?.name || "",
        importedDatasets,
        workspaceTables,
        joins,
        selectedSource,
        mlModels: modelsOverride,
        mlValidationResults,
      },
    });
  };

  const navigateToPlaygroundSelection = () => {
    const rows = joins.length > 0 ? buildJoinedRows(workspaceTables, joins) : workspaceTables[0]?.rows || [];
    const columns =
      joins.length > 0
        ? Object.keys(rows[0] || {}).map((field) => ({ field, headerName: toTitle(field) }))
        : (workspaceTables[0]?.columns || []).map((c) => ({ field: c.field, headerName: c.headerName }));

    navigate("/playground", {
      state: {
        launchedFromDataPreparation: true,
        importedRows: rows,
        importedColumns: columns,
        sourceType: joins.length > 0 ? "joined" : workspaceTables[0]?.source || selectedSource,
        previewTitle: joins.length > 0 ? "Joined Dataset" : workspaceTables[0]?.name || "",
        importedDatasets,
        workspaceTables,
        joins,
        selectedSource,
        mlModels,
        mlValidationResults,
      },
    });
  };

  const getCurrentWorkingDataset = () => {
    const rows = joins.length > 0 ? buildJoinedRows(workspaceTables, joins) : workspaceTables[0]?.rows || [];
    const columns = rows.length
      ? Object.keys(rows[0] || {}).map((field) => ({ field, headerName: toTitle(field) }))
      : (workspaceTables[0]?.columns || []).map((c) => ({ field: c.field, headerName: c.headerName }));
    return {
      id: joins.length > 0 ? "joined_workspace" : workspaceTables[0]?.id || "workspace",
      name: joins.length > 0 ? "Joined Dataset" : workspaceTables[0]?.name || "Workspace Dataset",
      source: joins.length > 0 ? "joined" : workspaceTables[0]?.source || selectedSource,
      rows,
      columns,
    };
  };

  const workingDataset = useMemo(
    () => getCurrentWorkingDataset(),
    [workspaceTables, joins, selectedSource]
  );

  const mlTrainingDatasetOptions = useMemo(() => {
    const map = new Map();
    importedDatasets.forEach((dataset) => { if (dataset?.id) map.set(dataset.id, dataset); });
    if (workingDataset.rows.length) map.set(workingDataset.id, workingDataset);
    return Array.from(map.values());
  }, [importedDatasets, workingDataset]);

  const selectedMlTrainingDataset = useMemo(() => {
    return mlTrainingDatasetOptions.find((dataset) => dataset.id === mlTrainingDatasetId) || mlTrainingDatasetOptions[0] || workingDataset;
  }, [mlTrainingDatasetOptions, mlTrainingDatasetId, workingDataset]);

  const mlFieldOptions = useMemo(
    () => inferMLTasks(selectedMlTrainingDataset.rows || [], selectedMlTrainingDataset.columns || []),
    [selectedMlTrainingDataset.rows, selectedMlTrainingDataset.columns]
  );

  const getDefaultFeatureFieldsForTarget = (targetField) =>
    (selectedMlTrainingDataset.columns || []).map((c) => c.field).filter((field) => field && field !== targetField);

  const toggleMlTarget = (field) => {
    setMlConfig((prev) => {
      const exists = prev.targets.includes(field);
      const nextTargets = exists ? prev.targets.filter((item) => item !== field) : [...prev.targets, field];
      const nextTaskByField = { ...prev.taskByField };
      const nextFeatureFieldsByTarget = { ...(prev.featureFieldsByTarget || {}) };
      if (exists) {
        delete nextTaskByField[field];
        delete nextFeatureFieldsByTarget[field];
      } else {
        nextTaskByField[field] = mlSelectedTask || nextTaskByField[field] || inferFieldTask(selectedMlTrainingDataset.rows || [], field);
        if (!nextFeatureFieldsByTarget[field]) nextFeatureFieldsByTarget[field] = getDefaultFeatureFieldsForTarget(field);
      }
      return { ...prev, targets: nextTargets, taskByField: nextTaskByField, featureFieldsByTarget: nextFeatureFieldsByTarget };
    });
  };

  const removeMlFeatureForTarget = (targetField, featureField) => {
    setMlConfig((prev) => {
      const current = prev.featureFieldsByTarget?.[targetField] || getDefaultFeatureFieldsForTarget(targetField);
      return {
        ...prev,
        featureFieldsByTarget: {
          ...(prev.featureFieldsByTarget || {}),
          [targetField]: current.filter((field) => field !== featureField),
        },
      };
    });
  };

  const resetMlFeaturesForTarget = (targetField) => {
    setMlConfig((prev) => ({
      ...prev,
      featureFieldsByTarget: {
        ...(prev.featureFieldsByTarget || {}),
        [targetField]: getDefaultFeatureFieldsForTarget(targetField),
      },
    }));
  };
  const handleMlEnableChange = (checked) => {
    setMlConfig((prev) => ({ ...prev, enabled: checked }));
    if (checked) {
      setMlSelectedTask("deep-learning-prediction");
      setMlModelPopupOpen(true);
    } else {
      setMlModelPopupOpen(false);
      setMlSelectedTask("");
    }
  };

  const selectMlModelTask = (task) => {
    setMlSelectedTask(task);
    setMlConfig((prev) => {
      const nextTaskByField = { ...prev.taskByField };
      prev.targets.forEach((target) => { nextTaskByField[target] = task; });
      return { ...prev, enabled: true, taskByField: nextTaskByField };
    });
  };
  const normalizeMlTaskForTraining = (task) => String(task || "").includes("classification") ? "classification" : "prediction";
  const selectMlTrainingDataset = (datasetId) => {
    setMlTrainingDatasetId(datasetId);
    setMlConfig((prev) => ({ ...prev, targets: [], taskByField: {}, featureFieldsByTarget: {} }));
  };

  const selectMlTargetField = (targetField) => {
    setMlConfig((prev) => {
      const nextTaskByField = { ...prev.taskByField };
      const nextFeatureFieldsByTarget = { ...(prev.featureFieldsByTarget || {}) };
      if (!targetField) {
        return { ...prev, targets: [], taskByField: {}, featureFieldsByTarget: {} };
      }
      nextTaskByField[targetField] = mlSelectedTask || nextTaskByField[targetField] || inferFieldTask(selectedMlTrainingDataset.rows || [], targetField);
      if (!nextFeatureFieldsByTarget[targetField]) {
        nextFeatureFieldsByTarget[targetField] = getDefaultFeatureFieldsForTarget(targetField);
      }
      return { ...prev, targets: [targetField], taskByField: nextTaskByField, featureFieldsByTarget: nextFeatureFieldsByTarget };
    });
  };

  const toggleMlExternalFactor = (factorKey) => {
    setMlExternalFactors((prev) => prev.includes(factorKey) ? prev.filter((key) => key !== factorKey) : [...prev, factorKey]);
  };

  const getMlTrainingDataset = () => {
    const baseDataset = selectedMlTrainingDataset || workingDataset;
    const baseRows = baseDataset.rows || [];
    const baseColumns = baseDataset.columns || [];
    if (!mlExternalFactors.length || !baseRows.length) return baseDataset;
    const dateField = detectDateFieldFromRows(baseRows, baseColumns);
    const selectedFactors = EXTERNAL_FACTOR_OPTIONS.filter((factor) => mlExternalFactors.includes(factor.key));
    const enrichedRows = baseRows.map((row, idx) => {
      const rowDate = dateField ? normalizeDateOnly(row?.[dateField]) : "";
      const enriched = { ...row };
      selectedFactors.forEach((factor) => {
        enriched[`external_${factor.key}`] = deterministicFactorValue(factor, rowDate || idx, idx);
      });
      return enriched;
    });
    const externalColumns = selectedFactors.map((factor) => ({ field: `external_${factor.key}`, headerName: `External ${toTitle(factor.key)}` }));
    return {
      ...baseDataset,
      name: `${baseDataset.name} + External Factors`,
      rows: enrichedRows,
      columns: uniqueColumns([...(baseColumns || []), ...externalColumns]),
      externalFactors: selectedFactors.map((factor) => factor.key),
      dateField,
    };
  };

  const openPreviewTransformMenu = (field, headerName, e) => {
    e.preventDefault();
    e.stopPropagation();
    setPreviewTransformMenu({ open: true, field, headerName: headerName || toTitle(field), x: e.clientX, y: e.clientY });
  };

  const updatePreviewCell = (rowIndex, field, value) => {
    setPreviewRows((prev) => prev.map((row, idx) => idx === rowIndex ? { ...row, [field]: parseValueGuess(value) } : row));
  };

  const addPreviewField = () => {
    const fieldName = window.prompt("New field name", "new_feature");
    if (!fieldName) return;
    const field = slugify(fieldName) || `new_field_${Date.now()}`;
    if (previewColumns.some((col) => col.field === field)) return;
    setPreviewColumns((prev) => [...prev, { field, headerName: toTitle(field) }]);
    setPreviewRows((prev) => prev.map((row, idx) => ({ id: row.id ?? idx + 1, ...row, [field]: "" })));
  };

  const removePreviewField = (field) => {
    if (!field || field === "id") return;
    setPreviewColumns((prev) => prev.filter((col) => col.field !== field));
    setPreviewRows((prev) => prev.map((row) => {
      const next = { ...row };
      delete next[field];
      return next;
    }));
    setPreviewTransformMenu({ open: false, field: "", headerName: "", x: 0, y: 0 });
  };

  const applyPreviewTransformation = (type) => {
    const field = previewTransformMenu.field;
    if (!field || !previewRows.length) return;
    const values = previewRows.map((row) => row?.[field]);
    let nextRows = previewRows;
    let nextField = field;
    let nextHeader = toTitle(field);

    if (type === "encoding") {
      nextField = `${field}_encoded`;
      nextHeader = `${toTitle(field)} Encoded`;
      const categories = Array.from(new Set(values.map((value) => String(value ?? "")).filter(Boolean)));
      nextRows = previewRows.map((row, idx) => ({
        ...row,
        id: row.id ?? idx + 1,
        [nextField]: categories.indexOf(String(row?.[field] ?? "")),
      }));
    } else if (type === "scaling") {
      nextField = `${field}_scaled`;
      nextHeader = `${toTitle(field)} Scaled`;
      const nums = values.map(Number).filter(Number.isFinite);
      const min = nums.length ? Math.min(...nums) : 0;
      const max = nums.length ? Math.max(...nums) : 0;
      const range = max - min || 1;
      nextRows = previewRows.map((row, idx) => {
        const n = Number(row?.[field]);
        return { ...row, id: row.id ?? idx + 1, [nextField]: Number.isFinite(n) ? Math.round(((n - min) / range) * 10000) / 10000 : 0 };
      });
    } else if (["trim", "lower", "upper", "title"].includes(type)) {
      nextRows = previewRows.map((row, idx) => ({ ...row, id: row.id ?? idx + 1, [field]: cleanTextValue(row?.[field], type) }));
    } else if (type === "fillMissing") {
      const fill = window.prompt("Fill missing values with", "Unknown");
      if (fill === null) return;
      nextRows = previewRows.map((row, idx) => ({
        ...row,
        id: row.id ?? idx + 1,
        [field]: row?.[field] === undefined || row?.[field] === null || String(row?.[field]).trim() === "" ? fill : row[field],
      }));
    }

    setPreviewRows(nextRows);
    if (["encoding", "scaling"].includes(type) && !previewColumns.some((col) => col.field === nextField)) {
      setPreviewColumns((prev) => [...prev, { field: nextField, headerName: nextHeader }]);
    }
    setPreviewTransformMenu({ open: false, field: "", headerName: "", x: 0, y: 0 });
  };

  const savePreviewDataAsDataset = () => {
    if (!previewRows.length) return;
    const datasetName = window.prompt("Enter dataset name to save transformed preview:", `${slugify(previewPopup.title || "prepared_preview")}_prepared`);
    if (!datasetName) return;
    const dataset = { id: `${slugify(datasetName)}_${Date.now()}`, name: datasetName, source: "prepared-preview", rows: previewRows, columns: previewColumns };
    setImportedDatasets((prev) => mergeDatasets(prev, [dataset]));
    setDataSectionCollapsed(false);
  };

  const trainConfiguredModelsForWorkingData = async () => {
    const trainingDataset = getMlTrainingDataset();
    if (!mlConfig.enabled || !mlConfig.targets.length || !trainingDataset.rows.length) return mlModels;

    const externalFeatureFields = (trainingDataset.externalFactors || []).map((key) => `external_${key}`);
    const featureFieldsFor = (targetField) => Array.from(new Set([...(mlConfig.featureFieldsByTarget?.[targetField] || getDefaultFeatureFieldsForTarget(targetField)), ...externalFeatureFields])).filter((field) => field && field !== targetField);
    const taskFor = () => "prediction";
    const dateField = trainingDataset.dateField || detectDateFieldFromRows(trainingDataset.rows || [], trainingDataset.columns || []);
    const categoricalFor = (fields) => fields.filter((field) => {
      const values = (trainingDataset.rows || []).map((row) => row?.[field]).filter((value) => value !== undefined && value !== null && String(value) !== "");
      if (!values.length) return false;
      const numericCount = values.filter((value) => Number.isFinite(Number(value))).length;
      return numericCount / values.length < 0.85 && field !== dateField;
    });
    const embeddingFor = (categoricalFields) => categoricalFields.filter((field) => /product|prod|item|sku|store|customer|cust|city|region|category/i.test(field)).slice(0, 6);

    const validationResults = mlConfig.crossValidate ? mlConfig.targets.map((targetField) => crossValidateModels({ rows: trainingDataset.rows, columns: trainingDataset.columns, targetField, featureFields: featureFieldsFor(targetField), task: taskFor(targetField), folds: 5 })) : [];
    if (mlConfig.crossValidate) setMlValidationResults(validationResults);

    const trainedModels = [];
    for (const targetField of mlConfig.targets) {
      const selectedTask = "deep-learning-prediction";
      const featureFields = featureFieldsFor(targetField);
      const categoricalCols = categoricalFor(featureFields);
      const embeddingCols = embeddingFor(categoricalCols);
      const validation = validationResults.find((item) => item.targetField === targetField);
      try {
        const backendMeta = await trainXGBoostBackend({
          datasetId: trainingDataset.id,
          datasetName: trainingDataset.name,
          rows: trainingDataset.rows,
          columns: trainingDataset.columns,
          targetField,
          featureFields,
          dateField,
          categoricalCols,
          embeddingCols,
          groupCols: embeddingCols,
          useEmbeddings: true,
          xgbParams: { n_estimators: 500, learning_rate: 0.05, max_depth: 6 },
        });
        const metrics = backendMeta.metrics || {};
        const quality = metrics.test_wape !== undefined ? `Test WAPE ${Number(metrics.test_wape).toFixed(4)}` : metrics.test_mae !== undefined ? `Test MAE ${Number(metrics.test_mae).toFixed(4)}` : "Backend trained";
        const modelWithMeta = {
          id: backendMeta.model_id,
          backendModelId: backendMeta.model_id,
          backendModel: true,
          name: backendMeta.name || `XGBoost Embedding Prediction: ${toTitle(targetField)}`,
          datasetId: trainingDataset.id,
          datasetName: trainingDataset.name,
          targetField,
          featureFields,
          dateFields: backendMeta.date_col ? [backendMeta.date_col] : (dateField ? [dateField] : []),
          task: "prediction",
          requestedTask: selectedTask,
          status: "trained",
          deepLearning: true,
          modelFamily: "XGBoost + Embeddings",
          algorithm: backendMeta.algorithm || "xgboost-with-neural-embeddings",
          qualityLabel: quality,
          backendMeta,
          externalFactors: trainingDataset.externalFactors || [],
          dateField: backendMeta.date_col || dateField || "",
        };
        trainedModels.push(validation ? { ...modelWithMeta, crossValidation: validation, bestAlgorithm: validation.bestAlgorithm, qualityLabel: `${modelWithMeta.qualityLabel} • Best CV: ${validation.bestAlgorithm || "N/A"}` } : modelWithMeta);
      } catch (error) {
        window.alert(`Backend XGBoost training failed for ${toTitle(targetField)}: ${error.message}`);
      }
    }

    if (!trainedModels.length) return mlModels;
    const nextModels = mergeModels(mlModels, trainedModels);
    setMlModels(nextModels);
    return nextModels;
  };

  const handleTrainMlModelNow = async () => {
    const nextModels = await trainConfiguredModelsForWorkingData();
    setModelSectionCollapsed(false);
    if (nextModels !== mlModels) {
      setMlModelPopupOpen(false);
    }
  };

  const handlePlaygroundSelection = async (playgroundKey) => {
    const nextMlModels = await trainConfiguredModelsForWorkingData();
    const sharedState = {
      importedDatasets,
      workspaceTables,
      joins,
      selectedSource,
      mlModels: nextMlModels,
      mlValidationResults,
    };
    if (playgroundKey === "analysis") {
      setPlaygroundPopupOpen(false);
      navigateToAggregation(nextMlModels);
      return;
    }
    if (playgroundKey === "visualization") {
      setPlaygroundPopupOpen(false);
      navigate("/build-visualization", {
        state: {
          ...sharedState,
        },
      });
      return;
    }
    if (playgroundKey === "ai-flow-builder") {
      setPlaygroundPopupOpen(false);
      navigate("/ai-builder", {
        state: {
          ...sharedState,
        },
      });
      return;
    }
    setPlaygroundPopupOpen(false);
  };

  const onModelDragStart = (model, e) => {
    e.dataTransfer.setData("application/x-ml-model", JSON.stringify({ modelId: model.id }));
    e.dataTransfer.effectAllowed = "copy";
  };

  const getDraggedModel = (e) => {
    const raw = e.dataTransfer.getData("application/x-ml-model");
    if (!raw) return null;
    try {
      const { modelId } = JSON.parse(raw);
      return mlModels.find((model) => model.id === modelId) || null;
    } catch {
      return null;
    }
  };

  const onInsightDragStart = (tile, e) => {
    e.dataTransfer.setData("application/x-insight-tile", JSON.stringify({ type: tile.type, label: tile.label }));
    e.dataTransfer.effectAllowed = "copy";
  };

  const getDraggedInsight = (e) => {
    const raw = e.dataTransfer.getData("application/x-insight-tile");
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  };

  const applyModelToWorkspaceTable = (tableId, e) => {
    const model = getDraggedModel(e);
    if (!model) return false;
    e.preventDefault();
    e.stopPropagation();
    const sourceTable = workspaceTables.find((table) => table.id === tableId);
    if (!sourceTable) return true;
    const scored = applyModelToDataset(model, sourceTable);
    const placed = placeWithoutOverlap(
      workspaceTables,
      {
        ...scored,
        id: scored.id,
        x: (sourceTable.x || 24) + 40,
        y: (sourceTable.y || 24) + 40,
        width: sourceTable.width || DEFAULT_CARD_W,
        height: sourceTable.height || DEFAULT_CARD_H,
        minimized: false,
        search: "",
      },
      workspaceRef.current
    );
    setWorkspaceTables((prev) => [...prev, placed]);
    setImportedDatasets((prev) => mergeDatasets(prev, [{ ...scored, source: scored.source || "model-scoring" }]));
    setDataSectionCollapsed(false);
    return true;
  };

  const applyInsightToWorkspaceTable = (tableId, e) => {
    const insight = getDraggedInsight(e);
    if (!insight) return false;
    e.preventDefault();
    e.stopPropagation();
    const sourceTable = workspaceTables.find((table) => table.id === tableId);
    if (!sourceTable) return true;
    const result = runInsightAnalysis({ type: insight.type, rows: sourceTable.rows || [], columns: sourceTable.columns || [], title: sourceTable.name || "Dataset" });
    const insightDataset = { id: `${sourceTable.id}_${insight.type}_${Date.now()}`, name: result.title, source: "insight-discovery", rows: result.rows, columns: result.columns };
    const placed = placeWithoutOverlap(workspaceTables, { ...insightDataset, x: (sourceTable.x || 24) + 60, y: (sourceTable.y || 24) + 60, width: sourceTable.width || DEFAULT_CARD_W, height: sourceTable.height || DEFAULT_CARD_H, minimized: false, search: "" }, workspaceRef.current);
    setWorkspaceTables((prev) => [...prev, placed]);
    setImportedDatasets((prev) => mergeDatasets(prev, [insightDataset]));
    setDataSectionCollapsed(false);
    return true;
  };

  const applyDroppedAssistantCardToWorkspaceTable = (tableId, e) => {
    return applyModelToWorkspaceTable(tableId, e) || applyInsightToWorkspaceTable(tableId, e);
  };

  const onDatasetDragStart = (dataset, e) => {
    e.dataTransfer.setData(
      "application/x-dataset",
      JSON.stringify({ datasetId: dataset.id })
    );
    e.dataTransfer.effectAllowed = "copy";
  };

  const onWorkspaceDrop = (e) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData("application/x-dataset");
    if (!raw) return;

    const { datasetId } = JSON.parse(raw);
    const dataset = importedDatasets.find((d) => d.id === datasetId);
    if (!dataset) return;

    setWorkspaceTables((prev) => {
      if (prev.some((t) => t.id === dataset.id)) return prev;

      const placed = placeWithoutOverlap(
        [...prev],
        {
          ...dataset,
          x: 24 + (prev.length % 3) * 360,
          y: 24 + Math.floor(prev.length / 3) * 260,
          width: DEFAULT_CARD_W,
          height: DEFAULT_CARD_H,
          minimized: false,
          search: "",
        },
        workspaceRef.current
      );

      return [...prev, placed];
    });
  };

  const allowDrop = (e) => e.preventDefault();

  const onFieldDragStart = (table, field, e) => {
    e.stopPropagation();
    e.dataTransfer.setData(
      "application/x-field",
      JSON.stringify({
        tableId: table.id,
        tableName: table.name,
        field,
      })
    );
    e.dataTransfer.effectAllowed = "copy";
  };

  const onFieldDrop = (targetTable, targetField, e) => {
    e.preventDefault();
    e.stopPropagation();

    const raw = e.dataTransfer.getData("application/x-field");
    if (!raw) return;

    const sourceField = JSON.parse(raw);
    if (sourceField.tableId === targetTable.id) return;

    const alreadyExists = joins.some(
      (j) =>
        (j.left.tableId === sourceField.tableId &&
          j.left.field === sourceField.field &&
          j.right.tableId === targetTable.id &&
          j.right.field === targetField) ||
        (j.right.tableId === sourceField.tableId &&
          j.right.field === sourceField.field &&
          j.left.tableId === targetTable.id &&
          j.left.field === targetField)
    );

    if (alreadyExists) return;

    const newJoin = {
      id: `${sourceField.tableId}_${sourceField.field}_${targetTable.id}_${targetField}_${Date.now()}`,
      left: sourceField,
      right: {
        tableId: targetTable.id,
        tableName: targetTable.name,
        field: targetField,
      },
      type: "inner",
    };

    setJoins((prev) => [...prev, newJoin]);
    setActiveJoinId(newJoin.id);
  };

  const startTableDrag = (tableId, e) => {
    const card = tableRefs.current[tableId];
    const workspace = workspaceRef.current;
    if (!card || !workspace) return;

    const cardRect = card.getBoundingClientRect();
    setTableDrag({
      tableId,
      offsetX: e.clientX - cardRect.left,
      offsetY: e.clientY - cardRect.top,
    });
  };

  const startTableResize = (tableId, e) => {
    e.stopPropagation();
    const table = workspaceTables.find((t) => t.id === tableId);
    if (!table) return;

    setTableResize({
      tableId,
      startX: e.clientX,
      startY: e.clientY,
      startW: table.width,
      startH: table.height,
    });
  };

  useEffect(() => {
    const onMove = (e) => {
      if (tableDrag.tableId && workspaceRef.current) {
        const workspaceRect = workspaceRef.current.getBoundingClientRect();
        const nextX = snap(e.clientX - workspaceRect.left - tableDrag.offsetX);
        const nextY = snap(e.clientY - workspaceRect.top - tableDrag.offsetY);

        setWorkspaceTables((prev) =>
          prev.map((t) =>
            t.id === tableDrag.tableId
              ? { ...t, x: Math.max(8, nextX), y: Math.max(8, nextY) }
              : t
          )
        );
      }

      if (tableResize.tableId) {
        const deltaX = e.clientX - tableResize.startX;
        const deltaY = e.clientY - tableResize.startY;

        setWorkspaceTables((prev) =>
          prev.map((t) =>
            t.id === tableResize.tableId
              ? {
                  ...t,
                  width: snap(Math.max(MIN_CARD_W, tableResize.startW + deltaX)),
                  height: snap(Math.max(MIN_CARD_H, tableResize.startH + deltaY)),
                }
              : t
          )
        );
      }

      if (joinTypePopup.drag) {
        setJoinTypePopup((prev) => ({
          ...prev,
          x: e.clientX - prev.offsetX,
          y: e.clientY - prev.offsetY,
        }));
      }

      if (joinTypePopup.resize) {
        setJoinTypePopup((prev) => ({
          ...prev,
          width: Math.max(240, e.clientX - prev.x),
          height: Math.max(170, e.clientY - prev.y),
        }));
      }

      if (previewPopup.drag) {
        setPreviewPopup((prev) => ({
          ...prev,
          x: e.clientX - prev.offsetX,
          y: e.clientY - prev.offsetY,
        }));
      }

      if (previewPopup.resize) {
        setPreviewPopup((prev) => ({
          ...prev,
          width: Math.max(620, e.clientX - prev.x),
          height: Math.max(280, e.clientY - prev.y),
        }));
      }
    };

    const onUp = () => {
      if (tableDrag.tableId) {
        setWorkspaceTables((prev) =>
          normalizeWorkspaceLayout(prev, workspaceRef.current, tableDrag.tableId)
        );
      }

      if (tableResize.tableId) {
        setWorkspaceTables((prev) =>
          normalizeWorkspaceLayout(prev, workspaceRef.current, tableResize.tableId)
        );
      }

      setTableDrag({ tableId: null, offsetX: 0, offsetY: 0 });
      setTableResize({ tableId: null, startX: 0, startY: 0, startW: 0, startH: 0 });
      setJoinTypePopup((prev) => ({ ...prev, drag: false, resize: false }));
      setPreviewPopup((prev) => ({ ...prev, drag: false, resize: false }));
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);

    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [
    tableDrag,
    tableResize,
    joinTypePopup.drag,
    joinTypePopup.resize,
    previewPopup.drag,
    previewPopup.resize,
  ]);

  const removeTable = (tableId) => {
    setWorkspaceTables((prev) => prev.filter((t) => t.id !== tableId));
    setJoins((prev) =>
      prev.filter((j) => j.left.tableId !== tableId && j.right.tableId !== tableId)
    );
  };

  const toggleMinimizeTable = (tableId) => {
    setWorkspaceTables((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, minimized: !t.minimized } : t))
    );
  };

  const updateTableSearch = (tableId, search) => {
    setWorkspaceTables((prev) =>
      prev.map((t) => (t.id === tableId ? { ...t, search } : t))
    );
  };
  const addExternalFactorToWorkspaceTable = (tableId, anchorField = "") => {
    const table = workspaceTables.find((t) => t.id === tableId);
    if (!table) return;
    const dateField = detectDateFieldFromRows(table.rows || [], table.columns || []) || anchorField;
    const factorName = window.prompt("External factor name", "weather_condition");
    if (!factorName) return;
    const factorValue = window.prompt("Factor value", "Rain");
    if (!factorValue) return;
    const fromDate = window.prompt("From date (YYYY-MM-DD). Leave blank to apply to all rows", "");
    const toDate = fromDate ? window.prompt("To date (YYYY-MM-DD). Leave blank for same date", fromDate) : "";
    const field = `external_${slugify(factorName) || "factor"}`;
    const nextRows = (table.rows || []).map((row, idx) => {
      const rowDate = dateField ? normalizeDateOnly(row?.[dateField]) : "";
      const inRange = !fromDate || !dateField || (rowDate && rowDate >= fromDate && rowDate <= (toDate || fromDate));
      return { id: row.id ?? idx + 1, ...row, [field]: inRange ? factorValue : `No ${factorValue}` };
    });
    const nextColumns = (table.columns || []).some((c) => c.field === field) ? table.columns : [...(table.columns || []), { field, headerName: toTitle(field) }];
    setWorkspaceTables((prev) => prev.map((t) => t.id === tableId ? { ...t, rows: nextRows, columns: nextColumns } : t));
    setImportedDatasets((prev) => mergeDatasets(prev, [{ ...table, rows: nextRows, columns: nextColumns, source: table.source || "workspace" }]));
  };

  useEffect(() => {
    const recalcLines = () => {
      if (!workspaceRef.current) {
        setLinkLines([]);
        return;
      }

      const workspaceRect = workspaceRef.current.getBoundingClientRect();

      const lines = joins
        .map((join) => {
          const leftFieldEl = fieldRefs.current[`${join.left.tableId}_${join.left.field}`];
          const rightFieldEl = fieldRefs.current[`${join.right.tableId}_${join.right.field}`];

          if (!leftFieldEl || !rightFieldEl) return null;

          const leftRect = leftFieldEl.getBoundingClientRect();
          const rightRect = rightFieldEl.getBoundingClientRect();
          const highlighted = isJoinHighlighted(
            join.id,
            joinPathData,
            activeJoinId,
            hoverJoinId
          );

          return {
            id: join.id,
            highlighted,
            x1: leftRect.left - workspaceRect.left + leftRect.width,
            y1: leftRect.top - workspaceRect.top + leftRect.height / 2,
            x2: rightRect.left - workspaceRect.left,
            y2: rightRect.top - workspaceRect.top + rightRect.height / 2,
            labelX:
              (leftRect.left - workspaceRect.left + leftRect.width + rightRect.left - workspaceRect.left) /
              2,
            labelY:
              (leftRect.top - workspaceRect.top +
                leftRect.height / 2 +
                rightRect.top -
                workspaceRect.top +
                rightRect.height / 2) /
                2 -
              8,
            label: `${join.left.field} = ${join.right.field}`,
          };
        })
        .filter(Boolean);

      setLinkLines(lines);
    };

    recalcLines();
    window.addEventListener("resize", recalcLines);
    return () => window.removeEventListener("resize", recalcLines);
  }, [joins, workspaceTables, activeJoinId, hoverJoinId, joinPathData]);

  const openJoinTypePopup = (joinId, x, y) => {
    const join = joins.find((j) => j.id === joinId);
    if (!join) return;

    setJoinContextMenu({ open: false, joinId: null, x: 0, y: 0 });
    setActiveJoinId(joinId);
    setJoinTypePopup((prev) => ({
      ...prev,
      open: true,
      joinId,
      x,
      y,
      type: join.type || "inner",
    }));
  };

  const openJoinContextMenu = (joinId, x, y) => {
    setJoinContextMenu({ open: true, joinId, x, y });
    setJoinTypePopup((prev) => ({ ...prev, open: false }));
    setActiveJoinId(joinId);
  };

  const removeJoin = (joinId) => {
    setJoins((prev) => prev.filter((j) => j.id !== joinId));
    setJoinContextMenu({ open: false, joinId: null, x: 0, y: 0 });
    if (activeJoinId === joinId) setActiveJoinId(null);
  };

  const applyJoinType = (type) => {
    setJoins((prev) =>
      prev.map((j) => (j.id === joinTypePopup.joinId ? { ...j, type } : j))
    );
    setJoinTypePopup((prev) => ({ ...prev, open: false }));
  };

  const getBestRowsAndColumnsForPreview = () => {
    const fallbackTable = workspaceTables.find((table) => Array.isArray(table.rows) && table.rows.length) || workspaceTables[0];

    if (joins.length > 0) {
      const joinedRows = buildJoinedRows(workspaceTables, joins);
      if (joinedRows.length) {
        const joinedColumns = Object.keys(joinedRows[0] || {}).map((field) => ({ field, headerName: toTitle(field) }));
        return { rows: joinedRows, columns: joinedColumns, title: "Join Preview" };
      }
    }

    if (!fallbackTable) return { rows: [], columns: [], title: "Preview" };
    const rawRows = Array.isArray(fallbackTable.rows) ? fallbackTable.rows : [];
    const baseColumns = Array.isArray(fallbackTable.columns) ? fallbackTable.columns : [];
    const fieldSet = new Set();
    baseColumns.forEach((col) => { if (col?.field) fieldSet.add(col.field); });
    rawRows.slice(0, 100).forEach((row) => Object.keys(row || {}).forEach((field) => fieldSet.add(field)));
    const columns = Array.from(fieldSet).map((field) => {
      const existing = baseColumns.find((col) => col.field === field);
      return { field, headerName: existing?.headerName || toTitle(field) };
    });
    return { rows: rawRows, columns, title: `${fallbackTable.name || "Dataset"} Preview` };
  };

  const openPreviewWithRows = (rows, columns, title) => {
    const safeRows = Array.isArray(rows) ? rows : [];
    const safeColumns = Array.isArray(columns) && columns.length
      ? columns
      : Object.keys(safeRows[0] || {}).map((field) => ({ field, headerName: toTitle(field) }));
    setPreviewRows(safeRows.slice(0, 100).map((row, idx) => ({ id: row?.id ?? idx + 1, ...row })));
    setPreviewColumns(safeColumns);
    setPreviewPopup((prev) => ({ ...prev, open: true, title: title || "Preview" }));
  };

  // Preview works for a single table too
  const previewWorkingData = () => {
    if (!workspaceTables.length) return;
    const preview = getBestRowsAndColumnsForPreview();
    openPreviewWithRows(preview.rows, preview.columns, preview.title);
  };

  const saveWorkingData = () => {
    if (!workspaceTables.length) return;

    const rows = joins.length > 0 ? buildJoinedRows(workspaceTables, joins) : workspaceTables[0]?.rows || [];
    if (!rows.length) return;

    const datasetName = window.prompt(
      "Enter dataset name to save in the left panel:",
      joins.length > 0 ? "joined_output" : workspaceTables[0]?.name || "table_output"
    );
    if (!datasetName) return;

    const dataset = makeDatasetFromRows(
      joins.length > 0 ? "Joined" : workspaceTables[0]?.source || "Workspace",
      datasetName,
      rows
    );

    setImportedDatasets((prev) => mergeDatasets(prev, [dataset]));
    setDataSectionCollapsed(false);
  };

  return (
    <div style={appShellStyle}>
      <div style={pageGridStyle}>
        <div style={sectionCardStyle}>
          <div style={panelHeaderStyle}>
            {!leftPanelCollapsed ? (
              <div>
                <div style={{ fontWeight: 700 }}>Data</div>
                <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>
                  Imported datasets
                </div>
              </div>
            ) : (
              <div
                style={{
                  writingMode: "vertical-rl",
                  transform: "rotate(180deg)",
                  fontWeight: 700,
                }}
              >
                Data
              </div>
            )}
            <button
              onClick={() => setLeftPanelCollapsed((prev) => !prev)}
              style={iconBtnStyle}
            >
              {leftPanelCollapsed ? "⟵" : "⟶"}
            </button>
          </div>

          {!leftPanelCollapsed && (
            <div style={{ padding: 12 }}>
              {importedDatasets.length === 0 ? (
                <div style={blankPanelStyle}>No data imported yet.</div>
              ) : (
                <div style={dataPanelStyle}>
                  <div style={dataHeaderStyle}>
                    <div style={{ fontWeight: 700 }}>Data</div>
                    <button
                      onClick={() => setDataSectionCollapsed((prev) => !prev)}
                      style={miniToggleStyle}
                    >
                      {dataSectionCollapsed ? "+" : "−"}
                    </button>
                  </div>

                  {!dataSectionCollapsed && (
                    <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                      {importedDatasets.map((dataset) => (
                        <div
                          key={dataset.id}
                          draggable
                          onDragStart={(e) => onDatasetDragStart(dataset, e)}
                          style={dataItemStyle}
                          title="Drag into working area"
                        >
                          <div
                            style={{
                              fontWeight: 600,
                              fontSize: 12,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                          >
                            {dataset.name}
                          </div>
                          <div style={{ fontSize: 11, color: "#667085", marginTop: 2 }}>
                            {dataset.source}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div style={{ ...dataPanelStyle, marginTop: 12 }}>
                <div style={dataHeaderStyle}>
                  <div style={{ fontWeight: 700 }}>Insights</div>
                  <button onClick={() => setInsightSectionCollapsed((prev) => !prev)} style={miniToggleStyle}>{insightSectionCollapsed ? "+" : "−"}</button>
                </div>
                {!insightSectionCollapsed && (
                  <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                    {INSIGHT_TILES.map((tile) => (
                      <div key={tile.type} draggable onDragStart={(e) => onInsightDragStart(tile, e)} style={insightItemStyle} title="Drag this insight onto any table in the working panel">
                        <div style={{ fontSize: 18 }}>{tile.icon}</div>
                        <div style={{ fontWeight: 700, fontSize: 12, marginTop: 4 }}>{tile.label}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {mlValidationResults.length > 0 && (
                <div style={{ ...dataPanelStyle, marginTop: 12 }}>
                  <div style={dataHeaderStyle}><div style={{ fontWeight: 700 }}>ML Cross Validation</div><div style={{ fontSize: 11, color: "#667085" }}>Best algorithm</div></div>
                  <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                    {mlValidationResults.map((result) => (<div key={result.targetField} style={modelItemStyle}><div style={{ fontWeight: 700, fontSize: 12 }}>{toTitle(result.targetField)}</div><div style={{ fontSize: 11, color: "#1677ff", marginTop: 4 }}>Best: {result.bestAlgorithm || "N/A"}</div>{(result.leaderboard || []).slice(0, 3).map((row) => (<div key={`${result.targetField}_${row.algorithm}`} style={{ fontSize: 11, color: "#475467", marginTop: 4 }}>{row.algorithm}: {row.displayScore}</div>))}</div>))}
                  </div>
                </div>
              )}
              <div style={{ ...dataPanelStyle, marginTop: 12 }}>
                <div style={dataHeaderStyle}>
                  <div style={{ fontWeight: 700 }}>Models</div>
                  <button
                    onClick={() => setModelSectionCollapsed((prev) => !prev)}
                    style={miniToggleStyle}
                  >
                    {modelSectionCollapsed ? "+" : "−"}
                  </button>
                </div>
                {!modelSectionCollapsed && (
                  <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                    {mlModels.length ? mlModels.map((model) => {
                      const card = makeModelCard(model);
                      return (
                        <div
                          key={card.id}
                          draggable
                          onDragStart={(e) => onModelDragStart(model, e)}
                          style={modelItemStyle}
                          title="Drag this model onto any table in the working panel to create a scored dataset"
                        >
                          <div style={{ fontWeight: 700, fontSize: 12 }}>{card.name}</div>
                          <div style={{ fontSize: 11, color: "#667085", marginTop: 3 }}>{card.datasetName}</div>
                          <div style={{ fontSize: 11, color: "#475467", marginTop: 6 }}>
                            {card.task === "prediction" ? "Prediction" : "Classification"} • Target: {card.targetField}
                          </div>
                          <div style={{ fontSize: 11, color: "#1677ff", marginTop: 4 }}>{card.qualityLabel}</div>
                          <div style={{ fontSize: 11, color: "#667085", marginTop: 4 }}>Predicts: {card.targetField} • Inputs: {card.featureCount}</div>
                        </div>
                      );
                    }) : <div style={blankPanelStyle}>No models trained yet.</div>}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
          {!sourcePanelCollapsed && (
            <div style={sectionCardStyle}>
              <div style={panelHeaderStyle}>
                <div>
                  <div style={{ fontWeight: 700 }}>Connect to a Data Source</div>
                  <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>
                    Import datasets and drag them into the working panel.
                  </div>
                </div>
                <button onClick={() => setSourcePanelCollapsed(true)} style={iconBtnStyle}>
                  −
                </button>
              </div>

              <div style={{ padding: 12 }}>
                <div style={sourceGridStyle}>
                  {SOURCE_OPTIONS.map((option) => {
                    const active = option.key === selectedSource;
                    return (
                      <button
                        key={option.key}
                        onClick={() => openSourcePopup(option.key)}
                        style={{
                          ...sourceMainCardStyle,
                          border: active ? "1px solid #1677ff" : "1px solid #d9e2ef",
                          background: active ? "#eef6ff" : option.placeholder ? "#fcfcfd" : "#fff",
                          opacity: option.placeholder ? 0.92 : 1,
                        }}
                      >
                        <div style={{ fontSize: 22 }}>{option.icon}</div>
                        <div style={{ marginTop: 6, fontWeight: 700, fontSize: 13 }}>
                          {option.title}
                        </div>
                        <div
                          style={{
                            marginTop: 5,
                            fontSize: 11,
                            color: "#667085",
                            lineHeight: 1.35,
                          }}
                        >
                          {option.subtitle}
                        </div>
                        {option.placeholder && (
                          <div style={{ marginTop: 8, fontSize: 11, color: "#98a2b3", fontWeight: 600 }}>
                            Placeholder
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {sourcePanelCollapsed && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div />
              <button onClick={() => setSourcePanelCollapsed(false)} style={secondaryBtnStyle}>
                + Connect to a Data Source
              </button>
            </div>
          )}

          <div style={sectionCardStyle}>
            <div style={panelHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700 }}>Main Working Panel</div>
                <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>
                  Drag table items from the left panel. Preview works for a single table or joined tables.
                </div>
              </div>
            </div>

            <div style={{ padding: 14 }}>
              <div style={mlTrainingPanelStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontWeight: 700 }}>ML Training</div>
                    <div style={{ marginTop: 4, fontSize: 12, color: "#667085", lineHeight: 1.45 }}>
                      Train prediction or classification models directly from the prepared working dataset. Once trained, models appear in the left Models panel and can be dragged onto datasets.
                    </div>
                  </div>
                  <div style={{ display: "grid", gap: 8, minWidth: 210 }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}>
                      <input type="checkbox" checked={mlConfig.enabled} onChange={(e) => handleMlEnableChange(e.target.checked)} />
                      Enable ML training
                    </label>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "#475467" }}>
                      <input type="checkbox" checked={mlConfig.crossValidate} disabled={!mlConfig.enabled} onChange={(e) => setMlConfig((prev) => ({ ...prev, crossValidate: e.target.checked }))} />
                      Cross validate algorithms
                    </label>
                  </div>
                </div>
                {mlConfig.enabled && (
                  <div style={{ marginTop: 12, borderTop: "1px solid #eaecf0", paddingTop: 10 }}>
                    {!workingDataset.rows.length ? (
                      <div style={blankPanelStyle}>Add a table to the working panel before configuring ML training.</div>
                    ) : (
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                        <div style={{ fontSize: 12, color: "#475467", lineHeight: 1.5 }}>
                          Dataset: <strong>{selectedMlTrainingDataset.name}</strong> • Rows: {(selectedMlTrainingDataset.rows || []).length} • Fields: {(selectedMlTrainingDataset.columns || []).length}<br />
                          ML type: <strong>{mlSelectedTask ? toTitle(mlSelectedTask) : "Not selected"}</strong> • Target field: <strong>{mlConfig.targets[0] ? toTitle(mlConfig.targets[0]) : "Not selected"}</strong>
                        </div>
                        <button type="button" onClick={() => setMlModelPopupOpen(true)} style={secondaryBtnStyle}>
                          Configure / Train model
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              {joins.length > 0 && (
                <div
                  style={{
                    marginBottom: 12,
                    border: "1px solid #e4e7ec",
                    borderRadius: 12,
                    background: "#fcfcfd",
                    padding: 10,
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>Join Chain Preview</div>
                  <div style={{ display: "grid", gap: 6 }}>
                    {joinPathData.paths.map((path, idx) => (
                      <button
                        key={idx}
                        onMouseEnter={() => setHoverJoinId(path.joinIds[0] || null)}
                        onMouseLeave={() => setHoverJoinId(null)}
                        onClick={() => setActiveJoinId(path.joinIds[0] || null)}
                        style={{ ...contextMenuBtnStyle, border: "1px solid #e4e7ec" }}
                      >
                        {path.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div ref={workspaceRef} onDragOver={allowDrop} onDrop={onWorkspaceDrop} style={workspaceDropZoneStyle}>
                <svg style={linkSvgStyle}>
                  {linkLines.map((line) => (
                    <g key={line.id}>
                      <line
                        x1={line.x1}
                        y1={line.y1}
                        x2={line.x2}
                        y2={line.y2}
                        stroke={line.highlighted ? "#ff7a00" : "#1677ff"}
                        strokeWidth={line.highlighted ? 3 : 2}
                      />
                    </g>
                  ))}
                </svg>

                {linkLines.map((line) => (
                  <button
                    key={`btn_${line.id}`}
                    onClick={() => openJoinTypePopup(line.id, line.labelX, line.labelY)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      openJoinContextMenu(line.id, e.clientX, e.clientY);
                    }}
                    onMouseEnter={() => setHoverJoinId(line.id)}
                    onMouseLeave={() => setHoverJoinId(null)}
                    style={{
                      ...linkLabelStyle,
                      left: line.labelX,
                      top: line.labelY,
                      borderColor: line.highlighted ? "#ff7a00" : "#91caff",
                      color: line.highlighted ? "#ff7a00" : "#1677ff",
                    }}
                  >
                    {line.label}
                  </button>
                ))}

                {workspaceTables.map((table) => {
                  const visibleColumns = table.columns.filter((col) =>
                    col.headerName.toLowerCase().includes((table.search || "").toLowerCase())
                  );

                  return (
                    <div
                      key={table.id}
                      ref={(el) => {
                        if (el) tableRefs.current[table.id] = el;
                      }}
                      onDragOver={allowDrop}
                      onDrop={(e) => applyDroppedAssistantCardToWorkspaceTable(table.id, e)}
                      style={{
                        ...tableCardStyle,
                        position: "absolute",
                        left: table.x,
                        top: table.y,
                        width: table.width,
                        height: table.minimized ? 58 : table.height,
                        zIndex: 1,
                      }}
                    >
                      <div onMouseDown={(e) => startTableDrag(table.id, e)} style={tableCardHeaderStyle}>
                        <div>
                          <div style={{ fontWeight: 700 }}>{table.name}</div>
                          <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>
                            {table.source}
                          </div>
                        </div>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={() => toggleMinimizeTable(table.id)}
                            style={miniToggleStyle}
                          >
                            {table.minimized ? "+" : "−"}
                          </button>
                          <button
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={() => removeTable(table.id)}
                            style={miniToggleStyle}
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {!table.minimized && (
                        <>
                          <div style={{ marginTop: 8, marginBottom: 8 }}>
                            <input
                              placeholder="Search fields"
                              value={table.search || ""}
                              onMouseDown={(e) => e.stopPropagation()}
                              onChange={(e) => updateTableSearch(table.id, e.target.value)}
                              style={inputStyle}
                            />
                          </div>

                          <div
                            style={{
                              display: "grid",
                              gap: 8,
                              maxHeight: `calc(100% - 118px)`,
                              overflow: "auto",
                            }}
                          >
                            {visibleColumns.map((col) => (
                              <div
                                key={`${table.id}_${col.field}`}
                                ref={(el) => {
                                  if (el) fieldRefs.current[`${table.id}_${col.field}`] = el;
                                }}
                                draggable
                                onDragStart={(e) => onFieldDragStart(table, col.field, e)}
                                onDragOver={allowDrop}
                                onDrop={(e) => onFieldDrop(table, col.field, e)}
                                onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); addExternalFactorToWorkspaceTable(table.id, col.field); }}
                                title="Drag to join. Right-click to add an external factor by date."
                                style={fieldChipStyle}
                              >
                                {col.headerName}
                              </div>
                            ))}
                          </div>

                          <div onMouseDown={(e) => startTableResize(table.id, e)} style={resizeHandleStyle} />
                        </>
                      )}
                    </div>
                  );
                })}
              </div>

              {workspaceTables.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: 10,
                    marginTop: 16,
                    flexWrap: "wrap",
                  }}
                >
                  <button onClick={previewWorkingData} style={secondaryBtnStyle}>
                    Preview Data
                  </button>
                  <button onClick={saveWorkingData} style={secondaryBtnStyle}>
                    Save Data
                  </button>
                  <button onClick={navigateToPlaygroundSelection} style={primaryBtnStyle}>
                    Choose your playground
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {joinContextMenu.open && (
        <div style={{ ...contextMenuStyle, left: joinContextMenu.x, top: joinContextMenu.y }}>
          <button onClick={() => removeJoin(joinContextMenu.joinId)} style={contextMenuBtnStyle}>
            Remove Join
          </button>
        </div>
      )}
      {previewTransformMenu.open && (
        <div style={{ ...contextMenuStyle, left: previewTransformMenu.x, top: previewTransformMenu.y }} onClick={(e) => e.stopPropagation()}>
          <div style={{ padding: "8px 10px", fontSize: 11, color: "#667085", fontWeight: 700 }}>
            Transform {previewTransformMenu.headerName}
          </div>
          <button onClick={() => applyPreviewTransformation("encoding")} style={contextMenuBtnStyle}>Apply encoding</button>
          <button onClick={() => applyPreviewTransformation("scaling")} style={contextMenuBtnStyle}>Apply min-max scaling</button>
          <button onClick={() => applyPreviewTransformation("trim")} style={contextMenuBtnStyle}>Clean: trim spaces</button>
          <button onClick={() => applyPreviewTransformation("lower")} style={contextMenuBtnStyle}>Clean: lowercase</button>
          <button onClick={() => applyPreviewTransformation("upper")} style={contextMenuBtnStyle}>Clean: uppercase</button>
          <button onClick={() => applyPreviewTransformation("title")} style={contextMenuBtnStyle}>Clean: title case</button>
          <button onClick={() => applyPreviewTransformation("fillMissing")} style={contextMenuBtnStyle}>Clean: fill missing</button>
          <button onClick={() => removePreviewField(previewTransformMenu.field)} style={{ ...contextMenuBtnStyle, color: "#d92d20" }}>Remove field</button>
        </div>
      )}

      {joinTypePopup.open && (
        <div
          style={{
            ...floatingPopupStyle,
            left: joinTypePopup.x,
            top: joinTypePopup.y,
            width: joinTypePopup.width,
            height: joinTypePopup.height,
          }}
        >
          <div
            onMouseDown={(e) =>
              setJoinTypePopup((prev) => ({
                ...prev,
                drag: true,
                offsetX: e.clientX - prev.x,
                offsetY: e.clientY - prev.y,
              }))
            }
            style={floatingPopupHeaderStyle}
          >
            <div style={{ fontWeight: 700 }}>Join Type</div>
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setJoinTypePopup((prev) => ({ ...prev, open: false }))}
              style={miniToggleStyle}
            >
              ✕
            </button>
          </div>

          <div style={{ padding: 12, display: "grid", gap: 8 }}>
            {[
              { value: "inner", label: "Inner Join" },
              { value: "left", label: "Left Join" },
              { value: "right", label: "Right Join" },
              { value: "full", label: "Full Join" },
            ].map((opt) => (
              <button key={opt.value} onClick={() => applyJoinType(opt.value)} style={secondaryBtnStyle}>
                {opt.label}
              </button>
            ))}
          </div>

          <div
            onMouseDown={() => setJoinTypePopup((prev) => ({ ...prev, resize: true }))}
            style={resizeHandleStyle}
          />
        </div>
      )}

      {previewPopup.open && (
        <div
          style={{
            ...floatingPopupStyle,
            left: previewPopup.x,
            top: previewPopup.y,
            width: previewPopup.width,
            height: previewPopup.height,
          }}
        >
          <div
            onMouseDown={(e) =>
              setPreviewPopup((prev) => ({
                ...prev,
                drag: true,
                offsetX: e.clientX - prev.x,
                offsetY: e.clientY - prev.y,
              }))
            }
            style={floatingPopupHeaderStyle}
          >
            <div style={{ fontWeight: 700 }}>{previewPopup.title || "Preview"}</div>
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onClick={() => setPreviewPopup((prev) => ({ ...prev, open: false }))}
              style={miniToggleStyle}
            >
              ✕
            </button>
          </div>

          <div style={{ padding: 12, height: `calc(100% - 48px)`, overflow: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: "#667085" }}>Grid preview: edit cells directly, add fields, right-click field headers to remove fields, clean data, encode, or scale.</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button onClick={addPreviewField} style={secondaryBtnStyle}>Add Field</button>
                <button onClick={savePreviewDataAsDataset} style={secondaryBtnStyle}>Save Preview as Dataset</button>
              </div>
            </div>
            {previewRows.length && previewColumns.length ? (
              <table style={previewTableStyle}>
                <thead>
                  <tr>
                    {previewColumns.map((col) => (
                      <th key={col.field} style={previewThStyle} onContextMenu={(e) => openPreviewTransformMenu(col.field, col.headerName, e)} title="Right-click for add/remove/clean/encode/scale options">
                        {col.headerName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, idx) => (
                    <tr key={idx}>
                      {previewColumns.map((col) => (
                        <td key={`${idx}_${col.field}`} style={previewTdStyle}>
                          <input value={String(row[col.field] ?? "")} onChange={(e) => updatePreviewCell(idx, col.field, e.target.value)} style={previewCellInputStyle} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div style={blankPanelStyle}>No preview rows are available. Please import or drag a dataset with rows into the working panel, or check join keys if this is a joined preview.</div>
            )}
          </div>

          <div
            onMouseDown={() => setPreviewPopup((prev) => ({ ...prev, resize: true }))}
            style={resizeHandleStyle}
          />
        </div>
      )}

      {false && playgroundPopupOpen && (
        <div style={backdropStyle}>
          <div style={{ ...modalStyle, width: "min(820px, 94vw)" }}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>Choose your playground</div>
                <div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>
                  Select what you want to do next.
                </div>
              </div>
              <button onClick={() => setPlaygroundPopupOpen(false)} style={iconBtnStyle}>
                ✕
              </button>
            </div>
            <div style={mlConfigPanelStyle}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                <div>
                  <div style={{ fontWeight: 700 }}>Background ML models</div>
                  <div style={{ marginTop: 4, fontSize: 12, color: "#667085", lineHeight: 1.45 }}>
                    Optionally train prediction or classification models before opening a playground. The training runs silently and the trained model cards can be dragged onto datasets like operation cards. Enable cross validation to compare algorithms and show the best result in the left sidebar.
                  </div>
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600 }}><input type="checkbox" checked={mlConfig.enabled} onChange={(e) => handleMlEnableChange(e.target.checked)} />Enable</label>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12, fontWeight: 600, color: "#475467" }}><input type="checkbox" checked={mlConfig.crossValidate} disabled={!mlConfig.enabled} onChange={(e) => setMlConfig((prev) => ({ ...prev, crossValidate: e.target.checked }))} />Cross validate algorithms</label>
                </div>
              </div>
              {mlConfig.enabled && (
                <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
                  {!workingDataset.rows.length ? (
                    <div style={blankPanelStyle}>Add a table to the working panel before enabling model training.</div>
                  ) : (
                    <div style={{ border: "1px solid #d9e2ef", borderRadius: 12, padding: 12, background: "#fff" }}>
                      <div style={{ fontSize: 12, color: "#475467", lineHeight: 1.5 }}>
                        Dataset: <strong>{selectedMlTrainingDataset.name}</strong> • Rows: {(selectedMlTrainingDataset.rows || []).length} • Fields: {(selectedMlTrainingDataset.columns || []).length}
                      </div>
                      <div style={{ marginTop: 8, fontSize: 12, color: "#667085" }}>
                        ML type: <strong>{mlSelectedTask ? toTitle(mlSelectedTask) : "Not selected"}</strong> • Target field: <strong>{mlConfig.targets[0] ? toTitle(mlConfig.targets[0]) : "Not selected"}</strong>
                      </div>
                      <button type="button" onClick={() => setMlModelPopupOpen(true)} style={{ ...secondaryBtnStyle, marginTop: 10 }}>
                        Configure ML model setup
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={playgroundTileGridStyle}>
              <button onClick={() => handlePlaygroundSelection("visualization")} style={playgroundTileStyle}>
                <div style={{ fontSize: 30 }}>📊</div>
                <div style={{ marginTop: 10, fontWeight: 700, fontSize: 15 }}>Build a visualization</div>
                <div style={playgroundTileDescriptionStyle}>Create charts and visual stories from your data.</div>
              </button>
              <button
                onClick={() => handlePlaygroundSelection("analysis")}
                style={{ ...playgroundTileStyle, border: "1px solid #1677ff", background: "#eef6ff" }}
              >
                <div style={{ fontSize: 30 }}>🧠</div>
                <div style={{ marginTop: 10, fontWeight: 700, fontSize: 15 }}>Perform a data analysis</div>
                <div style={playgroundTileDescriptionStyle}>Open the Aggregation page and continue with data analysis.</div>
              </button>
              <button onClick={() => handlePlaygroundSelection("ai-flow-builder")} style={playgroundTileStyle}>
                <div style={{ fontSize: 30 }}>⚡</div>
                <div style={{ marginTop: 10, fontWeight: 700, fontSize: 15 }}>AI Flow Builder</div>
                <div style={playgroundTileDescriptionStyle}>Design AI-assisted workflows and orchestration flows.</div>
              </button>
            </div>
          </div>
        </div>
      )}
      {mlModelPopupOpen && (
        <div style={backdropStyle}>
          <div style={{ ...modalStyle, width: "min(860px, 96vw)" }}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>Select ML type</div>
                <div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>
                  Select a model type first. Then choose one target field and remove any training input fields that should not be used.
                </div>
              </div>
              <button onClick={() => setMlModelPopupOpen(false)} style={iconBtnStyle}>✕</button>
            </div>
            {!(selectedMlTrainingDataset.rows || []).length ? (
              <div style={blankPanelStyle}>Import or save a dataset before configuring ML models.</div>
            ) : (
              <div style={{ display: "grid", gap: 14 }}>
                <div style={externalFactorPanelStyle}>
                  <label style={fieldLabelStyle}>Training dataset</label>
                  <select value={selectedMlTrainingDataset.id || ""} onChange={(e) => selectMlTrainingDataset(e.target.value)} style={inputStyle}>
                    {mlTrainingDatasetOptions.map((dataset) => (
                      <option key={dataset.id} value={dataset.id}>{dataset.name} • {dataset.rows?.length || 0} rows</option>
                    ))}
                  </select>
                  <div style={{ marginTop: 6, fontSize: 11, color: "#667085" }}>All datasets from the left Data sidebar are available here. Trained models will be added to the left Models panel.</div>
                </div>
                <div style={mlModelTileGridStyle}>
                  {ML_MODEL_TILES.map((tile) => {
                    const active = mlSelectedTask === tile.task;
                    return (
                      <button
                        key={tile.task}
                        type="button"
                        onClick={() => selectMlModelTask(tile.task)}
                        style={{
                          ...mlModelTileStyle,
                          border: active ? "1px solid #1677ff" : "1px solid #d9e2ef",
                          background: active ? "#eef6ff" : "#fff",
                        }}
                      >
                        <div style={{ fontSize: 28 }}>{tile.icon}</div>
                        <div style={{ marginTop: 8, fontWeight: 800 }}>{tile.title}</div>
                        <div style={{ marginTop: 6, fontSize: 12, color: "#667085", lineHeight: 1.4 }}>{tile.subtitle}</div>
                      </button>
                    );
                  })}
                </div>
                {mlSelectedTask ? (
                  <div style={{ border: "1px solid #d9e2ef", borderRadius: 14, padding: 12, background: "#fff", display: "grid", gap: 12 }}>
                    <div style={{ fontSize: 12, color: "#475467" }}>
                      Dataset: <strong>{selectedMlTrainingDataset.name}</strong> • Model type: <strong>{toTitle(mlSelectedTask)}</strong>
                    </div>
                    <div>
                      <label style={fieldLabelStyle}>Target field</label>
                      <select value={mlConfig.targets[0] || ""} onChange={(e) => selectMlTargetField(e.target.value)} style={inputStyle}>
                        <option value="">Select target field</option>
                        {mlFieldOptions.map((fieldInfo) => (
                          <option key={fieldInfo.field} value={fieldInfo.field}>{fieldInfo.headerName}</option>
                        ))}
                      </select>
                    </div>
                    <div style={externalFactorPanelStyle}>
                      <div style={{ fontSize: 12, fontWeight: 700 }}>External factors for ML training</div>
                      <div style={{ marginTop: 4, fontSize: 11, color: "#667085", lineHeight: 1.4 }}>
                        Select optional date-linked events. For now, random but deterministic values are generated row-wise and automatically associated with the detected sales/date field before training.
                      </div>
                      <div style={externalFactorGridStyle}>
                        {EXTERNAL_FACTOR_OPTIONS.map((factor) => (
                          <label key={factor.key} style={externalFactorOptionStyle}>
                            <input type="checkbox" checked={mlExternalFactors.includes(factor.key)} onChange={() => toggleMlExternalFactor(factor.key)} />
                            <span>{factor.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    {mlConfig.targets[0] ? (
                      <div style={{ borderTop: "1px solid #eaecf0", paddingTop: 10 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 700 }}>Training input fields</div>
                            <div style={{ marginTop: 4, fontSize: 11, color: "#667085" }}>These fields will be used to train the model. Click × to remove unnecessary fields.</div>
                          </div>
                          <button type="button" onClick={() => resetMlFeaturesForTarget(mlConfig.targets[0])} style={{ ...miniToggleStyle, fontSize: 11 }}>Reset</button>
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10, maxHeight: 170, overflow: "auto" }}>
                          {(mlConfig.featureFieldsByTarget?.[mlConfig.targets[0]] || getDefaultFeatureFieldsForTarget(mlConfig.targets[0])).map((featureField) => (
                            <span key={`${mlConfig.targets[0]}_${featureField}`} style={featureChipStyle}>
                              {toTitle(featureField)}
                              <button type="button" onClick={() => removeMlFeatureForTarget(mlConfig.targets[0], featureField)} style={featureRemoveBtnStyle} title="Remove from training">×</button>
                            </span>
                          ))}
                          {!(mlConfig.featureFieldsByTarget?.[mlConfig.targets[0]] || getDefaultFeatureFieldsForTarget(mlConfig.targets[0])).length && (
                            <span style={{ fontSize: 11, color: "#d92d20" }}>No input fields selected. Reset or select another target.</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={blankPanelStyle}>Select a target field to show training input fields.</div>
                    )}
                  </div>
                ) : (
                  <div style={blankPanelStyle}>Select an ML type above to continue.</div>
                )}
              </div>
            )}
            <div style={modalFooterStyle}>
              <button type="button" onClick={() => setMlModelPopupOpen(false)} style={secondaryBtnStyle}>Done</button>
              <button
                type="button"
                onClick={handleTrainMlModelNow}
                disabled={!mlConfig.enabled || !mlSelectedTask || !mlConfig.targets[0] || !(selectedMlTrainingDataset.rows || []).length}
                style={{ ...primaryBtnStyle, opacity: (!mlConfig.enabled || !mlSelectedTask || !mlConfig.targets[0] || !(selectedMlTrainingDataset.rows || []).length) ? 0.55 : 1 }}
              >
                Train model
              </button>
            </div>
          </div>
        </div>
      )}
      {configPopupOpen && (
        <div style={backdropStyle}>
          <div style={modalStyle}>
            <div style={modalHeaderStyle}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 18 }}>
                  {selectedSourceMeta?.title || "Source"} Connection Details
                </div>
                <div style={{ marginTop: 4, color: "#667085", fontSize: 13 }}>
                  Fill connection details for the selected source, then preview or import.
                </div>
              </div>
              <button onClick={() => setConfigPopupOpen(false)} style={iconBtnStyle}>
                ✕
              </button>
            </div>

            <div
              style={{
                border: "1px solid #e5e7eb",
                borderRadius: 14,
                padding: 14,
                background: "#fcfcfd",
              }}
            >
              {selectedSource === "csv" && (
                <div>
                  <div style={sectionTitleStyle}>CSV Import Settings</div>
                  <div style={{ marginBottom: 14 }}>
                    <label style={fieldLabelStyle}>Select one or more local CSV files</label>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      multiple
                      onChange={handleCsvFilesSelected}
                      style={{ ...inputStyle, padding: 8, marginTop: 6 }}
                    />
                    <div style={{ marginTop: 8, fontSize: 12, color: "#667085" }}>
                      {csvFileEntries.length > 0
                        ? `${csvFileEntries.length} file(s) selected: ${csvFileEntries.map((x) => x.fileName).join(", ")}`
                        : "No local CSV files selected yet."}
                    </div>
                  </div>
                  <div style={formGridStyle}>
                    <InputField
                      label="Selected File(s)"
                      value={csvConfig.fileName}
                      onChange={(v) => setCsvConfig((prev) => ({ ...prev, fileName: v }))}
                      fullWidth
                    />
                    <InputField
                      label="Delimiter"
                      value={csvConfig.delimiter}
                      onChange={(v) => setCsvConfig((prev) => ({ ...prev, delimiter: v }))}
                    />
                    <SelectField
                      label="Header Row"
                      value={csvConfig.hasHeader ? "yes" : "no"}
                      onChange={(v) =>
                        setCsvConfig((prev) => ({ ...prev, hasHeader: v === "yes" }))
                      }
                      options={[
                        { value: "yes", label: "Yes" },
                        { value: "no", label: "No" },
                      ]}
                    />
                    <SelectField
                      label="Encoding"
                      value={csvConfig.encoding}
                      onChange={(v) => setCsvConfig((prev) => ({ ...prev, encoding: v }))}
                      options={[
                        { value: "UTF-8", label: "UTF-8" },
                        { value: "UTF-16", label: "UTF-16" },
                        { value: "ISO-8859-1", label: "ISO-8859-1" },
                      ]}
                    />
                    <InputField
                      label="Target Stage Table"
                      value={csvConfig.targetTable}
                      onChange={(v) => setCsvConfig((prev) => ({ ...prev, targetTable: v }))}
                      fullWidth
                    />
                  </div>
                </div>
              )}

              {selectedSource === "oracle" && (
                <div>
                  <div style={sectionTitleStyle}>Oracle Connection Settings</div>
                  <div style={formGridStyle}>
                    <InputField
                      label="Connection Name"
                      value={oracleConfig.connectionName}
                      onChange={(v) =>
                        setOracleConfig((prev) => ({ ...prev, connectionName: v }))
                      }
                    />
                    <InputField
                      label="Host"
                      value={oracleConfig.host}
                      onChange={(v) => setOracleConfig((prev) => ({ ...prev, host: v }))}
                    />
                    <InputField
                      label="Port"
                      value={oracleConfig.port}
                      onChange={(v) => setOracleConfig((prev) => ({ ...prev, port: v }))}
                    />
                    <InputField
                      label="Service Name"
                      value={oracleConfig.serviceName}
                      onChange={(v) =>
                        setOracleConfig((prev) => ({ ...prev, serviceName: v }))
                      }
                    />
                    <InputField
                      label="Schema"
                      value={oracleConfig.schema}
                      onChange={(v) => setOracleConfig((prev) => ({ ...prev, schema: v }))}
                    />
                    <InputField
                      label="Table / View"
                      value={oracleConfig.tableName}
                      onChange={(v) =>
                        setOracleConfig((prev) => ({ ...prev, tableName: v }))
                      }
                    />
                    <InputField
                      label="Username"
                      value={oracleConfig.username}
                      onChange={(v) =>
                        setOracleConfig((prev) => ({ ...prev, username: v }))
                      }
                    />
                    <InputField
                      label="Password"
                      value={oracleConfig.password}
                      onChange={(v) =>
                        setOracleConfig((prev) => ({ ...prev, password: v }))
                      }
                      type="password"
                    />
                  </div>
                </div>
              )}

              {selectedSource === "s3" && (
                <div>
                  <div style={sectionTitleStyle}>S3 Connection Settings</div>
                  <div style={formGridStyle}>
                    <InputField
                      label="Connection Name"
                      value={s3Config.connectionName}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, connectionName: v }))}
                    />
                    <InputField
                      label="Bucket"
                      value={s3Config.bucket}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, bucket: v }))}
                    />
                    <InputField
                      label="Region"
                      value={s3Config.region}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, region: v }))}
                    />
                    <InputField
                      label="Folder Path"
                      value={s3Config.folderPath}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, folderPath: v }))}
                    />
                    <InputField
                      label="Object Name"
                      value={s3Config.objectName}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, objectName: v }))}
                    />
                    <SelectField
                      label="Format"
                      value={s3Config.format}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, format: v }))}
                      options={[
                        { value: "parquet", label: "Parquet" },
                        { value: "csv", label: "CSV" },
                        { value: "json", label: "JSON" },
                      ]}
                    />
                    <InputField
                      label="Access Key"
                      value={s3Config.accessKey}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, accessKey: v }))}
                    />
                    <InputField
                      label="Secret Key"
                      value={s3Config.secretKey}
                      onChange={(v) => setS3Config((prev) => ({ ...prev, secretKey: v }))}
                      type="password"
                    />
                  </div>
                </div>
              )}
            </div>

            <div style={modalFooterStyle}>
              <button onClick={handleConnect} style={secondaryBtnStyle}>
                Connect
              </button>
              <button
                onClick={handlePreviewSourceData}
                style={{ ...secondaryBtnStyle, opacity: selectedSourceMeta?.placeholder || (selectedSource === "csv" && csvFileEntries.length === 0) ? 0.55 : 1 }}
                disabled={selectedSourceMeta?.placeholder || (selectedSource === "csv" && csvFileEntries.length === 0)}
              >
                Preview Data
              </button>
              <button
                onClick={handleImport}
                style={{ ...primaryBtnStyle, opacity: selectedSourceMeta?.placeholder || (selectedSource === "csv" && csvFileEntries.length === 0) ? 0.55 : 1 }}
                disabled={selectedSourceMeta?.placeholder || (selectedSource === "csv" && csvFileEntries.length === 0)}
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InputField({ label, value, onChange, fullWidth = false, type = "text" }) {
  return (
    <div style={{ display: "grid", gap: 6, gridColumn: fullWidth ? "1 / -1" : "auto" }}>
      <label style={fieldLabelStyle}>{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle} />
    </div>
  );
}

function SelectField({ label, value, onChange, options, fullWidth = false }) {
  return (
    <div style={{ display: "grid", gap: 6, gridColumn: fullWidth ? "1 / -1" : "auto" }}>
      <label style={fieldLabelStyle}>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle}>
        {options.map((opt) => (
          <option key={`${label}_${opt.value}`} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function snap(v) {
  return Math.round(v / GRID_SIZE) * GRID_SIZE;
}

function toTitle(v) {
  return String(v || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (s) => s.toUpperCase());
}

function inferColumns(rows = []) {
  const first = rows[0] || {};
  return Object.keys(first).map((field) => ({
    field,
    headerName: toTitle(field),
  }));
}

function slugify(v) {
  return String(v || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

function makeDatasetFromRows(source, name, rows) {
  return {
    id: `${slugify(name)}_${Date.now()}`,
    name,
    source,
    rows,
    columns: inferColumns(rows),
  };
}

function mergeModels(existing, incoming) {
  const map = new Map();
  [...existing, ...incoming].forEach((model) => {
    if (!model) return;
    const key = `${model.datasetName || "dataset"}__${model.targetField || "target"}__${model.task || "task"}`;
    map.set(key, model);
  });
  return Array.from(map.values());
}

function mergeDatasets(existing, incoming) {
  const map = new Map();
  [...existing, ...incoming].forEach((d) => {
    if (!d) return;
    const dedupeKey = `${d.name || d.id || "dataset"}__${d.source || "source"}`;
    map.set(dedupeKey, d);
  });
  return Array.from(map.values());
}

function prefixRow(tableName, row) {
  const out = {};
  Object.keys(row || {}).forEach((k) => {
    out[`${tableName}_${k}`] = row[k];
  });
  return out;
}

function dedupeRows(rows) {
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    const key = JSON.stringify(row);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(row);
    }
  }
  return out;
}

function splitCsvLine(line, delimiter = ",") {
  const out = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  out.push(current.trim());
  return out;
}

function parseValueGuess(value) {
  const trimmed = String(value ?? "").trim();
  if (trimmed === "") return "";
  if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === "true";
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

function parseCsvFileText(content, fileName, options = {}) {
  const delimiter = options.delimiter || ",";
  const hasHeader = options.hasHeader !== false;
  const lines = String(content || "")
  .replace(/^\uFEFF/, "")
  .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  if (!lines.length) {
    return {
      fileName,
      datasetName: fileName.replace(/\.csv$/i, ""),
      rows: [],
      columns: [],
    };
  }

  const first = splitCsvLine(lines[0], delimiter);
  const headers = hasHeader
    ? first.map((h, idx) => slugify(h) || `column_${idx + 1}`)
    : first.map((_, idx) => `column_${idx + 1}`);

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const rows = dataLines.map((line, rowIdx) => {
    const cells = splitCsvLine(line, delimiter);
    const row = {};
    headers.forEach((header, colIdx) => {
      row[header] = parseValueGuess(cells[colIdx] ?? "");
    });
    row.id = rowIdx + 1;
    return row;
  });

  return {
    fileName,
    datasetName: slugify(fileName.replace(/\.csv$/i, "")) || fileName.replace(/\.csv$/i, ""),
    rows,
    columns: inferColumns(rows),
  };
}

function buildCsvDemoDatasets(sourceLabel, csvConfig) {
  const orders = [
    { order_id: 1001, customer_id: "C001", product_id: "P100", order_date: "2026-05-01", region: "North", sales_amount: 1200, quantity: 2 },
    { order_id: 1002, customer_id: "C002", product_id: "P101", order_date: "2026-05-02", region: "West", sales_amount: 850, quantity: 1 },
    { order_id: 1003, customer_id: "C003", product_id: "P100", order_date: "2026-05-03", region: "South", sales_amount: 2300, quantity: 4 },
    { order_id: 1004, customer_id: "C001", product_id: "P102", order_date: "2026-05-03", region: "East", sales_amount: 400, quantity: 1 },
  ];

  const customers = [
    { customer_id: "C001", customer_name: "Alpha Retail", city: "Delhi", segment: "Enterprise" },
    { customer_id: "C002", customer_name: "Beta Stores", city: "Mumbai", segment: "SMB" },
    { customer_id: "C003", customer_name: "Gamma Traders", city: "Chennai", segment: "Enterprise" },
    { customer_id: "C004", customer_name: "Delta Mart", city: "Pune", segment: "Mid-Market" },
  ];

  const baseName = (csvConfig?.targetTable || "csv_upload").replace(/^stg_/i, "");

  return [
    makeDatasetFromRows(sourceLabel, `${baseName}_orders`, orders),
    makeDatasetFromRows(sourceLabel, `${baseName}_customers`, customers),
  ];
}

function buildOracleDemoDataset(sourceLabel, oracleConfig) {
  const products = [
    { product_id: "P100", product_name: "Laptop", category: "Electronics", unit_price: 600 },
    { product_id: "P101", product_name: "Monitor", category: "Electronics", unit_price: 250 },
    { product_id: "P102", product_name: "Keyboard", category: "Accessories", unit_price: 40 },
    { product_id: "P103", product_name: "Phone", category: "Electronics", unit_price: 890 },
  ];

  const name =
    oracleConfig?.tableName?.trim()?.toLowerCase() === "sales_fact"
      ? "sales_fact_products"
      : `${slugify(oracleConfig?.tableName || "oracle_table")}`;

  return makeDatasetFromRows(sourceLabel, name, products);
}

function buildS3DemoDataset(sourceLabel, s3Config) {
  const campaigns = [
    { campaign_id: "M001", channel: "Google", country: "IN", spend: 12000, clicks: 2300, campaign_date: "2026-05-01" },
    { campaign_id: "M002", channel: "Meta", country: "IN", spend: 9800, clicks: 1700, campaign_date: "2026-05-02" },
    { campaign_id: "M003", channel: "LinkedIn", country: "US", spend: 15200, clicks: 1200, campaign_date: "2026-05-03" },
  ];

  const objectBase = (s3Config?.objectName || "campaign_metrics").split(".")[0];
  return makeDatasetFromRows(sourceLabel, objectBase, campaigns);
}

function rectanglesOverlap(a, b) {
  return !(a.x + a.width < b.x || b.x + b.width < a.x || a.y + a.height < b.y || b.y + b.height < a.y);
}

function placeWithoutOverlap(existingTables, newTable, workspaceEl) {
  const workspaceWidth = workspaceEl?.clientWidth || 1200;
  const workspaceHeight = workspaceEl?.clientHeight || 720;

  let candidate = { ...newTable };
  let attempts = 0;

  while (attempts < 200) {
    const collides = existingTables.some((t) =>
      rectanglesOverlap(
        { x: candidate.x, y: candidate.y, width: candidate.width, height: candidate.height },
        { x: t.x, y: t.y, width: t.width, height: t.height }
      )
    );

    if (!collides) return candidate;

    candidate.x += 40;
    if (candidate.x + candidate.width > workspaceWidth - 20) {
      candidate.x = 24;
      candidate.y += 60;
    }
    if (candidate.y + candidate.height > workspaceHeight - 20) {
      candidate.y = 24;
    }
    attempts += 1;
  }

  return candidate;
}

function normalizeWorkspaceLayout(tables, workspaceEl, activeTableId = null) {
  if (!workspaceEl) return tables;

  const maxW = workspaceEl.clientWidth || 1200;
  const maxH = workspaceEl.clientHeight || 720;

  let adjusted = [...tables].map((t) => ({
    ...t,
    x: Math.max(8, Math.min(t.x, maxW - t.width - 8)),
    y: Math.max(8, Math.min(t.y, maxH - Math.max(t.minimized ? 58 : t.height, 58) - 8)),
  }));

  const active = adjusted.find((t) => t.id === activeTableId);
  if (!active) return adjusted;

  adjusted = adjusted.map((t) => {
    if (t.id === activeTableId) return t;

    let cur = { ...t };
    let tries = 0;
    while (
      rectanglesOverlap(
        { x: active.x, y: active.y, width: active.width, height: active.minimized ? 58 : active.height },
        { x: cur.x, y: cur.y, width: cur.width, height: cur.minimized ? 58 : cur.height }
      ) &&
      tries < 60
    ) {
      cur.x += 40;
      if (cur.x + cur.width > maxW - 8) {
        cur.x = 8;
        cur.y += 60;
      }
      if (cur.y + cur.height > maxH - 8) {
        cur.y = 8;
      }
      tries += 1;
    }
    return cur;
  });

  return adjusted;
}

function buildJoinPathData(joins) {
  if (!joins.length) return { paths: [] };

  const grouped = [];
  const visited = new Set();

  for (const join of joins) {
    if (visited.has(join.id)) continue;

    const queue = [join];
    const component = [];
    const tableSet = new Set();

    while (queue.length) {
      const j = queue.shift();
      if (!j || visited.has(j.id)) continue;
      visited.add(j.id);
      component.push(j);
      tableSet.add(j.left.tableName);
      tableSet.add(j.right.tableName);

      joins.forEach((other) => {
        if (visited.has(other.id)) return;
        const touching =
          other.left.tableId === j.left.tableId ||
          other.left.tableId === j.right.tableId ||
          other.right.tableId === j.left.tableId ||
          other.right.tableId === j.right.tableId;
        if (touching) queue.push(other);
      });
    }

    grouped.push({
      joinIds: component.map((j) => j.id),
      label: Array.from(tableSet).join(" → "),
    });
  }

  return { paths: grouped };
}

function isJoinHighlighted(joinId, joinPathData, activeJoinId, hoverJoinId) {
  if (hoverJoinId === joinId || activeJoinId === joinId) return true;
  const hoveredPath = joinPathData.paths.find((p) => p.joinIds.includes(hoverJoinId));
  if (hoveredPath?.joinIds.includes(joinId)) return true;
  const activePath = joinPathData.paths.find((p) => p.joinIds.includes(activeJoinId));
  if (activePath?.joinIds.includes(joinId)) return true;
  return false;
}

function flipJoinType(type) {
  if (type === "left") return "right";
  if (type === "right") return "left";
  return type;
}

function buildJoinedRows(workspaceTables, joins) {
  if (!workspaceTables.length) return [];
  if (!joins.length) {
    const t = workspaceTables[0];
    return t.rows.map((r) => prefixRow(t.name, r));
  }

  const tableMap = new Map(workspaceTables.map((t) => [t.id, t]));
  const firstTable = workspaceTables[0];

  let resultRows = firstTable.rows.map((row) => prefixRow(firstTable.name, row));
  const includedTableIds = new Set([firstTable.id]);

  let pending = [...joins];
  let safety = 0;

  while (pending.length && safety < 20) {
    safety += 1;
    let progressed = false;
    const nextPending = [];

    for (const join of pending) {
      const leftIncluded = includedTableIds.has(join.left.tableId);
      const rightIncluded = includedTableIds.has(join.right.tableId);

      if (leftIncluded && !rightIncluded) {
        const rightTable = tableMap.get(join.right.tableId);
        resultRows = joinResultWithNewTable({
          baseRows: resultRows,
          newTable: rightTable,
          baseTableName: join.left.tableName,
          baseField: join.left.field,
          newField: join.right.field,
          joinType: join.type,
        });
        includedTableIds.add(join.right.tableId);
        progressed = true;
      } else if (!leftIncluded && rightIncluded) {
        const leftTable = tableMap.get(join.left.tableId);
        resultRows = joinResultWithNewTable({
          baseRows: resultRows,
          newTable: leftTable,
          baseTableName: join.right.tableName,
          baseField: join.right.field,
          newField: join.left.field,
          joinType: flipJoinType(join.type),
        });
        includedTableIds.add(join.left.tableId);
        progressed = true;
      } else if (leftIncluded && rightIncluded) {
        progressed = true;
      } else {
        nextPending.push(join);
      }
    }

    if (!progressed) break;
    pending = nextPending;
  }

  return dedupeRows(resultRows);
}

function joinResultWithNewTable({ baseRows, newTable, baseTableName, baseField, newField, joinType }) {
  if (!newTable) return baseRows;

  const newRows = newTable.rows || [];
  const prefixedEmptyNew = prefixRow(newTable.name, {});

  const keyToNewRows = new Map();
  newRows.forEach((r) => {
    const key = r[newField];
    if (!keyToNewRows.has(key)) keyToNewRows.set(key, []);
    keyToNewRows.get(key).push(r);
  });

  const merged = [];
  const matchedRightKeys = new Set();

  baseRows.forEach((base) => {
    const baseKey = base[`${baseTableName}_${baseField}`];
    const matches = keyToNewRows.get(baseKey) || [];

    if (matches.length) {
      matches.forEach((m) => {
        matchedRightKeys.add(JSON.stringify(m));
        merged.push({
          ...base,
          ...prefixRow(newTable.name, m),
        });
      });
    } else if (joinType === "left" || joinType === "full") {
      merged.push({
        ...base,
        ...prefixedEmptyNew,
      });
    }
  });

  if (joinType === "right" || joinType === "full") {
    const emptyBase = {};
    Object.keys(baseRows[0] || {}).forEach((k) => {
      emptyBase[k] = "";
    });

    newRows.forEach((r) => {
      const found = matchedRightKeys.has(JSON.stringify(r));
      if (!found) {
        merged.push({
          ...emptyBase,
          ...prefixRow(newTable.name, r),
        });
      }
    });
  }

  return merged;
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
function hashSeed(value) {
  return String(value || "").split("").reduce((sum, ch, idx) => sum + ch.charCodeAt(0) * (idx + 1), 0);
}
function deterministicFactorValue(factor, dateKey, index = 0) {
  const values = factor?.values || [""];
  if (!values.length) return "";
  const key = `${factor.key}_${dateKey}_${index}`;
  return values[Math.abs(hashSeed(key)) % values.length];
}
function cleanTextValue(value, type) {
  const text = String(value ?? "");
  if (type === "trim") return text.trim();
  if (type === "lower") return text.toLowerCase();
  if (type === "upper") return text.toUpperCase();
  if (type === "title") return text.toLowerCase().replace(/\w/g, (m) => m.toUpperCase());
  return text;
}
function uniqueColumns(columns = []) {
  const seen = new Set();
  return columns.filter((col) => {
    if (!col?.field || seen.has(col.field)) return false;
    seen.add(col.field);
    return true;
  });
}

const appShellStyle = {
  minHeight: "100vh",
  background: "#f8fafc",
  padding: 16,
  fontFamily: "Segoe UI, Arial, sans-serif",
  color: "#101828",
};

const pageGridStyle = {
  display: "grid",
  gridTemplateColumns: "280px 1fr",
  gap: 16,
  alignItems: "start",
};

const sectionCardStyle = {
  background: "#fff",
  border: "1px solid #eaecf0",
  borderRadius: 18,
  boxShadow: "0 10px 30px rgba(16,24,40,0.06)",
  overflow: "hidden",
};

const panelHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 12,
  borderBottom: "1px solid #eaecf0",
  padding: "14px 16px",
  background: "#fcfcfd",
};

const iconBtnStyle = {
  border: "1px solid #d0d5dd",
  borderRadius: 10,
  padding: "6px 10px",
  cursor: "pointer",
  background: "#fff",
};

const primaryBtnStyle = {
  border: "1px solid #1677ff",
  background: "#1677ff",
  color: "#fff",
  borderRadius: 10,
  padding: "10px 14px",
  cursor: "pointer",
  fontWeight: 600,
};

const secondaryBtnStyle = {
  border: "1px solid #d0d5dd",
  background: "#fff",
  color: "#344054",
  borderRadius: 10,
  padding: "10px 14px",
  cursor: "pointer",
  fontWeight: 600,
};

const sourceGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
  gap: 10,
};

const sourceMainCardStyle = {
  textAlign: "left",
  borderRadius: 12,
  padding: 10,
  minHeight: 118,
  cursor: "pointer",
  transition: "all 0.2s ease",
};

const playgroundTileGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 14,
};
const playgroundTileStyle = {
  textAlign: "left",
  borderRadius: 16,
  border: "1px solid #d9e2ef",
  background: "#fff",
  padding: 18,
  minHeight: 180,
  cursor: "pointer",
  boxShadow: "0 8px 20px rgba(15,23,42,0.06)",
};
const playgroundTileDescriptionStyle = {
  marginTop: 8,
  fontSize: 12,
  color: "#667085",
  lineHeight: 1.5,
};
const insightItemStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 12,
  padding: 10,
  background: "#fff",
  cursor: "grab",
};

const modelItemStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 12,
  padding: 10,
  background: "#fff",
  cursor: "grab",
};

const mlConfigPanelStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 16,
  background: "#fcfcfd",
  padding: 14,
};
const mlTrainingPanelStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 16,
  background: "#fcfcfd",
  padding: 14,
  marginBottom: 14,
};

const mlFieldGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 10,
  maxHeight: 260,
  overflow: "auto",
};

const mlFieldItemStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 12,
  padding: 10,
};
const mlModelTileGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 12,
};
const mlModelTileStyle = {
  textAlign: "left",
  borderRadius: 16,
  padding: 16,
  minHeight: 135,
  cursor: "pointer",
  boxShadow: "0 8px 20px rgba(15,23,42,0.06)",
};
const externalFactorPanelStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 14,
  padding: 12,
  background: "#fcfcfd",
};
const externalFactorGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 8,
  marginTop: 10,
};
const externalFactorOptionStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  border: "1px solid #eaecf0",
  borderRadius: 10,
  padding: "8px 10px",
  background: "#fff",
  fontSize: 12,
  fontWeight: 600,
  color: "#344054",
};

const blankPanelStyle = {
  border: "1px dashed #d0d5dd",
  borderRadius: 12,
  padding: 16,
  color: "#667085",
  fontSize: 13,
  background: "#fcfcfd",
};

const dataPanelStyle = {
  border: "1px solid #eaecf0",
  borderRadius: 14,
  padding: 10,
  background: "#fcfcfd",
};

const dataHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
};

const dataItemStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 12,
  padding: 10,
  background: "#fff",
  cursor: "grab",
};

const miniToggleStyle = {
  border: "1px solid #d0d5dd",
  background: "#fff",
  borderRadius: 8,
  padding: "4px 8px",
  cursor: "pointer",
};
const featureChipStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  border: "1px solid #b7d7ff",
  borderRadius: 999,
  padding: "5px 8px",
  background: "#eef6ff",
  color: "#164c96",
  fontSize: 11,
  fontWeight: 600,
};
const featureRemoveBtnStyle = {
  border: "none",
  background: "transparent",
  color: "#d92d20",
  cursor: "pointer",
  fontWeight: 800,
  padding: 0,
  lineHeight: 1,
};

const workspaceDropZoneStyle = {
  position: "relative",
  minHeight: 720,
  border: "1px dashed #cbd5e1",
  borderRadius: 16,
  background:
    `linear-gradient(0deg, rgba(248,250,252,0.95), rgba(248,250,252,0.95)), linear-gradient(90deg, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(rgba(148,163,184,0.12) 1px, transparent 1px)`,
  backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`,
  overflow: "hidden",
};

const tableCardStyle = {
  background: "#fff",
  border: "1px solid #d9e2ef",
  borderRadius: 16,
  padding: 10,
  boxShadow: "0 10px 24px rgba(15,23,42,0.08)",
  overflow: "hidden",
};

const tableCardHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: 10,
  cursor: "grab",
  paddingBottom: 8,
  borderBottom: "1px solid #edf2f7",
};

const inputStyle = {
  width: "100%",
  border: "1px solid #d0d5dd",
  borderRadius: 10,
  padding: "9px 10px",
  outline: "none",
  fontSize: 13,
  background: "#fff",
  boxSizing: "border-box",
};

const fieldChipStyle = {
  border: "1px solid #d9e2ef",
  borderRadius: 10,
  padding: "8px 10px",
  background: "#f8fbff",
  cursor: "grab",
  fontSize: 13,
  userSelect: "none",
};

const resizeHandleStyle = {
  position: "absolute",
  right: 8,
  bottom: 8,
  width: 14,
  height: 14,
  cursor: "nwse-resize",
  background:
    "linear-gradient(135deg, transparent 0 45%, #98a2b3 45% 55%, transparent 55% 70%, #98a2b3 70% 80%, transparent 80% 100%)",
};

const linkSvgStyle = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  pointerEvents: "none",
  overflow: "visible",
};

const linkLabelStyle = {
  position: "absolute",
  transform: "translate(-50%, -50%)",
  background: "#fff",
  border: "1px solid #91caff",
  borderRadius: 999,
  padding: "4px 10px",
  fontSize: 11,
  cursor: "pointer",
  boxShadow: "0 6px 14px rgba(22,119,255,0.12)",
};

const contextMenuStyle = {
  position: "fixed",
  zIndex: 2000,
  background: "#fff",
  border: "1px solid #d0d5dd",
  borderRadius: 12,
  boxShadow: "0 18px 40px rgba(16,24,40,0.15)",
  padding: 6,
};

const contextMenuBtnStyle = {
  width: "100%",
  textAlign: "left",
  border: "none",
  background: "#fff",
  borderRadius: 10,
  padding: "10px 12px",
  cursor: "pointer",
};

const floatingPopupStyle = {
  position: "fixed",
  zIndex: 1900,
  background: "#fff",
  border: "1px solid #d0d5dd",
  borderRadius: 16,
  boxShadow: "0 30px 70px rgba(16,24,40,0.2)",
  overflow: "hidden",
};

const floatingPopupHeaderStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  padding: "10px 12px",
  borderBottom: "1px solid #eaecf0",
  background: "#f8fafc",
};

const previewTableStyle = {
  width: "100%",
  borderCollapse: "collapse",
  fontSize: 12,
};

const previewThStyle = {
  textAlign: "left",
  padding: 10,
  borderBottom: "1px solid #e5e7eb",
  background: "#f8fafc",
  position: "sticky",
  top: 0,
};

const previewTdStyle = {
  padding: 6,
  borderBottom: "1px solid #f1f5f9",
};
const previewCellInputStyle = {
  width: "100%",
  border: "1px solid transparent",
  background: "transparent",
  padding: "6px 8px",
  borderRadius: 8,
  fontSize: 12,
  boxSizing: "border-box",
};

const backdropStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(15,23,42,0.35)",
  display: "grid",
  placeItems: "center",
  zIndex: 1800,
  padding: 20,
};

const modalStyle = {
  width: "min(980px, 96vw)",
  background: "#fff",
  borderRadius: 20,
  border: "1px solid #eaecf0",
  boxShadow: "0 40px 90px rgba(16,24,40,0.25)",
  padding: 18,
  display: "grid",
  gap: 16,
};

const modalHeaderStyle = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: 12,
};

const formGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: 12,
};

const fieldLabelStyle = {
  fontSize: 12,
  fontWeight: 600,
  color: "#344054",
};

const sectionTitleStyle = {
  fontSize: 14,
  fontWeight: 700,
  marginBottom: 12,
};

const modalFooterStyle = {
  display: "flex",
  justifyContent: "flex-end",
  gap: 10,
  flexWrap: "wrap",
};
