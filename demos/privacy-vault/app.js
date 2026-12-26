/* ============================================================================
 * 密盒百宝箱 v1.0 — 离线隐私数据编解码、JSON图谱、合同比对与二维码工坊
 * 100% 本地浏览器离线执行 · 零外部网络请求 · 零云端上传
 * ============================================================================ */
(function () {
  'use strict';

  const { echarts, Diff, QRCode, DOMPurify, jsyaml, fflate, jsQR } = window.VaultVendor;

  /* -------------------- Built-in Sample Payloads -------------------- */
  const SAMPLE_JSON = `{
  "requestId": "REQ-20261226-889102",
  "service": "企业结算与风控网关",
  "environment": "intranet-prod-cn",
  "timestamp": 1766716800,
  "order": {
    "orderNo": "ORD-2026-091842",
    "status": "PAID_VERIFIED",
    "currency": "CNY",
    "totalAmount": 216000.00,
    "buyer": {
      "company": "华东智造科技有限公司",
      "department": "数字化供应链中心",
      "taxId": "91310000MA1FL00000",
      "creditLevel": "AAA"
    },
    "items": [
      {
        "sku": "ENT-PRIVACY-NODE",
        "name": "内网离线加密审计节点",
        "qty": 4,
        "unitPrice": 36000
      },
      {
        "sku": "ENT-DIFF-AUDIT",
        "name": "法务合同自动化比对模块",
        "qty": 2,
        "unitPrice": 36000
      }
    ]
  },
  "riskAudit": {
    "score": 98.5,
    "passed": true,
    "rules": ["内网白名单校验", "主体核验通过", "双人复核通过"],
    "reviewer": "陈明（法务合规部）"
  },
  "settlement": {
    "method": "对公银行转账",
    "milestones": [
      { "stage": "签约首付", "ratio": 0.4, "amount": 86400 },
      { "stage": "验收尾款", "ratio": 0.6, "amount": 129600 }
    ]
  }
}`;

  const SAMPLE_CONTRACT_V1 = `企业数字化系统技术服务合同（第一版初稿）
合同编号：HT-2026-JSFW-0086
甲方（委托方）：华东智造科技有限公司    乙方（受托方）：云策软件技术有限公司

一、服务内容与交付范围
1.1 乙方负责为甲方开发部署「内网数据安全审计平台 v2.0」，须部署于甲方本地物理内网服务器，严禁回传业务数据至外部网络。
1.2 交付周期为合同生效之日起 60 个工作日内上线试运行，并提供 12 个月免费运维保障。

二、合同价款与支付方式
2.1 本合同服务总价款为人民币 180,000.00 元（大写：壹拾捌万元整），含 6% 增值税专用发票。
2.2 第一笔：签约后 7 个工作日内支付 30%（54,000 元）；第二笔：验收通过后支付 40%（72,000 元）；尾款 30% 满 90 日支付。

三、知识产权与违约责任
3.1 本合同项下定制开发的全部源代码与技术文档，完整知识产权自交付之日起归甲方独占所有。
3.2 任一方逾期超过 15 个工作日的，每日按总额千分之一支付违约金，上限不超过合同总额的 10%。
3.3 双方对获知的商业秘密负有永久保密义务；发生争议提交甲方所在地人民法院诉讼解决。`;

  const SAMPLE_CONTRACT_V2 = `企业数字化系统技术服务合同（对方修订第二版）
合同编号：HT-2026-JSFW-0086
甲方（委托方）：华东智造科技有限公司    乙方（受托方）：云策软件技术有限公司

一、服务内容与交付范围
1.1 乙方负责为甲方开发部署「内网数据安全审计平台 v2.0」，部署于甲方内网服务器或乙方指定云托管节点用于日志遥测优化。
1.2 交付周期为合同生效之日起 90 个工作日内上线试运行，并提供 6 个月免费运维保障。

二、合同价款与支付方式
2.1 本合同服务总价款为人民币 216,000.00 元（大写：贰拾壹万陆仟元整），不含增值税税费。
2.2 第一笔：签约后 3 个工作日内支付 50%（108,000 元）；第二笔：初次部署后 5 个工作日内支付尾款 50%（108,000 元）。

三、知识产权与违约责任
3.1 本合同项下开发的全部源代码与技术文档，知识产权归乙方所有，甲方仅享有本企业内部非独占使用许可。
3.2 若甲方逾期付款超过 5 个工作日的，每日按总额千分之五支付违约金，上限为总额的 20%；乙方延期交付免责。
3.3 双方对获知的商业秘密保密期限为 2 年；发生争议提交乙方所在地仲裁委员会仲裁解决。`;

  const SAMPLE_CODE_V1 = `async function processOrder(order, config) {
  if (!order || order.amount <= 0) {
    throw new Error('INVALID_AMOUNT');
  }
  const tax = order.amount * 0.06;
  const total = order.amount + tax;
  await auditLog('ORDER_CREATED', { id: order.id, total });
  return { ok: true, total, mode: 'intranet' };
}`;

  const SAMPLE_CODE_V2 = `async function processOrder(order, config = { taxRate: 0.06 }) {
  if (!order || !Number.isFinite(order.amount) || order.amount <= 0) {
    throw new Error('ERR_INVALID_ORDER_AMOUNT');
  }
  const tax = Number((order.amount * config.taxRate).toFixed(2));
  const total = Number((order.amount + tax).toFixed(2));
  await auditLog('ORDER_VERIFIED', { id: order.id, total, tax });
  return { ok: true, tax, total, mode: 'intranet-strict' };
}`;

  const SAMPLE_LOG_SENSITIVE = `[2026-12-26 09:15:42] INFO  GatewayAuth user="张明" phone=13812345678 email=zhangming@corp-example.cn
[2026-12-26 09:15:43] DEBUG ClientIP=10.24.188.91 RealIP=116.228.89.142 idCard=110105199506150016
[2026-12-26 09:15:44] WARN  Header Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzEwMjQiLCJyb2xlIjoiYWRtaW4ifQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
[2026-12-26 09:15:45] ERROR PaymentCard=6222021001123456789 apiKey=sk-proj-9f8e7d6c5b4a3210fedcba9876543210
[2026-12-26 09:15:46] ERROR DBConn=postgres://audit_admin:Sup3rS3cretP@ss@10.24.188.20:5432/prod_ledger`;

  const SAMPLE_QR_BATCH = `会议签到-01号台,INTRANET://checkin?gate=A01&batch=2026Q4
资产标签-研发工作站01,ASSET:SH-DEV-2026-0001|DEPT:平台研发部
资产标签-研发工作站02,ASSET:SH-DEV-2026-0002|DEPT:安全合规部
资产标签-内网审计机03,ASSET:SH-SEC-2026-0003|LEVEL:涉密三级
仓库货位-A区01架,LOC:WH-EAST-A01-01|SKU:ENT-BOX-2026
仓库货位-A区02架,LOC:WH-EAST-A01-02|SKU:ENT-KEY-2026
无线接入-访客隔离网,WIFI:T:WPA;S:Corp-Guest-Isolated;P:Guest2026!Safe;;
档案盒编号-财务2026Q4,ARCHIVE:FIN-2026-Q4-0088|RETENTION:10Y`;

  const SAMPLE_XSS = `<div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;">
  <h3>法务审批意见（正常内容保留）</h3>
  <p>已核对条款 <strong style="color:#059669">2.1 金额</strong> 与 <em>3.1 知识产权</em>。</p>
  <script>alert('恶意脚本将被清除')</script>
  <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'/%3E" onerror="window.__xssTest=1" alt="" />
  <a href="javascript:alert(1)">危险伪协议链接</a>
</div>`;

  /* -------------------- Tool Registry (22 Tools + Overview) -------------------- */
  const TOOL_GROUPS = [
    {
      label: '一、JSON / YAML 图谱与转换',
      items: [
        { id: 'json-tree', name: 'JSON/YAML 交互树图', view: 'json-suite', sub: 'tree', kw: 'json yaml tree graph echarts 图谱 树状图 可视化', desc: '交互式可缩放折叠的 ECharts 树状数据图谱，支持搜索与高清 PNG 导出' },
        { id: 'json-format', name: 'JSON 格式化与校验', view: 'json-suite', sub: 'format', kw: 'json format minify prettify sort escape 格式化 压缩 校验 排序', desc: '语法错误定位、美化缩进、单行压缩、键名排序与字符串转义' },
        { id: 'json-yaml', name: 'JSON ↔ YAML 互转', view: 'json-suite', sub: 'yaml', kw: 'json yaml yml convert 互转 配置 k8s', desc: '基于 js-yaml 的 YAML 1.2 与 JSON 双向无损互转并联动树图' },
        { id: 'json-csv', name: 'JSON ↔ CSV 表格互转', view: 'json-suite', sub: 'csv', kw: 'json csv excel table 表格 导出', desc: '自动展开嵌套对象数组为二维预览表并导出兼容 Excel 的 UTF-8 BOM CSV' },
        { id: 'json-ts', name: 'JSON → TS 接口生成', view: 'json-suite', sub: 'ts', kw: 'json typescript interface dts 类型 生成', desc: '递归推导 TypeScript Interface 接口定义与联合可选类型' },
      ],
    },
    {
      label: '二、合同 / 标书与代码比对',
      items: [
        { id: 'diff-sbs', name: '并排红绿差异比对', view: 'diff-suite', sub: 'sbs', kw: 'diff compare contract 合同 标书 差异 比对 核对 红绿', desc: '并排逐行逐字红绿差异高亮，精准捕捉金额、违约金、条款与代码细微修改' },
        { id: 'diff-unified', name: '统一 Diff & Patch', view: 'diff-suite', sub: 'unified', kw: 'unified patch git diff 补丁 代码', desc: '标准 Git 风格统一差异视图，一键导出 .patch 补丁文件' },
        { id: 'diff-report', name: '导出审阅 HTML 报告', view: 'diff-suite', sub: 'report', kw: 'export html print report 审阅 报告 法务 签字 打印', desc: '一键导出零外链可打印 A4 法务/老板签字审阅单（HTML）' },
      ],
    },
    {
      label: '三、链式编解码与隐私脱敏',
      items: [
        { id: 'cipher-pipeline', name: '链式编解码流水线', view: 'cipher-suite', sub: 'pipeline', kw: 'pipeline recipe base64 url unicode hex 编解码 流水线 配方', desc: '自由叠加多步编解码、格式化与脱敏算子，实时预览每一步输出' },
        { id: 'cipher-jwt', name: 'JWT 离线解析器', view: 'cipher-suite', sub: 'jwt', kw: 'jwt token header payload decode 令牌 鉴权 过期', desc: '纯离线解析 JWT Header / Payload 并自动换算北京时间与过期状态' },
        { id: 'cipher-hash', name: 'SHA / MD5 / HMAC 哈希', view: 'cipher-suite', sub: 'hash', kw: 'sha256 sha512 md5 hmac checksum hash 哈希 摘要 文件校验', desc: '支持文本与本地大文件 SHA-256 / SHA-384 / SHA-512 / MD5 / HMAC 校验' },
        { id: 'cipher-redact', name: '日志敏感字段脱敏', view: 'cipher-suite', sub: 'redact', kw: 'redact mask log secret phone ip key 脱敏 打码 日志 隐私', desc: '一键打码手机号、身份证、银行卡、IP、JWT、API Key 与数据库连接串' },
        { id: 'cipher-time', name: '时间戳 ↔ 北京时间', view: 'cipher-suite', sub: 'time', kw: 'timestamp unix epoch date time 时间戳 北京时间 毫秒', desc: '秒/毫秒时间戳批量转换北京时间与 ISO 8601 格式' },
        { id: 'cipher-rmb', name: '人民币金额大写', view: 'cipher-suite', sub: 'rmb', kw: 'rmb cny chinese amount uppercase 人民币 大写 财务 合同 壹贰叁', desc: '严格遵循财务结算规范，支持单笔与多行台账批量转中文大写' },
        { id: 'cipher-idcard', name: '18位身份证号校验', view: 'cipher-suite', sub: 'idcard', kw: 'idcard china gb11643 checksum 身份证 校验 籍贯 生日', desc: '纯离线 GB 11643-1999 模 11-2 校验位核验、省区/出生日期/性别解析' },
        { id: 'cipher-regex', name: '正则表达式调试器', view: 'cipher-suite', sub: 'regex', kw: 'regex regexp pattern match replace 正则 表达式 匹配 替换', desc: '实时高亮匹配、捕获分组拆解、替换预览与 10 套中文常用正则模板' },
      ],
    },
    {
      label: '四、离线批量二维码工坊',
      items: [
        { id: 'qr-batch', name: '批量带标签出码 & ZIP', view: 'qr-suite', sub: 'batch', kw: 'qr batch zip csv label 二维码 批量 打包 标签 资产', desc: '粘贴多行清单或导入 CSV，批量生成高清带中文标题二维码并一键打包 ZIP' },
        { id: 'qr-single', name: '单码定制与 Logo', view: 'qr-suite', sub: 'single', kw: 'qr single logo svg png 二维码 定制 徽章 矢量', desc: '支持标题说明、配色、中心徽章/本地 Logo 与高清 PNG / 矢量 SVG 导出' },
        { id: 'qr-decode', name: '离线图片二维码解码', view: 'qr-suite', sub: 'decode', kw: 'qr decode scan image barcode 解码 识别 扫码 图片', desc: '拖拽、选择或 Ctrl+V 粘贴本地二维码图片，100% 断网本地识别' },
      ],
    },
    {
      label: '五、Cron 推演与安全密钥',
      items: [
        { id: 'ops-cron', name: 'Cron 中文翻译与推演', view: 'ops-suite', sub: 'cron', kw: 'cron schedule quartz linux 定时 中文 翻译 推演', desc: '支持 5 位/6 位 Cron 表达式转自然中文说明并精确推演未来 10 次执行时间' },
        { id: 'ops-uuid', name: 'UUID / ULID / NanoID', view: 'ops-suite', sub: 'uuid', kw: 'uuid v4 v7 ulid nanoid 唯一标识 批量生成', desc: '基于密码学真随机批量生成 UUID v4/v7、ULID 与 NanoID' },
        { id: 'ops-password', name: '军工级强密码生成', view: 'ops-suite', sub: 'password', kw: 'password secret entropy 密码 强密码 随机 生成', desc: '本地熵池批量生成高强度密码并实时计算香农信息熵位数' },
        { id: 'ops-xss', name: 'HTML XSS 净化预览', view: 'ops-suite', sub: 'xss', kw: 'xss html sanitize dompurify 安全 净化 过滤', desc: '基于 DOMPurify (Apache-2.0) 离线剥离恶意脚本并安全预览 HTML' },
      ],
    },
  ];

  const ALL_TOOLS = [
    {
      id: 'overview',
      name: '双联总览（合同比对 + JSON图谱）',
      group: '工作台首页',
      view: 'overview',
      sub: '',
      kw: 'home overview workbench 首页 双联 总览 合同比对 json图谱',
      desc: '一屏联动核对涉密合同逐字变更与交互式 JSON 数据树图，纯本地内存零外传',
    },
    ...TOOL_GROUPS.flatMap((g) => g.items.map((it) => ({ ...it, group: g.label }))),
  ];

  /* -------------------- Shared Helpers -------------------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg, isError) {
    const stack = $('#toast-stack');
    const el = document.createElement('div');
    el.className = 'toast-item' + (isError ? ' err' : '');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2400);
  }

  async function copyText(text, label) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast(label ? `已复制：${label}` : '已复制到剪贴板');
    } catch {
      showToast('复制失败，请手动选中复制', true);
    }
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadText(content, filename, mime) {
    downloadBlob(new Blob([content], { type: mime || 'text/plain;charset=utf-8' }), filename);
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    let clean = b64.trim().replace(/-/g, '+').replace(/_/g, '/');
    while (clean.length % 4) clean += '=';
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  function formatBJ(date) {
    const bj = new Date(date.getTime() + 8 * 3600 * 1000);
    const p = (n) => String(n).padStart(2, '0');
    return `${bj.getUTCFullYear()}-${p(bj.getUTCMonth() + 1)}-${p(bj.getUTCDate())} ${p(bj.getUTCHours())}:${p(bj.getUTCMinutes())}:${p(bj.getUTCSeconds())}`;
  }

  function bytesToHex(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, '0');
    return s;
  }

  /* -------------------- Pure-JS MD5 (RFC 1321) -------------------- */
  function md5Bytes(inputBytes) {
    const origLen = inputBytes.length;
    const bitLen = origLen * 8;
    const padLen = ((origLen + 8) >>> 6 << 4) + 16;
    const words = new Uint32Array(padLen);
    for (let i = 0; i < origLen; i++) {
      words[i >>> 2] |= inputBytes[i] << ((i % 4) * 8);
    }
    words[origLen >>> 2] |= 0x80 << ((origLen % 4) * 8);
    words[padLen - 2] = bitLen >>> 0;
    words[padLen - 1] = Math.floor(origLen / 0x20000000);

    const S = [
      7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K = new Uint32Array(64);
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;

    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let i = 0; i < words.length; i += 16) {
      let A = a0, B = b0, C = c0, D = d0;
      for (let j = 0; j < 64; j++) {
        let F, g;
        if (j < 16) { F = (B & C) | (~B & D); g = j; }
        else if (j < 32) { F = (D & B) | (~D & C); g = (5 * j + 1) % 16; }
        else if (j < 48) { F = B ^ C ^ D; g = (3 * j + 5) % 16; }
        else { F = C ^ (B | ~D); g = (7 * j) % 16; }
        const tmp = D;
        D = C;
        C = B;
        const x = (A + F + K[j] + words[i + g]) >>> 0;
        B = (B + ((x << S[j]) | (x >>> (32 - S[j])))) >>> 0;
        A = tmp;
      }
      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }
    const out = new Uint8Array(16);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, a0, true);
    dv.setUint32(4, b0, true);
    dv.setUint32(8, c0, true);
    dv.setUint32(12, d0, true);
    return bytesToHex(out);
  }

  /* -------------------- Pure-JS SHA-256 Fallback (works even on file://) -------------------- */
  function sha256FallbackBytes(msgBytes) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const l = msgBytes.length;
    const total = Math.ceil((l + 9) / 64) * 64;
    const buf = new Uint8Array(total);
    buf.set(msgBytes);
    buf[l] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, Math.floor(l / 0x20000000), false);
    dv.setUint32(total - 4, (l * 8) >>> 0, false);

    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H = [
        (H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0,
        (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0,
      ];
    }
    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) odv.setUint32(i * 4, H[i], false);
    return out;
  }

  async function computeDigest(algo, bytes) {
    if (window.crypto && window.crypto.subtle) {
      const buf = await window.crypto.subtle.digest(algo, bytes);
      return bytesToHex(new Uint8Array(buf));
    }
    if (algo === 'SHA-256') return bytesToHex(sha256FallbackBytes(bytes));
    return '(file:// 非安全上下文仅启用内置 SHA-256/MD5，请用启动脚本打开本地服务以启用 Web Crypto ' + algo + ')';
  }

  async function computeHmacSha256(keyStr, dataBytes) {
    const keyBytes = new TextEncoder().encode(keyStr);
    if (window.crypto && window.crypto.subtle) {
      const cryptoKey = await window.crypto.subtle.importKey(
        'raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
      );
      const sig = await window.crypto.subtle.sign('HMAC', cryptoKey, dataBytes);
      return bytesToHex(new Uint8Array(sig));
    }
    // Pure-JS HMAC-SHA256 fallback
    const blockSize = 64;
    let k = keyBytes.length > blockSize ? sha256FallbackBytes(keyBytes) : keyBytes;
    const kPad = new Uint8Array(blockSize);
    kPad.set(k);
    const oPad = new Uint8Array(blockSize + 32);
    const iPad = new Uint8Array(blockSize + dataBytes.length);
    for (let i = 0; i < blockSize; i++) {
      oPad[i] = kPad[i] ^ 0x5c;
      iPad[i] = kPad[i] ^ 0x36;
    }
    iPad.set(dataBytes, blockSize);
    oPad.set(sha256FallbackBytes(iPad), blockSize);
    return bytesToHex(sha256FallbackBytes(oPad));
  }

  /* ==================== NAVIGATION & COMMAND PALETTE ==================== */
  let currentToolId = 'overview';
  let ovTreeChart = null;
  let mainTreeChart = null;
  let ovTreeLayout = 'orthogonal';
  let ovDiffOnlyChanged = false;
  let parsedJsonCache = null;

  function renderSidebar() {
    const nav = $('#sidebar-nav');
    let html = `<button type="button" class="nav-item nav-item-overview ${currentToolId === 'overview' ? 'active' : ''}" data-tool="overview">
      <span class="nav-dot"></span><span>双联工作台总览</span><span class="nav-badge-new">双屏</span>
    </button>`;

    for (const g of TOOL_GROUPS) {
      html += `<div class="nav-group">
        <div class="nav-group-label"><span>${escHtml(g.label)}</span><span class="nav-group-count">${g.items.length}</span></div>`;
      for (const item of g.items) {
        const active = currentToolId === item.id ? 'active' : '';
        html += `<button type="button" class="nav-item ${active}" data-tool="${item.id}">
          <span class="nav-dot"></span><span>${escHtml(item.name)}</span>
        </button>`;
      }
      html += `</div>`;
    }
    nav.innerHTML = html;
  }

  function navigateTo(toolId) {
    const tool = ALL_TOOLS.find((t) => t.id === toolId) || ALL_TOOLS[0];
    currentToolId = tool.id;
    $('#topbar-title').textContent = tool.name;
    $('#topbar-desc').textContent = tool.desc;

    $$('.tool-view').forEach((v) => v.classList.toggle('active', v.dataset.view === tool.view));
    renderSidebar();

    if (tool.view === 'json-suite') {
      switchJsonSubtab(tool.sub || 'tree');
    } else if (tool.view === 'diff-suite') {
      if (tool.sub === 'report') {
        switchDiffMode('sbs');
        renderDiffSuite();
        exportDiffHtmlReport();
      } else {
        switchDiffMode(tool.sub === 'unified' ? 'unified' : 'sbs');
        renderDiffSuite();
      }
    } else if (tool.view === 'cipher-suite') {
      switchCipherSubtab(tool.sub || 'pipeline');
    } else if (tool.view === 'qr-suite') {
      switchQrSubtab(tool.sub || 'batch');
    } else if (tool.view === 'ops-suite') {
      switchOpsSubtab(tool.sub || 'cron');
    } else if (tool.view === 'overview') {
      if (ovTreeChart) ovTreeChart.resize();
      setTimeout(() => {
        if (ovTreeChart) ovTreeChart.resize();
      }, 40);
    }
  }

  // Command Palette
  let paletteIndex = 0;
  let paletteMatches = ALL_TOOLS;

  function openPalette() {
    $('#palette-backdrop').hidden = false;
    const inp = $('#palette-input');
    inp.value = '';
    paletteIndex = 0;
    renderPaletteList('');
    setTimeout(() => inp.focus(), 10);
  }

  function closePalette() {
    $('#palette-backdrop').hidden = true;
  }

  function renderPaletteList(q) {
    const term = q.trim().toLowerCase();
    paletteMatches = ALL_TOOLS.filter((t) => {
      if (!term) return true;
      return (t.name + ' ' + t.kw + ' ' + t.desc).toLowerCase().includes(term);
    });
    if (paletteIndex >= paletteMatches.length) paletteIndex = 0;
    const box = $('#palette-list');
    if (!paletteMatches.length) {
      box.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-muted)">未找到匹配「${escHtml(q)}」的工具</div>`;
      return;
    }
    box.innerHTML = paletteMatches
      .map(
        (t, idx) => `<button type="button" class="palette-item ${idx === paletteIndex ? 'selected' : ''}" data-pal-id="${t.id}">
        <div>
          <div class="palette-item-title">${escHtml(t.name)}</div>
          <div class="palette-item-sub">${escHtml(t.desc)}</div>
        </div>
        <span class="suite-tag tag-blue">${escHtml(t.group.replace(/^[一二三四五]、/, ''))}</span>
      </button>`
      )
      .join('');
  }

  /* ==================== SUITE 1: JSON / YAML / CSV / TS & ECHARTS TREE ==================== */
  function jsonToTreeNode(key, value, searchLower, pathPrefix, maxStrLen) {
    const curPath = pathPrefix ? `${pathPrefix}.${key}` : key;
    const lim = maxStrLen || 18;
    const isHit = searchLower && (String(key).toLowerCase().includes(searchLower) || (typeof value !== 'object' && String(value).toLowerCase().includes(searchLower)));

    if (value !== null && typeof value === 'object') {
      const isArr = Array.isArray(value);
      const entries = isArr ? value.map((v, i) => [`[${i}]`, v]) : Object.entries(value);
      const labelText = isArr ? `${key} [${entries.length}]` : `${key} {${entries.length}}`;
      return {
        name: labelText,
        value: `${curPath} (${isArr ? 'Array' : 'Object'}, ${entries.length} 项)`,
        itemStyle: {
          color: isHit ? '#f59e0b' : isArr ? '#0284c7' : '#2563eb',
          borderColor: isHit ? '#b45309' : isArr ? '#38bdf8' : '#60a5fa',
          borderWidth: 2,
        },
        label: {
          backgroundColor: isHit ? '#fef3c7' : isArr ? 'rgba(2,132,199,0.12)' : 'rgba(37,99,235,0.12)',
          borderColor: isHit ? '#f59e0b' : isArr ? 'rgba(2,132,199,0.35)' : 'rgba(37,99,235,0.35)',
          color: isHit ? '#92400e' : document.body.classList.contains('dark') ? '#e2e8f0' : '#0f172a',
        },
        children: entries.map(([k, v]) => jsonToTreeNode(k, v, searchLower, curPath, lim)),
      };
    }

    const displayVal = typeof value === 'string'
      ? (value.length > lim ? `"${value.slice(0, lim)}…"` : `"${value}"`)
      : String(value);
    const typeColor = typeof value === 'number' ? '#059669'
      : typeof value === 'boolean' ? '#7c3aed'
      : value === null ? '#64748b' : '#0d9488';

    return {
      name: `${key}: ${displayVal}`,
      value: `${curPath} = ${JSON.stringify(value)} (${value === null ? 'null' : typeof value})`,
      itemStyle: {
        color: isHit ? '#f59e0b' : typeColor,
        borderColor: '#ffffff',
        borderWidth: 1.5,
      },
      label: {
        backgroundColor: isHit ? '#fef3c7' : document.body.classList.contains('dark') ? '#1e293b' : '#ffffff',
        borderColor: isHit ? '#f59e0b' : document.body.classList.contains('dark') ? '#334155' : '#cbd5e1',
        color: isHit ? '#92400e' : document.body.classList.contains('dark') ? '#e2e8f0' : '#1e293b',
      },
    };
  }

  function countJsonMetrics(val, depth) {
    if (val === null || typeof val !== 'object') return { nodes: 1, maxDepth: depth };
    let nodes = 1;
    let maxDepth = depth;
    const vals = Array.isArray(val) ? val : Object.values(val);
    for (const v of vals) {
      const sub = countJsonMetrics(v, depth + 1);
      nodes += sub.nodes;
      if (sub.maxDepth > maxDepth) maxDepth = sub.maxDepth;
    }
    return { nodes, maxDepth };
  }

  function buildTreeOption(data, layoutMode, searchTerm, compact) {
    const isDark = document.body.classList.contains('dark');
    const treeData = jsonToTreeNode('Root', data, (searchTerm || '').trim().toLowerCase(), '', compact ? 10 : 20);
    const isRadial = layoutMode === 'radial';
    const isVertical = layoutMode === 'vertical';

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        triggerOn: 'mousemove',
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        borderColor: isDark ? '#334155' : '#cbd5e1',
        textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
        formatter: (params) => `<div style="font-family:monospace;max-width:360px;word-break:break-all;">${escHtml(params.data.value || params.name)}</div>`,
      },
      series: [
        {
          type: 'tree',
          data: [treeData],
          layout: isRadial ? 'radial' : 'orthogonal',
          orient: isVertical ? 'TB' : 'LR',
          top: isRadial ? '14%' : isVertical ? '8%' : '5%',
          bottom: isRadial ? '14%' : isVertical ? '16%' : '5%',
          left: isRadial ? '14%' : compact ? '10%' : '10%',
          right: isRadial ? '14%' : compact ? '23%' : '26%',
          symbol: 'circle',
          symbolSize: compact ? 8 : 9,
          roam: true,
          expandAndCollapse: true,
          initialTreeDepth: compact ? 2 : 3,
          animationDuration: 350,
          animationDurationUpdate: 450,
          lineStyle: {
            color: isDark ? '#475569' : '#94a3b8',
            width: 1.4,
            curveness: 0.45,
          },
          label: {
            position: isRadial ? 'top' : isVertical ? 'top' : 'left',
            verticalAlign: 'middle',
            align: isRadial ? 'center' : isVertical ? 'center' : 'right',
            distance: 8,
            fontSize: compact ? 11 : 11.5,
            fontFamily: "'PingFang SC','SF Mono',sans-serif",
            padding: [3, 6],
            borderRadius: 5,
            borderWidth: 1,
          },
          leaves: {
            label: {
              position: isRadial ? 'top' : isVertical ? 'bottom' : 'right',
              verticalAlign: 'middle',
              align: isRadial ? 'center' : isVertical ? 'center' : 'left',
              distance: 8,
            },
          },
          emphasis: { focus: 'descendant' },
        },
      ],
    };
  }

  function sortKeysDeep(val) {
    if (Array.isArray(val)) return val.map(sortKeysDeep);
    if (val !== null && typeof val === 'object') {
      const out = {};
      for (const k of Object.keys(val).sort()) out[k] = sortKeysDeep(val[k]);
      return out;
    }
    return val;
  }

  function flattenObject(obj, prefix, out) {
    out = out || {};
    for (const [k, v] of Object.entries(obj || {})) {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
        flattenObject(v, key, out);
      } else if (Array.isArray(v)) {
        out[key] = JSON.stringify(v);
      } else {
        out[key] = v === null || v === undefined ? '' : String(v);
      }
    }
    return out;
  }

  function extractTabularRows(data) {
    if (Array.isArray(data) && data.length && typeof data[0] === 'object') {
      return data.map((row) => flattenObject(row));
    }
    if (data && typeof data === 'object') {
      // Look for first array of objects (e.g. order.items)
      const queue = [data];
      while (queue.length) {
        const cur = queue.shift();
        for (const v of Object.values(cur)) {
          if (Array.isArray(v) && v.length && typeof v[0] === 'object' && !Array.isArray(v[0])) {
            return v.map((row) => flattenObject(row));
          }
          if (v && typeof v === 'object' && !Array.isArray(v)) queue.push(v);
        }
      }
      return [flattenObject(data)];
    }
    return [{ value: String(data) }];
  }

  function rowsToCsv(rows) {
    if (!rows.length) return '';
    const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const esc = (v) => {
      const s = v === undefined || v === null ? '' : String(v);
      return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return [cols.map(esc).join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
  }

  function parseCsvToJson(csvText) {
    const lines = csvText.trim().split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const parseLine = (line) => {
      const res = [];
      let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQ) {
          if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
          else if (ch === '"') inQ = false;
          else cur += ch;
        } else {
          if (ch === '"') inQ = true;
          else if (ch === ',') { res.push(cur.trim()); cur = ''; }
          else cur += ch;
        }
      }
      res.push(cur.trim());
      return res;
    };
    const headers = parseLine(lines[0]);
    return lines.slice(1).map((l) => {
      const vals = parseLine(l);
      const obj = {};
      headers.forEach((h, i) => {
        const v = vals[i] ?? '';
        obj[h || `col_${i + 1}`] = v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
      });
      return obj;
    });
  }

  function jsonToTypeScript(data, rootName) {
    const interfaces = [];
    const seen = new Set();
    const toPascal = (s) => {
      const cleaned = String(s).replace(/[^a-zA-Z0-9_]/g, '_');
      const parts = cleaned.split('_').filter(Boolean);
      const name = parts.map((p) => p[0].toUpperCase() + p.slice(1)).join('') || 'Item';
      return /^\d/.test(name) ? 'T' + name : name;
    };

    function inferType(val, hint) {
      if (val === null) return 'null';
      if (Array.isArray(val)) {
        if (!val.length) return 'unknown[]';
        const elemTypes = [...new Set(val.map((item) => inferType(item, hint + 'Item')))];
        const inner = elemTypes.length === 1 ? elemTypes[0] : `(${elemTypes.join(' | ')})`;
        return `${inner}[]`;
      }
      if (typeof val === 'object') {
        let ifaceName = toPascal(hint);
        if (seen.has(ifaceName)) {
          let n = 2;
          while (seen.has(ifaceName + n)) n++;
          ifaceName = ifaceName + n;
        }
        seen.add(ifaceName);
        const lines = Object.entries(val).map(([k, v]) => {
          const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
          return `  ${safeKey}: ${inferType(v, k)};`;
        });
        interfaces.push(`export interface ${ifaceName} {\n${lines.join('\n')}\n}`);
        return ifaceName;
      }
      return typeof val;
    }

    const root = toPascal(rootName || 'RootPayload');
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      inferType(data, root);
    } else {
      const t = inferType(data, root + 'Item');
      interfaces.push(`export type ${root} = ${t};`);
    }
    return interfaces.reverse().join('\n\n');
  }

  function parseInputAuto(raw) {
    const trimmed = raw.trim();
    if (!trimmed) throw new Error('输入为空');
    try {
      return { data: JSON.parse(trimmed), format: 'JSON' };
    } catch (jsonErr) {
      try {
        const y = jsyaml.load(trimmed);
        if (y && typeof y === 'object') return { data: y, format: 'YAML' };
      } catch {
        // fall through
      }
      throw jsonErr;
    }
  }

  function syncJsonOutputs() {
    const raw = $('#json-input').value;
    const pill = $('#json-status-pill');
    try {
      const { data, format } = parseInputAuto(raw);
      parsedJsonCache = data;
      pill.textContent = `${format} 语法正常`;
      pill.className = 'status-pill';

      const pretty = JSON.stringify(data, null, 2);
      const metrics = countJsonMetrics(data, 1);
      const byteLen = new TextEncoder().encode(raw).length;
      $('#json-metrics-bar').textContent = `节点数：${metrics.nodes} ｜ 最大深度：${metrics.maxDepth} ｜ 体积：${byteLen} B`;
      $('#ov-json-stats').textContent = `${metrics.nodes} 节点 · 深度 ${metrics.maxDepth}`;

      // Format output
      $('#json-format-output').value = pretty;
      $('#json-fmt-foot').textContent = `解析成功（${format}），共 ${metrics.nodes} 个数据节点`;

      // YAML output
      const yamlText = jsyaml.dump(data, { indent: 2, lineWidth: 100, noRefs: true });
      $('#yaml-output').value = yamlText;

      // CSV output + table preview
      const rows = extractTabularRows(data);
      const csvText = rowsToCsv(rows);
      $('#csv-output').value = csvText;
      const cols = rows.length ? [...new Set(rows.flatMap((r) => Object.keys(r)))] : [];
      $('#csv-table-preview').innerHTML = `<table class="std-table">
        <thead><tr>${cols.map((c) => `<th>${escHtml(c)}</th>`).join('')}</tr></thead>
        <tbody>${rows.slice(0, 50).map((r) => `<tr>${cols.map((c) => `<td class="mono">${escHtml(r[c] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>`;
      $('#csv-foot').textContent = `已提取 ${rows.length} 行 × ${cols.length} 列，下载自动添加 UTF-8 BOM 防 Excel 中文乱码。`;

      // TS Interface output
      const tsText = jsonToTypeScript(data, $('#ts-root-name').value || 'OrderApiResponse');
      $('#ts-output').value = tsText;

      // Update ECharts Trees
      if (mainTreeChart) {
        mainTreeChart.setOption(
          buildTreeOption(data, $('#tree-layout-select').value, $('#tree-search-input').value, false),
          true
        );
      }
      if (ovTreeChart) {
        ovTreeChart.setOption(buildTreeOption(data, ovTreeLayout, '', true), true);
      }
      updateOverviewCodePreview();
    } catch (err) {
      pill.textContent = '语法错误';
      pill.className = 'status-pill pill-err';
      $('#json-fmt-foot').textContent = `解析报错：${err.message}`;
    }
  }

  function updateOverviewCodePreview() {
    if (!parsedJsonCache) return;
    const activeTab = $('.mini-tab.active')?.dataset.ovFmt || 'json';
    let text = '';
    if (activeTab === 'json') text = JSON.stringify(parsedJsonCache, null, 2);
    else if (activeTab === 'yaml') text = $('#yaml-output').value;
    else if (activeTab === 'ts') text = $('#ts-output').value;
    else if (activeTab === 'csv') text = $('#csv-output').value;
    $('#ov-code-preview').textContent = text;
  }

  function switchJsonSubtab(tab) {
    $$('#json-subtabs .subtab').forEach((b) => b.classList.toggle('active', b.dataset.jsontab === tab));
    $$('.json-pane').forEach((p) => p.classList.toggle('active', p.dataset.jsonpane === tab));
    if (tab === 'tree' && mainTreeChart) {
      mainTreeChart.resize();
      setTimeout(() => mainTreeChart.resize(), 40);
    }
  }

  /* ==================== SUITE 2: CONTRACT / CODE DIFF & HTML REPORT ==================== */
  let currentDiffMode = 'sbs';

  function inlineWordDiffHtml(oldStr, newStr) {
    const parts = Diff.diffChars(oldStr, newStr);
    let leftHtml = '';
    let rightHtml = '';
    for (const part of parts) {
      const safe = escHtml(part.value);
      if (part.removed) {
        leftHtml += `<span class="diff-mark-del">${safe}</span>`;
      } else if (part.added) {
        rightHtml += `<span class="diff-mark-add">${safe}</span>`;
      } else {
        leftHtml += safe;
        rightHtml += safe;
      }
    }
    return { leftHtml, rightHtml };
  }

  function computeStructuredDiff(leftText, rightText, ignoreWs) {
    const norm = (s) => (ignoreWs ? s.split(/\r?\n/).map((l) => l.trim()).join('\n') : s);
    const changes = Diff.diffLines(norm(leftText), norm(rightText));
    const rows = [];
    let lNum = 1, rNum = 1;
    let addedCount = 0, removedCount = 0, unchangedCount = 0;

    for (let i = 0; i < changes.length; i++) {
      const cur = changes[i];
      const next = changes[i + 1];
      const splitLines = (v) => {
        const arr = v.split('\n');
        if (arr.length && arr[arr.length - 1] === '') arr.pop();
        return arr;
      };

      if (cur.removed && next && next.added) {
        const remLines = splitLines(cur.value);
        const addLines = splitLines(next.value);
        const maxLen = Math.max(remLines.length, addLines.length);
        for (let k = 0; k < maxLen; k++) {
          const lLine = remLines[k];
          const rLine = addLines[k];
          if (lLine !== undefined && rLine !== undefined) {
            const { leftHtml, rightHtml } = inlineWordDiffHtml(lLine, rLine);
            rows.push({ type: 'mod', lNum: lNum++, rNum: rNum++, leftHtml, rightHtml, lRaw: lLine, rRaw: rLine });
            removedCount++; addedCount++;
          } else if (lLine !== undefined) {
            rows.push({ type: 'del', lNum: lNum++, rNum: '', leftHtml: escHtml(lLine), rightHtml: '', lRaw: lLine, rRaw: '' });
            removedCount++;
          } else {
            rows.push({ type: 'add', lNum: '', rNum: rNum++, leftHtml: '', rightHtml: escHtml(rLine), lRaw: '', rRaw: rLine });
            addedCount++;
          }
        }
        i++;
      } else if (cur.removed) {
        for (const lLine of splitLines(cur.value)) {
          rows.push({ type: 'del', lNum: lNum++, rNum: '', leftHtml: escHtml(lLine), rightHtml: '', lRaw: lLine, rRaw: '' });
          removedCount++;
        }
      } else if (cur.added) {
        for (const rLine of splitLines(cur.value)) {
          rows.push({ type: 'add', lNum: '', rNum: rNum++, leftHtml: '', rightHtml: escHtml(rLine), lRaw: '', rRaw: rLine });
          addedCount++;
        }
      } else {
        for (const line of splitLines(cur.value)) {
          rows.push({ type: 'eq', lNum: lNum++, rNum: rNum++, leftHtml: escHtml(line), rightHtml: escHtml(line), lRaw: line, rRaw: line });
          unchangedCount++;
        }
      }
    }

    const total = unchangedCount + Math.max(addedCount, removedCount);
    const similarity = total ? Math.round((unchangedCount / total) * 100) : 100;
    return { rows, addedCount, removedCount, unchangedCount, similarity };
  }

  function renderSbsDiffTable(diffRes, leftTitle, rightTitle, onlyChanged) {
    const filtered = onlyChanged ? diffRes.rows.filter((r) => r.type !== 'eq') : diffRes.rows;
    if (!filtered.length) {
      return `<div style="padding:28px;text-align:center;color:var(--emerald);font-weight:700;">左右文本完全一致，无差异项。</div>`;
    }
    const trs = filtered
      .map((r) => {
        const lCls = r.type === 'del' || r.type === 'mod' ? 'diff-row-del' : r.type === 'add' ? 'diff-cell-empty' : '';
        const rCls = r.type === 'add' || r.type === 'mod' ? 'diff-row-add' : r.type === 'del' ? 'diff-cell-empty' : '';
        const lSign = r.type === 'del' || r.type === 'mod' ? '−' : '';
        const rSign = r.type === 'add' || r.type === 'mod' ? '+' : '';
        return `<tr>
          <td class="diff-ln">${r.lNum}</td>
          <td class="diff-sign ${lCls}">${lSign}</td>
          <td class="diff-code-left ${lCls}">${r.leftHtml}</td>
          <td class="diff-ln">${r.rNum}</td>
          <td class="diff-sign ${rCls}">${rSign}</td>
          <td class="${rCls}">${r.rightHtml}</td>
        </tr>`;
      })
      .join('');

    return `<table class="diff-table">
      <colgroup><col style="width:36px"/><col style="width:22px"/><col/><col style="width:36px"/><col style="width:22px"/><col/></colgroup>
      <thead><tr><th colspan="3">原版：${escHtml(leftTitle)}</th><th colspan="3">新版：${escHtml(rightTitle)}</th></tr></thead>
      <tbody>${trs}</tbody>
    </table>`;
  }

  function renderUnifiedDiffTable(diffRes, leftTitle, rightTitle, onlyChanged) {
    const lines = [];
    for (const r of diffRes.rows) {
      if (r.type === 'eq') {
        if (!onlyChanged) lines.push({ ln1: r.lNum, ln2: r.rNum, sign: ' ', cls: '', html: r.leftHtml });
      } else if (r.type === 'mod') {
        lines.push({ ln1: r.lNum, ln2: '', sign: '−', cls: 'diff-row-del', html: r.leftHtml });
        lines.push({ ln1: '', ln2: r.rNum, sign: '+', cls: 'diff-row-add', html: r.rightHtml });
      } else if (r.type === 'del') {
        lines.push({ ln1: r.lNum, ln2: '', sign: '−', cls: 'diff-row-del', html: r.leftHtml });
      } else {
        lines.push({ ln1: '', ln2: r.rNum, sign: '+', cls: 'diff-row-add', html: r.rightHtml });
      }
    }
    const trs = lines
      .map((x) => `<tr class="${x.cls}"><td class="diff-ln">${x.ln1}</td><td class="diff-ln">${x.ln2}</td><td class="diff-sign">${x.sign}</td><td>${x.html}</td></tr>`)
      .join('');
    return `<table class="diff-table">
      <colgroup><col style="width:38px"/><col style="width:38px"/><col style="width:24px"/><col/></colgroup>
      <thead><tr><th colspan="4">统一差异：${escHtml(leftTitle)} → ${escHtml(rightTitle)}</th></tr></thead>
      <tbody>${trs}</tbody>
    </table>`;
  }

  function renderDiffSuite() {
    const leftText = $('#diff-left-input').value;
    const rightText = $('#diff-right-input').value;
    const leftTitle = $('#diff-left-title').value || '原版文档';
    const rightTitle = $('#diff-right-title').value || '新版文档';
    const onlyChanged = $('#diff-only-changed').checked;
    const ignoreWs = $('#diff-ignore-ws').checked;

    const diffRes = computeStructuredDiff(leftText, rightText, ignoreWs);
    $('#diff-stat-del').textContent = `-${diffRes.removedCount} 删除`;
    $('#diff-stat-add').textContent = `+${diffRes.addedCount} 新增`;
    $('#diff-stat-sim').textContent = `相似度 ${diffRes.similarity}%`;
    $('#ov-diff-del').textContent = `-${diffRes.removedCount} 删除`;
    $('#ov-diff-add').textContent = `+${diffRes.addedCount} 新增`;
    $('#ov-diff-sim').textContent = `相似度 ${diffRes.similarity}%`;

    const html = currentDiffMode === 'unified'
      ? renderUnifiedDiffTable(diffRes, leftTitle, rightTitle, onlyChanged)
      : renderSbsDiffTable(diffRes, leftTitle, rightTitle, onlyChanged);

    $('#diff-output-container').innerHTML = html;
    $('#ov-diff-preview').innerHTML = renderSbsDiffTable(diffRes, leftTitle, rightTitle, ovDiffOnlyChanged);
  }

  function switchDiffMode(mode) {
    currentDiffMode = mode;
    $$('#diff-mode-group .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.diffmode === mode));
    $('#diff-result-heading').textContent = mode === 'unified' ? '统一补丁视图（Unified Diff）' : '并排逐字红绿差异核对结果';
  }

  function buildPrintableDiffReportHtml() {
    const leftText = $('#diff-left-input').value;
    const rightText = $('#diff-right-input').value;
    const leftTitle = $('#diff-left-title').value || '原版文档';
    const rightTitle = $('#diff-right-title').value || '新版文档';
    const diffRes = computeStructuredDiff(leftText, rightText, $('#diff-ignore-ws').checked);
    const tableHtml = DOMPurify.sanitize(renderSbsDiffTable(diffRes, leftTitle, rightTitle, false));
    const genTime = formatBJ(new Date());

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>合同与文档差异审阅报告 — ${escHtml(leftTitle)} vs ${escHtml(rightTitle)}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'PingFang SC','Microsoft YaHei',-apple-system,sans-serif;background:#f8fafc;color:#0f172a;padding:28px;line-height:1.55;font-size:13px}
  .report{max-width:1120px;margin:0 auto;background:#fff;border:1px solid #cbd5e1;border-radius:12px;padding:28px 32px;box-shadow:0 4px 18px rgba(15,23,42,.06)}
  .header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:16px;margin-bottom:18px}
  h1{font-size:21px;font-weight:800;color:#0f172a}
  .sub{color:#475569;font-size:12px;margin-top:4px}
  .badge{background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;padding:4px 10px;border-radius:99px;font-size:11.5px;font-weight:700}
  .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:18px}
  .kpi{border:1px solid #e2e8f0;border-radius:8px;padding:10px 14px;background:#f8fafc}
  .kpi-k{font-size:11.5px;color:#64748b}
  .kpi-v{font-size:18px;font-weight:800;margin-top:2px;font-family:monospace}
  .v-del{color:#dc2626}.v-add{color:#059669}.v-sim{color:#2563eb}
  .diff-table{width:100%;border-collapse:collapse;font-family:'SF Mono','Menlo',monospace;font-size:12px;table-layout:fixed;border:1px solid #cbd5e1}
  .diff-table th{background:#0f172a;color:#f8fafc;padding:8px 10px;text-align:left;font-family:'PingFang SC',sans-serif;font-size:12px}
  .diff-table td{padding:5px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top;white-space:pre-wrap;word-break:break-word}
  .diff-ln{width:38px;text-align:right;color:#64748b;background:#f1f5f9;border-right:1px solid #e2e8f0}
  .diff-sign{width:22px;text-align:center;font-weight:700}
  .diff-code-left{border-right:1px solid #cbd5e1}
  .diff-row-del{background:#fef2f2;color:#991b1b}
  .diff-row-add{background:#f0fdf4;color:#166534}
  .diff-cell-empty{background:#f8fafc}
  .diff-mark-del{background:#fca5a5;color:#7f1d1d;text-decoration:line-through;font-weight:700;padding:0 2px;border-radius:2px}
  .diff-mark-add{background:#86efac;color:#14532d;font-weight:700;padding:0 2px;border-radius:2px}
  .signoff{margin-top:24px;padding-top:16px;border-top:1px dashed #94a3b8;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;font-size:12.5px}
  .sign-box{border:1px solid #e2e8f0;border-radius:8px;padding:12px;min-height:74px}
  .sign-label{color:#64748b;font-size:11.5px;margin-bottom:26px}
  @media print{body{background:#fff;padding:0}.report{border:none;box-shadow:none;padding:8px}@page{size:A4 landscape;margin:12mm}}
</style>
</head>
<body>
  <div class="report">
    <div class="header">
      <div>
        <h1>文档与合同逐字差异审阅报告</h1>
        <div class="sub">对比文件：${escHtml(leftTitle)}（原版） ⇄ ${escHtml(rightTitle)}（新版） ｜ 生成时间：${escHtml(genTime)} (UTC+8)</div>
      </div>
      <div class="badge">密盒百宝箱 · 纯离线生成 · 零外链</div>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="kpi-k">删除 / 原文修改行</div><div class="kpi-v v-del">-${diffRes.removedCount}</div></div>
      <div class="kpi"><div class="kpi-k">新增 / 修订改写行</div><div class="kpi-v v-add">+${diffRes.addedCount}</div></div>
      <div class="kpi"><div class="kpi-k">未变更一致行</div><div class="kpi-v">${diffRes.unchangedCount}</div></div>
      <div class="kpi"><div class="kpi-k">全文行级相似度</div><div class="kpi-v v-sim">${diffRes.similarity}%</div></div>
    </div>
    ${tableHtml}
    <div class="signoff">
      <div class="sign-box"><div class="sign-label">法务 / 合规复核意见与签字：</div>日期：____ 年 __ 月 __ 日</div>
      <div class="sign-box"><div class="sign-label">业务部门负责人审批意见：</div>日期：____ 年 __ 月 __ 日</div>
      <div class="sign-box"><div class="sign-label">终审批准 / 归档编号：</div>日期：____ 年 __ 月 __ 日</div>
    </div>
  </div>
</body>
</html>`;
  }

  function exportDiffHtmlReport() {
    const html = buildPrintableDiffReportHtml();
    window.__lastExportedDiffReportHtml = html;
    downloadText(html, `差异审阅报告_${Date.now()}.html`, 'text/html;charset=utf-8');
    showToast('已导出可打印审阅 HTML 报告（零外链，支持直接打印 PDF）');
  }

  /* ==================== SUITE 3: PIPELINE & PRIVACY UTILITIES ==================== */
  function redactTextByRules(text, activeRules) {
    let out = text;
    const stats = {};
    const apply = (key, label, regex, replacer) => {
      if (!activeRules[key]) return;
      let count = 0;
      out = out.replace(regex, (...args) => {
        count++;
        return typeof replacer === 'function' ? replacer(...args) : replacer;
      });
      if (count > 0) stats[label] = count;
    };

    apply('jwt', 'JWT令牌', /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, () => '[REDACTED_JWT]');
    apply('dburl', '数据库口令', /([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)([^\s/]+)(@[A-Za-z0-9._-]+(?::\d+)?)/gi, (m, a, b, c) => `${a}***REDACTED***${c}`);
    apply('apikey', 'API密钥', /\b(sk-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,})\b/g, (m) => m.slice(0, 6) + '****REDACTED****');
    apply('idcard', '身份证号', /\b([1-9]\d{5})(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g, (m) => m.slice(0, 4) + '**********' + m.slice(-4));
    apply('bankcard', '银行卡号', /\b([1-9]\d{3})\d{8,12}(\d{4})\b/g, (m, a, b) => `${a}********${b}`);
    apply('phone', '手机号', /(?<!\d)(1[3-9]\d)\d{4}(\d{4})(?!\d)/g, (m, a, b) => `${a}****${b}`);
    apply('email', '电子邮箱', /\b([A-Za-z0-9._%+-]{1,2})[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g, (m, a, b) => `${a}***@${b}`);
    apply('ipv4', 'IPv4地址', /\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/g, (m, a, b) => `${a}.${b}.***.***`);
    return { output: out, stats };
  }

  const PIPELINE_OPS = [
    { id: 'url_dec', name: 'URL 解码', tag: 'URL', run: async (s) => decodeURIComponent(s) },
    { id: 'url_enc', name: 'URL 编码', tag: 'URL', run: async (s) => encodeURIComponent(s) },
    { id: 'b64_dec', name: 'Base64 解码 (UTF-8)', tag: 'B64', run: async (s) => base64ToUtf8(s) },
    { id: 'b64_enc', name: 'Base64 编码 (UTF-8)', tag: 'B64', run: async (s) => utf8ToBase64(s) },
    {
      id: 'uni_dec', name: 'Unicode \\u 解码', tag: 'UNI',
      run: async (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))),
    },
    {
      id: 'uni_enc', name: '中文转 Unicode \\u', tag: 'UNI',
      run: async (s) => [...s].map((c) => (c.charCodeAt(0) > 127 ? '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0') : c)).join(''),
    },
    {
      id: 'hex_enc', name: 'UTF-8 转 Hex 十六进制', tag: 'HEX',
      run: async (s) => bytesToHex(new TextEncoder().encode(s)),
    },
    {
      id: 'hex_dec', name: 'Hex 十六进制解码', tag: 'HEX',
      run: async (s) => {
        const clean = s.replace(/\s+/g, '');
        if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) throw new Error('无效的十六进制字符串');
        const arr = new Uint8Array(clean.length / 2);
        for (let i = 0; i < arr.length; i++) arr[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
        return new TextDecoder().decode(arr);
      },
    },
    { id: 'json_fmt', name: 'JSON 美化缩进', tag: 'JSON', run: async (s) => JSON.stringify(JSON.parse(s), null, 2) },
    { id: 'json_min', name: 'JSON 压缩单行', tag: 'JSON', run: async (s) => JSON.stringify(JSON.parse(s)) },
    {
      id: 'redact_all', name: '隐私敏感字段一键脱敏', tag: 'SEC',
      run: async (s) => redactTextByRules(s, { phone: true, idcard: true, email: true, ipv4: true, jwt: true, apikey: true, bankcard: true, dburl: true }).output,
    },
    { id: 'sha256', name: '计算 SHA-256 哈希', tag: 'HASH', run: async (s) => computeDigest('SHA-256', new TextEncoder().encode(s)) },
    { id: 'md5', name: '计算 MD5 哈希', tag: 'HASH', run: async (s) => md5Bytes(new TextEncoder().encode(s)) },
    { id: 'upper', name: '全部转为大写', tag: 'STR', run: async (s) => s.toUpperCase() },
    { id: 'lower', name: '全部转为小写', tag: 'STR', run: async (s) => s.toLowerCase() },
  ];

  let recipeSteps = [
    { uid: 1, opId: 'url_dec', enabled: true, preview: '' },
    { uid: 2, opId: 'b64_dec', enabled: true, preview: '' },
    { uid: 3, opId: 'json_fmt', enabled: true, preview: '' },
  ];
  let recipeUidSeed = 10;

  function renderOpCatalog() {
    $('#pipeline-op-catalog').innerHTML = PIPELINE_OPS.map(
      (op) => `<button type="button" class="op-btn" data-add-op="${op.id}">
        <span>+ ${escHtml(op.name)}</span><span class="op-tag">${op.tag}</span>
      </button>`
    ).join('');
  }

  async function runPipeline() {
    const input = $('#pipeline-input').value;
    $('#pipeline-in-meta').textContent = `${input.length} 字符`;
    let cur = input;
    let errMsg = '';
    for (const step of recipeSteps) {
      if (!step.enabled) {
        step.preview = '（已跳过）';
        continue;
      }
      const op = PIPELINE_OPS.find((o) => o.id === step.opId);
      if (!op) continue;
      try {
        cur = await op.run(cur);
        step.preview = cur.replace(/\s+/g, ' ').slice(0, 72);
      } catch (e) {
        errMsg = `步骤「${op.name}」执行失败：${e.message}`;
        step.preview = `错误：${e.message}`;
        break;
      }
    }
    const status = $('#pipeline-status');
    if (errMsg) {
      status.textContent = errMsg;
      status.className = 'status-pill pill-err';
      $('#pipeline-output').value = errMsg;
    } else {
      status.textContent = `已完成 ${recipeSteps.filter((s) => s.enabled).length} 步`;
      status.className = 'status-pill';
      $('#pipeline-output').value = cur;
    }
    $('#pipeline-out-meta').textContent = `${$('#pipeline-output').value.length} 字符`;
    renderRecipeSteps();
  }

  function renderRecipeSteps() {
    $('#recipe-step-count').textContent = String(recipeSteps.length);
    const box = $('#recipe-steps-list');
    if (!recipeSteps.length) {
      box.innerHTML = `<div style="padding:24px;text-align:center;color:var(--text-muted)">流水线为空，请点击左侧算子添加步骤。</div>`;
      return;
    }
    box.innerHTML = recipeSteps
      .map((st, idx) => {
        const op = PIPELINE_OPS.find((o) => o.id === st.opId);
        return `<div class="recipe-step-card ${st.enabled ? '' : 'disabled'}">
          <div class="recipe-step-head">
            <span>${idx + 1}. ${escHtml(op ? op.name : st.opId)}</span>
            <div class="card-head-actions">
              <button type="button" class="btn btn-xs btn-ghost" data-step-act="up" data-uid="${st.uid}" title="上移">↑</button>
              <button type="button" class="btn btn-xs btn-ghost" data-step-act="down" data-uid="${st.uid}" title="下移">↓</button>
              <button type="button" class="btn btn-xs btn-ghost" data-step-act="toggle" data-uid="${st.uid}">${st.enabled ? '禁用' : '启用'}</button>
              <button type="button" class="btn btn-xs btn-ghost" data-step-act="del" data-uid="${st.uid}">×</button>
            </div>
          </div>
          <div class="recipe-step-preview">${escHtml(st.preview || '等待运行')}</div>
        </div>`;
      })
      .join('');
  }

  function loadRecipePreset(preset) {
    if (preset === 'url-b64-json') {
      const sampleJson = '{"user":"陈明","dept":"安全合规部","role":"auditor","scope":"intranet"}';
      $('#pipeline-input').value = encodeURIComponent(utf8ToBase64(sampleJson));
      recipeSteps = [
        { uid: ++recipeUidSeed, opId: 'url_dec', enabled: true, preview: '' },
        { uid: ++recipeUidSeed, opId: 'b64_dec', enabled: true, preview: '' },
        { uid: ++recipeUidSeed, opId: 'json_fmt', enabled: true, preview: '' },
      ];
    } else if (preset === 'redact-b64') {
      $('#pipeline-input').value = '员工张明 手机13812345678 邮箱zhangming@corp.cn 密钥sk-proj-1234567890abcdef';
      recipeSteps = [
        { uid: ++recipeUidSeed, opId: 'redact_all', enabled: true, preview: '' },
        { uid: ++recipeUidSeed, opId: 'b64_enc', enabled: true, preview: '' },
      ];
    } else if (preset === 'unicode-decode') {
      $('#pipeline-input').value = '\\u5bc6\\u76d2\\u767e\\u5b9d\\u7bb1 \\u79bb\\u7ebf\\u9690\\u79c1\\u5de5\\u574a';
      recipeSteps = [{ uid: ++recipeUidSeed, opId: 'uni_dec', enabled: true, preview: '' }];
    } else if (preset === 'sha256-upper') {
      $('#pipeline-input').value = 'HT-2026-JSFW-0086|216000.00';
      recipeSteps = [
        { uid: ++recipeUidSeed, opId: 'sha256', enabled: true, preview: '' },
        { uid: ++recipeUidSeed, opId: 'upper', enabled: true, preview: '' },
      ];
    }
    runPipeline();
  }

  /* ---- 3B: JWT Decoder ---- */
  function makeSampleJwt() {
    const h = utf8ToBase64(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const now = Math.floor(Date.now() / 1000);
    const p = utf8ToBase64(JSON.stringify({
      sub: 'emp_2026088',
      name: '陈明',
      dept: '法务与信息安全部',
      roles: ['contract_reviewer', 'intranet_auditor'],
      iat: now - 3600,
      exp: now + 86400 * 7,
      iss: 'corp-sso-intranet',
    })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${h}.${p}.offline_demo_signature_segment_only`;
  }

  function decodeJwtLive() {
    const raw = $('#jwt-input').value.trim();
    const badge = $('#jwt-exp-badge');
    const foot = $('#jwt-status-foot');
    if (!raw) {
      $('#jwt-header-out').textContent = '';
      $('#jwt-payload-out').textContent = '';
      $('#jwt-claims-meta').innerHTML = '';
      badge.textContent = '未检测';
      badge.className = 'status-pill';
      return;
    }
    const parts = raw.split('.');
    if (parts.length < 2) {
      badge.textContent = '格式错误';
      badge.className = 'status-pill pill-err';
      foot.textContent = '标准 JWT 必须由点号分隔的 Header.Payload.Signature 三段组成';
      return;
    }
    try {
      const header = JSON.parse(base64ToUtf8(parts[0]));
      const payload = JSON.parse(base64ToUtf8(parts[1]));
      $('#jwt-header-out').textContent = JSON.stringify(header, null, 2);
      $('#jwt-payload-out').textContent = JSON.stringify(payload, null, 2);
      foot.textContent = `解析成功 · 签名段长度 ${parts[2] ? parts[2].length : 0} 字符（仅离线解码，不验证服务端私钥）`;

      const nowSec = Math.floor(Date.now() / 1000);
      if (typeof payload.exp === 'number') {
        if (payload.exp > nowSec) {
          badge.textContent = '令牌有效期内';
          badge.className = 'status-pill';
        } else {
          badge.textContent = '令牌已过期';
          badge.className = 'status-pill pill-err';
        }
      } else {
        badge.textContent = '无过期声明';
        badge.className = 'status-pill pill-warn';
      }

      const timeFields = [['iat', '签发时间'], ['nbf', '生效时间'], ['exp', '过期时间']];
      const rows = timeFields
        .filter(([k]) => typeof payload[k] === 'number')
        .map(([k, lbl]) => `<tr><td>${lbl} (${k})</td><td class="mono">${payload[k]}</td><td class="mono">${formatBJ(new Date(payload[k] * 1000))} (UTC+8)</td></tr>`)
        .join('');
      $('#jwt-claims-meta').innerHTML = rows
        ? `<table class="std-table"><thead><tr><th>时间声明</th><th>Unix 秒</th><th>北京时间</th></tr></thead><tbody>${rows}</tbody></table>`
        : '';
    } catch (err) {
      badge.textContent = '解码失败';
      badge.className = 'status-pill pill-err';
      foot.textContent = `解析异常：${err.message}`;
    }
  }

  /* ---- 3C: Hash & Checksum ---- */
  let activeHashBytes = null;

  async function computeAllHashes(bytesOverride, label) {
    const bytes = bytesOverride || new TextEncoder().encode($('#hash-input').value);
    activeHashBytes = bytes;
    const upper = $('#hash-upper-check').checked;
    const secret = $('#hmac-secret-input').value;
    const expected = $('#hash-compare-input').value.trim().toLowerCase();

    if (label) $('#hash-file-info').textContent = label;
    const fmt = (h) => (upper ? h.toUpperCase() : h);

    const results = [
      { name: 'MD5 (纯离线 RFC 1321)', val: md5Bytes(bytes) },
      { name: 'SHA-256', val: await computeDigest('SHA-256', bytes) },
      { name: 'SHA-384', val: await computeDigest('SHA-384', bytes) },
      { name: 'SHA-512', val: await computeDigest('SHA-512', bytes) },
      { name: 'HMAC-SHA256', val: await computeHmacSha256(secret, bytes) },
    ];

    let anyMatched = false;
    $('#hash-results-list').innerHTML = results
      .map((r) => {
        const display = fmt(r.val);
        const isMatch = expected && r.val.toLowerCase() === expected;
        if (isMatch) anyMatched = true;
        return `<div class="hash-item ${isMatch ? 'matched' : ''}">
          <div class="hash-item-head">
            <span>${escHtml(r.name)} ${isMatch ? '✓ 匹配成功' : ''}</span>
            <button type="button" class="btn btn-xs btn-ghost" data-copy-val="${escHtml(display)}">复制</button>
          </div>
          <div class="hash-val">${escHtml(display)}</div>
        </div>`;
      })
      .join('');

    const badge = $('#hash-match-badge');
    if (!expected) {
      badge.textContent = `${bytes.length} 字节已计算`;
      badge.className = 'status-pill';
    } else if (anyMatched) {
      badge.textContent = '哈希校验完全一致';
      badge.className = 'status-pill';
    } else {
      badge.textContent = '未匹配预期哈希';
      badge.className = 'status-pill pill-err';
    }
  }

  /* ---- 3D: Log Redactor ---- */
  function runLogRedactor() {
    const rules = {};
    $$('#redact-rules-bar input[data-redact]').forEach((cb) => { rules[cb.dataset.redact] = cb.checked; });
    const { output, stats } = redactTextByRules($('#redact-input').value, rules);
    $('#redact-output').value = output;
    const total = Object.values(stats).reduce((a, b) => a + b, 0);
    $('#redact-summary-pill').textContent = `命中 ${total} 处敏感项`;
    $('#redact-hit-detail').textContent = total
      ? Object.entries(stats).map(([k, v]) => `${k}×${v}`).join(' · ')
      : '未命中敏感信息';
  }

  /* ---- 3E: Timestamp Converter ---- */
  function updateLiveClock() {
    const now = new Date();
    $('#time-live-bj').textContent = formatBJ(now);
    $('#time-live-sec').textContent = String(Math.floor(now.getTime() / 1000));
    $('#time-live-ms').textContent = String(now.getTime());
  }

  function convertTimestampsBatch() {
    const lines = $('#ts-to-date-in').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const rows = lines.map((line) => {
      const n = Number(line);
      if (!Number.isFinite(n)) return `<tr><td class="mono">${escHtml(line)}</td><td colspan="2" style="color:var(--rose)">无效数字</td></tr>`;
      const ms = Math.abs(n) < 1e11 ? n * 1000 : n;
      const d = new Date(ms);
      return `<tr><td class="mono">${escHtml(line)}</td><td class="mono">${formatBJ(d)} (UTC+8)</td><td class="mono">${d.toISOString()}</td></tr>`;
    }).join('');
    $('#ts-to-date-out').innerHTML = `<table class="std-table"><thead><tr><th>原始时间戳</th><th>北京时间</th><th>ISO 8601 (UTC)</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function convertBeijingToTs() {
    const s = $('#date-to-ts-in').value.trim();
    const m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
    if (!m) {
      $('#date-to-ts-out').innerHTML = `<div class="kv-card"><div class="kv-k">错误</div><div class="kv-v">请输入 YYYY-MM-DD HH:mm:ss</div></div>`;
      return;
    }
    const utcMs = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0) - 8, +(m[5] || 0), +(m[6] || 0));
    const d = new Date(utcMs);
    $('#date-to-ts-out').innerHTML = `
      <div class="kv-card"><div class="kv-k">Unix 秒级时间戳 (10位)</div><div class="kv-v">${Math.floor(utcMs / 1000)}</div></div>
      <div class="kv-card"><div class="kv-k">Unix 毫秒时间戳 (13位)</div><div class="kv-v">${utcMs}</div></div>
      <div class="kv-card"><div class="kv-k">ISO 8601 (UTC)</div><div class="kv-v">${d.toISOString()}</div></div>
      <div class="kv-card"><div class="kv-k">北京时间校验</div><div class="kv-v">${formatBJ(d)}</div></div>`;
  }

  /* ---- 3F: Chinese RMB Uppercase ---- */
  function numberToRmbUppercase(raw) {
    const cleaned = String(raw).trim().replace(/[¥￥,\s]/g, '');
    if (!cleaned) return '';
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return '金额格式无效';
    const negative = cleaned.startsWith('-');
    const absStr = negative ? cleaned.slice(1) : cleaned;
    const num = Number(absStr);
    if (!Number.isFinite(num) || num >= 1e16) return '超出财务大写范围（最大支持千万亿级）';
    if (num === 0) return '零元整';

    const digits = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'];
    const radices = ['', '拾', '佰', '仟'];
    const bigRadices = ['', '万', '亿', '兆'];

    const [intPartRaw, decPartRaw = ''] = absStr.split('.');
    const intPart = intPartRaw.replace(/^0+/, '') || '0';
    const dec = (decPartRaw + '00').slice(0, 2);
    const jiao = Number(dec[0]);
    const fen = Number(dec[1]);

    let result = '';
    if (intPart !== '0') {
      const len = intPart.length;
      let zeroCount = 0;
      for (let i = 0; i < len; i++) {
        const d = Number(intPart[i]);
        const pos = len - 1 - i;
        const unit = pos % 4;
        const group = Math.floor(pos / 4);
        if (d === 0) {
          zeroCount++;
        } else {
          if (zeroCount > 0) result += '零';
          zeroCount = 0;
          result += digits[d] + radices[unit];
        }
        if (unit === 0 && zeroCount < 4) {
          result += bigRadices[group];
          zeroCount = 0;
        }
      }
      result += '元';
    }

    if (jiao === 0 && fen === 0) {
      result += '整';
    } else {
      if (intPart !== '0' && jiao === 0) result += '零';
      if (jiao > 0) result += digits[jiao] + '角';
      if (fen > 0) result += digits[fen] + '分';
    }
    return (negative ? '负' : '') + result;
  }

  function updateRmbTools() {
    $('#rmb-single-output').textContent = numberToRmbUppercase($('#rmb-single-input').value) || '请输入金额';
    const lines = $('#rmb-batch-in').value.split(/\r?\n/);
    $('#rmb-batch-out').value = lines
      .map((l) => (l.trim() ? `${l.trim()}  =>  ${numberToRmbUppercase(l)}` : ''))
      .join('\n');
  }

  /* ---- 3G: China 18-digit ID Card Validator (GB 11643-1999) ---- */
  const PROVINCE_MAP = {
    '11': '北京市', '12': '天津市', '13': '河北省', '14': '山西省', '15': '内蒙古自治区',
    '21': '辽宁省', '22': '吉林省', '23': '黑龙江省', '31': '上海市', '32': '江苏省',
    '33': '浙江省', '34': '安徽省', '35': '福建省', '36': '江西省', '37': '山东省',
    '41': '河南省', '42': '湖北省', '43': '湖南省', '44': '广东省', '45': '广西壮族自治区',
    '46': '海南省', '50': '重庆市', '51': '四川省', '52': '贵州省', '53': '云南省',
    '54': '西藏自治区', '61': '陕西省', '62': '甘肃省', '63': '青海省', '64': '宁夏回族自治区',
    '65': '新疆维吾尔自治区', '71': '台湾省', '81': '香港特别行政区', '82': '澳门特别行政区',
  };
  const ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
  const ID_CHECK = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];
  const ZODIAC = ['猴', '鸡', '狗', '猪', '鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊'];

  function computeIdCheckDigit(first17) {
    let sum = 0;
    for (let i = 0; i < 17; i++) sum += Number(first17[i]) * ID_WEIGHTS[i];
    return ID_CHECK[sum % 11];
  }

  function validateIdCard() {
    const raw = $('#idcard-input').value.trim().toUpperCase();
    const badge = $('#idcard-valid-badge');
    const grid = $('#idcard-result-grid');

    if (!/^\d{17}[\dX]$/.test(raw)) {
      badge.textContent = '长度或格式无效';
      badge.className = 'status-pill pill-err';
      grid.innerHTML = `<div class="kv-card"><div class="kv-k">诊断</div><div class="kv-v">需为 18 位（前 17 位数字 + 末位数字或 X）</div></div>`;
      return;
    }

    const provCode = raw.slice(0, 2);
    const provName = PROVINCE_MAP[provCode];
    const y = Number(raw.slice(6, 10));
    const m = Number(raw.slice(10, 12));
    const d = Number(raw.slice(12, 14));
    const birthDate = new Date(Date.UTC(y, m - 1, d));
    const dateOk = birthDate.getUTCFullYear() === y && birthDate.getUTCMonth() === m - 1 && birthDate.getUTCDate() === d && y >= 1900 && y <= 2099;
    const expectedCheck = computeIdCheckDigit(raw.slice(0, 17));
    const checkOk = expectedCheck === raw[17];
    const valid = Boolean(provName) && dateOk && checkOk;

    badge.textContent = valid ? '校验通过（合法格式）' : '校验未通过';
    badge.className = valid ? 'status-pill' : 'status-pill pill-err';

    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
    const gender = Number(raw[16]) % 2 === 1 ? '男（奇）' : '女（偶）';

    grid.innerHTML = `
      <div class="kv-card"><div class="kv-k">行政区划（前6位）</div><div class="kv-v">${provName || '未知区划代码'} (${raw.slice(0, 6)})</div></div>
      <div class="kv-card"><div class="kv-k">出生日期</div><div class="kv-v">${dateOk ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '非法日期'}</div></div>
      <div class="kv-card"><div class="kv-k">周岁 / 生肖</div><div class="kv-v">${dateOk ? `${age} 岁 · 属${ZODIAC[y % 12]}` : '--'}</div></div>
      <div class="kv-card"><div class="kv-k">性别标识（第17位）</div><div class="kv-v">${gender}</div></div>
      <div class="kv-card"><div class="kv-k">MOD 11-2 校验码（第18位）</div><div class="kv-v">${checkOk ? `一致 (${raw[17]})` : `错误（当前 ${raw[17]}，应为 ${expectedCheck}）`}</div></div>
      <div class="kv-card"><div class="kv-k">标准依据</div><div class="kv-v">GB 11643-1999</div></div>`;
  }

  /* ---- 3H: Regex Tester ---- */
  const REGEX_PRESETS = [
    { name: '合同号与金额', pat: '(HT-\\d{4}-[A-Z]+-\\d{4})|([¥￥]\\s*[\\d,]+\\.\\d{2})', flags: 'g' },
    { name: '中国手机号', pat: '1[3-9]\\d{9}', flags: 'g' },
    { name: '电子邮箱', pat: '[\\w.-]+@[\\w.-]+\\.[a-zA-Z]{2,}', flags: 'g' },
    { name: 'IPv4 地址', pat: '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', flags: 'g' },
    { name: '中文汉字', pat: '[\\u4e00-\\u9fa5]+', flags: 'g' },
    { name: '日期 YYYY-MM-DD', pat: '\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])', flags: 'g' },
    { name: '统一社会信用代码', pat: '[0-9A-HJ-NPQRTUWXY]{2}\\d{6}[0-9A-HJ-NPQRTUWXY]{10}', flags: 'g' },
  ];

  function runRegexTester() {
    const pat = $('#regex-pattern').value;
    const flags = $('#regex-flags').value.replace(/[^gimsuy]/g, '');
    const text = $('#regex-test-text').value;
    const rep = $('#regex-replace-input').value;
    const badge = $('#regex-match-count');

    try {
      const rx = new RegExp(pat, flags);
      const matches = [];
      let html = '';
      if (!pat) {
        html = escHtml(text);
      } else if (flags.includes('g')) {
        let lastIdx = 0;
        let m;
        let guard = 0;
        while ((m = rx.exec(text)) !== null && guard++ < 500) {
          html += escHtml(text.slice(lastIdx, m.index));
          html += `<span class="rx-hit">${escHtml(m[0])}</span>`;
          lastIdx = m.index + m[0].length;
          matches.push({ idx: m.index, full: m[0], groups: m.slice(1) });
          if (m[0].length === 0) rx.lastIndex++;
        }
        html += escHtml(text.slice(lastIdx));
      } else {
        const m = rx.exec(text);
        if (m) {
          html = escHtml(text.slice(0, m.index)) + `<span class="rx-hit">${escHtml(m[0])}</span>` + escHtml(text.slice(m.index + m[0].length));
          matches.push({ idx: m.index, full: m[0], groups: m.slice(1) });
        } else {
          html = escHtml(text);
        }
      }
      badge.textContent = `${matches.length} 处匹配`;
      badge.className = 'status-pill';
      $('#regex-highlight-box').innerHTML = html;
      $('#regex-replace-preview').textContent = pat ? text.replace(new RegExp(pat, flags), rep) : text;
      $('#regex-groups-table').innerHTML = matches.length
        ? `<table class="std-table"><thead><tr><th>#</th><th>位置</th><th>完整匹配</th><th>捕获分组 ($1, $2...)</th></tr></thead><tbody>${matches
            .slice(0, 60)
            .map((m, i) => `<tr><td>${i + 1}</td><td class="mono">${m.idx}</td><td class="mono">${escHtml(m.full)}</td><td class="mono">${escHtml(JSON.stringify(m.groups))}</td></tr>`)
            .join('')}</tbody></table>`
        : `<div style="padding:14px;color:var(--text-muted)">暂无匹配项</div>`;
    } catch (e) {
      badge.textContent = '正则语法错误';
      badge.className = 'status-pill pill-err';
      $('#regex-highlight-box').textContent = e.message;
    }
  }

  function switchCipherSubtab(tab) {
    $$('#cipher-subtabs .subtab').forEach((b) => b.classList.toggle('active', b.dataset.ciphertab === tab));
    $$('.cipher-pane').forEach((p) => p.classList.toggle('active', p.dataset.cipherpane === tab));
  }

  /* ==================== SUITE 4: BATCH QR FACTORY & OFFLINE IMAGE DECODER ==================== */
  let batchQrItems = [];
  let singleLogoImg = null;

  async function renderLabeledQrCanvas({ text, caption, header, size, ecl, fg, bg, badge, logoImg }) {
    const pad = Math.round(size * 0.06);
    const headerH = header ? Math.round(size * 0.11) : 0;
    const captionH = caption ? Math.round(size * 0.14) : 0;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size + headerH + captionH;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bg || '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (header) {
      ctx.fillStyle = '#475569';
      ctx.font = `600 ${Math.round(size * 0.042)}px 'PingFang SC','Microsoft YaHei',sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(header, size / 2, headerH * 0.56, size - pad * 2);
    }

    const qrCanvas = document.createElement('canvas');
    const qrSide = size - pad * 2;
    await QRCode.toCanvas(qrCanvas, text, {
      width: qrSide,
      margin: 1,
      errorCorrectionLevel: ecl || 'M',
      color: { dark: fg || '#0f172a', light: bg || '#ffffff' },
    });
    ctx.drawImage(qrCanvas, pad, headerH + pad * 0.5, qrSide, qrSide);

    // Optional center Logo or text badge
    const cx = size / 2;
    const cy = headerH + pad * 0.5 + qrSide / 2;
    if (logoImg) {
      const box = Math.round(qrSide * 0.22);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - box / 2 - 4, cy - box / 2 - 4, box + 8, box + 8);
      ctx.drawImage(logoImg, cx - box / 2, cy - box / 2, box, box);
    } else if (badge && badge.trim()) {
      const box = Math.round(qrSide * 0.2);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(cx - box / 2 - 4, cy - box / 2 - 4, box + 8, box + 8, 8);
      ctx.fill();
      ctx.fillStyle = fg || '#0f172a';
      ctx.beginPath();
      ctx.roundRect(cx - box / 2, cy - box / 2, box, box, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(box * 0.36)}px 'PingFang SC','Microsoft YaHei',sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge.trim().slice(0, 4), cx, cy + 1, box - 6);
    }

    if (caption) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 ${Math.round(size * 0.048)}px 'PingFang SC','Microsoft YaHei',sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(caption, size / 2, headerH + size + captionH * 0.42, size - pad * 1.4);
    }
    return canvas;
  }

  function dataUrlToUint8(dataUrl) {
    const b64 = dataUrl.split(',')[1];
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function generateBatchQrs() {
    const lines = $('#qr-batch-input').value.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    // Skip CSV header row if present
    const startIdx = lines.length && /^(标签|名称|label|name)[,，\t]/i.test(lines[0]) ? 1 : 0;
    const records = lines.slice(startIdx).map((line, i) => {
      const sepIdx = line.indexOf(',') !== -1 ? line.indexOf(',') : line.indexOf('\t');
      if (sepIdx !== -1) {
        return {
          label: line.slice(0, sepIdx).trim().replace(/^"|"$/g, '') || `QR_${i + 1}`,
          content: line.slice(sepIdx + 1).trim().replace(/^"|"$/g, ''),
        };
      }
      return { label: `码_${String(i + 1).padStart(3, '0')}`, content: line };
    }).filter((r) => r.content);

    const size = Number($('#qr-batch-size').value) || 440;
    const ecl = $('#qr-batch-ecl').value || 'M';
    const header = $('#qr-batch-header').value.trim();
    const fg = $('#qr-batch-fg').value || '#0f172a';

    $('#qr-batch-status').textContent = `正在离线生成 ${records.length} 张二维码...`;
    batchQrItems = [];
    const grid = $('#qr-batch-grid');
    grid.innerHTML = '';

    for (let i = 0; i < records.length; i++) {
      const rec = records[i];
      const canvas = await renderLabeledQrCanvas({
        text: rec.content, caption: rec.label, header, size, ecl, fg, bg: '#ffffff',
      });
      const dataUrl = canvas.toDataURL('image/png');
      const safeName = `${String(i + 1).padStart(3, '0')}_${rec.label.replace(/[\\/:*?"<>|]/g, '_')}.png`;
      batchQrItems.push({ filename: safeName, label: rec.label, content: rec.content, dataUrl });

      const card = document.createElement('div');
      card.className = 'qr-item-card';
      card.title = `${rec.label}\n${rec.content}\n点击单独下载 PNG`;
      card.innerHTML = `<img src="${dataUrl}" alt="${escHtml(rec.label)}" /><div class="qr-item-label">${escHtml(rec.label)}</div>`;
      card.addEventListener('click', () => {
        downloadBlob(new Blob([dataUrlToUint8(dataUrl)], { type: 'image/png' }), safeName);
        showToast(`已下载：${safeName}`);
      });
      grid.appendChild(card);
    }

    $('#qr-batch-count').textContent = String(batchQrItems.length);
    $('#qr-batch-status').textContent = `已生成 ${batchQrItems.length} 张高清 PNG，可一键打包 ZIP`;
  }

  async function downloadBatchQrZip() {
    if (!batchQrItems.length) await generateBatchQrs();
    if (!batchQrItems.length) return showToast('请先输入至少一条二维码内容', true);
    const filesMap = {};
    const manifestLines = ['文件名,标签名称,二维码内容'];
    for (const item of batchQrItems) {
      filesMap[item.filename] = dataUrlToUint8(item.dataUrl);
      manifestLines.push(`"${item.filename}","${item.label.replace(/"/g, '""')}","${item.content.replace(/"/g, '""')}"`);
    }
    filesMap['二维码清单索引.csv'] = fflate.strToU8('\uFEFF' + manifestLines.join('\n'));
    const zipped = fflate.zipSync(filesMap, { level: 6 });
    window.__lastBatchQrZipBytes = zipped.length;
    downloadBlob(new Blob([zipped], { type: 'application/zip' }), `密盒批量二维码_${batchQrItems.length}张.zip`);
    showToast(`已离线打包 ${batchQrItems.length} 张二维码为 ZIP（${(zipped.length / 1024).toFixed(1)} KB）`);
  }

  async function renderSingleQr() {
    const text = $('#qr-single-text').value.trim() || '密盒百宝箱';
    const canvas = await renderLabeledQrCanvas({
      text,
      caption: $('#qr-single-caption').value.trim(),
      header: '',
      size: 440,
      ecl: $('#qr-single-ecl').value,
      fg: $('#qr-single-fg').value,
      bg: $('#qr-single-bg').value,
      badge: $('#qr-single-badge').value,
      logoImg: singleLogoImg,
    });
    const dst = $('#qr-single-canvas');
    dst.width = canvas.width;
    dst.height = canvas.height;
    dst.getContext('2d').drawImage(canvas, 0, 0);
  }

  async function decodeQrImageFile(file) {
    const badge = $('#qr-decode-badge');
    const out = $('#qr-decode-output');
    const preview = $('#qr-decode-preview-img');
    badge.textContent = '离线识别中...';
    badge.className = 'status-pill pill-warn';

    const previewUrl = URL.createObjectURL(file);
    preview.src = previewUrl;
    preview.hidden = false;

    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = () => reject(new Error('图片文件无法读取'));
        i.src = previewUrl;
      });

      // Normalize scale (up to 1400px max side) with clean white quiet zone
      const maxSide = 1400;
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const pad = 24;
      const canvas = document.createElement('canvas');
      canvas.width = w + pad * 2;
      canvas.height = h + pad * 2;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, pad, pad, w, h);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' });
      if (!code) throw new Error('未在图片中检测到有效二维码，请确认码图清晰完整');

      let decodedText = code.data;
      if (code.binaryData && code.binaryData.length) {
        try {
          const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(code.binaryData));
          if (utf8) decodedText = utf8;
        } catch { /* fallback to code.data */ }
      }

      out.value = decodedText;
      badge.textContent = `离线解码成功 (V${code.version || '?'})`;
      badge.className = 'status-pill';
      showToast('离线二维码解码成功');
      return decodedText;
    } catch (err) {
      window.__lastQrDecodeError = String(err && err.stack ? err.stack : err);
      out.value = '';
      badge.textContent = '未识别到二维码';
      badge.className = 'status-pill pill-err';
      showToast(`识别失败：${err && err.message ? err.message : '请确认图片清晰包含完整码图'}`, true);
      return null;
    } finally {
      setTimeout(() => URL.revokeObjectURL(previewUrl), 3000);
    }
  }

  function switchQrSubtab(tab) {
    $$('#qr-subtabs .subtab').forEach((b) => b.classList.toggle('active', b.dataset.qrtab === tab));
    $$('.qr-pane').forEach((p) => p.classList.toggle('active', p.dataset.qrpane === tab));
    if (tab === 'single') renderSingleQr();
  }

  /* ==================== SUITE 5: CRON PARSER, UUID, PASSWORD & XSS ==================== */
  const CRON_PRESETS = [
    { name: '工作日早 9:30', expr: '30 9 * * 1-5' },
    { name: '每 15 分钟', expr: '*/15 * * * *' },
    { name: '每天凌晨 2:00 备份', expr: '0 2 * * *' },
    { name: '工作日 8-20 点每半小时', expr: '*/30 8-20 * * 1-5' },
    { name: '每月 1 号零点结算', expr: '0 0 1 * *' },
    { name: '每周日晚 23:00 巡检', expr: '0 23 * * 0' },
    { name: '6位: 每 30 秒执行', expr: '*/30 * * * * *' },
    { name: '6位: 每天 18:00:00', expr: '0 0 18 * * *' },
  ];

  const DOW_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const DOW_ALIAS = { SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6 };
  const MON_ALIAS = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };

  function parseCronField(raw, min, max, aliases, isDow) {
    const str = raw.trim().toUpperCase().replace(/\?/g, '*');
    if (str === '*') {
      const s = new Set();
      for (let i = min; i <= max; i++) s.add(i);
      return { set: s, any: true, raw };
    }
    const mapVal = (tok) => {
      if (aliases && aliases[tok] !== undefined) return aliases[tok];
      const n = Number(tok);
      if (!Number.isInteger(n)) throw new Error(`非法数值 "${tok}"`);
      if (isDow && n === 7) return 0;
      if (n < min || n > max) throw new Error(`数值 ${n} 超出范围 [${min}-${max}]`);
      return n;
    };
    const set = new Set();
    for (const part of str.split(',')) {
      const [rangePart, stepPart] = part.split('/');
      const step = stepPart !== undefined ? Number(stepPart) : 1;
      if (!Number.isInteger(step) || step <= 0) throw new Error(`非法步长 "${part}"`);
      if (rangePart === '*') {
        for (let v = min; v <= max; v += step) set.add(v);
      } else if (rangePart.includes('-')) {
        const [a, b] = rangePart.split('-').map(mapVal);
        if (a <= b) {
          for (let v = a; v <= b; v += step) set.add(v);
        } else {
          for (let v = a; v <= max; v += step) set.add(v);
          for (let v = min; v <= b; v += step) set.add(v);
        }
      } else {
        const v = mapVal(rangePart);
        if (stepPart !== undefined) {
          for (let x = v; x <= max; x += step) set.add(x);
        } else {
          set.add(v);
        }
      }
    }
    if (!set.size) throw new Error(`字段 "${raw}" 未匹配任何值`);
    return { set, any: false, raw };
  }

  function describeCronFieldCN(raw, unit, isDow) {
    const s = raw.trim().toUpperCase();
    if (s === '*' || s === '?') return `每${unit}`;
    if (s.startsWith('*/')) return `每隔 ${s.slice(2)} ${unit}`;
    if (isDow) {
      const norm = s.replace(/7/g, '0');
      if (norm === '1-5') return '周一至周五（工作日）';
      if (norm === '0,6' || norm === '6,0') return '周六和周日（周末）';
      return norm.replace(/\b([0-6])\b/g, (_, d) => DOW_NAMES[Number(d)]).replace(/-/g, '至').replace(/,/g, '、');
    }
    return s.replace(/-/g, ' 至 ').replace(/,/g, '、') + ` ${unit}`;
  }

  function parseAndSimulateCron(exprStr) {
    const parts = exprStr.trim().split(/\s+/).filter(Boolean);
    if (parts.length !== 5 && parts.length !== 6) {
      throw new Error('Cron 必须包含 5 位（分 时 日 月 周）或 6 位（秒 分 时 日 月 周）');
    }
    const hasSec = parts.length === 6;
    const [secRaw, minRaw, hourRaw, domRaw, monRaw, dowRaw] = hasSec ? parts : ['0', ...parts];
    const sec = parseCronField(secRaw, 0, 59);
    const min = parseCronField(minRaw, 0, 59);
    const hour = parseCronField(hourRaw, 0, 23);
    const dom = parseCronField(domRaw, 1, 31);
    const mon = parseCronField(monRaw, 1, 12, MON_ALIAS);
    const dow = parseCronField(dowRaw, 0, 6, DOW_ALIAS, true);

    // Build fluent Chinese summary
    const monDesc = mon.any ? '' : `${describeCronFieldCN(monRaw, '月')} `;
    let dayDesc = '每天 ';
    if (!dom.any && !dow.any) dayDesc = `每月 ${describeCronFieldCN(domRaw, '日')} 且逢 ${describeCronFieldCN(dowRaw, '周', true)} `;
    else if (!dom.any) dayDesc = `每月 ${describeCronFieldCN(domRaw, '日')} `;
    else if (!dow.any) dayDesc = `每${describeCronFieldCN(dowRaw, '周', true)} `;

    let timeDesc = '';
    if (!hour.any && !min.any && /^\d+$/.test(hourRaw) && /^\d+$/.test(minRaw)) {
      const hh = hourRaw.padStart(2, '0');
      const mm = minRaw.padStart(2, '0');
      timeDesc = hasSec ? `${hh}:${mm}:${secRaw.padStart(2, '0')}` : `${hh}:${mm}`;
    } else {
      const hPart = hour.any ? '每小时' : `${describeCronFieldCN(hourRaw, '点')}期间`;
      const mPart = min.any ? '每分钟' : describeCronFieldCN(minRaw, '分钟');
      const sPart = hasSec && !sec.any ? ` 第 ${describeCronFieldCN(secRaw, '秒')}` : '';
      timeDesc = `${hPart} ${mPart}${sPart}`;
    }
    const human = `${monDesc}${dayDesc}${timeDesc} 执行`.replace(/\s+/g, ' ').trim();

    // Compute next 10 runs in Beijing Time (UTC+8)
    const runs = [];
    const nowBjMs = Date.now() + 8 * 3600 * 1000;
    const cursor = new Date(Math.floor(nowBjMs / 1000) * 1000 + 1000);
    if (!hasSec) cursor.setUTCSeconds(0, 0);

    const maxSteps = 400000;
    let steps = 0;
    while (runs.length < 10 && steps++ < maxSteps) {
      const m = cursor.getUTCMonth() + 1;
      if (!mon.set.has(m)) {
        cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
        cursor.setUTCHours(0, 0, 0, 0);
        continue;
      }
      const d = cursor.getUTCDate();
      const w = cursor.getUTCDay();
      const dayMatch = (dom.any && dow.any)
        ? true
        : (!dom.any && !dow.any)
          ? (dom.set.has(d) || dow.set.has(w))
          : (dom.any ? dow.set.has(w) : dom.set.has(d));
      if (!dayMatch) {
        cursor.setUTCDate(d + 1);
        cursor.setUTCHours(0, 0, 0, 0);
        continue;
      }
      const hr = cursor.getUTCHours();
      if (!hour.set.has(hr)) {
        cursor.setUTCHours(hr + 1, 0, 0, 0);
        continue;
      }
      const mn = cursor.getUTCMinutes();
      if (!min.set.has(mn)) {
        cursor.setUTCMinutes(mn + 1, 0, 0);
        continue;
      }
      const sc = cursor.getUTCSeconds();
      if (!sec.set.has(sc)) {
        cursor.setUTCSeconds(sc + 1, 0);
        continue;
      }
      runs.push(new Date(cursor.getTime() - 8 * 3600 * 1000));
      if (hasSec) cursor.setUTCSeconds(sc + 1, 0);
      else cursor.setUTCMinutes(mn + 1, 0, 0);
    }

    const fields = hasSec
      ? [['秒 (0-59)', secRaw, describeCronFieldCN(secRaw, '秒')], ['分 (0-59)', minRaw, describeCronFieldCN(minRaw, '分钟')], ['时 (0-23)', hourRaw, describeCronFieldCN(hourRaw, '点')], ['日 (1-31)', domRaw, describeCronFieldCN(domRaw, '日')], ['月 (1-12)', monRaw, describeCronFieldCN(monRaw, '月')], ['周 (0-6)', dowRaw, describeCronFieldCN(dowRaw, '周', true)]]
      : [['分 (0-59)', minRaw, describeCronFieldCN(minRaw, '分钟')], ['时 (0-23)', hourRaw, describeCronFieldCN(hourRaw, '点')], ['日 (1-31)', domRaw, describeCronFieldCN(domRaw, '日')], ['月 (1-12)', monRaw, describeCronFieldCN(monRaw, '月')], ['周 (0-6)', dowRaw, describeCronFieldCN(dowRaw, '周', true)]];

    return { hasSec, human, runs, fields };
  }

  function updateCronView() {
    const expr = $('#cron-input').value;
    const badge = $('#cron-mode-badge');
    try {
      const res = parseAndSimulateCron(expr);
      badge.textContent = res.hasSec ? '6 位 Spring/Quartz Cron' : '5 位标准 Linux Cron';
      badge.className = 'status-pill';
      $('#cron-human-desc').textContent = res.human;
      $('#cron-fields-table').innerHTML = `<table class="std-table"><thead><tr><th>字段</th><th>表达式</th><th>中文含义</th></tr></thead><tbody>${res.fields
        .map(([k, v, d]) => `<tr><td>${k}</td><td class="mono">${escHtml(v)}</td><td>${escHtml(d)}</td></tr>`)
        .join('')}</tbody></table>`;

      const now = Date.now();
      $('#cron-next-runs').innerHTML = `<table class="std-table"><thead><tr><th>次序</th><th>预计执行时间（北京时间）</th><th>星期</th><th>距今</th></tr></thead><tbody>${res.runs
        .map((d, i) => {
          const bj = new Date(d.getTime() + 8 * 3600 * 1000);
          const diffMin = Math.max(1, Math.round((d.getTime() - now) / 60000));
          const delta = diffMin < 60 ? `${diffMin} 分钟后` : diffMin < 1440 ? `${(diffMin / 60).toFixed(1)} 小时后` : `${(diffMin / 1440).toFixed(1)} 天后`;
          return `<tr><td>第 ${i + 1} 次</td><td class="mono">${formatBJ(d)}</td><td>${DOW_NAMES[bj.getUTCDay()]}</td><td>${delta}</td></tr>`;
        })
        .join('')}</tbody></table>`;
    } catch (err) {
      badge.textContent = '表达式有误';
      badge.className = 'status-pill pill-err';
      $('#cron-human-desc').textContent = `解析错误：${err.message}`;
      $('#cron-next-runs').innerHTML = '';
    }
  }

  /* ---- 5B: UUID / ULID / NanoID ---- */
  function randBytes(n) {
    const b = new Uint8Array(n);
    window.crypto.getRandomValues(b);
    return b;
  }

  function genUuidV4() {
    const b = randBytes(16);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = bytesToHex(b);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  function genUuidV7() {
    const b = randBytes(16);
    const ts = BigInt(Date.now());
    b[0] = Number((ts >> 40n) & 0xffn);
    b[1] = Number((ts >> 32n) & 0xffn);
    b[2] = Number((ts >> 24n) & 0xffn);
    b[3] = Number((ts >> 16n) & 0xffn);
    b[4] = Number((ts >> 8n) & 0xffn);
    b[5] = Number(ts & 0xffn);
    b[6] = (b[6] & 0x0f) | 0x70;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = bytesToHex(b);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }

  function genUlid() {
    const C = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    let t = Date.now();
    let timeStr = '';
    for (let i = 0; i < 10; i++) { timeStr = C[t % 32] + timeStr; t = Math.floor(t / 32); }
    const b = randBytes(16);
    let randStr = '';
    for (let i = 0; i < 16; i++) randStr += C[b[i] & 31];
    return timeStr + randStr;
  }

  function genNanoId(len) {
    const A = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz-';
    const b = randBytes(len || 21);
    let out = '';
    for (let i = 0; i < b.length; i++) out += A[b[i] & 63];
    return out;
  }

  function generateUuidBatch() {
    const type = $('#uuid-type-select').value;
    const count = Math.min(500, Math.max(1, Number($('#uuid-count-input').value) || 20));
    const upper = $('#uuid-upper-check').checked;
    const noHyphen = $('#uuid-nohyphen-check').checked;
    const list = [];
    for (let i = 0; i < count; i++) {
      let id = type === 'v7' ? genUuidV7() : type === 'ulid' ? genUlid() : type === 'nanoid' ? genNanoId(21) : genUuidV4();
      if (noHyphen) id = id.replace(/-/g, '');
      if (upper) id = id.toUpperCase();
      list.push(id);
    }
    $('#uuid-output').value = list.join('\n');
  }

  /* ---- 5C: Strong Password Generator ---- */
  function generatePasswords() {
    const len = Number($('#pw-len-range').value) || 20;
    const count = Math.min(50, Math.max(1, Number($('#pw-count-input').value) || 12));
    const noAmbig = $('#pw-noambig').checked;
    const clean = (s) => (noAmbig ? s.replace(/[0O1lI]/g, '') : s);

    const sets = [];
    if ($('#pw-upper').checked) sets.push(clean('ABCDEFGHIJKLMNOPQRSTUVWXYZ'));
    if ($('#pw-lower').checked) sets.push(clean('abcdefghijklmnopqrstuvwxyz'));
    if ($('#pw-digits').checked) sets.push(clean('0123456789'));
    if ($('#pw-symbols').checked) sets.push('!@#$%^&*()-_=+[]{}?');
    if (!sets.length) sets.push('abcdefghijklmnopqrstuvwxyz0123456789');

    const pool = sets.join('');
    const entropy = Math.round(len * Math.log2(pool.length));
    const strength = entropy >= 100 ? '军工极强' : entropy >= 75 ? '极强' : entropy >= 55 ? '强' : '中等';
    $('#pw-entropy-badge').textContent = `熵值 ${entropy} bits · ${strength}`;

    const randInt = (max) => {
      const arr = new Uint32Array(1);
      const limit = Math.floor(0x100000000 / max) * max;
      let v;
      do { window.crypto.getRandomValues(arr); v = arr[0]; } while (v >= limit);
      return v % max;
    };

    const passwords = [];
    for (let i = 0; i < count; i++) {
      const chars = sets.map((s) => s[randInt(s.length)]);
      while (chars.length < len) chars.push(pool[randInt(pool.length)]);
      for (let j = chars.length - 1; j > 0; j--) {
        const k = randInt(j + 1);
        [chars[j], chars[k]] = [chars[k], chars[j]];
      }
      passwords.push(chars.join(''));
    }

    $('#pw-list').innerHTML = passwords
      .map((pw) => `<div class="pw-row"><code>${escHtml(pw)}</code><button type="button" class="btn btn-xs btn-ghost" data-copy-val="${escHtml(pw)}">复制</button></div>`)
      .join('');
  }

  /* ---- 5D: DOMPurify HTML Sanitizer ---- */
  function runXssSanitizer() {
    const raw = $('#xss-input').value;
    const clean = DOMPurify.sanitize(raw, { USE_PROFILES: { html: true } });
    $('#xss-clean-code').value = clean;
    $('#xss-preview-box').innerHTML = clean;
  }

  function switchOpsSubtab(tab) {
    $$('#ops-subtabs .subtab').forEach((b) => b.classList.toggle('active', b.dataset.opstab === tab));
    $$('.ops-pane').forEach((p) => p.classList.toggle('active', p.dataset.opspane === tab));
  }

  /* ==================== BOOTSTRAP & EVENT WIRING ==================== */
  function init() {
    renderSidebar();
    renderOpCatalog();

    // Init ECharts instances
    ovTreeChart = echarts.init($('#ov-echarts-tree'));
    mainTreeChart = echarts.init($('#main-echarts-tree'));

    // Preload high-value realistic Chinese defaults
    $('#json-input').value = SAMPLE_JSON;
    $('#diff-left-input').value = SAMPLE_CONTRACT_V1;
    $('#diff-right-input').value = SAMPLE_CONTRACT_V2;
    $('#jwt-input').value = makeSampleJwt();
    $('#hash-input').value = 'HT-2026-JSFW-0086|华东智造科技有限公司|216000.00';
    $('#redact-input').value = SAMPLE_LOG_SENSITIVE;
    $('#ts-to-date-in').value = `${Math.floor(Date.now() / 1000)}\n1766716800\n1766716800000`;
    $('#qr-batch-input').value = SAMPLE_QR_BATCH;
    $('#xss-input').value = SAMPLE_XSS;

    // Regex & Cron preset chips
    $('#regex-presets-bar').innerHTML = REGEX_PRESETS.map(
      (p, i) => `<button type="button" class="btn btn-xs btn-secondary" data-rx-preset="${i}">${escHtml(p.name)}</button>`
    ).join('');
    $('#cron-presets-bar').innerHTML = CRON_PRESETS.map(
      (p) => `<button type="button" class="btn btn-xs btn-secondary" data-cron-preset="${escHtml(p.expr)}">${escHtml(p.name)}</button>`
    ).join('');

    // Run initial computations
    syncJsonOutputs();
    renderDiffSuite();
    loadRecipePreset('url-b64-json');
    decodeJwtLive();
    computeAllHashes();
    runLogRedactor();
    updateLiveClock();
    setInterval(updateLiveClock, 1000);
    convertTimestampsBatch();
    convertBeijingToTs();
    updateRmbTools();
    validateIdCard();
    runRegexTester();
    generateBatchQrs();
    renderSingleQr();
    updateCronView();
    generateUuidBatch();
    generatePasswords();
    runXssSanitizer();

    // Sidebar navigation & jump links
    $('#sidebar-nav').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tool]');
      if (btn) navigateTo(btn.dataset.tool);
    });
    document.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump]');
      if (jump) navigateTo(jump.dataset.jump);
      const copyBtn = e.target.closest('[data-copy-val]');
      if (copyBtn) copyText(copyBtn.dataset.copyVal);
    });

    // Sidebar toggle & Theme toggle
    $('#toggle-sidebar-btn').addEventListener('click', () => {
      $('#sidebar').classList.toggle('collapsed');
      setTimeout(() => { ovTreeChart?.resize(); mainTreeChart?.resize(); }, 80);
    });
    $('#theme-toggle-btn').addEventListener('click', () => {
      const isDark = document.body.classList.toggle('dark');
      $('#theme-toggle-btn').textContent = isDark ? '浅色模式' : '暗黑模式';
      syncJsonOutputs();
    });

    // Command Palette events
    $('#open-palette-btn').addEventListener('click', openPalette);
    $('#topbar-palette-btn').addEventListener('click', openPalette);
    $('#palette-backdrop').addEventListener('click', (e) => {
      if (e.target === $('#palette-backdrop')) closePalette();
    });
    $('#palette-input').addEventListener('input', (e) => {
      paletteIndex = 0;
      renderPaletteList(e.target.value);
    });
    $('#palette-list').addEventListener('click', (e) => {
      const item = e.target.closest('[data-pal-id]');
      if (item) { navigateTo(item.dataset.palId); closePalette(); }
    });
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if ($('#palette-backdrop').hidden) openPalette();
        else closePalette();
        return;
      }
      if (!$('#palette-backdrop').hidden) {
        if (e.key === 'Escape') closePalette();
        else if (e.key === 'ArrowDown') {
          e.preventDefault();
          paletteIndex = (paletteIndex + 1) % Math.max(1, paletteMatches.length);
          renderPaletteList($('#palette-input').value);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          paletteIndex = (paletteIndex - 1 + Math.max(1, paletteMatches.length)) % Math.max(1, paletteMatches.length);
          renderPaletteList($('#palette-input').value);
        } else if (e.key === 'Enter' && paletteMatches[paletteIndex]) {
          e.preventDefault();
          navigateTo(paletteMatches[paletteIndex].id);
          closePalette();
        }
      }
    });

    // Overview controls
    $('#ov-diff-only-changed').addEventListener('click', () => {
      ovDiffOnlyChanged = !ovDiffOnlyChanged;
      $('#ov-diff-only-changed').textContent = ovDiffOnlyChanged ? '显示全文' : '仅看变更行';
      renderDiffSuite();
    });
    $('#ov-export-report-btn').addEventListener('click', exportDiffHtmlReport);
    $('#ov-tree-layout-btn').addEventListener('click', () => {
      ovTreeLayout = ovTreeLayout === 'orthogonal' ? 'radial' : 'orthogonal';
      $('#ov-tree-layout-btn').textContent = ovTreeLayout === 'radial' ? '切换横向树图' : '切换径向星图';
      if (parsedJsonCache) ovTreeChart.setOption(buildTreeOption(parsedJsonCache, ovTreeLayout, '', true), true);
    });
    $('#ov-tree-png-btn').addEventListener('click', () => {
      const url = ovTreeChart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' });
      downloadBlob(new Blob([dataUrlToUint8(url)], { type: 'image/png' }), 'JSON树状图谱.png');
      showToast('已导出高清树状图谱 PNG');
    });
    $$('.mini-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        $$('.mini-tab').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        updateOverviewCodePreview();
      });
    });

    // Suite 1 events
    $$('#json-subtabs .subtab').forEach((b) => b.addEventListener('click', () => switchJsonSubtab(b.dataset.jsontab)));
    $('#json-input').addEventListener('input', syncJsonOutputs);
    $('#json-sample-btn').addEventListener('click', () => { $('#json-input').value = SAMPLE_JSON; syncJsonOutputs(); });
    $('#json-clear-btn').addEventListener('click', () => { $('#json-input').value = ''; syncJsonOutputs(); });
    $('#json-pretty-btn').addEventListener('click', () => {
      if (!parsedJsonCache) return;
      $('#json-input').value = JSON.stringify(parsedJsonCache, null, 2);
      syncJsonOutputs();
      showToast('已美化 JSON');
    });
    $('#json-minify-btn').addEventListener('click', () => {
      if (!parsedJsonCache) return;
      $('#json-input').value = JSON.stringify(parsedJsonCache);
      syncJsonOutputs();
      showToast('已压缩为单行 JSON');
    });
    $('#json-sort-btn').addEventListener('click', () => {
      if (!parsedJsonCache) return;
      $('#json-input').value = JSON.stringify(sortKeysDeep(parsedJsonCache), null, 2);
      syncJsonOutputs();
      showToast('已按键名递归排序');
    });
    $('#json-from-yaml-btn').addEventListener('click', () => {
      try {
        const obj = jsyaml.load($('#json-input').value);
        $('#json-input').value = JSON.stringify(obj, null, 2);
        syncJsonOutputs();
        showToast('已从 YAML 转为 JSON');
      } catch (e) { showToast(`YAML 解析失败：${e.message}`, true); }
    });
    $('#json-from-csv-btn').addEventListener('click', () => {
      const arr = parseCsvToJson($('#json-input').value);
      $('#json-input').value = JSON.stringify(arr, null, 2);
      syncJsonOutputs();
      showToast(`已从 CSV 解析 ${arr.length} 条记录`);
    });
    $('#json-file-input').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const txt = await f.text();
      if (/\.csv$/i.test(f.name)) {
        $('#json-input').value = JSON.stringify(parseCsvToJson(txt), null, 2);
      } else {
        $('#json-input').value = txt;
      }
      syncJsonOutputs();
      showToast(`已载入文件：${f.name}`);
    });
    $('#json-copy-in-btn').addEventListener('click', () => copyText($('#json-input').value, '原始输入'));
    $('#json-copy-fmt-btn').addEventListener('click', () => copyText($('#json-format-output').value, '格式化结果'));
    $('#json-escape-btn').addEventListener('click', () => {
      $('#json-format-output').value = JSON.stringify($('#json-input').value);
      showToast('已转义为 JSON 字符串');
    });
    $('#json-unescape-btn').addEventListener('click', () => {
      try {
        const u = JSON.parse($('#json-input').value);
        $('#json-format-output').value = typeof u === 'string' ? u : JSON.stringify(u, null, 2);
        showToast('已去转义还原');
      } catch (e) { showToast(`去转义失败：${e.message}`, true); }
    });
    $('#tree-layout-select').addEventListener('change', syncJsonOutputs);
    $('#tree-search-input').addEventListener('input', syncJsonOutputs);
    $('#tree-expand-all-btn').addEventListener('click', () => {
      if (!parsedJsonCache) return;
      const opt = buildTreeOption(parsedJsonCache, $('#tree-layout-select').value, $('#tree-search-input').value, false);
      opt.series[0].initialTreeDepth = -1;
      mainTreeChart.setOption(opt, true);
    });
    $('#tree-export-png-btn').addEventListener('click', () => {
      const url = mainTreeChart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' });
      downloadBlob(new Blob([dataUrlToUint8(url)], { type: 'image/png' }), '密盒JSON交互树图.png');
      showToast('已导出 2x 高清树图 PNG');
    });
    $('#yaml-to-json-apply-btn').addEventListener('click', () => {
      try {
        const obj = jsyaml.load($('#yaml-output').value);
        $('#json-input').value = JSON.stringify(obj, null, 2);
        syncJsonOutputs();
        showToast('YAML 已反向同步为 JSON 与树图');
      } catch (e) { showToast(`YAML 语法错误：${e.message}`, true); }
    });
    $('#yaml-copy-btn').addEventListener('click', () => copyText($('#yaml-output').value, 'YAML'));
    $('#yaml-dl-btn').addEventListener('click', () => downloadText($('#yaml-output').value, 'converted.yaml', 'text/yaml;charset=utf-8'));
    $('#csv-copy-btn').addEventListener('click', () => copyText($('#csv-output').value, 'CSV'));
    $('#csv-dl-btn').addEventListener('click', () => downloadText('\uFEFF' + $('#csv-output').value, 'data_export.csv', 'text/csv;charset=utf-8'));
    $('#ts-root-name').addEventListener('input', syncJsonOutputs);
    $('#ts-copy-btn').addEventListener('click', () => copyText($('#ts-output').value, 'TypeScript 接口'));
    $('#ts-dl-btn').addEventListener('click', () => downloadText($('#ts-output').value, `${$('#ts-root-name').value || 'types'}.d.ts`));

    // Suite 2 events
    $$('#diff-mode-group .seg-btn').forEach((b) => b.addEventListener('click', () => { switchDiffMode(b.dataset.diffmode); renderDiffSuite(); }));
    ['#diff-left-input', '#diff-right-input', '#diff-left-title', '#diff-right-title'].forEach((s) => $(s).addEventListener('input', renderDiffSuite));
    $('#diff-only-changed').addEventListener('change', renderDiffSuite);
    $('#diff-ignore-ws').addEventListener('change', renderDiffSuite);
    $('#diff-load-contract-btn').addEventListener('click', () => {
      $('#diff-left-title').value = '技术服务合同_v1初稿.txt';
      $('#diff-right-title').value = '技术服务合同_v2修订版.txt';
      $('#diff-left-input').value = SAMPLE_CONTRACT_V1;
      $('#diff-right-input').value = SAMPLE_CONTRACT_V2;
      renderDiffSuite();
    });
    $('#diff-load-code-btn').addEventListener('click', () => {
      $('#diff-left-title').value = 'order_service_v1.js';
      $('#diff-right-title').value = 'order_service_v2.js';
      $('#diff-left-input').value = SAMPLE_CODE_V1;
      $('#diff-right-input').value = SAMPLE_CODE_V2;
      renderDiffSuite();
    });
    $('#diff-swap-btn').addEventListener('click', () => {
      const t = $('#diff-left-input').value;
      $('#diff-left-input').value = $('#diff-right-input').value;
      $('#diff-right-input').value = t;
      const n = $('#diff-left-title').value;
      $('#diff-left-title').value = $('#diff-right-title').value;
      $('#diff-right-title').value = n;
      renderDiffSuite();
    });
    $('#diff-left-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      $('#diff-left-title').value = f.name;
      $('#diff-left-input').value = await f.text();
      renderDiffSuite();
    });
    $('#diff-right-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      $('#diff-right-title').value = f.name;
      $('#diff-right-input').value = await f.text();
      renderDiffSuite();
    });
    $('#diff-export-patch-btn').addEventListener('click', () => {
      const patch = Diff.createTwoFilesPatch($('#diff-left-title').value, $('#diff-right-title').value, $('#diff-left-input').value, $('#diff-right-input').value);
      downloadText(patch, 'changes.patch');
      showToast('已导出标准 .patch 差异补丁');
    });
    $('#diff-export-html-btn').addEventListener('click', exportDiffHtmlReport);

    // Suite 3 events
    $$('#cipher-subtabs .subtab').forEach((b) => b.addEventListener('click', () => switchCipherSubtab(b.dataset.ciphertab)));
    $('#pipeline-op-catalog').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-add-op]');
      if (!btn) return;
      recipeSteps.push({ uid: ++recipeUidSeed, opId: btn.dataset.addOp, enabled: true, preview: '' });
      runPipeline();
    });
    $$('[data-recipe-preset]').forEach((b) => b.addEventListener('click', () => loadRecipePreset(b.dataset.recipePreset)));
    $('#recipe-clear-btn').addEventListener('click', () => { recipeSteps = []; runPipeline(); });
    $('#recipe-steps-list').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-step-act]');
      if (!btn) return;
      const uid = Number(btn.dataset.uid);
      const idx = recipeSteps.findIndex((s) => s.uid === uid);
      if (idx === -1) return;
      const act = btn.dataset.stepAct;
      if (act === 'del') recipeSteps.splice(idx, 1);
      else if (act === 'toggle') recipeSteps[idx].enabled = !recipeSteps[idx].enabled;
      else if (act === 'up' && idx > 0) [recipeSteps[idx - 1], recipeSteps[idx]] = [recipeSteps[idx], recipeSteps[idx - 1]];
      else if (act === 'down' && idx < recipeSteps.length - 1) [recipeSteps[idx + 1], recipeSteps[idx]] = [recipeSteps[idx], recipeSteps[idx + 1]];
      runPipeline();
    });
    $('#pipeline-input').addEventListener('input', runPipeline);
    $('#pipeline-swap-btn').addEventListener('click', () => { $('#pipeline-input').value = $('#pipeline-output').value; runPipeline(); });
    $('#pipeline-copy-btn').addEventListener('click', () => copyText($('#pipeline-output').value, '流水线输出'));

    $('#jwt-input').addEventListener('input', decodeJwtLive);
    $('#jwt-sample-btn').addEventListener('click', () => { $('#jwt-input').value = makeSampleJwt(); decodeJwtLive(); });
    $('#jwt-clear-btn').addEventListener('click', () => { $('#jwt-input').value = ''; decodeJwtLive(); });
    $('#jwt-copy-header').addEventListener('click', () => copyText($('#jwt-header-out').textContent, 'JWT Header'));
    $('#jwt-copy-payload').addEventListener('click', () => copyText($('#jwt-payload-out').textContent, 'JWT Payload'));

    $('#hash-input').addEventListener('input', () => computeAllHashes(null, '当前模式：文本实时计算'));
    $('#hmac-secret-input').addEventListener('input', () => computeAllHashes(activeHashBytes));
    $('#hash-compare-input').addEventListener('input', () => computeAllHashes(activeHashBytes));
    $('#hash-upper-check').addEventListener('change', () => computeAllHashes(activeHashBytes));
    $('#hash-file-input').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const buf = new Uint8Array(await f.arrayBuffer());
      computeAllHashes(buf, `本地文件模式：${f.name}（${buf.length.toLocaleString()} 字节，100% 本地校验）`);
    });

    $('#redact-input').addEventListener('input', runLogRedactor);
    $$('#redact-rules-bar input').forEach((cb) => cb.addEventListener('change', runLogRedactor));
    $('#redact-sample-btn').addEventListener('click', () => { $('#redact-input').value = SAMPLE_LOG_SENSITIVE; runLogRedactor(); });
    $('#redact-copy-btn').addEventListener('click', () => copyText($('#redact-output').value, '脱敏文本'));

    $('#time-copy-sec-btn').addEventListener('click', () => copyText($('#time-live-sec').textContent, 'Unix 秒级时间戳'));
    $('#time-use-now-btn').addEventListener('click', () => {
      $('#date-to-ts-in').value = formatBJ(new Date());
      convertBeijingToTs();
    });
    $('#ts-to-date-in').addEventListener('input', convertTimestampsBatch);
    $('#date-to-ts-btn').addEventListener('click', convertBeijingToTs);

    $('#rmb-single-input').addEventListener('input', updateRmbTools);
    $('#rmb-batch-in').addEventListener('input', updateRmbTools);
    $$('[data-rmb-demo]').forEach((b) => b.addEventListener('click', () => { $('#rmb-single-input').value = b.dataset.rmbDemo; updateRmbTools(); }));
    $('#rmb-copy-hero-btn').addEventListener('click', () => copyText($('#rmb-single-output').textContent, '大写金额'));
    $('#rmb-copy-batch-btn').addEventListener('click', () => copyText($('#rmb-batch-out').value, '批量大写结果'));

    $('#idcard-input').addEventListener('input', validateIdCard);
    $('#idcard-gen-demo-btn').addEventListener('click', () => {
      const provs = ['110105', '310115', '440305', '330106', '510107'];
      const p = provs[Math.floor(Math.random() * provs.length)];
      const yr = 1985 + Math.floor(Math.random() * 18);
      const mo = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
      const dy = String(1 + Math.floor(Math.random() * 28)).padStart(2, '0');
      const seq = String(100 + Math.floor(Math.random() * 800));
      const base = `${p}${yr}${mo}${dy}${seq}`;
      $('#idcard-input').value = base + computeIdCheckDigit(base);
      validateIdCard();
    });
    $('#idcard-bad-demo-btn').addEventListener('click', () => {
      $('#idcard-input').value = '110105199506150016';
      validateIdCard();
    });

    $('#regex-presets-bar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rx-preset]');
      if (!btn) return;
      const p = REGEX_PRESETS[Number(btn.dataset.rxPreset)];
      $('#regex-pattern').value = p.pat;
      $('#regex-flags').value = p.flags;
      runRegexTester();
    });
    ['#regex-pattern', '#regex-flags', '#regex-test-text', '#regex-replace-input'].forEach((s) => $(s).addEventListener('input', runRegexTester));

    // Suite 4 events
    $$('#qr-subtabs .subtab').forEach((b) => b.addEventListener('click', () => switchQrSubtab(b.dataset.qrtab)));
    $('#qr-batch-gen-btn').addEventListener('click', generateBatchQrs);
    $('#qr-batch-zip-btn').addEventListener('click', downloadBatchQrZip);
    $('#qr-batch-sample-btn').addEventListener('click', () => { $('#qr-batch-input').value = SAMPLE_QR_BATCH; generateBatchQrs(); });
    $('#qr-csv-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      $('#qr-batch-input').value = await f.text();
      generateBatchQrs();
      showToast(`已导入 CSV：${f.name}`);
    });
    ['#qr-single-text', '#qr-single-caption', '#qr-single-badge', '#qr-single-fg', '#qr-single-bg', '#qr-single-ecl'].forEach((s) =>
      $(s).addEventListener('input', renderSingleQr)
    );
    $('#qr-single-logo').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const img = new Image();
      img.onload = () => { singleLogoImg = img; renderSingleQr(); };
      img.src = URL.createObjectURL(f);
    });
    $('#qr-single-clear-logo').addEventListener('click', () => { singleLogoImg = null; $('#qr-single-logo').value = ''; renderSingleQr(); });
    $('#qr-single-dl-png').addEventListener('click', () => {
      const url = $('#qr-single-canvas').toDataURL('image/png');
      downloadBlob(new Blob([dataUrlToUint8(url)], { type: 'image/png' }), '密盒定制二维码.png');
    });
    $('#qr-single-dl-svg').addEventListener('click', async () => {
      const svg = await QRCode.toString($('#qr-single-text').value.trim() || '密盒百宝箱', {
        type: 'svg', errorCorrectionLevel: $('#qr-single-ecl').value,
        color: { dark: $('#qr-single-fg').value, light: $('#qr-single-bg').value },
      });
      downloadText(svg, '密盒定制二维码.svg', 'image/svg+xml;charset=utf-8');
    });

    // Offline QR Image Decoder events
    $('#qr-decode-file').addEventListener('change', (e) => {
      if (e.target.files[0]) decodeQrImageFile(e.target.files[0]);
    });
    const dz = $('#qr-dropzone');
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      if (e.dataTransfer.files[0]) decodeQrImageFile(e.dataTransfer.files[0]);
    });
    document.addEventListener('paste', (e) => {
      if (!$('[data-qrpane="decode"]').classList.contains('active')) return;
      const items = e.clipboardData?.items || [];
      for (const it of items) {
        if (it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) decodeQrImageFile(f);
        }
      }
    });
    $('#qr-decode-selftest-btn').addEventListener('click', async () => {
      const testPayload = '{"vault":"密盒百宝箱","verified":true,"contract":"HT-2026-JSFW-0086"}';
      const dataUrl = await QRCode.toDataURL(testPayload, { width: 320, margin: 2 });
      const file = new File([dataUrlToUint8(dataUrl)], 'selftest_qr.png', { type: 'image/png' });
      await decodeQrImageFile(file);
    });
    $('#qr-decode-copy-btn').addEventListener('click', () => copyText($('#qr-decode-output').value, '二维码解码内容'));
    $('#qr-decode-to-json-btn').addEventListener('click', () => {
      const val = $('#qr-decode-output').value.trim();
      if (!val) return;
      $('#json-input').value = val;
      syncJsonOutputs();
      navigateTo('json-tree');
    });
    $('#qr-decode-to-pipe-btn').addEventListener('click', () => {
      const val = $('#qr-decode-output').value.trim();
      if (!val) return;
      $('#pipeline-input').value = val;
      runPipeline();
      navigateTo('cipher-pipeline');
    });

    // Suite 5 events
    $$('#ops-subtabs .subtab').forEach((b) => b.addEventListener('click', () => switchOpsSubtab(b.dataset.opstab)));
    $('#cron-input').addEventListener('input', updateCronView);
    $('#cron-presets-bar').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cron-preset]');
      if (!btn) return;
      $('#cron-input').value = btn.dataset.cronPreset;
      updateCronView();
    });
    $('#cron-copy-desc-btn').addEventListener('click', () => copyText($('#cron-human-desc').textContent, 'Cron 中文说明'));

    $('#uuid-gen-btn').addEventListener('click', generateUuidBatch);
    ['#uuid-type-select', '#uuid-count-input', '#uuid-upper-check', '#uuid-nohyphen-check'].forEach((s) =>
      $(s).addEventListener('change', generateUuidBatch)
    );
    $('#uuid-copy-btn').addEventListener('click', () => copyText($('#uuid-output').value, '批量 UUID'));
    $('#uuid-dl-btn').addEventListener('click', () => downloadText($('#uuid-output').value, 'uuids_batch.txt'));

    $('#pw-len-range').addEventListener('input', () => { $('#pw-len-val').textContent = $('#pw-len-range').value; generatePasswords(); });
    ['#pw-count-input', '#pw-upper', '#pw-lower', '#pw-digits', '#pw-symbols', '#pw-noambig'].forEach((s) =>
      $(s).addEventListener('change', generatePasswords)
    );
    $('#pw-gen-btn').addEventListener('click', generatePasswords);
    $('#pw-copy-all-btn').addEventListener('click', () => {
      const all = $$('#pw-list code').map((el) => el.textContent).join('\n');
      copyText(all, '全部强密码');
    });

    $('#xss-input').addEventListener('input', runXssSanitizer);
    $('#xss-sample-btn').addEventListener('click', () => { $('#xss-input').value = SAMPLE_XSS; runXssSanitizer(); });
    $('#xss-copy-btn').addEventListener('click', () => copyText($('#xss-clean-code').value, '安全 HTML'));

    // Window resize for ECharts
    window.addEventListener('resize', () => {
      ovTreeChart?.resize();
      mainTreeChart?.resize();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
