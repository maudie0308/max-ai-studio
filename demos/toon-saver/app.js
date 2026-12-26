(function () {
  'use strict';

  const { toon, TurndownService, fflate } = window.WeimaVendor;
  const mammothApi = window.mammoth;
  const Tokenizers = window.WeimaTokenizer;

  // =========================================================================
  // 1. Constants & Built-In Rules
  // =========================================================================
  const EXCLUDE_DIRS = new Set([
    'node_modules', '.git', '.svn', '.hg', 'dist', 'build', 'out',
    '.next', '.nuxt', '.venv', 'venv', '__pycache__', '.pytest_cache',
    '.mypy_cache', 'target', 'vendor', '.idea', '.vscode', 'coverage',
    '.turbo', '.cache', '.parcel-cache', '__MACOSX',
  ]);

  const EXCLUDE_FILES = new Set([
    '.DS_Store', 'Thumbs.db', 'package-lock.json', 'yarn.lock',
    'pnpm-lock.yaml', 'bun.lockb', 'Cargo.lock', 'poetry.lock',
    'Gemfile.lock', 'composer.lock', 'go.sum',
  ]);

  const BINARY_EXTS = new Set([
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'svgz',
    'pdf', 'zip', 'tar', 'gz', '7z', 'rar', 'dmg', 'exe', 'dll',
    'so', 'dylib', 'bin', 'wasm', 'woff', 'woff2', 'ttf', 'otf',
    'eot', 'mp3', 'mp4', 'mov', 'avi', 'mkv', 'wav', 'flac',
    'sqlite', 'db', 'pyc', 'pyo', 'class', 'o', 'a', 'psd',
  ]);

  const CODE_EXTS = new Set([
    'ts', 'tsx', 'js', 'jsx', 'mjs', 'cjs', 'py', 'go', 'rs', 'java',
    'kt', 'swift', 'c', 'cpp', 'h', 'cs', 'php', 'rb', 'vue', 'svelte',
    'css', 'scss', 'sql', 'sh', 'yaml', 'yml', 'toml', 'ini', 'env',
  ]);

  const DOC_EXTS = new Set(['md', 'txt', 'docx', 'html', 'htm', 'json', 'csv', 'xml']);

  const PRIVACY_RULES = [
    {
      id: 'privateKey',
      label: '私钥/Bearer',
      patterns: [
        {
          regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
          replacement: '[REDACTED_PRIVATE_KEY]',
        },
        {
          regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}\b/g,
          replacement: 'Bearer [REDACTED_TOKEN]',
        },
      ],
    },
    {
      id: 'apiKey',
      label: 'API Key',
      patterns: [
        {
          regex: /\b(?:sk-proj-[A-Za-z0-9_-]{16,}|sk-ant-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|LTAI[A-Za-z0-9]{16,}|xox[baprs]-[A-Za-z0-9-]{16,}|(?:sk|pk)_live_[A-Za-z0-9]{16,})\b/g,
          replacement: '[REDACTED_API_KEY]',
        },
      ],
    },
    {
      id: 'dbUri',
      label: '数据库连接串',
      patterns: [
        {
          regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s"'`<>]+/g,
          replacement: '[REDACTED_DB_URI]',
        },
      ],
    },
    {
      id: 'privateIp',
      label: '内网 IP',
      patterns: [
        {
          regex: /(?<!\d)(?:10\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)|172\.(?:1[6-9]|2\d|3[0-1])\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)|192\.168\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d))(?!\d)/g,
          replacement: '[REDACTED_PRIVATE_IP]',
        },
      ],
    },
    {
      id: 'email',
      label: '电子邮箱',
      patterns: [
        {
          regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
          replacement: '[REDACTED_EMAIL]',
        },
      ],
    },
    {
      id: 'cnPhone',
      label: '中国手机号',
      patterns: [
        {
          regex: /(?<!\d)1[3-9]\d{9}(?!\d)/g,
          replacement: '[REDACTED_CN_PHONE]',
        },
      ],
    },
  ];

  const MODEL_PRICING = [
    { name: 'GPT-4o / GPT-4.1（输入 $2.50 / 1M tok）', usdPer1M: 2.50 },
    { name: 'Claude Sonnet 4（输入 $3.00 / 1M tok）', usdPer1M: 3.00 },
    { name: 'DeepSeek-R1 推理版（输入 ¥4.00 / 1M tok）', cnyPer1M: 4.00 },
    { name: 'DeepSeek-V3 通用版（输入 ¥2.00 / 1M tok）', cnyPer1M: 2.00 },
  ];
  const USD_TO_CNY = 7.25;

  const turndown = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    bulletListMarker: '-',
  });

  // =========================================================================
  // 2. Built-In Demo Datasets (Immediate Second-1 Wow Experience)
  // =========================================================================
  function buildOrdersDataset(count) {
    const regions = ['华东区', '华南区', '华北区', '西南区', '华中区'];
    const channels = ['直营官网', '企业集采', '门店扫码', '渠道分销'];
    const statuses = ['已结算', '待发货', '已签收', '已结算', '对账中'];
    const products = ['工业温控传感模块', '高密度锂电备源箱', '边缘网关采集终端', '智能扫码盘点仪', '静音机柜散热组件'];
    const orders = [];
    for (let i = 1; i <= count; i++) {
      const qty = (i % 7) + 2;
      const unitPrice = 480 + (i % 5) * 210;
      orders.push({
        orderId: 'ORD-2026-' + (1000 + i),
        orderDate: '2026-12-' + String((i % 24) + 1).padStart(2, '0'),
        customerTier: i % 3 === 0 ? 'KA大客户' : '标准企业',
        region: regions[i % regions.length],
        channel: channels[i % channels.length],
        product: products[i % products.length],
        quantity: qty,
        unitPriceCny: unitPrice,
        amountCny: qty * unitPrice,
        status: statuses[i % statuses.length],
      });
    }
    return {
      exportBatch: '2026-Q4-WEEK51',
      currency: 'CNY',
      orders,
    };
  }

  function buildSaasDataset() {
    const plans = ['旗舰企业版', '团队专业版', '标准成长版'];
    const cycles = ['年付', '季付', '月付'];
    const tenants = [];
    for (let i = 1; i <= 20; i++) {
      tenants.push({
        tenantId: 'TEN-' + String(200 + i),
        company: '星云科技分公司' + i,
        plan: plans[i % plans.length],
        seats: 10 + (i % 6) * 15,
        billingCycle: cycles[i % cycles.length],
        mrrCny: 2990 + (i % 4) * 3000,
        renewalDate: '2027-0' + ((i % 9) + 1) + '-15',
        healthScore: 76 + (i % 23),
        autoRenew: i % 4 !== 0,
      });
    }
    return { quarter: '2026-Q4', activeTenants: tenants.length, tenants };
  }

  function buildLogsDataset() {
    const services = ['auth-gateway', 'order-worker', 'invoice-engine', 'billing-sync'];
    const levels = ['INFO', 'WARN', 'ERROR', 'INFO'];
    const regions = ['cn-shanghai', 'cn-shenzhen', 'cn-beijing'];
    const events = [];
    for (let i = 1; i <= 18; i++) {
      events.push({
        traceId: 'tr-9f4a-' + String(8100 + i),
        ts: '2026-12-26T08:' + String(10 + i).padStart(2, '0') + ':12Z',
        service: services[i % services.length],
        region: regions[i % regions.length],
        level: levels[i % levels.length],
        latencyMs: 32 + (i * 29) % 420,
        httpStatus: i % 4 === 2 ? 502 : 200,
        retries: i % 4 === 2 ? 2 : 0,
      });
    }
    return { cluster: 'prod-east-01', windowMinutes: 15, events };
  }

  const DEMO_CSV_STRING = [
    'date,channel,region,impressions,clicks,orders,gmv_cny,roi',
    '2026-12-01,搜索引擎,华东区,84200,3120,186,92400,4.82',
    '2026-12-01,信息流投放,华南区,125600,4890,214,104800,3.95',
    '2026-12-02,行业垂媒,华北区,46800,1920,129,78500,5.41',
    '2026-12-02,渠道合作,西南区,38900,1540,98,51200,4.18',
    '2026-12-03,搜索引擎,华东区,89500,3410,205,103900,5.06',
    '2026-12-03,信息流投放,华中区,112300,4210,176,84600,3.62',
    '2026-12-04,老客复购,华东区,29400,2680,312,168400,9.24',
    '2026-12-04,企业直联,华北区,21500,1180,84,126000,7.88',
    '2026-12-05,搜索引擎,华南区,93100,3590,221,114200,5.12',
    '2026-12-05,渠道合作,华东区,44200,1890,134,72900,4.73',
    '2026-12-06,老客复购,华南区,31800,2950,348,189600,9.65',
    '2026-12-06,行业垂媒,华东区,51200,2240,152,91800,5.79',
  ].join('\n');

  function createDemoProjectFiles() {
    const ordersJson = JSON.stringify(buildOrdersDataset(25), null, 2);
    return [
      {
        path: '云雀结算中台/README.md',
        ext: 'md',
        rawContent: [
          '# 云雀订单与财务结算中台（内置演示项目）',
          '',
          '可直接点击右上角「一键复制给 AI」体验脱敏打包效果，或拖入您自己的项目文件夹与 Word/HTML 文档。',
          '',
          '## 模块概览',
          '- `src/config.ts`：含模拟密钥、手机号与内网 IP（测试一键敏感脱敏拦截）。',
          '- `src/order_service.py`：核心订单履约与退款校验逻辑。',
          '- `src/invoice_calc.ts`：企业发票税额与优惠券分摊计算模块。',
          '- `docs/技术方案说明.html`：支持一键转为纯净 Markdown。',
          '- `docs/需求评审纪要.docx`：已模拟 Word 正文与表格解析效果（拖入真实 .docx 将实时调用本地 mammoth 解析）。',
          '- `data/电商订单样本_25条.json` & `data/渠道转化报表.csv`：开启「JSON/CSV 自动转 TOON」立省 55%+ Token！',
        ].join('\n'),
        originType: 'text',
        selected: true,
      },
      {
        path: '云雀结算中台/src/config.ts',
        ext: 'ts',
        rawContent: [
          '// 示例环境配置（均为合成测试占位数据，用于实时演示敏感隐私脱敏拦截）',
          'export const runtimeConfig = {',
          '  appName: "skylark-billing-center",',
          '  region: "cn-east-1",',
          '  llmGateway: {',
          '    openaiApiKey: "sk-proj-DemoTestKey99887766554433221100AABBCCDD",',
          '    githubSyncToken: "ghp_DemoToken1234567890abcdefghijklmnopqr",',
          '    awsAccessKeyId: "AKIAIOSFODNN7EXAMPLE",',
          '    authHeader: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.demoPayload2026.demoSigXYZ",',
          '  },',
          '  database: {',
          '    primaryUrl: "postgres://billing_admin:DemoPass2026@192.168.10.24:5432/orders_prod",',
          '    cacheHost: "10.0.18.42",',
          '  },',
          '  oncall: {',
          '    ownerEmail: "ops-alert@example-corp.test",',
          '    mobile: "13800138000",',
          '  },',
          '};',
        ].join('\n'),
        originType: 'text',
        selected: true,
      },
      {
        path: '云雀结算中台/src/order_service.py',
        ext: 'py',
        rawContent: [
          '"""订单履约与异常对账核心服务模块。"""',
          'from dataclasses import dataclass',
          'from typing import List, Dict',
          '',
          '@dataclass',
          'class OrderItem:',
          '    sku: str',
          '    title: str',
          '    qty: int',
          '    unit_price_fen: int',
          '',
          'def calc_settlement_summary(items: List[OrderItem], coupon_fen: int = 0) -> Dict[str, int]:',
          '    gross = sum(i.qty * i.unit_price_fen for i in items)',
          '    discount = min(coupon_fen, gross)',
          '    net_payable = max(0, gross - discount)',
          '    tax_fen = round(net_payable * 0.06)',
          '    return {',
          '        "gross_fen": gross,',
          '        "discount_fen": discount,',
          '        "net_payable_fen": net_payable,',
          '        "tax_fen": tax_fen,',
          '    }',
        ].join('\n'),
        originType: 'text',
        selected: true,
      },
      {
        path: '云雀结算中台/src/invoice_calc.ts',
        ext: 'ts',
        rawContent: [
          'export interface InvoiceLine {',
          '  itemName: string;',
          '  amountCny: number;',
          '  taxRate: number;',
          '}',
          '',
          'export function buildInvoiceTotals(lines: InvoiceLine[]) {',
          '  let subtotal = 0;',
          '  let totalTax = 0;',
          '  for (const line of lines) {',
          '    const net = line.amountCny / (1 + line.taxRate);',
          '    subtotal += net;',
          '    totalTax += line.amountCny - net;',
          '  }',
          '  return {',
          '    subtotal: Number(subtotal.toFixed(2)),',
          '    totalTax: Number(totalTax.toFixed(2)),',
          '    grandTotal: Number((subtotal + totalTax).toFixed(2)),',
          '  };',
          '}',
        ].join('\n'),
        originType: 'text',
        selected: true,
      },
      {
        path: '云雀结算中台/docs/技术方案说明.html',
        ext: 'html',
        rawContent: [
          '<!DOCTYPE html><html lang="zh-CN"><body>',
          '<h1>云雀结算中台 v2.4 架构说明</h1>',
          '<p>本文档说明订单对账流水线的核心切分策略与大模型投喂降本目标。</p>',
          '<ul>',
          '  <li>采用 <strong>TOON 表格压缩格式</strong> 传输订单明细，输入 Token 降低 45%–60%。</li>',
          '  <li>发给大模型前自动在本地脱敏 <code>API Key</code> 与运维手机号。</li>',
          '</ul>',
          '</body></html>',
        ].join('\n'),
        originType: 'html',
        selected: true,
      },
      {
        path: '云雀结算中台/docs/需求评审纪要.docx',
        ext: 'docx',
        rawContent: [
          '# Q4 财务自动化对账需求评审纪要',
          '',
          '评审日期：2026-12-20｜负责人：林清（演示邮箱：pm-review@example-corp.test｜演示手机：13900139000）',
          '',
          '## 一、核心业务诉求',
          '- 支持将完整代码仓库与 Word 需求文档一起拖拽打包喂给大模型。',
          '- 订单批次 JSON 数据采用 TOON 压缩，降低 45% 以上 Token 费用。',
          '- 本地脱敏拦截手机号、邮箱、内网 IP 与 API Key，确保零泄露。',
        ].join('\n'),
        originType: 'docx',
        selected: true,
      },
      {
        path: '云雀结算中台/data/电商订单样本_25条.json',
        ext: 'json',
        rawContent: ordersJson,
        originType: 'text',
        selected: true,
      },
      {
        path: '云雀结算中台/data/渠道转化报表.csv',
        ext: 'csv',
        rawContent: DEMO_CSV_STRING,
        originType: 'text',
        selected: true,
      },
    ];
  }

  // =========================================================================
  // 3. Application State & Caching
  // =========================================================================
  const state = {
    activeTab: 'packer',
    tokenizerId: 'o200k_base',
    files: [],
    excludedCount: 14, // Demo indicator (updated dynamically on real drops)
    redactEnabled: true,
    enabledRules: new Set(PRIVACY_RULES.map((r) => r.id)),
    format: 'xml',
    includeTree: true,
    toonDataInPack: true,
    htmlToMd: true,
    includeLineNums: false,
    chunkLimit: 0,
    customChunkLimit: 1500,
    activeChunkIdx: 0,
    copiedChunks: new Set(),
    searchQuery: '',
    lastPackedChunks: [],
    lastRedactionDetails: [],
    // Tab 2 TOON state
    toonPreset: 'orders',
    toonDelimiter: ',',
    toonIndent: 2,
    toonAddHint: false,
    costCalls: 10000,
    lastToonStats: { origTok: 0, toonTok: 0, pct: 0, validRoundtrip: false },
  };

  const tokenCache = new Map();

  function countTokens(text) {
    if (!text) return 0;
    const key = state.tokenizerId + '|' + text.length + '|' + text.slice(0, 64) + '|' + text.slice(-64);
    const cached = tokenCache.get(key);
    if (cached !== undefined && cached.text === text) {
      return cached.count;
    }
    const api = Tokenizers[state.tokenizerId] || Tokenizers.o200k_base;
    const count = api.countTokens(text);
    if (tokenCache.size > 400) tokenCache.clear();
    tokenCache.set(key, { text, count });
    return count;
  }

  // =========================================================================
  // 4. Utility Functions (CSV, Privacy Scrubber, Tree Builder, Copy, Download)
  // =========================================================================
  function parseCsvToRows(csvText) {
    const clean = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!clean) return null;
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"') {
          if (clean[i + 1] === '"') {
            field += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
    if (rows.length < 2) return null;

    const headers = rows[0].map((h, idx) => h.trim() || 'col_' + (idx + 1));
    if (headers.length < 2) return null;

    const objects = [];
    for (let r = 1; r < rows.length; r++) {
      const cols = rows[r];
      if (cols.every((c) => c.trim() === '')) continue;
      const obj = {};
      for (let c = 0; c < headers.length; c++) {
        const raw = (cols[c] ?? '').trim();
        if (raw === '') {
          obj[headers[c]] = '';
        } else if (/^-?\d+(?:\.\d+)?$/.test(raw)) {
          obj[headers[c]] = Number(raw);
        } else if (raw === 'true' || raw === 'false') {
          obj[headers[c]] = raw === 'true';
        } else {
          obj[headers[c]] = raw;
        }
      }
      objects.push(obj);
    }
    return objects.length ? { rows: objects } : null;
  }

  function scrubPrivacy(text, filePath) {
    const countsByRule = {};
    const details = [];
    let out = text;

    for (const rule of PRIVACY_RULES) {
      countsByRule[rule.id] = 0;
      if (!state.enabledRules.has(rule.id)) continue;
      for (const p of rule.patterns) {
        const re = new RegExp(p.regex.source, p.regex.flags);
        out = out.replace(re, (match) => {
          countsByRule[rule.id] += 1;
          const maskedPreview = match.length > 10
            ? match.slice(0, 4) + '***' + match.slice(-3)
            : '***';
          details.push({
            file: filePath,
            ruleId: rule.id,
            ruleLabel: rule.label,
            preview: maskedPreview,
            replacement: p.replacement,
          });
          return state.redactEnabled ? p.replacement : match;
        });
      }
    }

    return {
      text: state.redactEnabled ? out : text,
      countsByRule,
      totalHits: details.length,
      details,
    };
  }

  function convertHtmlToMd(htmlText) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');
      doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
      const body = doc.body ? doc.body.innerHTML : htmlText;
      return turndown.turndown(body).trim();
    } catch (_e) {
      return htmlText;
    }
  }

  function addLineNumbers(text) {
    const lines = text.split('\n');
    const pad = String(lines.length).length;
    return lines.map((line, i) => String(i + 1).padStart(pad, ' ') + ' | ' + line).join('\n');
  }

  function buildAsciiTree(paths) {
    if (!paths.length) return '(未选择任何文件)';
    const root = {};
    for (const p of [...paths].sort()) {
      const parts = p.split('/');
      let node = root;
      for (let i = 0; i < parts.length - 1; i++) {
        node[parts[i]] = node[parts[i]] || {};
        node = node[parts[i]];
      }
      node[parts[parts.length - 1]] = null;
    }
    const lines = [];
    function walk(obj, prefix) {
      const entries = Object.entries(obj).sort((a, b) => {
        const aDir = a[1] !== null;
        const bDir = b[1] !== null;
        if (aDir !== bDir) return aDir ? -1 : 1;
        return a[0].localeCompare(b[0], 'zh-CN');
      });
      entries.forEach(([name, child], idx) => {
        const last = idx === entries.length - 1;
        const connector = last ? '└── ' : '├── ';
        if (child === null) {
          lines.push(prefix + connector + name);
        } else {
          lines.push(prefix + connector + name + '/');
          walk(child, prefix + (last ? '    ' : '│   '));
        }
      });
    }
    walk(root, '');
    return lines.join('\n');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_e) { /* fallback below */ }
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (_e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 200);
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString('en-US');
  }

  function formatBytes(chars) {
    const bytes = new TextEncoder().encode(chars || '').length;
    if (bytes < 1024) return bytes + ' B';
    return (bytes / 1024).toFixed(1) + ' KB';
  }

  // =========================================================================
  // 5. File Processing Pipeline (Tab 1)
  // =========================================================================
  function shouldExcludePath(relPath) {
    const parts = relPath.split('/').filter(Boolean);
    if (!parts.length) return true;
    const fileName = parts[parts.length - 1];
    if (EXCLUDE_FILES.has(fileName)) return true;
    if (fileName.endsWith('.min.js') || fileName.endsWith('.min.css')) return true;
    for (let i = 0; i < parts.length - 1; i++) {
      if (EXCLUDE_DIRS.has(parts[i]) || (parts[i].startsWith('.') && parts[i] !== '.github')) {
        return true;
      }
    }
    const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : '';
    if (BINARY_EXTS.has(ext)) return true;
    return false;
  }

  async function ingestBrowserFile(file, relPath) {
    const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'txt';
    if (ext === 'docx') {
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammothApi.convertToHtml({ arrayBuffer });
      const md = convertHtmlToMd(result.value || '');
      return {
        path: relPath,
        ext: 'docx',
        rawContent: md || '(Word 文档正文为空)',
        originType: 'docx',
        selected: true,
      };
    }
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    // Sniff binary null bytes in first 4 KB
    const probeLen = Math.min(bytes.length, 4096);
    for (let i = 0; i < probeLen; i++) {
      if (bytes[i] === 0) return null;
    }
    let text;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch (_e) {
      try {
        text = new TextDecoder('gb18030').decode(bytes);
      } catch (_e2) {
        text = new TextDecoder('utf-8').decode(bytes);
      }
    }
    return {
      path: relPath,
      ext,
      rawContent: text,
      originType: (ext === 'html' || ext === 'htm') ? 'html' : 'text',
      selected: true,
    };
  }

  async function readEntryRecursively(entry, parentPath, outFiles) {
    if (entry.isFile) {
      const relPath = parentPath ? parentPath + '/' + entry.name : entry.name;
      if (shouldExcludePath(relPath)) {
        outFiles.excluded += 1;
        return;
      }
      const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
      outFiles.items.push({ file, relPath });
    } else if (entry.isDirectory) {
      if (EXCLUDE_DIRS.has(entry.name) || (entry.name.startsWith('.') && entry.name !== '.github')) {
        outFiles.excluded += 1;
        return;
      }
      const reader = entry.createReader();
      const nextParent = parentPath ? parentPath + '/' + entry.name : entry.name;
      let batch = [];
      do {
        batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        for (const child of batch) {
          await readEntryRecursively(child, nextParent, outFiles);
        }
      } while (batch.length > 0);
    }
  }

  async function handleDroppedOrSelected(filePairs, excludedCount, replaceExisting) {
    const loaded = [];
    let skipped = excludedCount;
    for (const { file, relPath } of filePairs) {
      try {
        const entry = await ingestBrowserFile(file, relPath);
        if (entry) loaded.push(entry);
        else skipped += 1;
      } catch (err) {
        skipped += 1;
        console.warn('Skipped file:', relPath, err);
      }
    }

    if (!loaded.length) {
      showToast('未检测到可打包的文本/代码/Word 文件（已自动跳过二进制或依赖目录）');
      return;
    }

    if (replaceExisting) {
      state.files = loaded;
      state.excludedCount = skipped;
    } else {
      const existingMap = new Map(state.files.map((f) => [f.path, f]));
      for (const item of loaded) existingMap.set(item.path, item);
      state.files = [...existingMap.values()];
      state.excludedCount += skipped;
    }

    state.activeChunkIdx = 0;
    state.copiedChunks.clear();
    renderPackerAll();
    showToast(`已导入 ${loaded.length} 个文件（自动过滤 ${skipped} 个依赖/二进制文件）`);
  }

  function processFileItem(item) {
    let working = item.rawContent;
    let badge = item.ext.toUpperCase();
    let badgeClass = '';
    let rawDataTokens = 0;
    let toonDataTokens = 0;

    if (item.originType === 'docx') {
      badge = 'DOCX→MD';
      badgeClass = 'is-docx';
    } else if (item.originType === 'html' && state.htmlToMd) {
      working = convertHtmlToMd(working);
      badge = 'HTML→MD';
      badgeClass = 'is-docx';
    } else if (item.ext === 'json' || item.ext === 'csv') {
      const rawTok = countTokens(working);
      let converted = null;
      try {
        if (item.ext === 'json') {
          const parsed = JSON.parse(working);
          converted = toon.encode(parsed, { indentSize: 2 });
        } else {
          const parsedCsv = parseCsvToRows(working);
          if (parsedCsv) converted = toon.encode(parsedCsv, { indentSize: 2 });
        }
      } catch (_e) {
        converted = null;
      }
      if (converted) {
        rawDataTokens = rawTok;
        toonDataTokens = countTokens(converted);
        if (state.toonDataInPack && toonDataTokens < rawDataTokens) {
          working = converted;
          badge = item.ext.toUpperCase() + '→TOON';
          badgeClass = 'is-toon';
        }
      }
    }

    const scrub = scrubPrivacy(working, item.path);
    const finalBody = state.includeLineNums ? addLineNumbers(scrub.text) : scrub.text;
    const tokens = countTokens(finalBody);

    return {
      item,
      badge,
      badgeClass,
      finalBody,
      tokens,
      rawDataTokens,
      toonDataTokens,
      scrub,
    };
  }

  function renderFileBlock(proc) {
    const p = proc.item.path;
    const body = proc.finalBody;
    if (state.format === 'xml') {
      const noteAttr = proc.badge.includes('→') ? ` format="${proc.badge}"` : '';
      return `<file path="${p}"${noteAttr}>\n${body}\n</file>`;
    }
    if (state.format === 'md') {
      const lang = proc.badge.includes('TOON')
        ? 'toon'
        : proc.badge.includes('MD')
          ? 'markdown'
          : proc.item.ext;
      const tag = proc.badge.includes('→') ? ` (${proc.badge})` : '';
      return `### \`${p}\`${tag}\n\`\`\`${lang}\n${body}\n\`\`\``;
    }
    return `===== FILE: ${p} (${proc.badge}) =====\n${body}`;
  }

  function buildPackedChunks(selectedProcs) {
    if (!selectedProcs.length) {
      return [{ text: '（当前未勾选任何文件，请在左侧文件树勾选或拖入本地项目文件夹）', tokens: 0 }];
    }
    const treeStr = buildAsciiTree(selectedProcs.map((p) => p.item.path));
    const blocks = selectedProcs.map((p) => ({
      text: renderFileBlock(p),
      tokens: countTokens(renderFileBlock(p)),
    }));

    let header = '';
    let footer = '';
    if (state.format === 'xml') {
      header = state.includeTree
        ? `<project_context>\n<directory_tree>\n${treeStr}\n</directory_tree>\n<files>\n`
        : `<project_context>\n<files>\n`;
      footer = '\n</files>\n</project_context>';
    } else if (state.format === 'md') {
      header = state.includeTree
        ? `# 项目上下文打包结果\n\n## 目录结构\n\`\`\`text\n${treeStr}\n\`\`\`\n\n## 文件内容\n\n`
        : `# 项目上下文打包结果\n\n`;
      footer = '';
    } else {
      header = state.includeTree ? `=== 目录结构 ===\n${treeStr}\n\n=== 文件内容 ===\n\n` : '';
      footer = '';
    }

    const limit = state.chunkLimit === 'custom'
      ? Math.max(400, Number(state.customChunkLimit) || 1500)
      : Number(state.chunkLimit) || 0;

    if (limit <= 0) {
      const full = header + blocks.map((b) => b.text).join('\n\n') + footer;
      return [{ text: full, tokens: countTokens(full) }];
    }

    const headerTok = countTokens(header);
    const groups = [];
    let cur = [];
    let curTok = headerTok + 90;

    for (const blk of blocks) {
      if (cur.length > 0 && curTok + blk.tokens > limit) {
        groups.push(cur);
        cur = [blk];
        curTok = blk.tokens + 100;
      } else {
        cur.push(blk);
        curTok += blk.tokens;
      }
    }
    if (cur.length) groups.push(cur);

    if (groups.length <= 1) {
      const full = header + blocks.map((b) => b.text).join('\n\n') + footer;
      return [{ text: full, tokens: countTokens(full) }];
    }

    const total = groups.length;
    return groups.map((grp, idx) => {
      const partNo = idx + 1;
      const guide = partNo < total
        ? `【第 ${partNo}/${total} 部分（共 ${total} 部分）｜请先阅读并缓存以下项目上下文，不要开始最终作答，仅回复“收到第 ${partNo}/${total} 部分，请继续发送下一部分”即可】\n\n`
        : `【第 ${partNo}/${total} 部分（最后一部分）｜全部上下文已发送完毕，请结合前 ${total - 1} 部分完整理解整个项目并按我的指令作答】\n\n`;
      const bodyStart = partNo === 1
        ? header
        : (state.format === 'xml' ? '<files_continued>\n' : '## 文件内容（续）\n\n');
      const bodyEnd = partNo === total
        ? footer
        : (state.format === 'xml' ? '\n</files_continued>' : '');
      const fullText = guide + bodyStart + grp.map((b) => b.text).join('\n\n') + bodyEnd;
      return { text: fullText, tokens: countTokens(fullText) };
    });
  }

  // =========================================================================
  // 6. Render Tab 1 (Packer Workbench)
  // =========================================================================
  function renderPackerAll() {
    const processed = state.files.map(processFileItem);
    const selectedProcs = processed.filter((p) => p.item.selected);

    // Aggregate redactions across selected files
    const ruleTotals = {};
    for (const r of PRIVACY_RULES) ruleTotals[r.id] = 0;
    const allDetails = [];
    for (const p of selectedProcs) {
      for (const [k, v] of Object.entries(p.scrub.countsByRule)) {
        ruleTotals[k] = (ruleTotals[k] || 0) + v;
      }
      allDetails.push(...p.scrub.details);
    }
    state.lastRedactionDetails = allDetails;

    // Update rule hit chips
    document.querySelectorAll('[data-hit]').forEach((el) => {
      const rid = el.getAttribute('data-hit');
      const cnt = ruleTotals[rid] || 0;
      el.textContent = String(cnt);
      el.classList.toggle('has-hits', cnt > 0);
    });

    // Update Privacy status bar
    const banner = document.getElementById('privacy-status-bar');
    const bannerText = document.getElementById('privacy-status-text');
    const totalHits = allDetails.length;
    if (state.redactEnabled) {
      banner.className = 'privacy-banner protected';
      bannerText.textContent = totalHits > 0
        ? `安全拦截生效：已自动脱敏 ${totalHits} 处敏感信息`
        : '安全扫描完成：当前选中文件未发现敏感密钥';
    } else {
      banner.className = 'privacy-banner warning';
      bannerText.textContent = totalHits > 0
        ? `警告：脱敏已关闭！存在 ${totalHits} 处敏感信息明文`
        : '提示：敏感隐私脱敏开关当前已关闭';
    }

    // Update Audit Drawer
    const drawer = document.getElementById('privacy-audit-drawer');
    drawer.innerHTML = '';
    if (!allDetails.length) {
      const empty = document.createElement('div');
      empty.textContent = '暂无敏感信息命中记录。';
      drawer.appendChild(empty);
    } else {
      for (const d of allDetails) {
        const row = document.createElement('div');
        row.className = 'audit-row';
        const left = document.createElement('span');
        left.textContent = `${d.file.split('/').pop()} · ${d.preview} → ${d.replacement}`;
        const right = document.createElement('span');
        right.className = 'audit-tag';
        right.textContent = d.ruleLabel;
        row.appendChild(left);
        row.appendChild(right);
        drawer.appendChild(row);
      }
    }

    // Render File Tree
    renderFileTree(processed);

    // Build chunks
    const chunks = buildPackedChunks(selectedProcs);
    state.lastPackedChunks = chunks;
    if (state.activeChunkIdx >= chunks.length) state.activeChunkIdx = 0;

    // KPIs
    const totalTokens = chunks.reduce((s, c) => s + c.tokens, 0);
    const totalChars = chunks.reduce((s, c) => s + c.text.length, 0);
    document.getElementById('nav-file-badge').textContent = `${selectedProcs.length} 文件`;
    document.getElementById('tree-count-label').textContent = `${selectedProcs.length}/${state.files.length} 已选`;
    document.getElementById('kpi-files').textContent = `${selectedProcs.length} / ${state.files.length}`;
    document.getElementById('kpi-chars').textContent = `${formatNumber(totalChars)} 字符 · ${formatBytes(chunks.map((c) => c.text).join(''))}`;
    document.getElementById('kpi-tokens').textContent = formatNumber(totalTokens);
    document.getElementById('kpi-tokenizer-name').textContent = `${state.tokenizerId} 离线精确 BPE`;

    // TOON data savings inside project
    const rawDataSum = selectedProcs.reduce((s, p) => s + p.rawDataTokens, 0);
    const toonDataSum = selectedProcs.reduce((s, p) => s + p.toonDataTokens, 0);
    const savedTok = Math.max(0, rawDataSum - toonDataSum);
    const savedPct = rawDataSum > 0 ? (savedTok / rawDataSum) * 100 : 0;

    const strip = document.getElementById('packer-toon-strip');
    if (rawDataSum > 0) {
      strip.classList.remove('hidden');
      const ratioPct = Math.max(5, Math.min(100, Math.round((toonDataSum / rawDataSum) * 100)));
      if (state.toonDataInPack) {
        document.getElementById('kpi-toon-saved').textContent = `-${savedPct.toFixed(1)}%`;
        document.getElementById('kpi-toon-detail').textContent = `数据文件 ${formatNumber(rawDataSum)} → ${formatNumber(toonDataSum)} tok`;
        document.getElementById('packer-toon-strip-text').textContent =
          `项目内 JSON/CSV 已实时 TOON 压缩：${formatNumber(rawDataSum)} → ${formatNumber(toonDataSum)} Tokens（立省 ${formatNumber(savedTok)} tok / -${savedPct.toFixed(1)}%）`;
        document.getElementById('packer-toon-bar').style.width = `${ratioPct}%`;
        document.getElementById('packer-toon-bar-label').textContent = `压缩后仅占 ${ratioPct}%`;
      } else {
        document.getElementById('kpi-toon-saved').textContent = '未开启';
        document.getElementById('kpi-toon-detail').textContent = `开启后可立省 ${formatNumber(savedTok)} tok (-${savedPct.toFixed(1)}%)`;
        document.getElementById('packer-toon-strip-text').textContent =
          `检测到结构化 JSON/CSV 数据，勾选「JSON/CSV 自动转 TOON」即可立省 ${savedPct.toFixed(1)}% Token`;
        document.getElementById('packer-toon-bar').style.width = '100%';
        document.getElementById('packer-toon-bar-label').textContent = '原始 JSON 100%';
      }
    } else {
      strip.classList.add('hidden');
      document.getElementById('kpi-toon-saved').textContent = '待导入数据';
      document.getElementById('kpi-toon-detail').textContent = '拖入 JSON/CSV 自动省 Token';
    }

    document.getElementById('kpi-redacted').textContent = state.redactEnabled ? `${totalHits} 处` : `未拦截 (${totalHits})`;
    document.getElementById('kpi-redacted-sub').textContent = state.redactEnabled
      ? '0 密钥明文露出 · 可安心投喂'
      : '建议开启脱敏防止密钥泄露';

    // Excluded info
    const excEl = document.getElementById('exclude-summary');
    excEl.innerHTML = '';
    excEl.appendChild(document.createTextNode(
      state.excludedCount > 0
        ? `已自动剔除 ${state.excludedCount} 个依赖/锁文件/二进制资源（node_modules / .git / 图片等）`
        : '已开启智能忽略：自动跳过 node_modules / .git / 锁文件与二进制资源'
    ));

    // Chunk status & tabs
    const statusPill = document.getElementById('chunk-status-pill');
    const chunkBar = document.getElementById('chunk-tabs-bar');
    if (chunks.length > 1) {
      statusPill.textContent = `已智能切分为 ${chunks.length} 份 · 自动注入防 AI 抢答引导头`;
      chunkBar.classList.remove('hidden');
      chunkBar.innerHTML = '';
      chunks.forEach((c, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chunk-tab' + (idx === state.activeChunkIdx ? ' active' : '') + (state.copiedChunks.has(idx) ? ' copied' : '');
        btn.textContent = `第 ${idx + 1}/${chunks.length} 份 · ${formatNumber(c.tokens)} tok`;
        btn.addEventListener('click', () => {
          state.activeChunkIdx = idx;
          renderChunkPreview();
          renderPackerChunkTabsOnly();
        });
        chunkBar.appendChild(btn);
      });
    } else {
      statusPill.textContent = `完整 1 份（${formatNumber(totalTokens)} tok）· 适配主流长窗口`;
      chunkBar.classList.add('hidden');
    }

    // Export button label
    document.getElementById('btn-export-single').textContent =
      state.format === 'xml' ? '导出 .XML' : state.format === 'md' ? '导出 .MD' : '导出 .TXT';

    renderChunkPreview();
  }

  function renderPackerChunkTabsOnly() {
    const buttons = document.querySelectorAll('#chunk-tabs-bar .chunk-tab');
    buttons.forEach((btn, idx) => {
      btn.classList.toggle('active', idx === state.activeChunkIdx);
      btn.classList.toggle('copied', state.copiedChunks.has(idx));
    });
  }

  function renderChunkPreview() {
    const chunks = state.lastPackedChunks;
    const active = chunks[state.activeChunkIdx] || { text: '', tokens: 0 };
    const titleEl = document.getElementById('preview-title');
    titleEl.textContent = chunks.length > 1
      ? `打包结果预览（第 ${state.activeChunkIdx + 1}/${chunks.length} 份）`
      : '打包结果实时预览';
    const linesCount = active.text ? active.text.split('\n').length : 0;
    document.getElementById('preview-meta').textContent =
      `${formatNumber(linesCount)} 行 · ${formatNumber(active.tokens)} Tokens · ${formatBytes(active.text)}`;

    const previewEl = document.getElementById('pack-preview');
    const MAX_PREVIEW_CHARS = 120000;
    if (active.text.length > MAX_PREVIEW_CHARS) {
      previewEl.textContent =
        active.text.slice(0, MAX_PREVIEW_CHARS) +
        `\n\n... [为保持界面流畅，预览已截断；点击「一键复制」或「导出」将包含全部 ${formatNumber(active.text.length)} 字符] ...`;
    } else {
      previewEl.textContent = active.text;
    }
  }

  function renderFileTree(processed) {
    const container = document.getElementById('file-tree-list');
    container.innerHTML = '';
    const q = state.searchQuery.trim().toLowerCase();

    const filtered = processed.filter((p) => !q || p.item.path.toLowerCase().includes(q));
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'muted-meta';
      empty.style.padding = '16px 8px';
      empty.style.textAlign = 'center';
      empty.textContent = state.files.length ? '无匹配的文件筛选结果' : '拖入本地项目文件夹开始打包';
      container.appendChild(empty);
      return;
    }

    // Group by parent folder for clean visual hierarchy
    const groups = new Map();
    for (const proc of filtered) {
      const parts = proc.item.path.split('/');
      const dir = parts.length > 1 ? parts.slice(0, -1).join('/') : '根目录';
      if (!groups.has(dir)) groups.set(dir, []);
      groups.get(dir).push(proc);
    }

    for (const [dir, items] of groups.entries()) {
      const folderRow = document.createElement('label');
      folderRow.className = 'tree-folder-row';
      const folderCb = document.createElement('input');
      folderCb.type = 'checkbox';
      const allChecked = items.every((x) => x.item.selected);
      const someChecked = items.some((x) => x.item.selected);
      folderCb.checked = allChecked;
      folderCb.indeterminate = !allChecked && someChecked;
      folderCb.addEventListener('change', () => {
        items.forEach((x) => { x.item.selected = folderCb.checked; });
        renderPackerAll();
      });
      const folderName = document.createElement('span');
      folderName.textContent = '▸ ' + dir + '/';
      folderRow.appendChild(folderCb);
      folderRow.appendChild(folderName);
      container.appendChild(folderRow);

      for (const proc of items) {
        const row = document.createElement('label');
        row.className = 'tree-file-row' + (proc.item.selected ? '' : ' unchecked');
        row.setAttribute('role', 'treeitem');

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = proc.item.selected;
        cb.addEventListener('change', () => {
          proc.item.selected = cb.checked;
          renderPackerAll();
        });

        const nameEl = document.createElement('span');
        nameEl.className = 'file-name';
        nameEl.title = proc.item.path;
        nameEl.textContent = proc.item.path.split('/').pop();

        const extBadge = document.createElement('span');
        extBadge.className = 'badge-ext ' + proc.badgeClass;
        extBadge.textContent = proc.badge;

        row.appendChild(cb);
        row.appendChild(nameEl);
        if (proc.scrub.totalHits > 0) {
          const sec = document.createElement('span');
          sec.className = 'badge-secret';
          sec.title = `检测到 ${proc.scrub.totalHits} 处敏感信息`;
          sec.textContent = `脱敏×${proc.scrub.totalHits}`;
          row.appendChild(sec);
        }
        row.appendChild(extBadge);

        const tokBadge = document.createElement('span');
        tokBadge.className = 'badge-tok';
        tokBadge.textContent = `${formatNumber(proc.tokens)} tok`;
        row.appendChild(tokBadge);

        container.appendChild(row);
      }
    }
  }

  // =========================================================================
  // 7. Tab 2: TOON Token Saver Comparator
  // =========================================================================
  function getDelimiterChar() {
    if (state.toonDelimiter === 'tab') return '\t';
    if (state.toonDelimiter === '|') return '|';
    return ',';
  }

  function deepEqual(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  function updateToonComparator() {
    const raw = document.getElementById('toon-json-input').value.trim();
    const errEl = document.getElementById('toon-input-error');
    const outEl = document.getElementById('toon-output');
    const modeBadge = document.getElementById('toon-input-mode-badge');
    const decodeBanner = document.getElementById('toon-decode-banner');
    decodeBanner.classList.add('hidden');

    if (!raw) {
      errEl.classList.add('hidden');
      outEl.value = '';
      renderToonStats(0, 0, 0, 0, false);
      return;
    }

    let parsed = null;
    let compareJsonStr = raw;
    let detectedMode = 'JSON';

    try {
      parsed = JSON.parse(raw);
    } catch (jsonErr) {
      // Fallback: try parsing as CSV!
      const csvObj = parseCsvToRows(raw);
      if (csvObj) {
        parsed = csvObj;
        compareJsonStr = JSON.stringify(csvObj, null, 2);
        detectedMode = 'CSV→JSON';
      } else {
        errEl.textContent = '输入既不是合法 JSON，也不是标准多列 CSV：' + jsonErr.message;
        errEl.classList.remove('hidden');
        return;
      }
    }

    errEl.classList.add('hidden');
    modeBadge.textContent = detectedMode;

    try {
      const encoded = toon.encode(parsed, {
        indentSize: state.toonIndent,
        delimiter: getDelimiterChar(),
      });
      const finalToon = state.toonAddHint
        ? '# 数据采用 TOON 表格压缩格式（字段头在花括号内，每行一条记录）\n' + encoded
        : encoded;
      outEl.value = finalToon;

      // Live roundtrip verification via @toon-format/toon decode!
      let roundtripOk = false;
      try {
        const decoded = toon.decode(encoded);
        roundtripOk = deepEqual(decoded, parsed);
      } catch (_e) {
        roundtripOk = false;
      }

      const origTok = countTokens(compareJsonStr);
      const toonTok = countTokens(finalToon);
      renderToonStats(origTok, toonTok, compareJsonStr.length, finalToon.length, roundtripOk);
    } catch (encErr) {
      errEl.textContent = 'TOON 编码失败：' + encErr.message;
      errEl.classList.remove('hidden');
    }
  }

  function renderToonStats(origTok, toonTok, origChars, toonChars, roundtripOk) {
    const diff = origTok - toonTok;
    const pct = origTok > 0 ? (diff / origTok) * 100 : 0;
    const ratio = origTok > 0 ? Math.max(4, Math.min(100, (toonTok / origTok) * 100)) : 100;

    state.lastToonStats = { origTok, toonTok, pct, validRoundtrip: roundtripOk };

    document.getElementById('toon-orig-tokens').textContent = formatNumber(origTok);
    document.getElementById('toon-orig-chars').textContent = `${formatNumber(origChars)} 字符 · ${state.tokenizerId}`;
    document.getElementById('toon-new-tokens').textContent = formatNumber(toonTok);
    document.getElementById('toon-new-chars').textContent = `${formatNumber(toonChars)} 字符 · @toon-format/toon`;

    const pctStr = pct >= 0 ? `-${pct.toFixed(1)}%` : `+${Math.abs(pct).toFixed(1)}%`;
    document.getElementById('toon-saved-pct').textContent = pctStr;
    document.getElementById('toon-saved-abs').textContent = diff >= 0
      ? `单次立省 ${formatNumber(diff)} Tokens`
      : `增加 ${formatNumber(-diff)} Tokens`;
    document.getElementById('toon-ratio-bar').style.width = `${ratio.toFixed(1)}%`;
    document.getElementById('toon-output-badge').textContent = diff >= 0 ? `省 ${pct.toFixed(1)}%` : '待优化';
    document.getElementById('nav-toon-badge').textContent = `${pctStr} Token`;

    const rtEl = document.getElementById('toon-roundtrip-status');
    rtEl.textContent = roundtripOk ? '✓ 100% 无损' : '已编码';

    // Cost comparison table
    const tbody = document.getElementById('cost-table-body');
    tbody.innerHTML = '';
    const calls = state.costCalls;
    let headlineCny = 0;
    let headlineUsd = 0;

    MODEL_PRICING.forEach((m, idx) => {
      const origUsd = m.usdPer1M !== undefined
        ? (origTok * calls / 1e6) * m.usdPer1M
        : ((origTok * calls / 1e6) * m.cnyPer1M) / USD_TO_CNY;
      const newUsd = m.usdPer1M !== undefined
        ? (toonTok * calls / 1e6) * m.usdPer1M
        : ((toonTok * calls / 1e6) * m.cnyPer1M) / USD_TO_CNY;
      const saveUsd = Math.max(0, origUsd - newUsd);
      const saveCny = saveUsd * USD_TO_CNY;
      const origCny = origUsd * USD_TO_CNY;
      const newCny = newUsd * USD_TO_CNY;

      if (idx === 0) {
        headlineUsd = saveUsd;
        headlineCny = saveCny;
      }

      const tr = document.createElement('tr');
      const cells = [
        m.name,
        `$${origUsd.toFixed(2)}（¥${origCny.toFixed(2)}）`,
        `$${newUsd.toFixed(2)}（¥${newCny.toFixed(2)}）`,
        `$${saveUsd.toFixed(2)}`,
        `¥${saveCny.toFixed(2)}`,
      ];
      cells.forEach((text, ci) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (ci >= 3) td.className = 'cost-save-cell';
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    document.getElementById('toon-hero-cost').textContent =
      `按 ${formatNumber(calls)} 次 GPT-4o 调用：立省 ¥${headlineCny.toFixed(2)} / $${headlineUsd.toFixed(2)}`;
  }

  function loadToonPreset(presetKey) {
    state.toonPreset = presetKey;
    document.querySelectorAll('#toon-preset-btns .seg-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === presetKey);
    });
    const input = document.getElementById('toon-json-input');
    if (presetKey === 'orders') {
      input.value = JSON.stringify(buildOrdersDataset(25), null, 2);
    } else if (presetKey === 'saas') {
      input.value = JSON.stringify(buildSaasDataset(), null, 2);
    } else if (presetKey === 'logs') {
      input.value = JSON.stringify(buildLogsDataset(), null, 2);
    } else if (presetKey === 'csv') {
      input.value = DEMO_CSV_STRING;
    }
    updateToonComparator();
  }

  // =========================================================================
  // 8. Export ZIP & Events Wiring
  // =========================================================================
  function exportPackedZip() {
    const chunks = state.lastPackedChunks;
    if (!chunks.length) return;
    const ext = state.format === 'xml' ? 'xml' : state.format === 'md' ? 'md' : 'txt';
    const enc = new TextEncoder();
    const zipEntries = {};

    if (chunks.length === 1) {
      zipEntries[`喂码器Pro_项目上下文.${ext}`] = enc.encode(chunks[0].text);
    } else {
      chunks.forEach((c, idx) => {
        const num = String(idx + 1).padStart(2, '0');
        zipEntries[`chunks/第${num}份_共${String(chunks.length).padStart(2, '0')}份.${ext}`] = enc.encode(c.text);
      });
    }

    const selectedPaths = state.files.filter((f) => f.selected).map((f) => f.path);
    zipEntries['目录结构_tree.txt'] = enc.encode(buildAsciiTree(selectedPaths));

    const auditLines = [
      '喂码器 Pro — 打包与企业隐私脱敏审计报告',
      '========================================',
      `打包时间：${new Date().toLocaleString('zh-CN')}`,
      `分词引擎：${state.tokenizerId}`,
      `已选文件数：${selectedPaths.length}`,
      `分片数量：${chunks.length}`,
      `总精确 Token 数：${chunks.reduce((s, c) => s + c.tokens, 0)}`,
      `敏感脱敏开关：${state.redactEnabled ? '已开启' : '未开启'}`,
      `敏感拦截总数：${state.lastRedactionDetails.length} 处`,
      '',
      '--- 脱敏命中明细 ---',
      ...(state.lastRedactionDetails.length
        ? state.lastRedactionDetails.map((d, i) => `${i + 1}. [${d.ruleLabel}] ${d.file} : ${d.preview} -> ${d.replacement}`)
        : ['(未检测到敏感凭据)']),
    ];
    zipEntries['打包与脱敏审计报告.txt'] = enc.encode(auditLines.join('\n'));

    const zipped = fflate.zipSync(zipEntries, { level: 6 });
    downloadBlob(new Blob([zipped], { type: 'application/zip' }), '喂码器Pro_AI上下文打包.zip');
    showToast(`已导出 ZIP 压缩包（含 ${chunks.length} 份上下文 + 目录树 + 脱敏报告）`);
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.getElementById('tab-btn-packer').classList.toggle('active', tabName === 'packer');
    document.getElementById('tab-btn-packer').setAttribute('aria-selected', String(tabName === 'packer'));
    document.getElementById('tab-btn-toon').classList.toggle('active', tabName === 'toon');
    document.getElementById('tab-btn-toon').setAttribute('aria-selected', String(tabName === 'toon'));
    document.getElementById('panel-packer').classList.toggle('active', tabName === 'packer');
    document.getElementById('panel-toon').classList.toggle('active', tabName === 'toon');
  }

  function wireEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    document.getElementById('btn-jump-toon').addEventListener('click', () => switchTab('toon'));

    // Tokenizer change
    document.getElementById('tokenizer-select').addEventListener('change', (e) => {
      state.tokenizerId = e.target.value;
      tokenCache.clear();
      renderPackerAll();
      updateToonComparator();
      showToast(`已切换离线分词引擎：${state.tokenizerId}`);
    });

    // Reset Demo
    document.getElementById('btn-load-demo').addEventListener('click', () => {
      state.files = createDemoProjectFiles();
      state.excludedCount = 14;
      state.activeChunkIdx = 0;
      state.copiedChunks.clear();
      renderPackerAll();
      loadToonPreset('orders');
      showToast('已恢复内置演示项目与 25 条电商订单测试数据');
    });

    // Dropzone & File pickers
    const dropzone = document.getElementById('dropzone');
    const folderInput = document.getElementById('input-folder');
    const filesInput = document.getElementById('input-files');

    document.getElementById('btn-pick-folder').addEventListener('click', () => folderInput.click());
    document.getElementById('btn-pick-files').addEventListener('click', () => filesInput.click());

    folderInput.addEventListener('change', async (e) => {
      const list = Array.from(e.target.files || []);
      if (!list.length) return;
      const pairs = [];
      let excluded = 0;
      for (const file of list) {
        const rel = file.webkitRelativePath || file.name;
        if (shouldExcludePath(rel)) excluded++;
        else pairs.push({ file, relPath: rel });
      }
      await handleDroppedOrSelected(pairs, excluded, true);
      folderInput.value = '';
    });

    filesInput.addEventListener('change', async (e) => {
      const list = Array.from(e.target.files || []);
      if (!list.length) return;
      const pairs = [];
      let excluded = 0;
      for (const file of list) {
        const rel = file.webkitRelativePath || file.name;
        if (shouldExcludePath(rel)) excluded++;
        else pairs.push({ file, relPath: rel });
      }
      await handleDroppedOrSelected(pairs, excluded, false);
      filesInput.value = '';
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('drag-over');
      });
    });
    dropzone.addEventListener('drop', async (e) => {
      const items = Array.from(e.dataTransfer?.items || []);
      const collected = { items: [], excluded: 0 };
      let hasDir = false;

      if (items.length && typeof items[0].webkitGetAsEntry === 'function') {
        for (const it of items) {
          const entry = it.webkitGetAsEntry();
          if (!entry) continue;
          if (entry.isDirectory) hasDir = true;
          await readEntryRecursively(entry, '', collected);
        }
      } else {
        for (const file of Array.from(e.dataTransfer?.files || [])) {
          if (shouldExcludePath(file.name)) collected.excluded++;
          else collected.items.push({ file, relPath: file.name });
        }
      }
      await handleDroppedOrSelected(collected.items, collected.excluded, hasDir);
    });

    // Privacy Scrubber
    document.getElementById('toggle-redact').addEventListener('change', (e) => {
      state.redactEnabled = e.target.checked;
      renderPackerAll();
    });
    document.getElementById('btn-toggle-audit').addEventListener('click', () => {
      document.getElementById('privacy-audit-drawer').classList.toggle('hidden');
    });
    document.querySelectorAll('#privacy-rules-grid input[data-rule]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = cb.getAttribute('data-rule');
        if (cb.checked) state.enabledRules.add(id);
        else state.enabledRules.delete(id);
        renderPackerAll();
      });
    });

    // Tree selection shortcuts
    document.getElementById('btn-select-all').addEventListener('click', () => {
      state.files.forEach((f) => { f.selected = true; });
      renderPackerAll();
    });
    document.getElementById('btn-select-code').addEventListener('click', () => {
      state.files.forEach((f) => { f.selected = CODE_EXTS.has(f.ext); });
      renderPackerAll();
    });
    document.getElementById('btn-select-docs').addEventListener('click', () => {
      state.files.forEach((f) => { f.selected = DOC_EXTS.has(f.ext); });
      renderPackerAll();
    });
    document.getElementById('btn-clear-files').addEventListener('click', () => {
      state.files = [];
      state.excludedCount = 0;
      renderPackerAll();
    });
    document.getElementById('tree-search').addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderPackerAll();
    });

    // Format segmented
    document.querySelectorAll('#format-segmented .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.format = btn.dataset.format;
        document.querySelectorAll('#format-segmented .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderPackerAll();
      });
    });

    // Options
    document.getElementById('opt-tree').addEventListener('change', (e) => {
      state.includeTree = e.target.checked;
      renderPackerAll();
    });
    document.getElementById('opt-toon-data').addEventListener('change', (e) => {
      state.toonDataInPack = e.target.checked;
      renderPackerAll();
    });
    document.getElementById('opt-html-md').addEventListener('change', (e) => {
      state.htmlToMd = e.target.checked;
      renderPackerAll();
    });
    document.getElementById('opt-line-nums').addEventListener('change', (e) => {
      state.includeLineNums = e.target.checked;
      renderPackerAll();
    });

    // Chunker segmented
    document.querySelectorAll('#chunk-segmented .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.chunk;
        state.chunkLimit = val === 'custom' ? 'custom' : Number(val);
        state.activeChunkIdx = 0;
        state.copiedChunks.clear();
        document.querySelectorAll('#chunk-segmented .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('custom-chunk-wrap').classList.toggle('hidden', val !== 'custom');
        renderPackerAll();
      });
    });
    document.getElementById('input-custom-chunk').addEventListener('input', (e) => {
      state.customChunkLimit = Math.max(400, Number(e.target.value) || 1500);
      state.activeChunkIdx = 0;
      renderPackerAll();
    });

    // Copy & Export buttons (Tab 1)
    document.getElementById('btn-copy-pack').addEventListener('click', async () => {
      const chunk = state.lastPackedChunks[state.activeChunkIdx];
      if (!chunk || !chunk.text) return;
      const ok = await copyToClipboard(chunk.text);
      if (ok) {
        state.copiedChunks.add(state.activeChunkIdx);
        renderPackerChunkTabsOnly();
        const label = state.lastPackedChunks.length > 1
          ? `已复制第 ${state.activeChunkIdx + 1}/${state.lastPackedChunks.length} 份（${formatNumber(chunk.tokens)} Tokens）`
          : `已复制完整上下文（${formatNumber(chunk.tokens)} Tokens）`;
        showToast(label);
      }
    });

    document.getElementById('btn-export-single').addEventListener('click', () => {
      const chunk = state.lastPackedChunks[state.activeChunkIdx];
      if (!chunk || !chunk.text) return;
      const ext = state.format === 'xml' ? 'xml' : state.format === 'md' ? 'md' : 'txt';
      const suffix = state.lastPackedChunks.length > 1 ? `_part${state.activeChunkIdx + 1}` : '';
      downloadBlob(new Blob([chunk.text], { type: 'text/plain;charset=utf-8' }), `喂码器Pro_上下文${suffix}.${ext}`);
      showToast(`已导出 喂码器Pro_上下文${suffix}.${ext}`);
    });

    document.getElementById('btn-export-zip').addEventListener('click', exportPackedZip);

    // Tab 2 TOON controls
    document.querySelectorAll('#toon-preset-btns .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => loadToonPreset(btn.dataset.preset));
    });
    document.getElementById('toon-json-input').addEventListener('input', updateToonComparator);
    document.getElementById('toon-delimiter').addEventListener('change', (e) => {
      state.toonDelimiter = e.target.value;
      updateToonComparator();
    });
    document.getElementById('toon-indent').addEventListener('change', (e) => {
      state.toonIndent = Number(e.target.value) || 2;
      updateToonComparator();
    });
    document.getElementById('toon-add-hint').addEventListener('change', (e) => {
      state.toonAddHint = e.target.checked;
      updateToonComparator();
    });

    document.getElementById('btn-json-pretty').addEventListener('click', () => {
      const el = document.getElementById('toon-json-input');
      try {
        el.value = JSON.stringify(JSON.parse(el.value), null, 2);
        updateToonComparator();
      } catch (_e) {
        showToast('当前输入非标准 JSON，无法格式化');
      }
    });
    document.getElementById('btn-json-minify').addEventListener('click', () => {
      const el = document.getElementById('toon-json-input');
      try {
        el.value = JSON.stringify(JSON.parse(el.value));
        updateToonComparator();
      } catch (_e) {
        showToast('当前输入非标准 JSON，无法单行压缩');
      }
    });
    document.getElementById('btn-json-clear').addEventListener('click', () => {
      document.getElementById('toon-json-input').value = '';
      updateToonComparator();
    });

    // Upload local JSON/CSV/TOON file into Tab 2
    const toonFileInput = document.getElementById('input-toon-file');
    document.getElementById('btn-toon-upload').addEventListener('click', () => toonFileInput.click());
    toonFileInput.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const text = await f.text();
      if (f.name.toLowerCase().endsWith('.toon')) {
        document.getElementById('toon-output').value = text;
        document.getElementById('btn-toon-decode').click();
      } else {
        document.getElementById('toon-json-input').value = text;
        updateToonComparator();
      }
      toonFileInput.value = '';
      showToast(`已载入本地文件：${f.name}`);
    });

    // Reverse decode TOON -> JSON
    document.getElementById('btn-toon-decode').addEventListener('click', () => {
      const toonText = document.getElementById('toon-output').value
        .replace(/^#[^\n]*\n/, '')
        .trim();
      const banner = document.getElementById('toon-decode-banner');
      if (!toonText) return;
      try {
        const decoded = toon.decode(toonText);
        const restoredJson = JSON.stringify(decoded, null, 2);
        document.getElementById('toon-json-input').value = restoredJson;
        banner.textContent = `✓ 已成功将 TOON 无损还原为标准 JSON（${formatNumber(countTokens(restoredJson))} Tokens），数据结构 100% 一致`;
        banner.classList.remove('hidden');
        // Refresh token comparison without clearing the decode banner
        const origTok = countTokens(restoredJson);
        const toonTok = countTokens(document.getElementById('toon-output').value);
        renderToonStats(origTok, toonTok, restoredJson.length, document.getElementById('toon-output').value.length, true);
        showToast('TOON → JSON 无损反向解码成功！');
      } catch (err) {
        banner.textContent = 'TOON 解码出错：' + err.message;
        banner.classList.remove('hidden');
      }
    });

    document.getElementById('btn-copy-toon').addEventListener('click', async () => {
      const text = document.getElementById('toon-output').value;
      if (!text) return;
      const ok = await copyToClipboard(text);
      if (ok) {
        showToast(`已复制 TOON 格式内容（省 ${state.lastToonStats.pct.toFixed(1)}% Token）`);
      }
    });

    document.getElementById('btn-download-toon').addEventListener('click', () => {
      const text = document.getElementById('toon-output').value;
      if (!text) return;
      downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'data_compressed.toon');
      showToast('已下载 data_compressed.toon');
    });

    // Cost volume selector
    document.querySelectorAll('#cost-calls-segmented .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.costCalls = Number(btn.dataset.calls) || 10000;
        document.querySelectorAll('#cost-calls-segmented .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        updateToonComparator();
      });
    });
  }

  // Expose minimal clean inspection hook for automated E2E testing
  window.__WEIMA_APP__ = {
    getState: () => ({
      activeTab: state.activeTab,
      tokenizerId: state.tokenizerId,
      fileCount: state.files.length,
      selectedCount: state.files.filter((f) => f.selected).length,
      chunkCount: state.lastPackedChunks.length,
      redactionHits: state.lastRedactionDetails.length,
      toonStats: state.lastToonStats,
    }),
    testBuildZipBytes: () => {
      const chunks = state.lastPackedChunks;
      const enc = new TextEncoder();
      const entries = {};
      chunks.forEach((c, i) => { entries[`part_${i + 1}.txt`] = enc.encode(c.text); });
      return fflate.zipSync(entries, { level: 6 }).length;
    },
    ingestArrayBufferDocx: async (base64Docx, relPath) => {
      const bin = atob(base64Docx);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const fakeFile = new File([bytes], relPath.split('/').pop(), {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      await handleDroppedOrSelected([{ file: fakeFile, relPath }], 0, false);
      return state.files.find((f) => f.path === relPath)?.rawContent || '';
    },
  };

  // Boot
  function init() {
    wireEvents();
    state.files = createDemoProjectFiles();
    renderPackerAll();
    loadToonPreset('orders');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
