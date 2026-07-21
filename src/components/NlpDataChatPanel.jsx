import React, { useEffect, useMemo, useRef, useState } from "react";

const QUICK_PROMPTS = [
  "How many rows are there?",
  "List columns",
  "Show top 5 rows",
  "Average sales",
  "Sum revenue by region",
  "Top 5 products by sales",
  "Unique values in status",
  "Use result data",
];

export default function NlpDataChatPanel({
  loadedDataset,
  displayedRows = [],
  visibleColumns = [],
  resultRowData = [],
  resultColumnDefs = [],
  resultTitle = "",
  resultKind = "",
  onStatus,
  onApplyResult,
}) {
  const [messages, setMessages] = useState(() => [
    {
      id: 1,
      role: "assistant",
      text:
        "Ask questions in plain English. After each result, you will get chip-like actions to move it to the main window.",
    },
  ]);
  const [input, setInput] = useState("");
  const [preferredContext, setPreferredContext] = useState("main");
  const bottomRef = useRef(null);

  const mainColumns = useMemo(
    () => visibleColumns.map((c) => ({ field: c.field, headerName: c.headerName || c.field })),
    [visibleColumns]
  );
  const resultColumns = useMemo(
    () => resultColumnDefs.map((c) => ({ field: c.field, headerName: c.headerName || c.field })),
    [resultColumnDefs]
  );

  const activeContext = useMemo(() => {
    if (preferredContext === "result" && resultRowData.length && resultColumns.length) {
      return {
        key: "result",
        label: resultTitle || (resultKind ? `Result (${resultKind})` : "Result"),
        rows: resultRowData,
        columns: resultColumns,
      };
    }
    return {
      key: "main",
      label: loadedDataset?.name || "Main Dataset",
      rows: displayedRows,
      columns: mainColumns,
    };
  }, [preferredContext, resultRowData, resultColumns, resultTitle, resultKind, loadedDataset, displayedRows, mainColumns]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(() => {
    if (preferredContext === "result" && (!resultRowData.length || !resultColumns.length)) {
      setPreferredContext("main");
    }
  }, [preferredContext, resultRowData.length, resultColumns.length]);

  const moveToMainWindow = (resultPayload, enableChartFeed) => {
    if (!resultPayload || typeof onApplyResult !== "function") return;
    onApplyResult({
      ...resultPayload,
      pushToMainWindow: true,
      enableChartFeed,
      status: enableChartFeed
        ? "Chat answer moved to main window. Result rows can also feed chart generation."
        : "Chat answer moved to main window.",
    });
    onStatus?.(enableChartFeed ? "Chat result moved to main window with chart feed enabled." : "Chat result moved to main window.");
  };

  const handleSend = () => {
    const question = input.trim();
    if (!question) return;

    const userMsg = { id: Date.now(), role: "user", text: question };
    const response = answerQuestion(question, {
      preferredContext,
      setPreferredContext,
      main: {
        label: loadedDataset?.name || "Main Dataset",
        rows: displayedRows,
        columns: mainColumns,
      },
      result: {
        label: resultTitle || (resultKind ? `Result (${resultKind})` : "Result"),
        rows: resultRowData,
        columns: resultColumns,
      },
    });

    setMessages((prev) => [...prev, userMsg, { id: Date.now() + 1, role: "assistant", ...response }]);
    setInput("");
    onStatus?.(`Data chat answered using ${response.contextLabel || activeContext.label}.`);
  };

  return (
    <div style={shellStyle}>
      <div style={topMetaStyle}>
        <div style={contextPillStyle(activeContext.key === "result")}>
          {activeContext.key === "result" ? "Result Data" : "Main Data"}
        </div>
        <div style={{ fontSize: 12, color: "#667085" }}>
          {activeContext.rows.length} rows • {activeContext.columns.length} columns
        </div>
      </div>

      <div style={promptWrapStyle}>
        {QUICK_PROMPTS.map((prompt) => (
          <button key={prompt} type="button" onClick={() => setInput(prompt)} style={quickPromptStyle}>
            {prompt}
          </button>
        ))}
      </div>

      <div style={messagePaneStyle}>
        {messages.map((msg) => (
          <div key={msg.id} style={msg.role === "user" ? userWrapStyle : assistantWrapStyle}>
            <div style={msg.role === "user" ? userBubbleStyle : assistantBubbleStyle}>
              <div style={{ whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{msg.text}</div>
              {Array.isArray(msg.tableColumns) && msg.tableColumns.length > 0 && Array.isArray(msg.tableRows) && msg.tableRows.length > 0 && (
                <div style={miniTableWrapStyle}>
                  <table style={miniTableStyle}>
                    <thead>
                      <tr>
                        {msg.tableColumns.map((col) => (
                          <th key={col} style={miniThStyle}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {msg.tableRows.map((row, idx) => (
                        <tr key={idx}>
                          {msg.tableColumns.map((col) => (
                            <td key={col} style={miniTdStyle}>{formatValue(row[col])}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {msg.role === "assistant" && msg.resultPayload && (
                <div style={chipRowStyle}>
                  <button
                    type="button"
                    style={chipBtnStyle}
                    onClick={() => moveToMainWindow(msg.resultPayload, false)}
                  >
                    Move to Main Window
                  </button>
                  <button
                    type="button"
                    style={chipPrimaryBtnStyle}
                    onClick={() => moveToMainWindow(msg.resultPayload, true)}
                  >
                    Move to Main Window + Enable Chart Feed
                  </button>
                </div>
              )}

              {msg.contextLabel && (
                <div style={{ marginTop: 8, fontSize: 11, color: "#667085" }}>
                  Answered using: {msg.contextLabel}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div style={composerStyle}>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your data in plain English…"
          rows={3}
          style={textareaStyle}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        <div style={footerRowStyle}>
          <div style={{ fontSize: 11, color: "#667085" }}>
            Enter to send • Shift+Enter for new line
          </div>
          <button type="button" onClick={handleSend} style={sendBtnStyle}>Send</button>
        </div>
      </div>
    </div>
  );
}

function answerQuestion(question, ctx) {
  const q = String(question || "").trim();
  const lower = q.toLowerCase();

  if ((/use\s+result/.test(lower) || /switch\s+to\s+result/.test(lower)) && ctx.result.rows.length && ctx.result.columns.length) {
    ctx.setPreferredContext("result");
    return buildResponse({
      text: `Okay — I will use ${ctx.result.label} for the next questions.`,
      contextLabel: ctx.result.label,
      title: "Chat Context Updated",
      rows: [{ message: `Using ${ctx.result.label}` }],
      columns: [{ field: "message", headerName: "Message" }],
    });
  }
  if (/use\s+main|switch\s+to\s+main/.test(lower)) {
    ctx.setPreferredContext("main");
    return buildResponse({
      text: `Okay — I will use ${ctx.main.label} for the next questions.`,
      contextLabel: ctx.main.label,
      title: "Chat Context Updated",
      rows: [{ message: `Using ${ctx.main.label}` }],
      columns: [{ field: "message", headerName: "Message" }],
    });
  }

  const wantsResult = /\bresult\b/.test(lower) || ctx.preferredContext === "result";
  const active = wantsResult && ctx.result.rows.length && ctx.result.columns.length ? ctx.result : ctx.main;
  const rows = Array.isArray(active.rows) ? active.rows : [];
  const columns = Array.isArray(active.columns) ? active.columns : [];

  if (!rows.length || !columns.length) {
    return buildResponse({
      text:
        active === ctx.result
          ? "There is no result data yet. Run an operation first, or ask me about the main dataset."
          : "No dataset is loaded in the main grid yet. Drag a dataset into Main Data Grid first.",
      contextLabel: active.label,
      title: "Chat Response",
      rows: [{ message: active === ctx.result ? "No result data available yet." : "No main dataset loaded yet." }],
      columns: [{ field: "message", headerName: "Message" }],
    });
  }

  if (/^help$|what can you do|examples/.test(lower)) {
    const exampleRows = [
      { example: "how many rows are there" },
      { example: "list columns" },
      { example: "show top 5 rows" },
      { example: "average sales" },
      { example: "sum revenue by region" },
      { example: "top 5 products by sales" },
      { example: "unique values in status" },
    ];
    return buildResponse({
      text:
        "You can ask me things like:\n• how many rows are there\n• list columns\n• show top 5 rows\n• average sales\n• sum revenue by region\n• top 5 products by sales\n• unique values in status\n• how many rows where status = closed\n• use result data",
      contextLabel: active.label,
      title: "Chat Help",
      rows: exampleRows,
      columns: [{ field: "example", headerName: "Example Questions" }],
    });
  }

  if (/\b(columns|fields)\b/.test(lower) && /\b(list|show|what)\b/.test(lower)) {
    const names = columns.map((c) => c.headerName || c.field);
    return buildResponse({
      text: `I found ${names.length} columns:\n• ${names.join("\n• ")}`,
      contextLabel: active.label,
      title: `Columns - ${active.label}`,
      rows: names.map((name, idx) => ({ id: idx + 1, columnName: name })),
      columns: [{ field: "columnName", headerName: "Column" }],
    });
  }

  if (/how many rows|row count|number of rows|count rows/.test(lower)) {
    return buildResponse({
      text: `There are ${rows.length} rows in ${active.label}.`,
      contextLabel: active.label,
      title: `Row Count - ${active.label}`,
      rows: [{ metric: "Row Count", value: rows.length }],
      columns: [
        { field: "metric", headerName: "Metric" },
        { field: "value", headerName: "Value", type: "numericColumn" },
      ],
    });
  }

  if (/show\s+(top|first)\s+\d+\s+rows|preview|sample/.test(lower)) {
    const n = extractNumber(lower, 5);
    const pickedCols = columns.slice(0, Math.min(6, columns.length));
    return buildResponse({
      text: `Here are the first ${Math.min(n, rows.length)} rows from ${active.label}.`,
      contextLabel: active.label,
      title: `Preview - ${active.label}`,
      tableColumns: pickedCols.map((c) => c.headerName || c.field),
      tableRows: rows.slice(0, n).map((r) => {
        const out = {};
        pickedCols.forEach((c) => {
          out[c.headerName || c.field] = r[c.field];
        });
        return out;
      }),
      rows: rows.slice(0, n).map((r, idx) => ({ id: idx + 1, ...pickFields(r, pickedCols.map((c) => c.field)) })),
      columns: pickedCols.map((c) => ({ field: c.field, headerName: c.headerName || c.field })),
    });
  }

  if (/unique|distinct/.test(lower)) {
    const col = findColumnMention(lower, columns);
    if (!col) {
      return buildResponse({
        text: "Please mention a column, for example: unique values in status.",
        contextLabel: active.label,
        title: "Chat Response",
        rows: [{ message: "Please mention a column, for example: unique values in status." }],
        columns: [{ field: "message", headerName: "Message" }],
      });
    }
    const vals = [...new Set(rows.map((r) => normalizeValue(r[col.field])).filter((v) => v !== ""))];
    const top = vals.slice(0, 100);
    return buildResponse({
      text: `Found ${vals.length} unique values in ${col.headerName || col.field}.` + (vals.length ? `\n• ${top.slice(0, 25).join("\n• ")}` : ""),
      contextLabel: active.label,
      title: `Unique Values - ${col.headerName || col.field}`,
      rows: top.map((value, idx) => ({ id: idx + 1, uniqueValue: value })),
      columns: [{ field: "uniqueValue", headerName: col.headerName || col.field }],
    });
  }

  if (/where/.test(lower) && /(how many|count)/.test(lower)) {
    const col = findColumnMention(lower, columns);
    if (!col) {
      return buildResponse({
        text: "I could not detect the filter column. Try: how many rows where status = closed",
        contextLabel: active.label,
        title: "Chat Response",
        rows: [{ message: "I could not detect the filter column. Try: how many rows where status = closed" }],
        columns: [{ field: "message", headerName: "Message" }],
      });
    }
    const value = extractFilterValue(question, col);
    if (!value) {
      return buildResponse({
        text: `I detected column ${col.headerName || col.field}, but not the value. Try: how many rows where ${col.field} = closed`,
        contextLabel: active.label,
        title: "Chat Response",
        rows: [{ message: `I detected column ${col.headerName || col.field}, but not the value.` }],
        columns: [{ field: "message", headerName: "Message" }],
      });
    }
    const filtered = rows.filter((r) => String(normalizeValue(r[col.field])).toLowerCase() === value.toLowerCase());
    return buildResponse({
      text: `${filtered.length} rows match ${col.headerName || col.field} = ${value}.`,
      contextLabel: active.label,
      title: `Count where ${col.headerName || col.field} = ${value}`,
      rows: [{ filter: `${col.headerName || col.field} = ${value}`, count: filtered.length }],
      columns: [
        { field: "filter", headerName: "Filter" },
        { field: "count", headerName: "Count", type: "numericColumn" },
      ],
    });
  }

  if (/top\s+\d+/.test(lower) && /\bby\b/.test(lower)) {
    const n = extractNumber(lower, 5);
    const measure = findColumnAfterKeyword(lower, columns, "by") || findNumericColumnMention(lower, columns, rows);
    const category = findColumnBeforeKeyword(lower, columns, "by") || findBestCategorical(columns, rows, measure?.field);
    if (!measure) {
      return buildResponse({
        text: "Please mention a numeric column after 'by', for example: top 5 products by sales.",
        contextLabel: active.label,
        title: "Chat Response",
        rows: [{ message: "Please mention a numeric column after 'by'." }],
        columns: [{ field: "message", headerName: "Message" }],
      });
    }
    const grouped = groupAndAggregate(rows, category?.field, measure.field, "sum");
    const topRows = grouped.sort((a, b) => Number(b.value) - Number(a.value)).slice(0, n);
    const categoryLabel = category?.headerName || category?.field || "Category";
    const measureLabel = measure.headerName || measure.field;
    return buildResponse({
      text: `Top ${topRows.length} ${categoryLabel.toLowerCase()} by ${measureLabel}:`,
      contextLabel: active.label,
      title: `Top ${topRows.length} by ${measureLabel}`,
      tableColumns: [categoryLabel, measureLabel],
      tableRows: topRows.map((r) => ({ [categoryLabel]: r.category, [measureLabel]: round2(r.value) })),
      rows: topRows.map((r, idx) => ({ id: idx + 1, category: r.category, value: round2(r.value) })),
      columns: [
        { field: "category", headerName: categoryLabel },
        { field: "value", headerName: measureLabel, type: "numericColumn" },
      ],
    });
  }

  if (/average|avg|mean|sum|min|max|total/.test(lower)) {
    const agg = detectAgg(lower);
    const measure = findNumericColumnMention(lower, columns, rows) || findColumnMention(lower, columns);
    if (!measure) {
      return buildResponse({
        text: "Please mention a numeric column, for example: average sales or sum revenue by region.",
        contextLabel: active.label,
        title: "Chat Response",
        rows: [{ message: "Please mention a numeric column, for example: average sales or sum revenue by region." }],
        columns: [{ field: "message", headerName: "Message" }],
      });
    }
    if (!isNumericField(measure.field, rows)) {
      return buildResponse({
        text: `${measure.headerName || measure.field} does not look numeric in ${active.label}.`,
        contextLabel: active.label,
        title: "Chat Response",
        rows: [{ message: `${measure.headerName || measure.field} does not look numeric in ${active.label}.` }],
        columns: [{ field: "message", headerName: "Message" }],
      });
    }
    const byCol = findColumnAfterKeywords(lower, columns, ["group by", "by"]);
    if (byCol && byCol.field !== measure.field) {
      const grouped = groupAndAggregate(rows, byCol.field, measure.field, agg);
      const valueLabel = `${labelAgg(agg)} ${measure.headerName || measure.field}`;
      return buildResponse({
        text: `${labelAgg(agg)} of ${measure.headerName || measure.field} by ${byCol.headerName || byCol.field}:`,
        contextLabel: active.label,
        title: `${labelAgg(agg)} by ${byCol.headerName || byCol.field}`,
        tableColumns: [byCol.headerName || byCol.field, valueLabel],
        tableRows: grouped.slice(0, 100).map((r) => ({ [byCol.headerName || byCol.field]: r.category, [valueLabel]: round2(r.value) })),
        rows: grouped.slice(0, 100).map((r, idx) => ({ id: idx + 1, group: r.category, value: round2(r.value) })),
        columns: [
          { field: "group", headerName: byCol.headerName || byCol.field },
          { field: "value", headerName: valueLabel, type: "numericColumn" },
        ],
      });
    }
    const nums = rows.map((r) => Number(r[measure.field])).filter((v) => Number.isFinite(v));
    if (!nums.length) {
      return buildResponse({
        text: `No valid numeric values found in ${measure.headerName || measure.field}.`,
        contextLabel: active.label,
        title: "Chat Response",
        rows: [{ message: `No valid numeric values found in ${measure.headerName || measure.field}.` }],
        columns: [{ field: "message", headerName: "Message" }],
      });
    }
    const value = aggregateNumbers(nums, agg);
    return buildResponse({
      text: `${labelAgg(agg)} of ${measure.headerName || measure.field} in ${active.label} is ${round2(value)}.`,
      contextLabel: active.label,
      title: `${labelAgg(agg)} - ${measure.headerName || measure.field}`,
      rows: [{ metric: `${labelAgg(agg)} ${measure.headerName || measure.field}`, value: round2(value) }],
      columns: [
        { field: "metric", headerName: "Metric" },
        { field: "value", headerName: "Value", type: "numericColumn" },
      ],
    });
  }

  const col = findColumnMention(lower, columns);
  if (col) {
    const values = rows.map((r) => r[col.field]).filter((v) => v !== null && v !== undefined && v !== "");
    const sample = values.slice(0, 10);
    return buildResponse({
      text: `I found column ${col.headerName || col.field}. Here are some sample values:` + (sample.length ? `\n• ${sample.map((v) => formatValue(v)).join("\n• ")}` : " No sample values available."),
      contextLabel: active.label,
      title: `Sample Values - ${col.headerName || col.field}`,
      rows: sample.map((value, idx) => ({ id: idx + 1, sampleValue: value })),
      columns: [{ field: "sampleValue", headerName: col.headerName || col.field }],
    });
  }

  return buildResponse({
    text:
      "I could not fully understand that question yet. Try one of these patterns: 'how many rows', 'list columns', 'show top 5 rows', 'average sales', 'sum revenue by region', 'top 5 products by sales', 'unique values in status', or 'how many rows where status = closed'.",
    contextLabel: active.label,
    title: "Chat Response",
    rows: [{ message: "I could not fully understand that question yet." }],
    columns: [{ field: "message", headerName: "Message" }],
  });
}

function buildResponse({ text, contextLabel, title, rows, columns, tableColumns, tableRows }) {
  return {
    text,
    contextLabel,
    tableColumns,
    tableRows,
    resultPayload: {
      title,
      kind: "chat",
      rows: rows || [],
      columns: columns || [],
    },
  };
}

function findColumnMention(lowerQuestion, columns) {
  let best = null;
  for (const col of columns) {
    const names = [col.field, col.headerName].filter(Boolean).map((s) => String(s).toLowerCase());
    if (names.some((name) => lowerQuestion.includes(name))) {
      if (!best || String(col.field).length > String(best.field).length) best = col;
    }
  }
  return best;
}
function findNumericColumnMention(lowerQuestion, columns, rows) {
  const mentioned = columns.filter((col) => [col.field, col.headerName].filter(Boolean).map((s) => String(s).toLowerCase()).some((name) => lowerQuestion.includes(name)));
  return mentioned.find((c) => isNumericField(c.field, rows)) || null;
}
function findColumnAfterKeywords(lowerQuestion, columns, keywords) {
  for (const keyword of keywords) {
    const idx = lowerQuestion.indexOf(keyword);
    if (idx >= 0) {
      const col = findColumnMention(lowerQuestion.slice(idx + keyword.length).trim(), columns);
      if (col) return col;
    }
  }
  return null;
}
function findColumnAfterKeyword(lowerQuestion, columns, keyword) {
  const idx = lowerQuestion.indexOf(keyword);
  return idx < 0 ? null : findColumnMention(lowerQuestion.slice(idx + keyword.length).trim(), columns);
}
function findColumnBeforeKeyword(lowerQuestion, columns, keyword) {
  const idx = lowerQuestion.indexOf(keyword);
  return idx < 0 ? null : findColumnMention(lowerQuestion.slice(0, idx).trim(), columns);
}
function findBestCategorical(columns, rows, excludeField) {
  return columns.find((c) => c.field !== excludeField && !isNumericField(c.field, rows)) || columns.find((c) => c.field !== excludeField) || null;
}
function pickFields(row, fields) {
  const out = {};
  fields.forEach((f) => { out[f] = row?.[f]; });
  return out;
}
function normalizeValue(v) {
  return v === null || v === undefined ? "" : String(v).trim();
}
function formatValue(v) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return round2(v);
  return String(v);
}
function extractNumber(text, fallback = 5) {
  const m = text.match(/\b(\d+)\b/);
  return m ? Math.max(1, Number(m[1])) : fallback;
}
function detectAgg(lower) {
  if (/average|avg|mean/.test(lower)) return 'avg';
  if (/\bmin\b|minimum|lowest/.test(lower)) return 'min';
  if (/\bmax\b|maximum|highest/.test(lower)) return 'max';
  return 'sum';
}
function labelAgg(agg) {
  if (agg === 'avg') return 'Average';
  if (agg === 'min') return 'Minimum';
  if (agg === 'max') return 'Maximum';
  return 'Sum';
}
function aggregateNumbers(nums, agg) {
  if (!nums.length) return 0;
  if (agg === 'avg') return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (agg === 'min') return Math.min(...nums);
  if (agg === 'max') return Math.max(...nums);
  return nums.reduce((a, b) => a + b, 0);
}
function groupAndAggregate(rows, categoryField, measureField, agg) {
  const map = new Map();
  rows.forEach((row) => {
    const category = categoryField ? (row[categoryField] ?? '(Blank)') : 'All';
    const value = Number(row[measureField]);
    if (!Number.isFinite(value)) return;
    if (!map.has(category)) map.set(category, []);
    map.get(category).push(value);
  });
  return [...map.entries()].map(([category, values]) => ({ category: String(category), value: aggregateNumbers(values, agg) }));
}
function isNumericField(field, rows) {
  return rows.some((row) => Number.isFinite(Number(row?.[field])));
}
function extractFilterValue(question, col) {
  const field = String(col.field);
  const header = String(col.headerName || col.field);
  const regexes = [
    new RegExp(`${escapeRegExp(field)}\\s*(=|is|equals)\\s*['\"]?([^'\"\\n]+)['\"]?`, 'i'),
    new RegExp(`${escapeRegExp(header)}\\s*(=|is|equals)\\s*['\"]?([^'\"\\n]+)['\"]?`, 'i'),
  ];
  for (const re of regexes) {
    const m = question.match(re);
    if (m && m[2]) return m[2].trim();
  }
  return '';
}
function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function round2(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : value;
}

const shellStyle = { display: 'flex', flexDirection: 'column', gap: 12, height: '100%' };
const topMetaStyle = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 };
const contextPillStyle = (isResult) => ({ display: 'inline-flex', alignItems: 'center', borderRadius: 999, padding: '6px 10px', fontSize: 12, fontWeight: 700, background: isResult ? '#ecfdf3' : '#eff8ff', color: isResult ? '#137333' : '#175cd3', border: `1px solid ${isResult ? '#abefc6' : '#b2ddff'}` });
const promptWrapStyle = { display: 'flex', flexWrap: 'wrap', gap: 8 };
const quickPromptStyle = { border: '1px solid #d0d5dd', background: '#fff', color: '#344054', borderRadius: 999, padding: '7px 10px', cursor: 'pointer', fontSize: 12 };
const messagePaneStyle = { flex: 1, minHeight: 260, overflowY: 'auto', border: '1px solid #eaecf0', borderRadius: 14, background: '#fcfcfd', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 };
const userWrapStyle = { display: 'flex', justifyContent: 'flex-end' };
const assistantWrapStyle = { display: 'flex', justifyContent: 'flex-start' };
const userBubbleStyle = { maxWidth: '92%', background: '#1677ff', color: '#fff', borderRadius: '16px 16px 4px 16px', padding: '10px 12px', fontSize: 13 };
const assistantBubbleStyle = { maxWidth: '96%', background: '#fff', color: '#101828', border: '1px solid #eaecf0', borderRadius: '16px 16px 16px 4px', padding: '10px 12px', fontSize: 13 };
const miniTableWrapStyle = { marginTop: 10, overflowX: 'auto', border: '1px solid #eaecf0', borderRadius: 10, background: '#fff' };
const miniTableStyle = { width: '100%', borderCollapse: 'collapse', fontSize: 12 };
const miniThStyle = { textAlign: 'left', background: '#f8fafc', borderBottom: '1px solid #eaecf0', padding: '8px 10px', whiteSpace: 'nowrap' };
const miniTdStyle = { padding: '8px 10px', borderBottom: '1px solid #f2f4f7', whiteSpace: 'nowrap', verticalAlign: 'top' };
const chipRowStyle = { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 };
const chipBtnStyle = { border: '1px solid #d0d5dd', background: '#fff', color: '#344054', borderRadius: 999, padding: '6px 10px', cursor: 'pointer', fontSize: 12, fontWeight: 600 };
const chipPrimaryBtnStyle = { border: '1px solid #1677ff', background: '#1677ff', color: '#fff', borderRadius: 999, padding: '6px 10px', cursor: 'pointer', fontSize: 12, fontWeight: 600 };
const composerStyle = { border: '1px solid #eaecf0', borderRadius: 14, background: '#fff', padding: 10 };
const textareaStyle = { width: '100%', minHeight: 76, resize: 'vertical', border: 'none', outline: 'none', fontSize: 13, fontFamily: 'inherit', color: '#101828', boxSizing: 'border-box' };
const footerRowStyle = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 8 };
const sendBtnStyle = { border: '1px solid #1677ff', background: '#1677ff', color: '#fff', borderRadius: 10, padding: '8px 14px', cursor: 'pointer', fontWeight: 600 };
