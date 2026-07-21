import React from "react";

const AGG_FUNCTIONS = [
  { value: "avg", label: "Average" },
  { value: "sum", label: "Sum" },
  { value: "count", label: "Count" },
  { value: "min", label: "Min" },
  { value: "max", label: "Max" },
];

export default function AggregationOperationCard({
  widget,
  columnDefs = [],
  onHeaderMouseDown,
  onChangeFunc,
  onMeasureDrop,
  onGroupDrop,
  onRemoveGroup,
  onClear,
  onRun,
  onMinimize,
  onRemove,
  containerStyle,
}) {
  return (
    <div style={{ ...cardShellStyle, ...containerStyle }}>
      <div onMouseDown={onHeaderMouseDown} style={cardHeaderStyle}>
        <div style={{ display: "grid", gap: 2 }}>
          <div style={{ fontWeight: 700 }}>Aggregation</div>
          {widget?.sourceDatasetName ? <div style={{ fontSize: 11, color: "#667085" }}>Source dataset: {widget.sourceDatasetName}</div> : null}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={onMinimize} style={iconBtnStyle}>{widget?.minimized ? "▢" : "—"}</button>
          <button type="button" onClick={onRemove} style={iconBtnStyle}>✕</button>
        </div>
      </div>

      {!widget?.minimized && (
        <div style={{ padding: 12 }}>
          <div style={{ marginBottom: 12 }}>
            <label style={fieldLabelStyle}>Aggregation Type</label>
            <select value={widget?.func || "avg"} onChange={(e) => onChangeFunc?.(e.target.value)} style={inputStyle}>
              {AGG_FUNCTIONS.map((f) => (
                <option key={f.value} value={f.value}>{f.label}</option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: 12 }}>
            <div style={sectionLabelStyle}>Measure field {widget?.func === "count" ? "(optional for count)" : "(required)"}</div>
            <DropZone onDrop={onMeasureDrop}>
              {widget?.measureField ? <FieldChip label={getHeaderName(widget.measureField, columnDefs)} /> : <div style={dropHintStyle}>Drag one column header here</div>}
            </DropZone>
          </div>

          <div style={{ marginBottom: 12 }}>
            <div style={sectionLabelStyle}>Group By fields</div>
            <DropZone onDrop={onGroupDrop}>
              {widget?.groupByFields?.length ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {widget.groupByFields.map((field) => (
                    <div key={field} style={groupChipStyle}>
                      <span>{getHeaderName(field, columnDefs)}</span>
                      <button type="button" onClick={() => onRemoveGroup?.(field)} style={clearChipBtnStyle}>×</button>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={dropHintStyle}>Drag one or more column headers here</div>
              )}
            </DropZone>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={onClear} style={secondaryBtnStyle}>Clear Fields</button>
            <button type="button" onClick={onRun} style={primaryBtnStyle}>Run</button>
          </div>
        </div>
      )}
    </div>
  );
}

function DropZone({ onDrop, children }) {
  return <div onDragOver={(e) => e.preventDefault()} onDrop={onDrop} style={dropZoneStyle}>{children}</div>;
}

function FieldChip({ label }) {
  return <div style={fieldChipStyle}>{label}</div>;
}

function getHeaderName(field, columnDefs) {
  return columnDefs.find((c) => c.field === field)?.headerName || field;
}

const cardShellStyle = { width: "100%", minWidth: 0, maxWidth: "100%", border: "1px solid #dbe8ff", borderRadius: 16, overflow: "hidden", background: "#fff", boxShadow: "0 10px 24px rgba(28,67,120,0.10)" };
const cardHeaderStyle = { padding: "10px 12px", background: "linear-gradient(180deg, #f8fbff 0%, #eef6ff 100%)", borderBottom: "1px solid #e5efff", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, cursor: "default" };
const fieldLabelStyle = { display: "block", fontSize: 13, marginBottom: 6, color: "#444" };
const sectionLabelStyle = { fontSize: 13, fontWeight: 700, marginBottom: 8 };
const inputStyle = { width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #ccc", boxSizing: "border-box" };
const dropZoneStyle = { minHeight: 76, border: "2px dashed #91caff", background: "#f6fbff", borderRadius: 12, padding: 12, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" };
const dropHintStyle = { color: "#666", fontSize: 13, lineHeight: 1.4 };
const fieldChipStyle = { padding: "6px 10px", borderRadius: 999, background: "#e6f4ff", border: "1px solid #91caff", fontSize: 13 };
const groupChipStyle = { display: "inline-flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: 999, background: "#e6f4ff", border: "1px solid #91caff", fontSize: 13 };
const clearChipBtnStyle = { border: "none", background: "transparent", cursor: "pointer", fontWeight: 700, color: "#555" };
const primaryBtnStyle = { padding: "8px 12px", borderRadius: 8, border: "1px solid #1677ff", background: "#1677ff", color: "white", cursor: "pointer" };
const secondaryBtnStyle = { padding: "8px 12px", borderRadius: 8, border: "1px solid #ccc", background: "white", cursor: "pointer" };
const iconBtnStyle = { width: 30, height: 30, borderRadius: 8, border: "1px solid #d0d7e2", background: "white", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" };
