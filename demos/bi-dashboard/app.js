/* ==========================================================================
   智数看板 · 离线 CSV/Excel 商业 BI 与交互透视分析工坊 (app.js)
   100% Local Offline Execution · Zero External Network Calls · Zero eval()
   ========================================================================== */
(function () {
  'use strict';

  // ==================== 6 BUILT-IN EXECUTIVE THEMES ====================
  const THEMES = {
    'ocean-blue': {
      name: '深海商务蓝',
      isLight: false,
      pageBg: '#071120',
      cardBg: '#0d1b2f',
      text: '#f1f5f9',
      subText: '#94a3b8',
      axisLine: 'rgba(148,163,184,0.28)',
      splitLine: 'rgba(148,163,184,0.13)',
      tooltipBg: 'rgba(9, 21, 38, 0.96)',
      tooltipBorder: 'rgba(56, 189, 248, 0.45)',
      palette: ['#38bdf8', '#34d399', '#f59e0b', '#a78bfa', '#fb7185', '#22d3ee', '#60a5fa', '#fbbf24'],
    },
    'midnight-screen': {
      name: '暗夜大屏',
      isLight: false,
      pageBg: '#05060b',
      cardBg: '#0d101b',
      text: '#f8fafc',
      subText: '#a5b4fc',
      axisLine: 'rgba(139,92,246,0.32)',
      splitLine: 'rgba(139,92,246,0.14)',
      tooltipBg: 'rgba(8, 10, 18, 0.96)',
      tooltipBorder: 'rgba(34, 211, 238, 0.5)',
      palette: ['#22d3ee', '#c084fc', '#4ade80', '#facc15', '#f472b6', '#60a5fa', '#38bdf8', '#fb923c'],
    },
    'platinum-light': {
      name: '极简白金',
      isLight: true,
      pageBg: '#f1f5f9',
      cardBg: '#ffffff',
      text: '#0f172a',
      subText: '#475569',
      axisLine: '#cbd5e1',
      splitLine: '#e2e8f0',
      tooltipBg: 'rgba(255, 255, 255, 0.98)',
      tooltipBorder: '#cbd5e1',
      palette: ['#2563eb', '#0d9488', '#f59e0b', '#7c3aed', '#e11d48', '#0284c7', '#16a34a', '#ea580c'],
    },
    'emerald-growth': {
      name: '翡翠增长',
      isLight: false,
      pageBg: '#051612',
      cardBg: '#0a231c',
      text: '#ecfdf5',
      subText: '#a7f3d0',
      axisLine: 'rgba(52,211,153,0.30)',
      splitLine: 'rgba(52,211,153,0.13)',
      tooltipBg: 'rgba(6, 27, 21, 0.96)',
      tooltipBorder: 'rgba(16, 185, 129, 0.5)',
      palette: ['#10b981', '#fbbf24', '#38bdf8', '#34d399', '#fb923c', '#a3e635', '#2dd4bf', '#f472b6'],
    },
    'warm-retail': {
      name: '暖橙消费',
      isLight: true,
      pageBg: '#fdf8f3',
      cardBg: '#ffffff',
      text: '#291810',
      subText: '#6b4c3b',
      axisLine: '#e7cbb2',
      splitLine: '#f3e5d8',
      tooltipBg: 'rgba(255, 255, 255, 0.98)',
      tooltipBorder: '#ea580c',
      palette: ['#ea580c', '#0f766e', '#d97706', '#2563eb', '#be123c', '#7c3aed', '#0284c7', '#65a30d'],
    },
    'consulting-gold': {
      name: '咨询灰金',
      isLight: false,
      pageBg: '#111216',
      cardBg: '#181a20',
      text: '#f5f5f4',
      subText: '#c6beae',
      axisLine: 'rgba(212,175,55,0.30)',
      splitLine: 'rgba(212,175,55,0.13)',
      tooltipBg: 'rgba(18, 19, 24, 0.96)',
      tooltipBorder: 'rgba(229, 193, 88, 0.55)',
      palette: ['#e5c158', '#60a5fa', '#5eead4', '#d4a373', '#f87171', '#a78bfa', '#94a3b8', '#fbbf24'],
    },
  };

  // ==================== APPLICATION STATE ====================
  const state = {
    theme: 'ocean-blue',
    sourceType: 'demo', // 'demo' | 'csv' | 'xlsx'
    activeDemoId: 'ecommerce',
    fileName: '',
    encodingLabel: '',
    rawCsvBytes: null,
    csvEncodingMode: 'auto',
    sheets: [], // [{ name, rows }]
    activeSheetIdx: 0,

    // Active dataset & schema
    columns: [],
    schema: {}, // col -> { type: 'date'|'number'|'category'|'id', uniqueCount, sample, isCurrency, isPercent }
    allRows: [], // original rows (objects)
    filteredRows: [], // after quick filters + search + SQL + crossFilter
    lastQueryMs: 0,

    // Field mappings
    metricCol: '',
    aggMethod: 'sum',
    dateCol: '',
    dim1Col: '',
    dim2Col: '',
    scatterXCol: '',

    // Filters & queries
    quickFilterCols: [],
    quickFilterValues: {}, // col -> selected value or ''
    globalSearch: '',
    sqlQuery: '',
    crossFilter: null, // { col, value } | null

    // Chart view modes
    trendGranularity: 'auto',
    trendMode: 'area', // 'area' | 'bar'
    rankTopN: 8,
    rankMode: 'horizontal', // 'horizontal' | 'vertical'
    shareMode: 'donut', // 'donut' | 'rose'
    compareMode: 'grouped', // 'grouped' | 'scatter'

    // Pivot & Raw table state
    activeTab: 'pivot',
    pivotDim: '',
    pivotSubDim: '',
    pivotMetric: '',
    pivotSort: 'sum_desc',
    pivotRowsCache: [],
    rawPage: 1,
    rawPageSize: 50,

    // ECharts instances + last rendered options (used for HTML snapshot export)
    charts: { trend: null, rank: null, share: null, compare: null },
    chartOptions: { trend: null, rank: null, share: null, compare: null },
    lastKpis: null,
    cachedEchartsSource: null,
  };

  // ==================== DOM REFERENCES ====================
  const $ = (id) => document.getElementById(id);

  // ==================== NUMBER / DATE / TEXT UTILITIES ====================
  function parseNumber(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : NaN;
    if (val === null || val === undefined) return NaN;
    const s = String(val).trim();
    if (!s || s === '-' || s === '--' || s === 'N/A' || s === 'null') return NaN;
    const cleaned = s.replace(/[¥￥$€£,\s]/g, '').replace(/%$/, '');
    if (!cleaned || isNaN(Number(cleaned))) return NaN;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : NaN;
  }

  function parseDateNormalized(val) {
    if (val instanceof Date && !isNaN(val.getTime())) {
      const y = val.getUTCFullYear();
      const m = String(val.getUTCMonth() + 1).padStart(2, '0');
      const d = String(val.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    if (val === null || val === undefined) return null;
    const s = String(val).trim();
    if (!s || s.length < 6 || s.length > 25) return null;
    // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD (with optional time)
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (y >= 1970 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
        return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    // YYYY-MM or YYYY/MM
    m = s.match(/^(\d{4})[-/.](\d{1,2})$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]);
      if (y >= 1970 && y <= 2100 && mo >= 1 && mo <= 12) {
        return `${y}-${String(mo).padStart(2, '0')}`;
      }
    }
    // Chinese date: 2026年03月15日 or 2026年3月
    m = s.match(/^(\d{4})年(\d{1,2})月(?:(\d{1,2})日?)?$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = m[3] ? Number(m[3]) : null;
      if (y >= 1970 && y <= 2100 && mo >= 1 && mo <= 12) {
        return d ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : `${y}-${String(mo).padStart(2, '0')}`;
      }
    }
    // Quarter: 2026-Q1 or 2026Q1
    m = s.match(/^(\d{4})[- ]?Q([1-4])$/i);
    if (m) {
      return `${m[1]}-Q${m[2]}`;
    }
    return null;
  }

  function formatCompact(val, isCurrency, isPercent) {
    if (!Number.isFinite(val)) return '--';
    if (isPercent) return `${val.toFixed(1)}%`;
    const prefix = isCurrency ? '¥' : '';
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1e8) return `${sign}${prefix}${(abs / 1e8).toFixed(2)}亿`;
    if (abs >= 1e4) return `${sign}${prefix}${(abs / 1e4).toFixed(1)}万`;
    if (abs >= 100 || Number.isInteger(val)) {
      return `${sign}${prefix}${Math.round(abs).toLocaleString('zh-CN')}`;
    }
    return `${sign}${prefix}${abs.toFixed(2)}`;
  }

  function formatExact(val, isCurrency, isPercent) {
    if (!Number.isFinite(val)) return '--';
    if (isPercent) return `${val.toFixed(2)}%`;
    const prefix = isCurrency ? '¥' : '';
    const fixed = Math.abs(val - Math.round(val)) < 1e-6 ? 0 : 2;
    return `${prefix}${val.toLocaleString('zh-CN', { minimumFractionDigits: fixed, maximumFractionDigits: fixed })}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, durationMs = 2800) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add('hidden'), durationMs);
  }

  // ==================== CSV AUTO-ENCODING DECODER & XLSX LOADER ====================
  function decodeCsvBytes(uint8, mode) {
    if (uint8.length >= 3 && uint8[0] === 0xef && uint8[1] === 0xbb && uint8[2] === 0xbf) {
      const text = new TextDecoder('utf-8').decode(uint8.subarray(3));
      return { text, detectedEncoding: 'UTF-8 BOM' };
    }
    if (uint8.length >= 2 && uint8[0] === 0xff && uint8[1] === 0xfe) {
      return { text: new TextDecoder('utf-16le').decode(uint8.subarray(2)), detectedEncoding: 'UTF-16 LE' };
    }
    if (uint8.length >= 2 && uint8[0] === 0xfe && uint8[1] === 0xff) {
      return { text: new TextDecoder('utf-16be').decode(uint8.subarray(2)), detectedEncoding: 'UTF-16 BE' };
    }

    if (mode === 'utf-8') {
      return { text: new TextDecoder('utf-8').decode(uint8), detectedEncoding: 'UTF-8（手动指定）' };
    }
    if (mode === 'gb18030') {
      return { text: new TextDecoder('gb18030').decode(uint8), detectedEncoding: 'GB18030 / GBK（手动指定）' };
    }

    // Auto mode: try strict UTF-8 first; if invalid bytes or replacement char detected -> fallback to GB18030
    try {
      const utf8Text = new TextDecoder('utf-8', { fatal: true }).decode(uint8);
      if (!utf8Text.includes('\uFFFD')) {
        return { text: utf8Text, detectedEncoding: 'UTF-8 自动识别' };
      }
    } catch {
      // Invalid UTF-8 byte sequence -> Chinese GBK / GB18030 fallback
    }
    const gbkText = new TextDecoder('gb18030').decode(uint8);
    return { text: gbkText, detectedEncoding: 'GB18030 / GBK 自动识别' };
  }

  function parseCsvFromBytes(uint8, fileName, mode = 'auto') {
    const { text, detectedEncoding } = decodeCsvBytes(uint8, mode);
    const parsed = window.Papa.parse(text, {
      header: true,
      skipEmptyLines: 'greedy',
      dynamicTyping: false,
      transformHeader: (h) => String(h || '').replace(/^\uFEFF/, '').trim(),
    });

    const headers = (parsed.meta && parsed.meta.fields ? parsed.meta.fields : []).filter((h) => h && h.length > 0);
    const rows = [];
    for (const raw of parsed.data || []) {
      const obj = {};
      let hasNonEmpty = false;
      for (const h of headers) {
        const v = raw[h] === undefined || raw[h] === null ? '' : String(raw[h]).trim();
        obj[h] = v;
        if (v !== '') hasNonEmpty = true;
      }
      if (hasNonEmpty) rows.push(obj);
    }

    if (!rows.length) {
      throw new Error('CSV 文件未解析出有效数据行，请检查分隔符或文件格式。');
    }

    return {
      fileName,
      encodingLabel: detectedEncoding,
      sheets: [{ name: fileName.replace(/\.(csv|tsv|txt)$/i, ''), rows }],
    };
  }

  function extractExcelCellValue(cell) {
    if (!cell || cell.value === null || cell.value === undefined) return '';
    const v = cell.value;
    if (v instanceof Date) {
      return parseDateNormalized(v) || '';
    }
    if (typeof v === 'object') {
      if ('result' in v) {
        if (v.result instanceof Date) return parseDateNormalized(v.result) || '';
        if (v.result && typeof v.result === 'object' && 'error' in v.result) return '';
        return v.result === null || v.result === undefined ? '' : v.result;
      }
      if (Array.isArray(v.richText)) {
        return v.richText.map((part) => part.text || '').join('');
      }
      if ('text' in v) return v.text || '';
      if ('error' in v) return '';
    }
    return v;
  }

  async function parseXlsxFromBuffer(arrayBuffer, fileName) {
    if (!window.ExcelJS) throw new Error('ExcelJS 本地引擎未加载');
    const wb = new window.ExcelJS.Workbook();
    await wb.xlsx.load(arrayBuffer);

    const sheets = [];
    for (const ws of wb.worksheets) {
      if (!ws || ws.rowCount < 2) continue;
      let headerRowIdx = -1;
      let headers = [];

      for (let r = 1; r <= Math.min(10, ws.rowCount); r++) {
        const row = ws.getRow(r);
        const vals = [];
        let nonEmpty = 0;
        const maxCol = Math.max(row.cellCount, ws.columnCount || 0);
        for (let c = 1; c <= maxCol; c++) {
          const text = String(extractExcelCellValue(row.getCell(c))).trim();
          vals.push(text);
          if (text) nonEmpty++;
        }
        if (nonEmpty >= 2) {
          headerRowIdx = r;
          const seen = {};
          headers = vals.map((h, idx) => {
            const base = h || `列${idx + 1}`;
            if (seen[base]) {
              seen[base] += 1;
              return `${base}_${seen[base]}`;
            }
            seen[base] = 1;
            return base;
          });
          // Trim trailing empty placeholder columns
          while (headers.length > 0 && /^列\d+$/.test(headers[headers.length - 1])) {
            headers.pop();
          }
          break;
        }
      }

      if (headerRowIdx === -1 || !headers.length) continue;

      const rows = [];
      for (let r = headerRowIdx + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const obj = {};
        let hasData = false;
        for (let c = 0; c < headers.length; c++) {
          const rawVal = extractExcelCellValue(row.getCell(c + 1));
          const val = typeof rawVal === 'string' ? rawVal.trim() : rawVal;
          obj[headers[c]] = val;
          if (val !== '' && val !== null && val !== undefined) hasData = true;
        }
        if (hasData) rows.push(obj);
      }

      if (rows.length > 0) {
        sheets.push({ name: ws.name, rows });
      }
    }

    if (!sheets.length) {
      throw new Error('未在 Excel 工作簿中检测到有效表格数据（至少需要包含表头与 1 行数据）。');
    }

    return {
      fileName,
      encodingLabel: sheets.length > 1 ? `XLSX 多表工作簿 (${sheets.length} 表)` : 'XLSX 工作簿',
      sheets,
    };
  }

  // ==================== AUTO SCHEMA DETECTION ====================
  function analyzeSchema(rows) {
    if (!rows.length) return { columns: [], schema: {} };
    const columns = Object.keys(rows[0]);
    const schema = {};
    const sampleSize = Math.min(rows.length, 400);

    for (const col of columns) {
      let nonEmpty = 0;
      let numCount = 0;
      let dateCount = 0;
      let currencyHint = /金额|销售|营收|毛利|利润|成本|预算|支出|费用|单价|收入|成交|产值|客单|结余|目标|完成/.test(col);
      let percentHint = /率|占比|比例|同比|环比|%/.test(col);
      const idNameHint = /^(id|order_?id|batch|sku|订单号|订单批次|流水号|单号|编号|工号|手机号)$/i.test(col) || /(编号|批次|单号|流水号)$/.test(col);
      const dateNameHint = /(日期|时间|月份|季度|年月|date|time|month|quarter)/i.test(col);

      const uniques = new Set();
      let firstSample = '';

      for (let i = 0; i < sampleSize; i++) {
        const val = rows[i][col];
        if (val === null || val === undefined || String(val).trim() === '') continue;
        nonEmpty++;
        const s = String(val).trim();
        if (!firstSample) firstSample = s;
        if (uniques.size < 500) uniques.add(s);
        if (/[¥￥$€£]/.test(s)) currencyHint = true;
        if (/%$/.test(s)) percentHint = true;
        if (parseDateNormalized(val) !== null) dateCount++;
        if (!Number.isNaN(parseNumber(val))) numCount++;
      }

      const fullUniques = new Set();
      for (let i = 0; i < Math.min(rows.length, 3000); i++) {
        const val = rows[i][col];
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          fullUniques.add(String(val).trim());
        }
      }

      let type = 'category';
      if (nonEmpty > 0 && (dateCount / nonEmpty >= 0.78 || (dateNameHint && dateCount / nonEmpty >= 0.5))) {
        type = 'date';
      } else if (nonEmpty > 0 && numCount / nonEmpty >= 0.85 && !idNameHint) {
        type = 'number';
      } else if (idNameHint || (fullUniques.size > Math.max(40, rows.length * 0.82) && nonEmpty > 20)) {
        type = 'id';
      }

      schema[col] = {
        type,
        uniqueCount: fullUniques.size,
        sample: firstSample,
        isCurrency: type === 'number' && currencyHint && !percentHint,
        isPercent: type === 'number' && percentHint,
      };
    }

    // Normalize numeric values onto a fast side-map or cleanly keep numbers
    return { columns, schema };
  }

  function pickDefaultMappings(columns, schema) {
    const numCols = columns.filter((c) => schema[c].type === 'number');
    const dateCols = columns.filter((c) => schema[c].type === 'date');
    const catCols = columns.filter((c) => schema[c].type === 'category');

    // Primary Metric: prefer revenue/amount/spend columns
    const primaryMetric =
      numCols.find((c) => /销售额|实际支出|实际完成额|营收|总金额|成交额|金额/.test(c)) ||
      numCols.find((c) => schema[c].isCurrency) ||
      numCols[0] ||
      '';

    // Secondary Metric for Scatter X
    const scatterX =
      numCols.find((c) => c !== primaryMetric && /订单量|预算金额|目标销售额|数量|客单价|报销单数/.test(c)) ||
      numCols.find((c) => c !== primaryMetric) ||
      primaryMetric;

    // Date Column: prefer full date over quarter if both exist
    const dateCol =
      dateCols.find((c) => /日期|date/i.test(c)) ||
      dateCols[0] ||
      '';

    // Primary Dimension: prefer category/expense type/region with 3..25 unique values
    const goodCats = catCols.filter((c) => schema[c].uniqueCount >= 2 && schema[c].uniqueCount <= 30);
    const dim1 =
      goodCats.find((c) => /品类|科目|类型|产品|部门/.test(c)) ||
      goodCats[0] ||
      catCols[0] ||
      columns[0] ||
      '';

    const dim2 =
      goodCats.find((c) => c !== dim1 && /大区|区域|渠道|部门|中心|城市|等级/.test(c)) ||
      goodCats.find((c) => c !== dim1) ||
      catCols.find((c) => c !== dim1) ||
      dim1;

    return { primaryMetric, scatterX, dateCol, dim1, dim2 };
  }

  // ==================== SAFE SQL-LIKE LOCAL QUERY ENGINE (ZERO eval) ====================
  function tokenizeSqlExpr(str) {
    const tokens = [];
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === '(' || ch === ')' || ch === ',') {
        tokens.push({ type: ch, val: ch });
        i++; continue;
      }
      // Two-char operators
      const two = str.slice(i, i + 2);
      if (two === '>=' || two === '<=' || two === '!=' || two === '<>' || two === '==') {
        tokens.push({ type: 'OP', val: two === '==' ? '=' : (two === '<>' ? '!=' : two) });
        i += 2; continue;
      }
      if (ch === '=' || ch === '>' || ch === '<') {
        tokens.push({ type: 'OP', val: ch });
        i++; continue;
      }
      // Quoted string
      if (ch === "'" || ch === '"') {
        const quote = ch;
        let s = '';
        i++;
        while (i < str.length && str[i] !== quote) {
          if (str[i] === '\\' && i + 1 < str.length) { s += str[i + 1]; i += 2; }
          else { s += str[i++]; }
        }
        if (i >= str.length) throw new Error('引号未闭合，请检查单引号或双引号。');
        i++; // closing quote
        tokens.push({ type: 'STR', val: s });
        continue;
      }
      // Bracketed column name [销售额] or `销售额`
      if (ch === '[' || ch === '`') {
        const endCh = ch === '[' ? ']' : '`';
        let s = '';
        i++;
        while (i < str.length && str[i] !== endCh) s += str[i++];
        if (i >= str.length) throw new Error(`标识符 ${ch}...${endCh} 未闭合。`);
        i++;
        tokens.push({ type: 'IDENT', val: s.trim() });
        continue;
      }
      // Number (including negative number when not preceded by value)
      const prev = tokens[tokens.length - 1];
      const canBeSignedNum = !prev || prev.type === 'OP' || prev.type === '(' || prev.type === ',' || prev.type === 'KW';
      if (/[0-9]/.test(ch) || (ch === '-' && canBeSignedNum && /[0-9]/.test(str[i + 1] || ''))) {
        let numStr = ch;
        i++;
        while (i < str.length && /[0-9.]/.test(str[i])) numStr += str[i++];
        tokens.push({ type: 'NUM', val: Number(numStr) });
        continue;
      }
      // Identifier / Keyword (supports Chinese, English, digits, _, %, ())
      let word = '';
      while (i < str.length && !/[\s(),=<>!'"]/.test(str[i])) {
        word += str[i++];
      }
      if (!word) throw new Error(`无法识别的符号: "${ch}"`);
      const upper = word.toUpperCase();
      if (['AND', 'OR', 'NOT', 'IN', 'LIKE', 'CONTAINS', 'IS', 'NULL'].includes(upper)) {
        tokens.push({ type: 'KW', val: upper });
      } else {
        tokens.push({ type: 'IDENT', val: word });
      }
    }
    return tokens;
  }

  function parseWherePredicate(whereStr, validColumns) {
    const tokens = tokenizeSqlExpr(whereStr);
    let pos = 0;

    function peek() { return tokens[pos] || null; }
    function consume() { return tokens[pos++]; }

    function resolveColumn(name) {
      if (validColumns.includes(name)) return name;
      const lower = name.toLowerCase();
      const found = validColumns.find((c) => c.toLowerCase() === lower);
      if (found) return found;
      throw new Error(`未找到字段 "${name}"，可用字段：${validColumns.slice(0, 6).join('、')}...`);
    }

    function parseOr() {
      let left = parseAnd();
      while (peek() && peek().type === 'KW' && peek().val === 'OR') {
        consume();
        const right = parseAnd();
        const prevLeft = left;
        left = (row) => prevLeft(row) || right(row);
      }
      return left;
    }

    function parseAnd() {
      let left = parseNot();
      while (peek() && peek().type === 'KW' && peek().val === 'AND') {
        consume();
        const right = parseNot();
        const prevLeft = left;
        left = (row) => prevLeft(row) && right(row);
      }
      return left;
    }

    function parseNot() {
      if (peek() && peek().type === 'KW' && peek().val === 'NOT') {
        consume();
        const inner = parseNot();
        return (row) => !inner(row);
      }
      return parsePrimary();
    }

    function parseLiteralOrCol() {
      const t = consume();
      if (!t) throw new Error('条件表达式缺少右侧比较值。');
      if (t.type === 'NUM') return { kind: 'num', val: t.val };
      if (t.type === 'STR') return { kind: 'str', val: t.val };
      if (t.type === 'IDENT') {
        if (validColumns.includes(t.val)) return { kind: 'col', val: t.val };
        return { kind: 'str', val: t.val };
      }
      throw new Error(`无效的值标记: ${t.val}`);
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error('筛选表达式不完整。');
      if (t.type === '(') {
        consume();
        const fn = parseOr();
        if (!peek() || peek().type !== ')') throw new Error('括号不匹配，缺少右括号 ")"。');
        consume();
        return fn;
      }

      if (t.type !== 'IDENT' && t.type !== 'STR') {
        throw new Error(`期望字段名，但遇到 "${t.val}"。`);
      }
      const col = resolveColumn(consume().val);
      const next = peek();
      if (!next) throw new Error(`字段 "${col}" 后面缺少比较运算符（如 =、>、<、IN、CONTAINS）。`);

      // IS [NOT] NULL
      if (next.type === 'KW' && next.val === 'IS') {
        consume();
        let neg = false;
        if (peek() && peek().type === 'KW' && peek().val === 'NOT') { consume(); neg = true; }
        if (!peek() || peek().type !== 'KW' || peek().val !== 'NULL') {
          throw new Error('IS 后面仅支持 NULL 或 NOT NULL。');
        }
        consume();
        return (row) => {
          const isEmpty = row[col] === '' || row[col] === null || row[col] === undefined;
          return neg ? !isEmpty : isEmpty;
        };
      }

      // [NOT] IN (...)
      let negateIn = false;
      if (next.type === 'KW' && next.val === 'NOT') {
        consume();
        negateIn = true;
      }
      const opTok = peek();
      if (opTok && opTok.type === 'KW' && opTok.val === 'IN') {
        consume();
        if (!peek() || peek().type !== '(') throw new Error('IN 后面必须紧跟括号列表，如 IN (\'华东大区\', \'华南大区\')。');
        consume();
        const items = [];
        while (peek() && peek().type !== ')') {
          const lit = parseLiteralOrCol();
          items.push(String(lit.val).toLowerCase());
          if (peek() && peek().type === ',') consume();
        }
        if (!peek() || peek().type !== ')') throw new Error('IN 列表缺少右括号 ")"。');
        consume();
        const set = new Set(items);
        return (row) => {
          const hit = set.has(String(row[col] ?? '').trim().toLowerCase());
          return negateIn ? !hit : hit;
        };
      }

      if (negateIn) throw new Error(`NOT 后仅支持 IN 或前置 NOT 表达式。`);

      // CONTAINS / LIKE
      if (opTok && opTok.type === 'KW' && (opTok.val === 'CONTAINS' || opTok.val === 'LIKE')) {
        const kw = consume().val;
        const lit = parseLiteralOrCol();
        const needle = String(lit.val).replace(/^%|%$/g, '').toLowerCase();
        if (kw === 'LIKE' && String(lit.val).includes('%')) {
          const escaped = String(lit.val).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*');
          const re = new RegExp(`^${escaped}$`, 'i');
          return (row) => re.test(String(row[col] ?? ''));
        }
        return (row) => String(row[col] ?? '').toLowerCase().includes(needle);
      }

      // Standard comparison (=, !=, >, >=, <, <=)
      if (opTok && opTok.type === 'OP') {
        const op = consume().val;
        const rhs = parseLiteralOrCol();
        return (row) => {
          const lv = row[col];
          const rv = rhs.kind === 'col' ? row[rhs.val] : rhs.val;
          const ln = parseNumber(lv);
          const rn = typeof rv === 'number' ? rv : parseNumber(rv);
          const bothNum = !Number.isNaN(ln) && !Number.isNaN(rn) && rhs.kind !== 'str';
          if (bothNum) {
            if (op === '=') return ln === rn;
            if (op === '!=') return ln !== rn;
            if (op === '>') return ln > rn;
            if (op === '>=') return ln >= rn;
            if (op === '<') return ln < rn;
            if (op === '<=') return ln <= rn;
          }
          const ls = String(lv ?? '').trim();
          const rs = String(rv ?? '').trim();
          if (op === '=') return ls.toLowerCase() === rs.toLowerCase();
          if (op === '!=') return ls.toLowerCase() !== rs.toLowerCase();
          if (op === '>') return ls > rs;
          if (op === '>=') return ls >= rs;
          if (op === '<') return ls < rs;
          if (op === '<=') return ls <= rs;
          return false;
        };
      }

      throw new Error(`无法识别的运算符: "${opTok ? opTok.val : ''}"`);
    }

    const fn = parseOr();
    if (pos < tokens.length) {
      throw new Error(`筛选语句末尾存在未解析的内容: "${tokens[pos].val}"`);
    }
    return fn;
  }

  function parseFullSqlBar(rawSql, validColumns) {
    let q = String(rawSql || '').trim();
    if (!q) return { predicate: null, groupBy: null, orderBy: null, limit: null };

    // Remove trailing semicolon
    q = q.replace(/;+$/, '').trim();

    // Extract LIMIT
    let limit = null;
    const limitMatch = q.match(/\bLIMIT\s+(\d+)\s*$/i);
    if (limitMatch) {
      limit = Math.max(1, parseInt(limitMatch[1], 10));
      q = q.slice(0, limitMatch.index).trim();
    }

    // Extract ORDER BY
    let orderBy = null;
    const orderMatch = q.match(/\bORDER\s+BY\s+([^\s]+)(?:\s+(ASC|DESC))?\s*$/i);
    if (orderMatch) {
      const colRaw = orderMatch[1].replace(/^[\[`'"]|[\]`'"]$/g, '');
      const col = validColumns.find((c) => c === colRaw || c.toLowerCase() === colRaw.toLowerCase());
      if (!col) throw new Error(`ORDER BY 字段 "${colRaw}" 不存在。`);
      orderBy = { col, dir: (orderMatch[2] || 'ASC').toUpperCase() };
      q = q.slice(0, orderMatch.index).trim();
    }

    // Extract GROUP BY
    let groupBy = null;
    const groupMatch = q.match(/\bGROUP\s+BY\s+([^\s]+)\s*$/i);
    if (groupMatch) {
      const colRaw = groupMatch[1].replace(/^[\[`'"]|[\]`'"]$/g, '');
      const col = validColumns.find((c) => c === colRaw || c.toLowerCase() === colRaw.toLowerCase());
      if (!col) throw new Error(`GROUP BY 字段 "${colRaw}" 不存在。`);
      groupBy = col;
      q = q.slice(0, groupMatch.index).trim();
    }

    // Strip optional SELECT ... FROM ... WHERE prefix
    let wherePart = q;
    const whereIdx = q.search(/\bWHERE\b/i);
    if (whereIdx !== -1) {
      wherePart = q.slice(whereIdx + 5).trim();
    } else if (/^SELECT\b/i.test(q)) {
      wherePart = '';
    }

    const predicate = wherePart ? parseWherePredicate(wherePart, validColumns) : null;
    return { predicate, groupBy, orderBy, limit };
  }

  // ==================== SAFE ARITHMETIC FORMULA PARSER (ZERO eval) ====================
  function compileFormula(expr, validNumCols) {
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }
      if ('+-*/()'.includes(ch)) { tokens.push({ type: ch, val: ch }); i++; continue; }
      if (ch === '[') {
        let s = '';
        i++;
        while (i < expr.length && expr[i] !== ']') s += expr[i++];
        if (i >= expr.length) throw new Error('方括号字段名未闭合');
        i++;
        tokens.push({ type: 'COL', val: s.trim() });
        continue;
      }
      if (/[0-9.]/.test(ch)) {
        let s = '';
        while (i < expr.length && /[0-9.]/.test(expr[i])) s += expr[i++];
        const n = Number(s);
        if (!Number.isFinite(n)) throw new Error(`无效数字: ${s}`);
        tokens.push({ type: 'NUM', val: n });
        continue;
      }
      let ident = '';
      while (i < expr.length && !/[\s+\-*/()[\]]/.test(expr[i])) ident += expr[i++];
      if (!ident) throw new Error(`无效字符: ${ch}`);
      tokens.push({ type: 'COL', val: ident });
    }

    let pos = 0;
    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++];

    function parseAddSub() {
      let left = parseMulDiv();
      while (peek() && (peek().type === '+' || peek().type === '-')) {
        const op = consume().type;
        const right = parseMulDiv();
        const l = left;
        left = op === '+' ? (row) => l(row) + right(row) : (row) => l(row) - right(row);
      }
      return left;
    }

    function parseMulDiv() {
      let left = parseUnary();
      while (peek() && (peek().type === '*' || peek().type === '/')) {
        const op = consume().type;
        const right = parseUnary();
        const l = left;
        left = op === '*'
          ? (row) => l(row) * right(row)
          : (row) => {
              const denom = right(row);
              return denom === 0 ? 0 : l(row) / denom;
            };
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === '-') {
        consume();
        const inner = parseUnary();
        return (row) => -inner(row);
      }
      if (peek() && peek().type === '+') {
        consume();
        return parseUnary();
      }
      return parseAtom();
    }

    function parseAtom() {
      const t = consume();
      if (!t) throw new Error('公式不完整');
      if (t.type === 'NUM') return () => t.val;
      if (t.type === '(') {
        const fn = parseAddSub();
        if (!peek() || peek().type !== ')') throw new Error('括号未闭合');
        consume();
        return fn;
      }
      if (t.type === 'COL') {
        if (!validNumCols.includes(t.val)) {
          throw new Error(`未找到数值字段 "${t.val}"`);
        }
        const col = t.val;
        return (row) => {
          const n = parseNumber(row[col]);
          return Number.isNaN(n) ? 0 : n;
        };
      }
      throw new Error(`意外符号: ${t.val}`);
    }

    const fn = parseAddSub();
    if (pos < tokens.length) throw new Error(`多余内容: ${tokens[pos].val}`);
    return fn;
  }

  // ==================== CORE DATA PIPELINE ====================
  function loadWorkbookDataset({ sourceType, activeDemoId, fileName, encodingLabel, sheets, rawCsvBytes = null }) {
    state.sourceType = sourceType;
    if (activeDemoId) state.activeDemoId = activeDemoId;
    state.fileName = fileName;
    state.encodingLabel = encodingLabel;
    state.sheets = sheets;
    state.rawCsvBytes = rawCsvBytes;
    state.activeSheetIdx = 0;

    // Update Demo buttons active state
    $('btnDemoEcom').classList.toggle('active', sourceType === 'demo' && activeDemoId === 'ecommerce');
    $('btnDemoExpense').classList.toggle('active', sourceType === 'demo' && activeDemoId === 'expense');

    // File name & encoding badges
    $('fileNameBadge').textContent = fileName;
    $('fileNameBadge').title = fileName;
    $('encodingBadge').textContent = encodingLabel;
    $('encodingSelect').classList.toggle('hidden', sourceType !== 'csv');

    // Sheet selector
    const sheetSel = $('sheetSelect');
    sheetSel.innerHTML = '';
    sheets.forEach((sh, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `工作表：${sh.name} (${sh.rows.length}行)`;
      sheetSel.appendChild(opt);
    });
    sheetSel.classList.toggle('hidden', sheets.length <= 1);
    sheetSel.value = '0';

    activateSheet(0);
  }

  function activateSheet(sheetIdx) {
    state.activeSheetIdx = sheetIdx;
    const sheet = state.sheets[sheetIdx];
    // Clone shallowly so formula columns don't mutate original sample constant
    state.allRows = sheet.rows.map((r) => ({ ...r }));
    const { columns, schema } = analyzeSchema(state.allRows);
    state.columns = columns;
    state.schema = schema;

    const defaults = pickDefaultMappings(columns, schema);
    state.metricCol = defaults.primaryMetric;
    state.scatterXCol = defaults.scatterX;
    state.dateCol = defaults.dateCol;
    state.dim1Col = defaults.dim1;
    state.dim2Col = defaults.dim2;
    state.aggMethod = 'sum';

    // Reset filters
    state.quickFilterValues = {};
    state.globalSearch = '';
    state.sqlQuery = '';
    state.crossFilter = null;
    state.rawPage = 1;
    $('sqlInput').value = '';
    $('globalSearch').value = '';
    $('sqlErrorBar').classList.add('hidden');

    // Pivot defaults
    state.pivotDim = defaults.dim1;
    state.pivotSubDim = '';
    state.pivotMetric = defaults.primaryMetric;
    state.pivotSort = 'sum_desc';

    populateControlSelects();
    buildSqlPresets();
    renderSchemaInspector();
    recomputeAndRender();
  }

  function populateControlSelects() {
    const numCols = state.columns.filter((c) => state.schema[c].type === 'number');
    const dateCols = state.columns.filter((c) => state.schema[c].type === 'date');
    const catCols = state.columns.filter((c) => state.schema[c].type === 'category');
    const allDimCols = catCols.length ? catCols : state.columns;

    function fillSelect(selEl, opts, selected, emptyLabel) {
      selEl.innerHTML = '';
      if (emptyLabel !== undefined) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = emptyLabel;
        selEl.appendChild(opt);
      }
      for (const c of opts) {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        selEl.appendChild(opt);
      }
      if (selected && opts.includes(selected)) selEl.value = selected;
      else if (emptyLabel !== undefined) selEl.value = '';
      else if (opts.length) selEl.value = opts[0];
    }

    fillSelect($('metricSelect'), numCols.length ? numCols : state.columns, state.metricCol);
    $('aggSelect').value = state.aggMethod;
    fillSelect($('dateSelect'), dateCols, state.dateCol, dateCols.length ? undefined : '无时间列');
    if (dateCols.length && !state.dateCol) state.dateCol = dateCols[0];

    fillSelect($('dim1Select'), allDimCols, state.dim1Col);
    fillSelect($('dim2Select'), allDimCols, state.dim2Col);
    fillSelect($('scatterXSelect'), numCols.length ? numCols : state.columns, state.scatterXCol);

    // Pivot controls
    fillSelect($('pivotDimSelect'), allDimCols, state.pivotDim);
    fillSelect($('pivotSubDimSelect'), allDimCols, state.pivotSubDim, '不拆解');
    fillSelect($('pivotMetricSelect'), numCols.length ? numCols : state.columns, state.pivotMetric);
    $('pivotSortSelect').value = state.pivotSort;

    // Quick dimension filters (up to 2 crisp dropdowns so mapping row stays single-line at 1280px)
    const qfCols = catCols
      .filter((c) => state.schema[c].uniqueCount >= 2 && state.schema[c].uniqueCount <= 20)
      .slice(0, 2);
    state.quickFilterCols = qfCols;

    const qfContainer = $('quickFiltersContainer');
    qfContainer.innerHTML = '';
    for (const col of qfCols) {
      const uniq = Array.from(new Set(state.allRows.map((r) => String(r[col] ?? '').trim()).filter(Boolean))).sort();
      const sel = document.createElement('select');
      sel.className = 'compact-select';
      sel.dataset.filterCol = col;
      sel.title = `按 ${col} 筛选`;
      const allOpt = document.createElement('option');
      allOpt.value = '';
      allOpt.textContent = `${col}：全部`;
      sel.appendChild(allOpt);
      for (const v of uniq) {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = v;
        sel.appendChild(opt);
      }
      sel.value = state.quickFilterValues[col] || '';
      sel.addEventListener('change', () => {
        state.quickFilterValues[col] = sel.value;
        state.rawPage = 1;
        recomputeAndRender();
      });
      qfContainer.appendChild(sel);
    }
  }

  function buildSqlPresets() {
    const box = $('sqlPresets');
    box.innerHTML = '';
    const metric = state.metricCol;
    const dim1 = state.dim1Col;
    const dim2 = state.dim2Col;
    if (!metric) return;

    // Calculate median/mean threshold dynamically so presets always return rich results
    const vals = state.allRows.map((r) => parseNumber(r[metric])).filter((n) => !Number.isNaN(n));
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const threshold = Math.round(avg * 1.15);
    const topDim2Val = dim2 && state.allRows.length ? String(state.allRows[0][dim2] || '') : '';

    const presets = [
      { label: '高于均值大单', sql: `${metric} > ${threshold}` },
      topDim2Val ? { label: `${topDim2Val}精选`, sql: `${dim2} = '${topDim2Val}' ORDER BY ${metric} DESC` } : null,
      { label: 'TOP 30 峰值', sql: `ORDER BY ${metric} DESC LIMIT 30` },
      dim1 ? { label: `按${dim1}透视`, sql: `GROUP BY ${dim1}` } : null,
    ].filter(Boolean);

    for (const p of presets) {
      const btn = document.createElement('button');
      btn.className = 'preset-chip';
      btn.textContent = p.label;
      btn.title = p.sql;
      btn.addEventListener('click', () => {
        $('sqlInput').value = p.sql;
        state.sqlQuery = p.sql;
        state.rawPage = 1;
        recomputeAndRender();
      });
      box.appendChild(btn);
    }
  }

  function recomputeAndRender() {
    const t0 = performance.now();
    const errEl = $('sqlErrorBar');
    errEl.classList.add('hidden');

    let parsedSql = { predicate: null, groupBy: null, orderBy: null, limit: null };
    if (state.sqlQuery.trim()) {
      try {
        parsedSql = parseFullSqlBar(state.sqlQuery, state.columns);
      } catch (err) {
        errEl.textContent = `查询语法提示：${err.message}`;
        errEl.classList.remove('hidden');
      }
    }

    // If SQL contains GROUP BY, sync pivot & dim1 cleanly
    if (parsedSql.groupBy && state.columns.includes(parsedSql.groupBy)) {
      state.dim1Col = parsedSql.groupBy;
      state.pivotDim = parsedSql.groupBy;
      if ($('dim1Select').value !== parsedSql.groupBy) $('dim1Select').value = parsedSql.groupBy;
      if ($('pivotDimSelect').value !== parsedSql.groupBy) $('pivotDimSelect').value = parsedSql.groupBy;
    }

    const searchLower = state.globalSearch.trim().toLowerCase();
    const activeQfEntries = Object.entries(state.quickFilterValues).filter(([, v]) => v !== '');
    const cf = state.crossFilter;

    let rows = [];
    for (let i = 0; i < state.allRows.length; i++) {
      const r = state.allRows[i];

      // Quick dimension filters
      let ok = true;
      for (let j = 0; j < activeQfEntries.length; j++) {
        const [col, target] = activeQfEntries[j];
        if (String(r[col] ?? '').trim() !== target) { ok = false; break; }
      }
      if (!ok) continue;

      // Cross-filter from clicking a chart bar/slice/point or pivot row
      if (cf) {
        if (cf.isDateBucket) {
          const bk = getDateBucket(r[cf.col], cf.granularity);
          if (bk !== cf.value) continue;
        } else if (String(r[cf.col] ?? '').trim() !== cf.value) {
          continue;
        }
      }

      // Global text search
      if (searchLower) {
        let hit = false;
        for (let k = 0; k < state.columns.length; k++) {
          if (String(r[state.columns[k]] ?? '').toLowerCase().includes(searchLower)) {
            hit = true;
            break;
          }
        }
        if (!hit) continue;
      }

      // SQL WHERE predicate
      if (parsedSql.predicate && !parsedSql.predicate(r)) continue;

      rows.push(r);
    }

    // SQL ORDER BY
    if (parsedSql.orderBy) {
      const { col, dir } = parsedSql.orderBy;
      const isNum = state.schema[col] && state.schema[col].type === 'number';
      const mul = dir === 'DESC' ? -1 : 1;
      rows.sort((a, b) => {
        if (isNum) {
          const na = parseNumber(a[col]);
          const nb = parseNumber(b[col]);
          return ((Number.isNaN(na) ? -Infinity : na) - (Number.isNaN(nb) ? -Infinity : nb)) * mul;
        }
        return String(a[col] ?? '').localeCompare(String(b[col] ?? ''), 'zh-CN') * mul;
      });
    }

    // SQL LIMIT
    if (parsedSql.limit !== null && rows.length > parsedSql.limit) {
      rows = rows.slice(0, parsedSql.limit);
    }

    state.filteredRows = rows;
    state.lastQueryMs = Math.max(0.1, performance.now() - t0);

    // Telemetry & Cross-filter chip
    $('rowStatsBadge').textContent = `${rows.length.toLocaleString('zh-CN')} / ${state.allRows.length.toLocaleString('zh-CN')} 行 · ${state.lastQueryMs.toFixed(1)} ms`;
    const cfChip = $('crossFilterChip');
    if (state.crossFilter) {
      cfChip.textContent = `联动筛选：${state.crossFilter.col} = ${state.crossFilter.value} ×`;
      cfChip.classList.remove('hidden');
    } else {
      cfChip.classList.add('hidden');
    }

    renderKpis();
    renderAllCharts();
    renderPivotTable();
    renderRawTable();
  }

  // ==================== AGGREGATION HELPERS ====================
  function computeMetricAgg(sum, count, min, max, method) {
    if (count === 0) return 0;
    if (method === 'sum') return sum;
    if (method === 'avg') return sum / count;
    if (method === 'count') return count;
    if (method === 'max') return max;
    if (method === 'min') return min;
    return sum;
  }

  function aggLabelZh(method) {
    return { sum: '总计', avg: '均值', count: '记录数', max: '最大值', min: '最小值' }[method] || '汇总';
  }

  function getDateBucket(rawVal, granularity) {
    const norm = parseDateNormalized(rawVal);
    if (!norm) return null;
    if (/^\d{4}-Q[1-4]$/.test(norm)) return norm;
    if (granularity === 'quarter') {
      const y = norm.slice(0, 4);
      const mo = parseInt(norm.slice(5, 7), 10);
      return `${y}-Q${Math.ceil(mo / 3)}`;
    }
    if (granularity === 'month' || norm.length === 7) {
      return norm.slice(0, 7);
    }
    return norm;
  }

  function chooseTrendGranularity(rows, dateCol) {
    if (state.trendGranularity !== 'auto') return state.trendGranularity;
    const days = new Set();
    const months = new Set();
    for (let i = 0; i < rows.length; i++) {
      const norm = parseDateNormalized(rows[i][dateCol]);
      if (!norm) continue;
      if (/^\d{4}-Q[1-4]$/.test(norm)) return 'quarter';
      days.add(norm);
      months.add(norm.slice(0, 7));
    }
    if (days.size <= 31 && days.size > months.size) return 'day';
    if (months.size <= 36) return 'month';
    return 'quarter';
  }

  function aggregateByKey(rows, keyFn, metricCol, method) {
    const map = new Map();
    for (let i = 0; i < rows.length; i++) {
      const key = keyFn(rows[i]);
      if (key === null || key === undefined || key === '') continue;
      const val = metricCol ? parseNumber(rows[i][metricCol]) : 1;
      const validVal = Number.isNaN(val) ? 0 : val;
      let acc = map.get(key);
      if (!acc) {
        acc = { key, sum: 0, count: 0, min: Infinity, max: -Infinity };
        map.set(key, acc);
      }
      acc.sum += validVal;
      acc.count += 1;
      if (validVal < acc.min) acc.min = validVal;
      if (validVal > acc.max) acc.max = validVal;
    }
    const list = [];
    for (const acc of map.values()) {
      list.push({
        key: acc.key,
        sum: acc.sum,
        count: acc.count,
        avg: acc.count ? acc.sum / acc.count : 0,
        min: acc.min === Infinity ? 0 : acc.min,
        max: acc.max === -Infinity ? 0 : acc.max,
        value: computeMetricAgg(acc.sum, acc.count, acc.min, acc.max, method),
      });
    }
    return list;
  }

  // ==================== EXECUTIVE KPI CARDS ====================
  function renderKpis() {
    const rows = state.filteredRows;
    const metric = state.metricCol;
    const colInfo = state.schema[metric] || { isCurrency: false, isPercent: false };
    const isCount = state.aggMethod === 'count';
    const isCurr = !isCount && colInfo.isCurrency;
    const isPct = !isCount && colInfo.isPercent;

    let sum = 0;
    let validCount = 0;
    let maxVal = -Infinity;
    let maxRow = null;
    const nums = [];

    for (let i = 0; i < rows.length; i++) {
      const n = parseNumber(rows[i][metric]);
      if (!Number.isNaN(n)) {
        sum += n;
        validCount++;
        nums.push(n);
        if (n > maxVal) {
          maxVal = n;
          maxRow = rows[i];
        }
      }
    }

    // Total dataset baseline for share %
    let totalBaseline = 0;
    for (let i = 0; i < state.allRows.length; i++) {
      const n = parseNumber(state.allRows[i][metric]);
      if (!Number.isNaN(n)) totalBaseline += n;
    }

    nums.sort((a, b) => a - b);
    const avg = validCount ? sum / validCount : 0;
    const median = validCount ? (validCount % 2 === 1 ? nums[(validCount - 1) >> 1] : (nums[validCount / 2 - 1] + nums[validCount / 2]) / 2) : 0;
    const mainVal = state.aggMethod === 'sum' ? sum : state.aggMethod === 'avg' ? avg : state.aggMethod === 'count' ? rows.length : state.aggMethod === 'max' ? (validCount ? maxVal : 0) : (validCount ? nums[0] : 0);

    const shareOfAll = totalBaseline > 0 ? (sum / totalBaseline) * 100 : 100;
    const rowRetention = state.allRows.length > 0 ? (rows.length / state.allRows.length) * 100 : 100;

    // Card 1: Total / Primary Agg
    $('kpi1Label').textContent = `${metric || '主指标'} · ${aggLabelZh(state.aggMethod)}`;
    $('kpi1Tag').textContent = state.aggMethod.toUpperCase();
    $('kpi1Val').textContent = formatCompact(mainVal, isCurr, isPct);
    $('kpi1Sub').textContent = `占全量 ${shareOfAll.toFixed(1)}% · 精确 ${formatExact(mainVal, isCurr, isPct)}`;

    // Card 2: Mean & Median
    $('kpi2Label').textContent = `${metric || '指标'} · 单条均值`;
    $('kpi2Tag').textContent = 'AVG';
    $('kpi2Val').textContent = formatCompact(avg, colInfo.isCurrency, colInfo.isPercent);
    $('kpi2Sub').textContent = `中位数 ${formatCompact(median, colInfo.isCurrency, colInfo.isPercent)} · 有效值 ${validCount} 条`;

    // Card 3: Record Count
    $('kpi3Tag').textContent = `${rowRetention.toFixed(0)}%`;
    $('kpi3Val').textContent = `${rows.length.toLocaleString('zh-CN')} 条`;
    $('kpi3Sub').textContent = `原始 ${state.allRows.length.toLocaleString('zh-CN')} 条 · 共 ${state.columns.length} 列字段`;

    // Card 4: Peak Record
    $('kpi4Label').textContent = `单条峰值 · ${metric || ''}`;
    $('kpi4Val').textContent = validCount ? formatCompact(maxVal, colInfo.isCurrency, colInfo.isPercent) : '--';
    const peakCtx = maxRow
      ? [state.dim1Col ? maxRow[state.dim1Col] : '', state.dim2Col && state.dim2Col !== state.dim1Col ? maxRow[state.dim2Col] : '']
          .filter(Boolean)
          .join(' · ')
      : '暂无数据';
    $('kpi4Sub').textContent = `峰值来源：${peakCtx || '--'}`;

    // Card 5: Period-over-Period Growth OR Top-1 Dimension Concentration
    const kpi5ValEl = $('kpi5Val');
    kpi5ValEl.classList.remove('pos', 'neg');
    let kpi5Label = '头部维度占比';
    let kpi5Tag = 'TOP1';
    let kpi5Val = '--';
    let kpi5Sub = '--';

    // Top-1 share for subtitle or fallback
    const dimGroups = state.dim1Col
      ? aggregateByKey(rows, (r) => String(r[state.dim1Col] ?? '').trim() || '未分类', metric, 'sum').sort((a, b) => b.sum - a.sum)
      : [];
    const top1 = dimGroups[0];
    const top1Share = top1 && sum > 0 ? (top1.sum / sum) * 100 : 0;

    let hasMom = false;
    if (state.dateCol && rows.length >= 2) {
      const gran = chooseTrendGranularity(rows, state.dateCol);
      const periods = aggregateByKey(rows, (r) => getDateBucket(r[state.dateCol], gran), metric, state.aggMethod)
        .sort((a, b) => a.key.localeCompare(b.key));
      if (periods.length >= 2) {
        const last = periods[periods.length - 1];
        const prev = periods[periods.length - 2];
        if (Math.abs(prev.value) > 1e-9) {
          const pct = ((last.value - prev.value) / Math.abs(prev.value)) * 100;
          kpi5Label = `末期环比 (${last.key})`;
          kpi5Tag = gran === 'quarter' ? 'QoQ' : gran === 'day' ? 'DoD' : 'MoM';
          kpi5Val = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`;
          kpi5ValEl.classList.add(pct >= 0 ? 'pos' : 'neg');
          kpi5Sub = `较 ${prev.key} · TOP1 ${top1 ? `${top1.key} (${top1Share.toFixed(1)}%)` : '--'}`;
          hasMom = true;
        }
      }
    }

    if (!hasMom && top1) {
      kpi5Label = `头部分组占比 (${state.dim1Col})`;
      kpi5Tag = 'SHARE';
      kpi5Val = `${top1Share.toFixed(1)}%`;
      kpi5ValEl.classList.add('pos');
      kpi5Sub = `TOP1：${top1.key} (${formatCompact(top1.sum, colInfo.isCurrency, colInfo.isPercent)})`;
    }

    $('kpi5Label').textContent = kpi5Label;
    $('kpi5Tag').textContent = kpi5Tag;
    kpi5ValEl.textContent = kpi5Val;
    $('kpi5Sub').textContent = kpi5Sub;

    state.lastKpis = [
      { label: $('kpi1Label').textContent, tag: $('kpi1Tag').textContent, val: $('kpi1Val').textContent, sub: $('kpi1Sub').textContent },
      { label: $('kpi2Label').textContent, tag: $('kpi2Tag').textContent, val: $('kpi2Val').textContent, sub: $('kpi2Sub').textContent },
      { label: '有效分析记录', tag: $('kpi3Tag').textContent, val: $('kpi3Val').textContent, sub: $('kpi3Sub').textContent },
      { label: $('kpi4Label').textContent, tag: 'PEAK', val: $('kpi4Val').textContent, sub: $('kpi4Sub').textContent },
      { label: kpi5Label, tag: kpi5Tag, val: kpi5Val, sub: kpi5Sub },
    ];
  }

  // ==================== 4 LINKED INTERACTIVE ECHARTS CHARTS ====================
  function ensureChart(key, domId) {
    if (!state.charts[key]) {
      const dom = $(domId);
      state.charts[key] = window.echarts.init(dom, null, { renderer: 'canvas' });
    }
    return state.charts[key];
  }

  function toggleCrossFilter(col, value, isDateBucket = false, granularity = null) {
    if (
      state.crossFilter &&
      state.crossFilter.col === col &&
      state.crossFilter.value === value
    ) {
      state.crossFilter = null;
    } else {
      state.crossFilter = { col, value, isDateBucket, granularity };
    }
    state.rawPage = 1;
    recomputeAndRender();
  }

  function renderAllCharts() {
    const theme = THEMES[state.theme];
    const rows = state.filteredRows;
    const metric = state.metricCol;
    const colInfo = state.schema[metric] || { isCurrency: false, isPercent: false };
    const isCount = state.aggMethod === 'count';
    const isCurr = !isCount && colInfo.isCurrency;
    const isPct = !isCount && colInfo.isPercent;
    const aggName = aggLabelZh(state.aggMethod);

    // ---------- CHART 1: TREND LINE / AREA ----------
    const cTrend = ensureChart('trend', 'chartTrend');
    let trendOption;
    if (state.dateCol && rows.length) {
      const gran = chooseTrendGranularity(rows, state.dateCol);
      const granZh = gran === 'quarter' ? '按季' : gran === 'day' ? '按日' : '按月';
      const seriesData = aggregateByKey(rows, (r) => getDateBucket(r[state.dateCol], gran), metric, state.aggMethod)
        .sort((a, b) => a.key.localeCompare(b.key));
      const xLabels = seriesData.map((d) => d.key);
      const yVals = seriesData.map((d) => Number(d.value.toFixed(2)));
      const avgLine = yVals.length ? Number((yVals.reduce((a, b) => a + b, 0) / yVals.length).toFixed(2)) : 0;

      $('chart1Title').textContent = `${metric} 趋势走势`;
      $('chart1Sub').textContent = `${granZh}${aggName} · 均线 ${formatCompact(avgLine, isCurr, isPct)} · 点击节点联动筛选`;

      const isArea = state.trendMode === 'area';
      trendOption = {
        backgroundColor: 'transparent',
        color: theme.palette,
        animationDuration: 360,
        tooltip: {
          trigger: 'axis',
          backgroundColor: theme.tooltipBg,
          borderColor: theme.tooltipBorder,
          textStyle: { color: theme.text, fontSize: 12 },
        },
        grid: { top: 30, left: 14, right: 20, bottom: 10, containLabel: true },
        xAxis: {
          type: 'category',
          boundaryGap: !isArea,
          data: xLabels,
          axisLine: { lineStyle: { color: theme.axisLine } },
          axisLabel: { color: theme.subText, fontSize: 11 },
        },
        yAxis: {
          type: 'value',
          axisLabel: {
            color: theme.subText,
            fontSize: 11,
            formatter: (v) => formatCompact(v, isCurr, isPct),
          },
          splitLine: { lineStyle: { color: theme.splitLine, type: 'dashed' } },
        },
        series: [
          {
            name: `${metric}(${aggName})`,
            type: isArea ? 'line' : 'bar',
            smooth: isArea ? 0.35 : false,
            symbol: 'circle',
            symbolSize: 7,
            barMaxWidth: 28,
            data: yVals,
            itemStyle: {
              color: theme.palette[0],
              borderRadius: isArea ? 0 : [5, 5, 0, 0],
            },
            lineStyle: isArea ? { width: 2.8, color: theme.palette[0] } : undefined,
            areaStyle: isArea
              ? {
                  color: {
                    type: 'linear',
                    x: 0, y: 0, x2: 0, y2: 1,
                    colorStops: [
                      { offset: 0, color: `${theme.palette[0]}66` },
                      { offset: 1, color: `${theme.palette[0]}05` },
                    ],
                  },
                }
              : undefined,
            markPoint: {
              symbol: 'roundRect',
              symbolSize: [68, 22],
              symbolOffset: [0, -18],
              label: { fontSize: 10.5, fontWeight: 700, color: '#071120', formatter: (p) => formatCompact(p.value, isCurr, isPct) },
              data: [{ type: 'max', name: '峰值', itemStyle: { color: theme.palette[2], borderRadius: 6 } }],
            },
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: theme.palette[1], type: 'dashed', width: 1.4 },
              label: { color: theme.palette[1], fontSize: 10.5, fontWeight: 700, position: 'insideStartTop', formatter: '均值线' },
              data: [{ yAxis: avgLine }],
            },
          },
        ],
      };

      cTrend.off('click');
      cTrend.on('click', (params) => {
        if (params && params.name) {
          toggleCrossFilter(state.dateCol, params.name, true, gran);
        }
      });
    } else {
      // Fallback when dataset has no date column: use dim2 trend bar
      const fallbackCol = state.dim2Col || state.dim1Col;
      const seriesData = aggregateByKey(rows, (r) => String(r[fallbackCol] ?? '').trim() || '未分类', metric, state.aggMethod)
        .sort((a, b) => b.value - a.value)
        .slice(0, 12);
      $('chart1Title').textContent = `${fallbackCol} 指标分布`;
      $('chart1Sub').textContent = `当前表无日期列，自动切换为 ${fallbackCol} 对比`;
      trendOption = {
        backgroundColor: 'transparent',
        color: theme.palette,
        tooltip: { trigger: 'axis', backgroundColor: theme.tooltipBg, borderColor: theme.tooltipBorder, textStyle: { color: theme.text } },
        grid: { top: 24, left: 14, right: 18, bottom: 10, containLabel: true },
        xAxis: { type: 'category', data: seriesData.map((d) => d.key), axisLabel: { color: theme.subText, fontSize: 11 } },
        yAxis: { type: 'value', axisLabel: { color: theme.subText, formatter: (v) => formatCompact(v, isCurr, isPct) }, splitLine: { lineStyle: { color: theme.splitLine, type: 'dashed' } } },
        series: [{ name: metric, type: 'bar', barMaxWidth: 32, data: seriesData.map((d) => Number(d.value.toFixed(2))), itemStyle: { borderRadius: [5, 5, 0, 0] } }],
      };
      cTrend.off('click');
      cTrend.on('click', (params) => {
        if (params && params.name && fallbackCol) toggleCrossFilter(fallbackCol, params.name);
      });
    }
    cTrend.setOption(trendOption, true);
    state.chartOptions.trend = trendOption;

    // ---------- CHART 2: DIMENSION TOP RANKING BAR ----------
    const cRank = ensureChart('rank', 'chartRank');
    const dim1 = state.dim1Col;
    const rankAll = aggregateByKey(rows, (r) => String(r[dim1] ?? '').trim() || '未分类', metric, state.aggMethod)
      .sort((a, b) => b.value - a.value);
    const rankSlice = rankAll.slice(0, state.rankTopN);
    const isHoriz = state.rankMode === 'horizontal';
    const orderedRank = isHoriz ? [...rankSlice].reverse() : rankSlice;

    $('chart2Title').textContent = `${dim1} TOP 排行`;
    $('chart2Sub').textContent = `展示前 ${rankSlice.length} 项（共 ${rankAll.length} 项）· 点击柱条筛选`;

    const rankOption = {
      backgroundColor: 'transparent',
      color: theme.palette,
      animationDuration: 360,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
      },
      grid: { top: 14, left: 12, right: isHoriz ? 56 : 16, bottom: 10, containLabel: true },
      xAxis: isHoriz
        ? {
            type: 'value',
            axisLabel: { color: theme.subText, fontSize: 10.5, formatter: (v) => formatCompact(v, isCurr, isPct) },
            splitLine: { lineStyle: { color: theme.splitLine, type: 'dashed' } },
          }
        : {
            type: 'category',
            data: orderedRank.map((d) => d.key),
            axisLine: { lineStyle: { color: theme.axisLine } },
            axisLabel: { color: theme.subText, fontSize: 11, interval: 0, rotate: orderedRank.length > 6 ? 22 : 0 },
          },
      yAxis: isHoriz
        ? {
            type: 'category',
            data: orderedRank.map((d) => d.key),
            axisLine: { lineStyle: { color: theme.axisLine } },
            axisLabel: { color: theme.text, fontSize: 11.5, fontWeight: 600 },
          }
        : {
            type: 'value',
            axisLabel: { color: theme.subText, fontSize: 11, formatter: (v) => formatCompact(v, isCurr, isPct) },
            splitLine: { lineStyle: { color: theme.splitLine, type: 'dashed' } },
          },
      series: [
        {
          name: `${metric}(${aggName})`,
          type: 'bar',
          barMaxWidth: 22,
          data: orderedRank.map((d, idx) => {
            const colorIdx = isHoriz ? (orderedRank.length - 1 - idx) : idx;
            const c = theme.palette[colorIdx % theme.palette.length];
            const isSelected = state.crossFilter && state.crossFilter.col === dim1 && state.crossFilter.value === d.key;
            return {
              value: Number(d.value.toFixed(2)),
              itemStyle: {
                color: c,
                borderRadius: isHoriz ? [0, 5, 5, 0] : [5, 5, 0, 0],
                borderColor: isSelected ? theme.text : 'transparent',
                borderWidth: isSelected ? 2 : 0,
              },
            };
          }),
          label: {
            show: true,
            position: isHoriz ? 'right' : 'top',
            color: theme.subText,
            fontSize: 10.5,
            fontWeight: 600,
            formatter: (p) => formatCompact(p.value, isCurr, isPct),
          },
        },
      ],
    };
    cRank.setOption(rankOption, true);
    state.chartOptions.rank = rankOption;
    cRank.off('click');
    cRank.on('click', (params) => {
      if (params && params.name && dim1) toggleCrossFilter(dim1, params.name);
    });

    // ---------- CHART 3: COMPOSITION DONUT / ROSE ----------
    const cShare = ensureChart('share', 'chartShare');
    const shareDim = state.dim2Col && state.dim2Col !== state.dim1Col ? state.dim2Col : state.dim1Col;
    const shareAll = aggregateByKey(rows, (r) => String(r[shareDim] ?? '').trim() || '未分类', metric, 'sum')
      .filter((d) => d.sum > 0)
      .sort((a, b) => b.sum - a.sum);

    let pieData = shareAll.slice(0, 7).map((d) => ({ name: d.key, value: Number(d.sum.toFixed(2)) }));
    if (shareAll.length > 7) {
      const rest = shareAll.slice(7).reduce((acc, d) => acc + d.sum, 0);
      if (rest > 0) pieData.push({ name: '其他合并', value: Number(rest.toFixed(2)) });
    }
    const pieTotal = pieData.reduce((acc, d) => acc + d.value, 0);
    const isRose = state.shareMode === 'rose';

    $('chart3Title').textContent = `${shareDim} 构成占比`;
    $('chart3Sub').textContent = `总计 ${formatCompact(pieTotal, colInfo.isCurrency, colInfo.isPercent)} · 点击扇区交叉筛选`;

    const shareOption = {
      backgroundColor: 'transparent',
      color: theme.palette,
      animationDuration: 360,
      tooltip: {
        trigger: 'item',
        backgroundColor: theme.tooltipBg,
        borderColor: theme.tooltipBorder,
        textStyle: { color: theme.text, fontSize: 12 },
        formatter: (p) => `${p.name}<br/>${metric}：<b>${formatExact(p.value, colInfo.isCurrency, colInfo.isPercent)}</b> (${p.percent}%)`,
      },
      legend: {
        type: 'scroll',
        orient: 'vertical',
        right: 6,
        top: 'middle',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: theme.subText, fontSize: 11 },
        pageTextStyle: { color: theme.subText },
      },
      title: !isRose
        ? {
            text: formatCompact(pieTotal, colInfo.isCurrency, colInfo.isPercent),
            subtext: `${shareDim}合计`,
            left: '36%',
            top: '41%',
            textAlign: 'center',
            textStyle: { color: theme.text, fontSize: 16, fontWeight: 800 },
            subtextStyle: { color: theme.subText, fontSize: 10.5 },
          }
        : undefined,
      series: [
        {
          name: shareDim,
          type: 'pie',
          center: ['36%', '50%'],
          radius: isRose ? ['20%', '72%'] : ['45%', '69%'],
          roseType: isRose ? 'radius' : false,
          itemStyle: {
            borderRadius: 6,
            borderColor: theme.cardBg,
            borderWidth: 2,
          },
          label: {
            show: true,
            color: theme.subText,
            fontSize: 10.5,
            formatter: '{b}\n{d}%',
          },
          labelLine: { length: 8, length2: 10 },
          data: pieData,
        },
      ],
    };
    cShare.setOption(shareOption, true);
    state.chartOptions.share = shareOption;
    cShare.off('click');
    cShare.on('click', (params) => {
      if (params && params.name && params.name !== '其他合并' && shareDim) {
        toggleCrossFilter(shareDim, params.name);
      }
    });

    // ---------- CHART 4: GROUPED COMPARISON / CUSTOM X-Y SCATTER ----------
    const cCompare = ensureChart('compare', 'chartCompare');
    let compareOption;

    if (state.compareMode === 'scatter') {
      const xCol = state.scatterXCol || metric;
      const yCol = metric;
      const xInfo = state.schema[xCol] || { isCurrency: false, isPercent: false };
      const groupCol = state.dim2Col || state.dim1Col;

      $('chart4Title').textContent = `${xCol} vs ${yCol} 散点相关性`;
      $('chart4Sub').textContent = `按 ${groupCol} 着色 · 识别高值与异常分布`;

      // Cap scatter points cleanly at 1500 for 100k+ row smoothness
      const step = Math.max(1, Math.floor(rows.length / 1500));
      const groupMap = new Map();
      for (let i = 0; i < rows.length; i += step) {
        const r = rows[i];
        const xv = parseNumber(r[xCol]);
        const yv = parseNumber(r[yCol]);
        if (Number.isNaN(xv) || Number.isNaN(yv)) continue;
        const g = groupCol ? String(r[groupCol] ?? '其他').trim() || '其他' : '全部';
        if (!groupMap.has(g)) groupMap.set(g, []);
        groupMap.get(g).push([Number(xv.toFixed(2)), Number(yv.toFixed(2)), String(r[state.dim1Col] ?? '')]);
      }

      const topGroups = Array.from(groupMap.entries())
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 6);

      compareOption = {
        backgroundColor: 'transparent',
        color: theme.palette,
        animationDuration: 360,
        tooltip: {
          trigger: 'item',
          backgroundColor: theme.tooltipBg,
          borderColor: theme.tooltipBorder,
          textStyle: { color: theme.text, fontSize: 12 },
          formatter: (p) => `${p.seriesName}${p.data[2] ? ` · ${p.data[2]}` : ''}<br/>${xCol}：<b>${formatExact(p.data[0], xInfo.isCurrency, xInfo.isPercent)}</b><br/>${yCol}：<b>${formatExact(p.data[1], colInfo.isCurrency, colInfo.isPercent)}</b>`,
        },
        legend: {
          top: 2,
          type: 'scroll',
          itemWidth: 10,
          itemHeight: 10,
          textStyle: { color: theme.subText, fontSize: 11 },
        },
        grid: { top: 32, left: 14, right: 20, bottom: 14, containLabel: true },
        xAxis: {
          type: 'value',
          name: xCol,
          nameLocation: 'middle',
          nameGap: 22,
          nameTextStyle: { color: theme.subText, fontSize: 10.5 },
          axisLabel: { color: theme.subText, fontSize: 10.5, formatter: (v) => formatCompact(v, xInfo.isCurrency, xInfo.isPercent) },
          splitLine: { lineStyle: { color: theme.splitLine, type: 'dashed' } },
        },
        yAxis: {
          type: 'value',
          axisLabel: { color: theme.subText, fontSize: 10.5, formatter: (v) => formatCompact(v, colInfo.isCurrency, colInfo.isPercent) },
          splitLine: { lineStyle: { color: theme.splitLine, type: 'dashed' } },
        },
        series: topGroups.map(([gName, pts]) => ({
          name: gName,
          type: 'scatter',
          symbolSize: 8,
          itemStyle: { opacity: 0.82 },
          data: pts,
        })),
      };
      cCompare.off('click');
      cCompare.on('click', (params) => {
        if (params && params.seriesName && groupCol) toggleCrossFilter(groupCol, params.seriesName);
      });
    } else {
      // Grouped multi-series comparison bar (dim1 x dim2)
      const d1 = state.dim1Col;
      const d2 = state.dim2Col && state.dim2Col !== d1 ? state.dim2Col : d1;
      const topD1 = aggregateByKey(rows, (r) => String(r[d1] ?? '').trim() || '未分类', metric, state.aggMethod)
        .sort((a, b) => b.value - a.value)
        .slice(0, 6)
        .map((d) => d.key);
      const topD2 = aggregateByKey(rows, (r) => String(r[d2] ?? '').trim() || '未分类', metric, state.aggMethod)
        .sort((a, b) => b.value - a.value)
        .slice(0, 5)
        .map((d) => d.key);

      // Build 2D matrix in one pass
      const cellMap = new Map();
      const d1Set = new Set(topD1);
      const d2Set = new Set(topD2);
      for (let i = 0; i < rows.length; i++) {
        const k1 = String(rows[i][d1] ?? '').trim() || '未分类';
        const k2 = String(rows[i][d2] ?? '').trim() || '未分类';
        if (!d1Set.has(k1) || !d2Set.has(k2)) continue;
        const v = parseNumber(rows[i][metric]);
        const nv = Number.isNaN(v) ? 0 : v;
        const key = `${k1}\x00${k2}`;
        let acc = cellMap.get(key);
        if (!acc) { acc = { sum: 0, count: 0, min: Infinity, max: -Infinity }; cellMap.set(key, acc); }
        acc.sum += nv;
        acc.count += 1;
        if (nv < acc.min) acc.min = nv;
        if (nv > acc.max) acc.max = nv;
      }

      $('chart4Title').textContent = `${d1} × ${d2} 分组对比`;
      $('chart4Sub').textContent = `交叉透视 Top ${topD1.length} × ${topD2.length} · 点击图例开关系列`;

      compareOption = {
        backgroundColor: 'transparent',
        color: theme.palette,
        animationDuration: 360,
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'shadow' },
          backgroundColor: theme.tooltipBg,
          borderColor: theme.tooltipBorder,
          textStyle: { color: theme.text, fontSize: 12 },
        },
        legend: {
          top: 2,
          type: 'scroll',
          itemWidth: 10,
          itemHeight: 10,
          textStyle: { color: theme.subText, fontSize: 11 },
          pageTextStyle: { color: theme.subText },
        },
        grid: { top: 32, left: 12, right: 14, bottom: 10, containLabel: true },
        xAxis: {
          type: 'category',
          data: topD1,
          axisLine: { lineStyle: { color: theme.axisLine } },
          axisLabel: { color: theme.subText, fontSize: 11, interval: 0 },
        },
        yAxis: {
          type: 'value',
          axisLabel: { color: theme.subText, fontSize: 10.5, formatter: (v) => formatCompact(v, isCurr, isPct) },
          splitLine: { lineStyle: { color: theme.splitLine, type: 'dashed' } },
        },
        series: topD2.map((sName) => ({
          name: sName,
          type: 'bar',
          barMaxWidth: 16,
          itemStyle: { borderRadius: [3, 3, 0, 0] },
          data: topD1.map((xName) => {
            const acc = cellMap.get(`${xName}\x00${sName}`);
            if (!acc) return 0;
            return Number(computeMetricAgg(acc.sum, acc.count, acc.min, acc.max, state.aggMethod).toFixed(2));
          }),
        })),
      };

      cCompare.off('click');
      cCompare.on('click', (params) => {
        if (params && params.name && d1) toggleCrossFilter(d1, params.name);
      });
    }

    cCompare.setOption(compareOption, true);
    state.chartOptions.compare = compareOption;
  }

  // ==================== PIVOT TABLE & RAW TABLE ====================
  function renderPivotTable() {
    const dim = state.pivotDim || state.dim1Col;
    const subDim = state.pivotSubDim && state.pivotSubDim !== dim ? state.pivotSubDim : '';
    const metric = state.pivotMetric || state.metricCol;
    const colInfo = state.schema[metric] || { isCurrency: false, isPercent: false };

    $('pivotColDim').textContent = subDim ? `${dim} / ${subDim}` : dim;

    const groups = aggregateByKey(
      state.filteredRows,
      (r) => {
        const a = String(r[dim] ?? '').trim() || '未分类';
        if (!subDim) return a;
        const b = String(r[subDim] ?? '').trim() || '未分类';
        return `${a} / ${b}`;
      },
      metric,
      'sum'
    );

    const sortKey = state.pivotSort;
    groups.sort((a, b) => {
      if (sortKey === 'sum_desc') return b.sum - a.sum;
      if (sortKey === 'avg_desc') return b.avg - a.avg;
      if (sortKey === 'count_desc') return b.count - a.count;
      if (sortKey === 'max_desc') return b.max - a.max;
      return a.key.localeCompare(b.key, 'zh-CN');
    });

    const grandSum = groups.reduce((acc, g) => acc + g.sum, 0);
    const grandCount = groups.reduce((acc, g) => acc + g.count, 0);
    const grandMin = groups.length ? Math.min(...groups.map((g) => g.min)) : 0;
    const grandMax = groups.length ? Math.max(...groups.map((g) => g.max)) : 0;
    const grandAvg = grandCount ? grandSum / grandCount : 0;

    state.pivotRowsCache = groups.map((g) => ({
      ...g,
      sharePct: grandSum > 0 ? (g.sum / grandSum) * 100 : 0,
    }));

    const tbody = $('pivotTbody');
    if (!groups.length) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:20px;">当前筛选条件下暂无匹配数据</td></tr>';
      return;
    }

    const htmlParts = [];
    for (let i = 0; i < state.pivotRowsCache.length; i++) {
      const g = state.pivotRowsCache[i];
      const barW = Math.min(100, Math.max(0, g.sharePct)).toFixed(1);
      const clickVal = subDim ? g.key.split(' / ')[0] : g.key;
      htmlParts.push(
        `<tr class="pivot-row" data-dim="${escapeHtml(dim)}" data-val="${escapeHtml(clickVal)}">
          <td>${i + 1}</td>
          <td><strong>${escapeHtml(g.key)}</strong></td>
          <td class="num">${g.count.toLocaleString('zh-CN')}</td>
          <td class="num">${formatExact(g.sum, colInfo.isCurrency, colInfo.isPercent)}</td>
          <td class="num">${formatExact(g.avg, colInfo.isCurrency, colInfo.isPercent)}</td>
          <td class="num">${formatExact(g.min, colInfo.isCurrency, colInfo.isPercent)}</td>
          <td class="num">${formatExact(g.max, colInfo.isCurrency, colInfo.isPercent)}</td>
          <td class="num">
            <span class="share-cell">
              <span class="share-bar-bg"><span class="share-bar-fill" style="width:${barW}%"></span></span>
              <span>${g.sharePct.toFixed(1)}%</span>
            </span>
          </td>
        </tr>`
      );
    }

    // Grand Total Row
    htmlParts.push(
      `<tr class="total-row">
        <td>合计</td>
        <td>总计 (${groups.length} 组)</td>
        <td class="num">${grandCount.toLocaleString('zh-CN')}</td>
        <td class="num">${formatExact(grandSum, colInfo.isCurrency, colInfo.isPercent)}</td>
        <td class="num">${formatExact(grandAvg, colInfo.isCurrency, colInfo.isPercent)}</td>
        <td class="num">${formatExact(grandMin, colInfo.isCurrency, colInfo.isPercent)}</td>
        <td class="num">${formatExact(grandMax, colInfo.isCurrency, colInfo.isPercent)}</td>
        <td class="num">100.0%</td>
      </tr>`
    );

    tbody.innerHTML = htmlParts.join('');
    tbody.querySelectorAll('tr.pivot-row').forEach((tr) => {
      tr.addEventListener('click', () => {
        toggleCrossFilter(tr.dataset.dim, tr.dataset.val);
      });
    });
  }

  function renderRawTable() {
    const thead = $('rawThead');
    const tbody = $('rawTbody');
    const rows = state.filteredRows;
    const totalPages = Math.max(1, Math.ceil(rows.length / state.rawPageSize));
    if (state.rawPage > totalPages) state.rawPage = totalPages;

    $('rawPageInfo').textContent = `第 ${state.rawPage} / ${totalPages} 页（共 ${rows.length.toLocaleString('zh-CN')} 行）`;
    $('btnPrevPage').disabled = state.rawPage <= 1;
    $('btnNextPage').disabled = state.rawPage >= totalPages;

    thead.innerHTML = `<tr><th>#</th>${state.columns
      .map((c) => `<th class="${state.schema[c].type === 'number' ? 'num' : ''}">${escapeHtml(c)}</th>`)
      .join('')}</tr>`;

    const start = (state.rawPage - 1) * state.rawPageSize;
    const slice = rows.slice(start, start + state.rawPageSize);
    if (!slice.length) {
      tbody.innerHTML = `<tr><td colspan="${state.columns.length + 1}" style="text-align:center;color:var(--text-muted);padding:20px;">无匹配记录</td></tr>`;
      return;
    }

    tbody.innerHTML = slice
      .map((r, idx) => {
        const tds = state.columns
          .map((c) => {
            const info = state.schema[c];
            if (info.type === 'number') {
              const n = parseNumber(r[c]);
              return `<td class="num">${Number.isNaN(n) ? escapeHtml(r[c]) : formatExact(n, info.isCurrency, info.isPercent)}</td>`;
            }
            return `<td>${escapeHtml(r[c])}</td>`;
          })
          .join('');
        return `<tr><td>${start + idx + 1}</td>${tds}</tr>`;
      })
      .join('');
  }

  function renderSchemaInspector() {
    const list = $('schemaList');
    const typeLabel = { date: '时间', number: '数值', category: '维度', id: '标识' };
    list.innerHTML = state.columns
      .map((c) => {
        const s = state.schema[c];
        return `<div class="schema-item">
          <div class="schema-item-top">
            <span class="schema-col-name" title="${escapeHtml(c)}">${escapeHtml(c)}</span>
            <span class="type-badge ${s.type}">${typeLabel[s.type] || '文本'}</span>
          </div>
          <div class="schema-col-meta">去重 ${s.uniqueCount} 项 · 示例：${escapeHtml(s.sample || '--')}</div>
        </div>`;
      })
      .join('');
  }

  // ==================== 3 ONE-CLICK EXPORTS ====================
  function triggerBlobDownload(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function dataUrlToUint8(dataUrl) {
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function getChartPngDataUrl(key) {
    const chart = state.charts[key];
    if (!chart) return null;
    const theme = THEMES[state.theme];
    return chart.getDataURL({
      type: 'png',
      pixelRatio: 3, // 300DPI HD PNG
      backgroundColor: theme.cardBg,
    });
  }

  function exportSingleChartPng(key) {
    const url = getChartPngDataUrl(key);
    if (!url) return;
    const titles = { trend: '趋势分析', rank: '维度TOP排行', share: '构成占比', compare: '分组与散点分析' };
    const bytes = dataUrlToUint8(url);
    const fname = `智数看板_${titles[key] || key}_300DPI.png`;
    triggerBlobDownload(new Blob([bytes], { type: 'image/png' }), fname);
    showToast(`已导出 300DPI 高清图表：${fname}`);
    return bytes;
  }

  function exportAllChartsZip() {
    if (!window.fflate) {
      showToast('压缩模块未加载，请使用单图 PNG 导出');
      return null;
    }
    const entries = {};
    const names = {
      trend: '01_时间趋势分析_300DPI.png',
      rank: '02_维度TOP排行_300DPI.png',
      share: '03_构成占比分布_300DPI.png',
      compare: '04_双维对比散点分析_300DPI.png',
    };
    for (const [key, fname] of Object.entries(names)) {
      const dataUrl = getChartPngDataUrl(key);
      if (dataUrl) entries[fname] = dataUrlToUint8(dataUrl);
    }
    const zipped = window.fflate.zipSync(entries, { level: 6 });
    const outName = `智数看板_四联高清图表包_300DPI.zip`;
    triggerBlobDownload(new Blob([zipped], { type: 'application/zip' }), outName);
    showToast(`已打包导出 4 张 300DPI 高清图表：${outName}`);
    return zipped;
  }

  async function buildStyledXlsxBuffer() {
    const wb = new window.ExcelJS.Workbook();
    wb.creator = '智数看板离线BI工作台';
    wb.created = new Date();

    const styleHeader = (ws, colorArgb) => {
      const row = ws.getRow(1);
      row.font = { bold: true, color: { argb: 'FFFFFFFF' }, name: 'PingFang SC', size: 11 };
      row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: colorArgb } };
      row.alignment = { vertical: 'middle', horizontal: 'center' };
      row.height = 26;
    };

    // Sheet 1: Executive KPI Summary
    const wsSummary = wb.addWorksheet('经营看板摘要', { views: [{ state: 'frozen', ySplit: 1 }] });
    wsSummary.columns = [
      { header: '指标项', key: 'item', width: 26 },
      { header: '核心数值', key: 'val', width: 22 },
      { header: '说明与口径', key: 'sub', width: 42 },
    ];
    styleHeader(wsSummary, 'FF0F3D6E');
    (state.lastKpis || []).forEach((k) => {
      wsSummary.addRow({ item: k.label, val: k.val, sub: k.sub });
    });
    wsSummary.addRow({ item: '数据源文件', val: state.fileName, sub: state.encodingLabel });
    wsSummary.addRow({ item: '活动查询语句', val: state.sqlQuery || '无（全量数据）', sub: state.crossFilter ? `联动筛选：${state.crossFilter.col}=${state.crossFilter.value}` : '无联动筛选' });
    wsSummary.addRow({ item: '导出时间', val: new Date().toLocaleString('zh-CN'), sub: '100% 本地离线生成' });

    // Sheet 2: Pivot Aggregation
    const wsPivot = wb.addWorksheet('透视聚合分析', { views: [{ state: 'frozen', ySplit: 1 }] });
    const pDimLabel = $('pivotColDim').textContent || state.pivotDim;
    wsPivot.columns = [
      { header: pDimLabel, key: 'key', width: 24 },
      { header: '记录数', key: 'count', width: 14 },
      { header: '总计(SUM)', key: 'sum', width: 18 },
      { header: '均值(AVG)', key: 'avg', width: 16 },
      { header: '最小值(MIN)', key: 'min', width: 16 },
      { header: '最大值(MAX)', key: 'max', width: 16 },
      { header: '占比(%)', key: 'share', width: 14 },
    ];
    styleHeader(wsPivot, 'FF065F46');
    state.pivotRowsCache.forEach((g, idx) => {
      const r = wsPivot.addRow({
        key: g.key,
        count: g.count,
        sum: Number(g.sum.toFixed(2)),
        avg: Number(g.avg.toFixed(2)),
        min: Number(g.min.toFixed(2)),
        max: Number(g.max.toFixed(2)),
        share: Number((g.sharePct / 100).toFixed(4)),
      });
      if (idx % 2 === 1) {
        r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
      r.getCell(2).numFmt = '#,##0';
      r.getCell(3).numFmt = '#,##0.00';
      r.getCell(4).numFmt = '#,##0.00';
      r.getCell(5).numFmt = '#,##0.00';
      r.getCell(6).numFmt = '#,##0.00';
      r.getCell(7).numFmt = '0.0%';
    });
    wsPivot.autoFilter = { from: { row: 1, column: 1 }, to: { row: state.pivotRowsCache.length + 1, column: 7 } };

    // Sheet 3: Filtered Detail Rows
    const wsRaw = wb.addWorksheet('筛选明细数据', { views: [{ state: 'frozen', ySplit: 1 }] });
    wsRaw.columns = state.columns.map((c) => ({ header: c, key: c, width: Math.max(13, c.length * 2.2 + 4) }));
    styleHeader(wsRaw, 'FF1E293B');
    const maxExportRows = Math.min(state.filteredRows.length, 50000);
    for (let i = 0; i < maxExportRows; i++) {
      const src = state.filteredRows[i];
      const clean = {};
      for (const c of state.columns) {
        if (state.schema[c].type === 'number') {
          const n = parseNumber(src[c]);
          clean[c] = Number.isNaN(n) ? src[c] : n;
        } else {
          clean[c] = src[c];
        }
      }
      wsRaw.addRow(clean);
    }
    wsRaw.autoFilter = { from: { row: 1, column: 1 }, to: { row: maxExportRows + 1, column: state.columns.length } };

    const buf = await wb.xlsx.writeBuffer();
    return new Uint8Array(buf);
  }

  async function exportStyledXlsx() {
    try {
      const bytes = await buildStyledXlsxBuffer();
      const base = (state.fileName || '智数看板').replace(/\.(xlsx|csv|tsv|txt)$/i, '');
      const fname = `${base}_透视经营报告.xlsx`;
      triggerBlobDownload(
        new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        fname
      );
      showToast(`已导出 3-Sheet 样式 Excel 报告：${fname}`);
      return bytes;
    } catch (err) {
      showToast(`导出 Excel 失败：${err.message}`);
      return null;
    }
  }

  async function loadLocalEchartsSourceText() {
    if (state.cachedEchartsSource) return state.cachedEchartsSource;
    try {
      const resp = await fetch('./vendor/echarts.min.js');
      if (resp.ok) {
        state.cachedEchartsSource = await resp.text();
        return state.cachedEchartsSource;
      }
    } catch {
      // Fallback if running under file:// where fetch is restricted
    }
    return null;
  }

  async function buildInteractiveHtmlSnapshot() {
    const theme = THEMES[state.theme];
    const echartsCode = await loadLocalEchartsSourceText();

    // Serialize chart options safely (strip any formatter functions and use clean string formatters)
    function sanitizeForJson(opt) {
      return JSON.parse(JSON.stringify(opt || {}));
    }

    const snapshotCharts = {
      trend: sanitizeForJson(state.chartOptions.trend),
      rank: sanitizeForJson(state.chartOptions.rank),
      share: sanitizeForJson(state.chartOptions.share),
      compare: sanitizeForJson(state.chartOptions.compare),
    };

    // Also include high-res fallback PNGs in case file:// snapshot lacked fetch access
    const fallbackImgs = echartsCode
      ? null
      : {
          trend: getChartPngDataUrl('trend'),
          rank: getChartPngDataUrl('rank'),
          share: getChartPngDataUrl('share'),
          compare: getChartPngDataUrl('compare'),
        };

    const kpiHtml = (state.lastKpis || [])
      .map(
        (k, idx) => `<div class="kpi k${idx + 1}">
          <div class="kl">${escapeHtml(k.label)} <span class="kt">${escapeHtml(k.tag)}</span></div>
          <div class="kv">${escapeHtml(k.val)}</div>
          <div class="ks">${escapeHtml(k.sub)}</div>
        </div>`
      )
      .join('');

    const pivotHtml = $('pivotTable').outerHTML;
    const safeEchartsInline = echartsCode ? echartsCode.replace(/<\/script>/gi, '<\\/script>') : '';
    const safePayloadJson = JSON.stringify({
      charts: snapshotCharts,
      fallbackImgs,
    }).replace(/<\/script>/gi, '<\\/script>');

    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>智数看板 · 离线交互汇报快照 (${escapeHtml(state.fileName)})</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif; background: ${theme.pageBg}; color: ${theme.text}; padding: 18px 22px 28px; }
  .wrap { max-width: 1440px; margin: 0 auto; display: flex; flex-direction: column; gap: 14px; }
  .head { background: ${theme.cardBg}; border: 1px solid ${theme.axisLine}; border-radius: 14px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; }
  .head h1 { font-size: 20px; font-weight: 800; }
  .head .meta { font-size: 12px; color: ${theme.subText}; }
  .kpis { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); gap: 10px; }
  .kpi { background: ${theme.cardBg}; border: 1px solid ${theme.axisLine}; border-top: 3px solid ${theme.palette[0]}; border-radius: 12px; padding: 12px 14px; }
  .kpi.k2 { border-top-color: ${theme.palette[1]}; }
  .kpi.k3 { border-top-color: ${theme.palette[2]}; }
  .kpi.k4 { border-top-color: ${theme.palette[3]}; }
  .kpi.k5 { border-top-color: ${theme.palette[4]}; }
  .kl { font-size: 12px; color: ${theme.subText}; display: flex; justify-content: space-between; }
  .kt { font-size: 10px; padding: 1px 6px; border-radius: 999px; border: 1px solid ${theme.axisLine}; color: ${theme.palette[0]}; }
  .kv { font-size: 22px; font-weight: 800; margin: 4px 0; }
  .ks { font-size: 11px; color: ${theme.subText}; }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 12px; }
  .card { background: ${theme.cardBg}; border: 1px solid ${theme.axisLine}; border-radius: 14px; padding: 12px 14px; }
  .card h2 { font-size: 14px; font-weight: 800; margin-bottom: 8px; }
  .box { width: 100%; height: 320px; }
  .box img { width: 100%; height: 100%; object-fit: contain; }
  .tbl-card { background: ${theme.cardBg}; border: 1px solid ${theme.axisLine}; border-radius: 14px; padding: 14px; overflow-x: auto; }
  .tbl-card h2 { font-size: 14px; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { padding: 8px 10px; border-bottom: 1px solid ${theme.splitLine}; text-align: left; white-space: nowrap; }
  th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; }
  th { color: ${theme.subText}; }
  .share-cell { display: inline-flex; align-items: center; gap: 8px; }
  .share-bar-bg { width: 60px; height: 7px; border-radius: 99px; background: ${theme.splitLine}; overflow: hidden; display: inline-block; }
  .share-bar-fill { height: 100%; background: ${theme.palette[0]}; display: block; }
  .foot { font-size: 11px; color: ${theme.subText}; text-align: center; padding-top: 6px; }
  @media (max-width: 1024px) { .kpis { grid-template-columns: repeat(2,1fr); } .grid { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div>
      <h1>智数看板 · 商业 BI 离线交互汇报快照</h1>
      <div class="meta">数据源：${escapeHtml(state.fileName)} · 主题：${escapeHtml(theme.name)} · 筛选记录：${state.filteredRows.length} / ${state.allRows.length} 行</div>
    </div>
    <div class="meta">100% 离线单文件报告（零外链 · 零联网依赖）</div>
  </div>
  <div class="kpis">${kpiHtml}</div>
  <div class="grid">
    <div class="card"><h2>${escapeHtml($('chart1Title').textContent)}</h2><div id="c1" class="box"></div></div>
    <div class="card"><h2>${escapeHtml($('chart2Title').textContent)}</h2><div id="c2" class="box"></div></div>
    <div class="card"><h2>${escapeHtml($('chart3Title').textContent)}</h2><div id="c3" class="box"></div></div>
    <div class="card"><h2>${escapeHtml($('chart4Title').textContent)}</h2><div id="c4" class="box"></div></div>
  </div>
  <div class="tbl-card">
    <h2>透视聚合明细表（Group By ${escapeHtml($('pivotColDim').textContent)}）</h2>
    ${pivotHtml}
  </div>
  <div class="foot">由 智数看板离线商业 BI 工作台 本地离线生成 · 鼠标悬停图表可交互查看明细数值</div>
</div>
${safeEchartsInline ? `<script>${safeEchartsInline}</script>` : ''}
<script>
(function(){
  var payload = ${safePayloadJson};
  var map = [['c1','trend'],['c2','rank'],['c3','share'],['c4','compare']];
  if (typeof echarts !== 'undefined') {
    var instances = [];
    map.forEach(function(pair){
      var el = document.getElementById(pair[0]);
      var chart = echarts.init(el);
      chart.setOption(payload.charts[pair[1]] || {});
      instances.push(chart);
    });
    window.addEventListener('resize', function(){ instances.forEach(function(c){ c.resize(); }); });
  } else if (payload.fallbackImgs) {
    map.forEach(function(pair){
      var el = document.getElementById(pair[0]);
      if (payload.fallbackImgs[pair[1]]) el.innerHTML = '<img src="' + payload.fallbackImgs[pair[1]] + '" alt="chart" />';
    });
  }
})();
</script>
</body>
</html>`;
    return html;
  }

  async function exportInteractiveHtml() {
    try {
      const html = await buildInteractiveHtmlSnapshot();
      const base = (state.fileName || '智数看板').replace(/\.(xlsx|csv|tsv|txt)$/i, '');
      const fname = `${base}_离线交互看板报告.html`;
      triggerBlobDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), fname);
      showToast(`已导出 100% 离线交互式 HTML 汇报看板：${fname}`);
      return html;
    } catch (err) {
      showToast(`导出 HTML 失败：${err.message}`);
      return null;
    }
  }

  // ==================== FILE INGESTION HANDLER ====================
  async function handleIncomingFile(file) {
    if (!file) return;
    const name = file.name || '未命名表格';
    const ext = name.split('.').pop().toLowerCase();
    try {
      const arrayBuf = await file.arrayBuffer();
      if (ext === 'xlsx') {
        const result = await parseXlsxFromBuffer(arrayBuf, name);
        loadWorkbookDataset({
          sourceType: 'xlsx',
          fileName: result.fileName,
          encodingLabel: result.encodingLabel,
          sheets: result.sheets,
        });
        showToast(`已本地解析 Excel：${name}（共 ${result.sheets.length} 个工作表）`);
      } else if (['csv', 'tsv', 'txt'].includes(ext)) {
        const bytes = new Uint8Array(arrayBuf);
        state.csvEncodingMode = 'auto';
        $('encodingSelect').value = 'auto';
        const result = parseCsvFromBytes(bytes, name, 'auto');
        loadWorkbookDataset({
          sourceType: 'csv',
          fileName: result.fileName,
          encodingLabel: result.encodingLabel,
          sheets: result.sheets,
          rawCsvBytes: bytes,
        });
        showToast(`已本地解析 CSV：${name}（${result.encodingLabel}，${result.sheets[0].rows.length} 行）`);
      } else {
        showToast('暂仅支持 .xlsx、.csv、.tsv 表格文件');
      }
    } catch (err) {
      showToast(`文件解析失败：${err.message}`, 4000);
    }
  }

  // ==================== THEME SWITCHING ====================
  function applyTheme(themeId) {
    if (!THEMES[themeId]) return;
    state.theme = themeId;
    document.documentElement.setAttribute('data-theme', themeId);
    document.querySelectorAll('.theme-dot').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === themeId);
    });
    renderAllCharts();
  }

  // ==================== FORMULA COLUMN MODAL ====================
  function openFormulaModal() {
    const numCols = state.columns.filter((c) => state.schema[c].type === 'number');
    const chips = $('formulaFieldChips');
    chips.innerHTML = '';
    for (const c of numCols) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-chip';
      btn.textContent = c;
      btn.addEventListener('click', () => {
        const inp = $('formulaExpr');
        inp.value = inp.value ? `${inp.value} ${c}` : c;
        inp.focus();
      });
      chips.appendChild(btn);
    }
    $('formulaError').classList.add('hidden');
    if (!$('formulaColName').value && numCols.length >= 2) {
      $('formulaColName').placeholder = `例如：${numCols[1]}占比`;
      $('formulaExpr').placeholder = `例如：${numCols[1]} / ${numCols[0]} * 100`;
    }
    $('formulaModal').classList.remove('hidden');
    $('formulaColName').focus();
  }

  function applyFormulaColumn() {
    const colName = $('formulaColName').value.trim();
    const expr = $('formulaExpr').value.trim();
    const errEl = $('formulaError');
    errEl.classList.add('hidden');
    if (!colName) {
      errEl.textContent = '请填写新派生列的名称。';
      errEl.classList.remove('hidden');
      return;
    }
    if (!expr) {
      errEl.textContent = '请输入算术公式，例如：毛利额 / 销售额 * 100';
      errEl.classList.remove('hidden');
      return;
    }
    const numCols = state.columns.filter((c) => state.schema[c].type === 'number');
    try {
      const fn = compileFormula(expr, numCols);
      for (let i = 0; i < state.allRows.length; i++) {
        const val = fn(state.allRows[i]);
        state.allRows[i][colName] = Number.isFinite(val) ? Number(val.toFixed(2)) : 0;
      }
      const { columns, schema } = analyzeSchema(state.allRows);
      state.columns = columns;
      state.schema = schema;
      state.metricCol = colName;
      state.pivotMetric = colName;
      populateControlSelects();
      renderSchemaInspector();
      recomputeAndRender();
      $('formulaModal').classList.add('hidden');
      $('formulaColName').value = '';
      $('formulaExpr').value = '';
      showToast(`已生成派生公式列「${colName}」并切换为主度量`);
    } catch (err) {
      errEl.textContent = `公式解析失败：${err.message}`;
      errEl.classList.remove('hidden');
    }
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Built-in Demo toggles
    const loadDemo = (demoId) => {
      const sample = window.__BI_BUILTIN_SAMPLES__ && window.__BI_BUILTIN_SAMPLES__[demoId];
      if (!sample) return;
      loadWorkbookDataset({
        sourceType: 'demo',
        activeDemoId: demoId,
        fileName: sample.fileName,
        encodingLabel: sample.encoding,
        sheets: sample.sheets,
      });
      showToast(`已切换演示数据集：${sample.label}`);
    };

    $('btnDemoEcom').addEventListener('click', () => loadDemo('ecommerce'));
    $('btnDemoExpense').addEventListener('click', () => loadDemo('expense'));
    $('btnDropDemo1').addEventListener('click', () => { loadDemo('ecommerce'); switchTab('pivot'); });
    $('btnDropDemo2').addEventListener('click', () => { loadDemo('expense'); switchTab('pivot'); });

    // Local File Open
    const pickFile = () => $('fileInput').click();
    $('btnOpenFile').addEventListener('click', pickFile);
    $('btnDropPick').addEventListener('click', (e) => { e.stopPropagation(); pickFile(); });
    $('dropZone').addEventListener('click', pickFile);
    $('fileInput').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleIncomingFile(f);
      e.target.value = '';
    });

    // Global Drag & Drop
    let dragCounter = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      $('dragOverlay').classList.remove('hidden');
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('dragleave', () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) $('dragOverlay').classList.add('hidden');
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      $('dragOverlay').classList.add('hidden');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) handleIncomingFile(f);
    });

    // Sheet & CSV Encoding switcher
    $('sheetSelect').addEventListener('change', (e) => {
      const idx = parseInt(e.target.value, 10) || 0;
      activateSheet(idx);
      showToast(`已切换工作表：${state.sheets[idx].name}`);
    });
    $('encodingSelect').addEventListener('change', (e) => {
      if (state.sourceType !== 'csv' || !state.rawCsvBytes) return;
      state.csvEncodingMode = e.target.value;
      try {
        const res = parseCsvFromBytes(state.rawCsvBytes, state.fileName, state.csvEncodingMode);
        loadWorkbookDataset({
          sourceType: 'csv',
          fileName: res.fileName,
          encodingLabel: res.encodingLabel,
          sheets: res.sheets,
          rawCsvBytes: state.rawCsvBytes,
        });
        $('encodingSelect').value = state.csvEncodingMode;
      } catch (err) {
        showToast(err.message);
      }
    });

    // 6 Executive Themes
    document.querySelectorAll('.theme-dot').forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
    });

    // Field Mappings
    $('metricSelect').addEventListener('change', (e) => {
      state.metricCol = e.target.value;
      state.pivotMetric = e.target.value;
      $('pivotMetricSelect').value = e.target.value;
      buildSqlPresets();
      recomputeAndRender();
    });
    $('aggSelect').addEventListener('change', (e) => { state.aggMethod = e.target.value; recomputeAndRender(); });
    $('dateSelect').addEventListener('change', (e) => { state.dateCol = e.target.value; recomputeAndRender(); });
    $('dim1Select').addEventListener('change', (e) => {
      state.dim1Col = e.target.value;
      state.pivotDim = e.target.value;
      $('pivotDimSelect').value = e.target.value;
      state.crossFilter = null;
      recomputeAndRender();
    });
    $('dim2Select').addEventListener('change', (e) => { state.dim2Col = e.target.value; state.crossFilter = null; recomputeAndRender(); });
    $('scatterXSelect').addEventListener('change', (e) => { state.scatterXCol = e.target.value; renderAllCharts(); });

    // SQL Bar & Search
    const execSql = () => {
      state.sqlQuery = $('sqlInput').value;
      state.rawPage = 1;
      recomputeAndRender();
    };
    $('btnRunSql').addEventListener('click', execSql);
    $('sqlInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') execSql(); });
    $('btnClearSql').addEventListener('click', () => {
      $('sqlInput').value = '';
      state.sqlQuery = '';
      state.rawPage = 1;
      recomputeAndRender();
    });

    let searchTimer = null;
    $('globalSearch').addEventListener('input', (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.globalSearch = e.target.value;
        state.rawPage = 1;
        recomputeAndRender();
      }, 120);
    });

    $('crossFilterChip').addEventListener('click', () => {
      state.crossFilter = null;
      recomputeAndRender();
    });

    $('btnResetFilters').addEventListener('click', () => {
      state.quickFilterValues = {};
      state.globalSearch = '';
      state.sqlQuery = '';
      state.crossFilter = null;
      state.rawPage = 1;
      $('sqlInput').value = '';
      $('globalSearch').value = '';
      document.querySelectorAll('#quickFiltersContainer select').forEach((s) => (s.value = ''));
      recomputeAndRender();
      showToast('已重置全部筛选条件');
    });

    // Chart Controls
    $('trendGranularity').addEventListener('change', (e) => { state.trendGranularity = e.target.value; recomputeAndRender(); });
    $('topNSelect').addEventListener('change', (e) => { state.rankTopN = parseInt(e.target.value, 10) || 8; renderAllCharts(); });

    document.querySelectorAll('.seg-toggle').forEach((group) => {
      const chartKey = group.dataset.chart;
      group.querySelectorAll('.seg-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          group.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const mode = btn.dataset.mode;
          if (chartKey === 'trend') state.trendMode = mode;
          if (chartKey === 'rank') state.rankMode = mode;
          if (chartKey === 'share') state.shareMode = mode;
          if (chartKey === 'compare') state.compareMode = mode;
          renderAllCharts();
        });
      });
    });

    // Export Buttons
    document.querySelectorAll('.icon-export-btn').forEach((btn) => {
      btn.addEventListener('click', () => exportSingleChartPng(btn.dataset.exportChart));
    });
    $('btnExportZipPng').addEventListener('click', exportAllChartsZip);
    $('btnExportXlsx').addEventListener('click', exportStyledXlsx);
    $('btnExportHtml').addEventListener('click', exportInteractiveHtml);

    // Explorer Tabs
    function switchTab(tabName) {
      state.activeTab = tabName;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
      $('tabPivot').classList.toggle('hidden', tabName !== 'pivot');
      $('tabRaw').classList.toggle('hidden', tabName !== 'raw');
      $('tabSchema').classList.toggle('hidden', tabName !== 'schema');
      $('pivotControls').classList.toggle('hidden', tabName !== 'pivot');
      $('rawControls').classList.toggle('hidden', tabName !== 'raw');
    }
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Pivot Controls & Pagination
    $('pivotDimSelect').addEventListener('change', (e) => { state.pivotDim = e.target.value; renderPivotTable(); });
    $('pivotSubDimSelect').addEventListener('change', (e) => { state.pivotSubDim = e.target.value; renderPivotTable(); });
    $('pivotMetricSelect').addEventListener('change', (e) => { state.pivotMetric = e.target.value; renderPivotTable(); });
    $('pivotSortSelect').addEventListener('change', (e) => { state.pivotSort = e.target.value; renderPivotTable(); });
    $('btnPrevPage').addEventListener('click', () => { if (state.rawPage > 1) { state.rawPage--; renderRawTable(); } });
    $('btnNextPage').addEventListener('click', () => { state.rawPage++; renderRawTable(); });

    // Formula Modal
    $('btnFormulaModal').addEventListener('click', openFormulaModal);
    $('btnCloseFormula').addEventListener('click', () => $('formulaModal').classList.add('hidden'));
    $('btnCancelFormula').addEventListener('click', () => $('formulaModal').classList.add('hidden'));
    $('btnApplyFormula').addEventListener('click', applyFormulaColumn);

    // Responsive Resize
    let resizeRaf = null;
    window.addEventListener('resize', () => {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(() => {
        Object.values(state.charts).forEach((c) => { if (c) c.resize(); });
      });
    });
  }

  // ==================== STARTUP BOOTSTRAP ====================
  function boot() {
    bindEvents();
    const initial = window.__BI_BUILTIN_SAMPLES__ && window.__BI_BUILTIN_SAMPLES__.ecommerce;
    if (initial) {
      loadWorkbookDataset({
        sourceType: 'demo',
        activeDemoId: 'ecommerce',
        fileName: initial.fileName,
        encodingLabel: initial.encoding,
        sheets: initial.sheets,
      });
    }
  }

  // Expose safe API for offline inspection & automated E2E QA
  window.__BI_APP__ = {
    getState: () => ({
      theme: state.theme,
      fileName: state.fileName,
      encodingLabel: state.encodingLabel,
      sheetNames: state.sheets.map((s) => s.name),
      activeSheetIdx: state.activeSheetIdx,
      totalRows: state.allRows.length,
      filteredRows: state.filteredRows.length,
      columns: state.columns,
      schema: state.schema,
      kpis: state.lastKpis,
      pivotCount: state.pivotRowsCache.length,
      crossFilter: state.crossFilter,
    }),
    applyTheme,
    loadBytes: async (fileName, uint8Array) => {
      const ext = fileName.split('.').pop().toLowerCase();
      if (ext === 'xlsx') {
        const res = await parseXlsxFromBuffer(uint8Array.buffer.slice(uint8Array.byteOffset, uint8Array.byteOffset + uint8Array.byteLength), fileName);
        loadWorkbookDataset({ sourceType: 'xlsx', fileName: res.fileName, encodingLabel: res.encodingLabel, sheets: res.sheets });
      } else {
        const res = parseCsvFromBytes(uint8Array, fileName, 'auto');
        loadWorkbookDataset({ sourceType: 'csv', fileName: res.fileName, encodingLabel: res.encodingLabel, sheets: res.sheets, rawCsvBytes: uint8Array });
      }
    },
    getChartPngDataUrl,
    buildStyledXlsxBuffer,
    buildInteractiveHtmlSnapshot,
    exportAllChartsZip,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
