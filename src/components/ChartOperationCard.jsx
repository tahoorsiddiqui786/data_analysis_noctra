import React, { useMemo } from "react";

const DEFAULT_COLORS = ["#1677ff", "#52c41a", "#faad14", "#ff7a00", "#722ed1", "#13c2c2", "#eb2f96", "#2f54eb"];

export default function ChartOperationCard({
  widget,
  categoricalColumns = [],
  numericColumns = [],
  availableFilterValues = {},
  onHeaderMouseDown,
  onChangeChartType,
  onChangeCategoryField,
  onChangeMeasureField,
  onChangeAggFunc,
  onChangeTopN,
  onChangeColor,
  onAddFilterField,
  onRemoveFilterField,
  onToggleFilterValue,
  onClearFilters,
  onRun,
  onMinimize,
  onRemove,
  containerStyle,
}) {
  const measureRequired = widget?.aggFunc !== "count";
  const allColumns = useMemo(() => {
    const map = new Map();
    [...categoricalColumns, ...numericColumns].forEach((col) => {
      if (!col?.field) return;
      map.set(col.field, col);
    });
    return Array.from(map.values());
  }, [categoricalColumns, numericColumns]);

  const selectedColor = widget?.color || DEFAULT_COLORS[0];
  const activeFilterFields = widget?.filterFields || [];
  const selectedFilterValues = widget?.selectedFilterValues || {};

  const handleFieldDrop = (kind, e) => {
    e.preventDefault();
    e.stopPropagation();
    let field = "";
    try {
      const json = e.dataTransfer.getData("application/json");
      if (json) field = JSON.parse(json).field || "";
    } catch {
      field = "";
    }
    if (!field) field = e.dataTransfer.getData("text/plain") || "";
    if (!field) return;
    if (kind === "category") return onChangeCategoryField?.(field);
    if (kind === "measure") return onChangeMeasureField?.(field);
    if (kind === "filter") return onAddFilterField?.(field);
  };

  const renderDropZone = ({ label, value, hint, kind, accent = "#1677ff" }) => (
    <div>
      <label style={fieldLabelStyle}>{label}</label>
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleFieldDrop(kind, e)} style={{ ...dropZoneStyle, borderColor: value ? accent : "#d0d5dd", background: value ? "#f8fbff" : "#fff" }}>
        <div style={{ fontWeight: 600, color: value ? "#165dff" : "#475467" }}>{value || hint}</div>
        <div style={{ fontSize: 12, color: "#667085" }}>Drag a field header and drop it here</div>
      </div>
    </div>
  );

  return (
    <div style={{ ...cardShellStyle, ...containerStyle }}>
      <div style={cardHeaderStyle} onMouseDown={onHeaderMouseDown}>
        <div style={{ display: "grid", gap: 2 }}>
          <div style={{ fontWeight: 700 }}>Charting</div>
          {widget?.sourceDatasetName ? <div style={{ fontSize: 11, color: "#667085" }}>Source dataset: {widget.sourceDatasetName}</div> : null}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={(e) => { e.stopPropagation(); onMinimize?.(); }} style={iconBtnStyle}>{widget?.minimized ? "▢" : "—"}</button>
          <button type="button" onClick={(e) => { e.stopPropagation(); onRemove?.(); }} style={iconBtnStyle}>✕</button>
        </div>
      </div>

      {!widget?.minimized && (
        <div style={{ padding: 12, display: "grid", gap: 12 }}>
          <div>
            <label style={fieldLabelStyle}>Chart Type</label>
            <div style={typeTileWrapStyle}>
              {[
                { value: "bar", label: "Vertical", icon: "📊" },
                { value: "horizontal-bar", label: "Horizontal", icon: "📉" },
                { value: "pie", label: "Pie", icon: "🥧" },
              ].map((opt) => {
                const active = (widget?.chartType || "bar") === opt.value;
                return (
                  <button key={opt.value} onClick={() => onChangeChartType?.(opt.value)} style={{ ...typeTileStyle, borderColor: active ? "#1677ff" : "#d0d5dd", background: active ? "#eef6ff" : "#fff", color: active ? "#165dff" : "#344054" }}>
                    <div>{opt.icon}</div>
                    <div style={{ marginTop: 4 }}>{opt.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={twoColGridStyle}>
            <div>
              <label style={fieldLabelStyle}>Aggregation</label>
              <select value={widget?.aggFunc || "count"} onChange={(e) => onChangeAggFunc?.(e.target.value)} style={inputStyle}>
                <option value="count">Count</option>
                <option value="sum">Sum</option>
                <option value="avg">Average</option>
                <option value="min">Min</option>
                <option value="max">Max</option>
              </select>
            </div>
            <div>
              <label style={fieldLabelStyle}>Top N Categories</label>
              <input type="number" min="1" max="50" value={widget?.topN || 8} onChange={(e) => onChangeTopN?.(e.target.value)} style={inputStyle} />
            </div>
          </div>

          {renderDropZone({ label: "Category Field", value: widget?.categoryField, hint: "Drop category field here", kind: "category" })}
          {renderDropZone({ label: `Measure Field ${measureRequired ? "(required)" : "(optional for count)"}`, value: widget?.measureField, hint: "Drop numeric field here", kind: "measure", accent: "#52c41a" })}

          <div>
            <label style={fieldLabelStyle}>Chart Color</label>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {DEFAULT_COLORS.map((color) => {
                const active = selectedColor === color;
                return <button key={color} onClick={() => onChangeColor?.(color)} title={color} style={{ ...colorSwatchStyle, background: color, outline: active ? "2px solid #101828" : "none", outlineOffset: 2 }} />;
              })}
              <input type="color" value={selectedColor} onChange={(e) => onChangeColor?.(e.target.value)} style={colorPickerStyle} />
            </div>
          </div>

          <div>
            <label style={fieldLabelStyle}>Field Filters</label>
            <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleFieldDrop("filter", e)} style={filterDropAreaStyle}>
              <div style={{ fontWeight: 600, color: "#344054" }}>Drop a field here to add it as a chart filter</div>
              <div style={{ fontSize: 12, color: "#667085" }}>Filters help you interactively slice the chart after it is built.</div>
            </div>
            {activeFilterFields.length > 0 && (
              <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
                {activeFilterFields.map((field) => {
                  const values = Array.isArray(availableFilterValues[field]) ? availableFilterValues[field] : [];
                  const selected = Array.isArray(selectedFilterValues[field]) ? selectedFilterValues[field] : [];
                  const title = allColumns.find((col) => col.field === field)?.headerName || field;
                  return (
                    <div key={field} style={filterCardStyle}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <div style={{ fontWeight: 600 }}>{title}</div>
                        <button type="button" onClick={() => onRemoveFilterField?.(field)} style={miniBtnStyle}>Remove</button>
                      </div>
                      <div style={filterChipWrapStyle}>
                        {values.length === 0 ? (
                          <div style={{ color: "#667085", fontSize: 12 }}>No values available yet.</div>
                        ) : values.map((value) => {
                          const active = selected.includes(value);
                          return (
                            <button key={String(value)} type="button" onClick={() => onToggleFilterValue?.(field, value)} style={{ ...filterChipStyle, background: active ? "#eef6ff" : "#fff", borderColor: active ? "#1677ff" : "#d0d5dd", color: active ? "#165dff" : "#344054" }}>
                              {String(value)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
                <button type="button" onClick={onClearFilters} style={secondaryBtnStyle}>Clear All Filters</button>
              </div>
            )}
          </div>

          <div style={infoStyle}>Run the chart to create a new visual output cell automatically when the chart is started from a data grid. If the operation is run on an existing visual cell, that visual cell is updated directly.</div>
          <button type="button" onClick={onRun} style={primaryBtnStyle}>Run Chart</button>
        </div>
      )}
    </div>
  );
}

const cardShellStyle = { width: "100%", minWidth: 0, maxWidth: "100%", background: "#fff", border: "1px solid #d9e2ef", borderRadius: 16, boxShadow: "0 16px 40px rgba(15,23,42,0.12)", overflow: "hidden" };
const cardHeaderStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "10px 12px", borderBottom: "1px solid #eaecf0", background: "#f8fafc", cursor: "default" };
const fieldLabelStyle = { display: "block", fontSize: 13, marginBottom: 6, color: "#344054", fontWeight: 600 };
const inputStyle = { width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d0d5dd", boxSizing: "border-box", fontSize: 13, background: "#fff" };
const dropZoneStyle = { minHeight: 72, borderRadius: 12, border: "1px dashed #d0d5dd", padding: 12, display: "grid", alignContent: "center" };
const filterDropAreaStyle = { borderRadius: 12, border: "1px dashed #d0d5dd", padding: 12, background: "#fcfcfd" };
const twoColGridStyle = { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 };
const typeTileWrapStyle = { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 10 };
const typeTileStyle = { border: "1px solid #d0d5dd", borderRadius: 12, padding: "10px 8px", background: "#fff", cursor: "pointer", textAlign: "center" };
const colorSwatchStyle = { width: 22, height: 22, borderRadius: 999, border: "none", cursor: "pointer" };
const colorPickerStyle = { width: 34, height: 28, padding: 0, border: "1px solid #d0d5dd", borderRadius: 8, background: "#fff", cursor: "pointer" };
const filterCardStyle = { border: "1px solid #eaecf0", borderRadius: 12, padding: 10, background: "#fff" };
const filterChipWrapStyle = { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 };
const filterChipStyle = { border: "1px solid #d0d5dd", borderRadius: 999, padding: "6px 10px", background: "#fff", cursor: "pointer", fontSize: 12 };
const primaryBtnStyle = { padding: "9px 14px", borderRadius: 8, border: "1px solid #1677ff", background: "#1677ff", color: "white", cursor: "pointer", fontWeight: 600 };
const secondaryBtnStyle = { padding: "8px 12px", borderRadius: 8, border: "1px solid #d0d5dd", background: "white", color: "#344054", cursor: "pointer", fontWeight: 600 };
const miniBtnStyle = { padding: "6px 10px", borderRadius: 8, border: "1px solid #d0d5dd", background: "white", color: "#344054", cursor: "pointer", fontSize: 12 };
const iconBtnStyle = { width: 30, height: 30, borderRadius: 8, border: "1px solid #d0d7e2", background: "white", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" };
const infoStyle = { padding: 10, borderRadius: 10, border: "1px solid #dbe8ff", background: "#f7fbff", color: "#33507a", fontSize: 12, lineHeight: 1.6 };
