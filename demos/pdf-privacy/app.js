import * as pdfjsLib from './vendor/pdf.min.mjs';

// 100% Local Offline PDF.js Worker & CMap configuration (ZERO external CDN requests)
pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';

const PDFLib = window.PDFLib;
const fflate = window.fflate;

// ==================== SHARED UTILITIES ====================
const SOURCE_COLORS = ['#10B981', '#38BDF8', '#F59E0B', '#A78BFA', '#FB7185', '#2DD4BF'];

const MODULE_META = {
  merge: {
    title: '合并与可视化页面编排',
    subtitle: '拖入多份 PDF，实时渲染页面缩略图，支持自由拖拽排序、单页旋转、删页并导出干净新文档',
  },
  split: {
    title: '按页码拆分与精准提取',
    subtitle: '点击缩略图或输入自定义区间（如 1-3,5）提取新 PDF，或一键逐页拆分为 ZIP 压缩包',
  },
  'to-image': {
    title: 'PDF 批量转高清图片 / 长图',
    subtitle: '支持 1.5x / 2x / 3x 超清本地渲染，导出无损 PNG / 轻量 JPG、批量 ZIP 或一键拼接高清长图',
  },
  'img-to-pdf': {
    title: '多图 / 发票一键合成 A4 PDF',
    subtitle: '拖入报销凭证、证件或截图，自动等比适配标准 A4 竖版/横版，支持发票双拼省纸排版',
  },
  watermark: {
    title: '中文防乱码斜纹防盗水印',
    subtitle: '高分辨率 Canvas 矢量栅格叠加技术，彻底告别中文乱码，内置职场高频防盗预设与实时预览',
  },
  privacy: {
    title: 'PDF 隐私元数据体检与一键擦除',
    subtitle: '深度扫描隐藏的作者、制作软件、关键词、时间与 XMP 扩展流，一键彻底清空防止信息泄露',
  },
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function stripExt(name) {
  return (name || 'document').replace(/\.[^.]+$/, '');
}

function showToast(message, isError = false) {
  const container = document.getElementById('toastContainer');
  while (container.children.length >= 2) {
    container.firstElementChild.remove();
  }
  const el = document.createElement('div');
  el.className = `toast${isError ? ' error' : ''}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'all 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

function triggerDownload(uint8OrBlob, filename, mime = 'application/pdf') {
  const blob = uint8OrBlob instanceof Blob ? uint8OrBlob : new Blob([uint8OrBlob], { type: mime });
  const bytes = uint8OrBlob instanceof Uint8Array ? uint8OrBlob : null;
  window.__lastExport = { filename, size: blob.size, mime, bytes };
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function openPdfJsDoc(uint8Array) {
  // Pass a copy because pdf.js worker transfers the underlying ArrayBuffer
  const copy = new Uint8Array(uint8Array);
  const loadingTask = pdfjsLib.getDocument({
    data: copy,
    cMapUrl: './vendor/cmaps/',
    cMapPacked: true,
    useSystemFonts: true,
    verbosity: pdfjsLib.VerbosityLevel ? pdfjsLib.VerbosityLevel.ERRORS : 0,
  });
  return await loadingTask.promise;
}

async function renderPdfPageToCanvas(pdfJsDoc, pageNumber, scale = 0.5, targetCanvas = null) {
  const page = await pdfJsDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = targetCanvas || document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return { canvas, width: canvas.width, height: canvas.height };
}

function scrubPdfDocMetadataInPlace(pdfDoc) {
  const info = pdfDoc.getInfoDict();
  for (const key of [...info.keys()]) {
    info.delete(key);
  }
  if (pdfDoc.context && pdfDoc.context.trailerInfo) {
    delete pdfDoc.context.trailerInfo.Info;
  }
  if (pdfDoc.catalog) {
    pdfDoc.catalog.delete(PDFLib.PDFName.of('Metadata'));
  }
}

function parsePageRange(input, maxPage) {
  const cleaned = (input || '').replace(/，/g, ',').replace(/－|—|–|~/g, '-').trim();
  if (!cleaned) return { pages: [], error: '请输入页码区间，例如 1-3,5' };
  const parts = cleaned.split(',').map((s) => s.trim()).filter(Boolean);
  const result = [];
  for (const part of parts) {
    if (/^\d+$/.test(part)) {
      const n = parseInt(part, 10);
      if (n < 1 || n > maxPage) return { pages: [], error: `页码 ${n} 超出文档范围（1–${maxPage}）` };
      result.push(n);
    } else if (/^(\d+)\s*-\s*(\d+)$/.test(part)) {
      const [, aStr, bStr] = part.match(/^(\d+)\s*-\s*(\d+)$/);
      const a = parseInt(aStr, 10);
      const b = parseInt(bStr, 10);
      if (a < 1 || b < 1 || a > maxPage || b > maxPage) {
        return { pages: [], error: `区间 ${a}-${b} 超出文档范围（1–${maxPage}）` };
      }
      if (a <= b) {
        for (let i = a; i <= b; i++) result.push(i);
      } else {
        for (let i = a; i >= b; i--) result.push(i);
      }
    } else {
      return { pages: [], error: `无法解析片段 “${part}”，请使用如 1-3,5 的格式` };
    }
  }
  return { pages: result, error: null };
}

function formatPagesToRange(pageNums) {
  if (!pageNums.length) return '';
  const sorted = [...new Set(pageNums)].sort((a, b) => a - b);
  const ranges = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}-${prev}`);
  return ranges.join(',');
}

function bindDropzone(dropzoneEl, inputEl, onFiles) {
  dropzoneEl.addEventListener('click', () => inputEl.click());
  dropzoneEl.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzoneEl.classList.add('drag-over');
  });
  dropzoneEl.addEventListener('dragleave', () => dropzoneEl.classList.remove('drag-over'));
  dropzoneEl.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzoneEl.classList.remove('drag-over');
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) onFiles(files);
  });
  inputEl.addEventListener('change', () => {
    const files = Array.from(inputEl.files || []);
    if (files.length) onFiles(files);
    inputEl.value = '';
  });
}

// ==================== NAVIGATION & MODAL ====================
let currentTab = 'merge';

function switchTab(tabId) {
  currentTab = tabId;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.module-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `panel-${tabId}`);
  });
  const meta = MODULE_META[tabId];
  if (meta) {
    document.getElementById('activeModuleTitle').textContent = meta.title;
    document.getElementById('activeModuleSubtitle').textContent = meta.subtitle;
  }
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

const licenseModal = document.getElementById('licenseModal');
document.getElementById('openLicenseModalBtn').addEventListener('click', () => licenseModal.classList.remove('hidden'));
document.getElementById('closeLicenseModalBtn').addEventListener('click', () => licenseModal.classList.add('hidden'));
licenseModal.addEventListener('click', (e) => {
  if (e.target === licenseModal) licenseModal.classList.add('hidden');
});

// ==================== IN-MEMORY DEMO GENERATOR (1-CLICK TRY) ====================
async function createInMemoryDemoPdf(titleLabel = '内置测试合同示例.pdf') {
  const pdfDoc = await PDFLib.PDFDocument.create();
  pdfDoc.setTitle('2026年度技术合作框架协议（演示示例）');
  pdfDoc.setAuthor('张明远_法务审阅部（隐私演示数据）');
  pdfDoc.setSubject('离线 PDF 工具全功能演示文档');
  pdfDoc.setCreator('Office Writer Pro 2026');
  pdfDoc.setProducer('Demo Corporate PDF Engine 3.8');
  pdfDoc.setKeywords(['合同', '机密', '隐私测试']);
  pdfDoc.setCreationDate(new Date('2026-10-15T09:30:00Z'));
  pdfDoc.setModificationDate(new Date('2026-12-20T16:45:00Z'));

  const pageSpecs = [
    { heading: '技术合作与数字化服务协议（演示文档）', sub: '第 1 页 · 合作范围与项目总预算', body: ['甲方：星辰云智科技有限公司（示例）', '乙方：青松数字工坊工作室（示例）', '1.1 全部文档均在本地离线沙盒内处理，绝不上传至任何云端站点。', '1.2 支持多 PDF 合并重排、精准拆页、高清转图、中文防盗水印与元数据擦除。'] },
    { heading: '第二条 商业保密与防盗水印规范', sub: '第 2 页 · 隐私安全与防泄密条款', body: ['2.1 对外流转合同、标书及证件扫描件前，建议叠加限定用途斜纹中文水印。', '2.2 发送前请使用隐私体检模块一键抹除作者、软件版本与历史修改时间戳。', '2.3 断开互联网连接状态下，本工坊全部六大模块依然保持毫秒级流畅响应。'] },
    { heading: '第三条 交付验收与签署页（示例）', sub: '第 3 页 · 验收标准与签章区', body: ['3.1 本演示文件预置了 8 项典型隐藏元数据，可供测试隐私体检与一键擦除。', '3.2 您也可以直接拖入交付包【示例文件】目录中的真实样例 PDF 与发票图测试。', '甲方代表签字：______________   乙方代表签字：______________'] },
  ];

  for (let i = 0; i < pageSpecs.length; i++) {
    const spec = pageSpecs[i];
    const c = document.createElement('canvas');
    c.width = 1190;
    c.height = 1684;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);

    // Header accent bar
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(88, 96, 1014, 6);
    ctx.fillStyle = '#059669';
    ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText('全能本地 PDF 隐私工坊 Pro · 演示样例', 88, 80);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 46px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(spec.heading, 88, 195);

    ctx.fillStyle = '#64748b';
    ctx.font = '26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(spec.sub, 88, 248);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(88, 295, 1014, 520);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(88, 295, 1014, 520);

    ctx.fillStyle = '#1e293b';
    ctx.font = '28px "PingFang SC", "Microsoft YaHei", sans-serif';
    spec.body.forEach((line, idx) => {
      ctx.fillText(line, 128, 378 + idx * 96);
    });

    ctx.fillStyle = '#ecfdf5';
    ctx.fillRect(88, 880, 1014, 140);
    ctx.strokeStyle = '#6ee7b7';
    ctx.strokeRect(88, 880, 1014, 140);
    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(`页面编号：第 ${i + 1} 页 / 共 ${pageSpecs.length} 页  ·  零外网上传安全演示`, 124, 960);

    const pngBlob = await new Promise((res) => c.toBlob(res, 'image/png'));
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const img = await pdfDoc.embedPng(pngBytes);
    const page = pdfDoc.addPage([595.28, 841.89]);
    page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }

  const bytes = await pdfDoc.save();
  return new File([bytes], titleLabel, { type: 'application/pdf' });
}

async function createInMemoryDemoImage(label = '示例差旅发票凭证.png') {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 760;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 8;
  ctx.strokeRect(24, 24, c.width - 48, c.height - 48);
  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 46px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('差旅报销电子凭证（内置演示图）', 72, 118);
  ctx.fillStyle = '#334155';
  ctx.font = '30px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText('单号：DEMO-2026-1226  |  日期：2026年12月26日', 72, 200);
  ctx.fillText('项目：往返高铁票及商务住宿费用报销样例', 72, 290);
  ctx.fillText('合计金额：¥ 1,000.00（壹仟元整）', 72, 380);
  ctx.fillStyle = '#059669';
  ctx.fillText('可直接用于测试【多图/发票一键合成 A4 PDF】双拼排版', 72, 500);
  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  return new File([blob], label, { type: 'image/png' });
}

document.getElementById('loadDemoBtn').addEventListener('click', async () => {
  try {
    if (currentTab === 'img-to-pdf') {
      const img1 = await createInMemoryDemoImage('示例发票_高铁凭证.png');
      const img2 = await createInMemoryDemoImage('示例发票_酒店水单.png');
      await handleImg2PdfFiles([img1, img2]);
      showToast('已载入 2 张内置演示凭证图片');
      return;
    }
    const demo1 = await createInMemoryDemoPdf('示例合同_项目合作协议.pdf');
    if (currentTab === 'merge') {
      const demo2 = await createInMemoryDemoPdf('示例附件_补充条款.pdf');
      await handleMergeFiles([demo1, demo2]);
    } else if (currentTab === 'split') {
      await handleSplitFile(demo1);
    } else if (currentTab === 'to-image') {
      await handleToImgFile(demo1);
    } else if (currentTab === 'watermark') {
      await handleWmFile(demo1);
    } else if (currentTab === 'privacy') {
      await handlePrivacyFile(demo1);
    }
    showToast('已载入内置中文演示文件，可立即体验全部操作');
  } catch (err) {
    console.error(err);
    showToast(`载入演示文件失败：${err.message}`, true);
  }
});

// ==================== MODULE 1: MERGE & ORGANIZE ====================
const mergeState = {
  sources: [], // { id, name, bytes, color, pageCount }
  pages: [],   // { uid, sourceId, sourceName, sourceColor, pageIndex, rotation, thumbUrl }
  deletedBackup: [],
  nextSourceId: 1,
  nextPageUid: 1,
  dragIndex: null,
};

const mergeDropzone = document.getElementById('mergeDropzone');
const mergeFileInput = document.getElementById('mergeFileInput');
const mergeWorkspace = document.getElementById('mergeWorkspace');
const mergeSourceChips = document.getElementById('mergeSourceChips');
const mergeThumbGrid = document.getElementById('mergeThumbGrid');

bindDropzone(mergeDropzone, mergeFileInput, handleMergeFiles);
document.getElementById('mergeAddMoreBtn').addEventListener('click', () => mergeFileInput.click());

async function handleMergeFiles(files) {
  const pdfFiles = files.filter((f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
  if (!pdfFiles.length) {
    showToast('请选择有效的 PDF 文件', true);
    return;
  }

  for (const file of pdfFiles) {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdfJsDoc = await openPdfJsDoc(bytes);
      const sourceId = mergeState.nextSourceId++;
      const color = SOURCE_COLORS[(sourceId - 1) % SOURCE_COLORS.length];
      mergeState.sources.push({
        id: sourceId,
        name: file.name,
        bytes,
        color,
        pageCount: pdfJsDoc.numPages,
      });

      for (let p = 1; p <= pdfJsDoc.numPages; p++) {
        const { canvas } = await renderPdfPageToCanvas(pdfJsDoc, p, 0.36);
        mergeState.pages.push({
          uid: mergeState.nextPageUid++,
          sourceId,
          sourceName: file.name,
          sourceColor: color,
          pageIndex: p - 1,
          rotation: 0,
          thumbUrl: canvas.toDataURL('image/jpeg', 0.84),
        });
      }
      await pdfJsDoc.destroy();
    } catch (err) {
      console.error(err);
      showToast(`读取 ${file.name} 失败：${err.message}`, true);
    }
  }

  renderMergeUI();
}

function renderMergeUI() {
  const hasData = mergeState.sources.length > 0;
  mergeDropzone.classList.toggle('hidden', hasData);
  mergeWorkspace.classList.toggle('hidden', !hasData);
  if (!hasData) return;

  mergeSourceChips.innerHTML = '';
  for (const src of mergeState.sources) {
    const chip = document.createElement('span');
    chip.className = 'source-chip';
    chip.innerHTML = `<span class="source-dot" style="background:${src.color}"></span><span>${escapeHtml(src.name)}</span><span class="muted-meta">(${src.pageCount}页)</span>`;
    mergeSourceChips.appendChild(chip);
  }

  document.getElementById('mergePageCountBadge').textContent = `共 ${mergeState.pages.length} 页`;
  document.getElementById('mergeExportBtn').disabled = mergeState.pages.length === 0;

  mergeThumbGrid.innerHTML = '';
  mergeState.pages.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'page-card';
    card.draggable = true;
    card.dataset.index = String(idx);

    card.innerHTML = `
      <div class="page-card-head">
        <span class="page-num-pill">第 ${idx + 1} 页</span>
        <span style="display:inline-flex;align-items:center;gap:4px;max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(item.sourceName)} 原第 ${item.pageIndex + 1} 页">
          <span class="source-dot" style="background:${item.sourceColor}"></span>
          <span>P${item.pageIndex + 1}${item.rotation ? ` · ${item.rotation}°` : ''}</span>
        </span>
      </div>
      <div class="page-canvas-wrap">
        <img src="${item.thumbUrl}" alt="第 ${idx + 1} 页缩略图" style="transform: rotate(${item.rotation}deg);" />
      </div>
      <div class="page-card-actions">
        <button type="button" class="mini-act-btn" data-act="left" title="前移一页">←</button>
        <button type="button" class="mini-act-btn" data-act="right" title="后移一页">→</button>
        <button type="button" class="mini-act-btn" data-act="rotate" title="顺时针旋转 90°">↻90°</button>
        <button type="button" class="mini-act-btn danger" data-act="delete" title="移除此页">✕</button>
      </div>
    `;

    // Drag and drop reordering
    card.addEventListener('dragstart', () => {
      mergeState.dragIndex = idx;
      card.style.opacity = '0.5';
    });
    card.addEventListener('dragend', () => {
      card.style.opacity = '1';
      document.querySelectorAll('.page-card.drag-target').forEach((el) => el.classList.remove('drag-target'));
    });
    card.addEventListener('dragover', (e) => {
      e.preventDefault();
      card.classList.add('drag-target');
    });
    card.addEventListener('dragleave', () => card.classList.remove('drag-target'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('drag-target');
      const from = mergeState.dragIndex;
      const to = idx;
      if (from !== null && from !== to) {
        const [moved] = mergeState.pages.splice(from, 1);
        mergeState.pages.splice(to, 0, moved);
        mergeState.dragIndex = null;
        renderMergeUI();
      }
    });

    card.querySelectorAll('.mini-act-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'left' && idx > 0) {
          [mergeState.pages[idx - 1], mergeState.pages[idx]] = [mergeState.pages[idx], mergeState.pages[idx - 1]];
        } else if (act === 'right' && idx < mergeState.pages.length - 1) {
          [mergeState.pages[idx + 1], mergeState.pages[idx]] = [mergeState.pages[idx], mergeState.pages[idx + 1]];
        } else if (act === 'rotate') {
          item.rotation = (item.rotation + 90) % 360;
        } else if (act === 'delete') {
          const [removed] = mergeState.pages.splice(idx, 1);
          mergeState.deletedBackup.push(removed);
        }
        renderMergeUI();
      });
    });

    mergeThumbGrid.appendChild(card);
  });
}

document.getElementById('mergeRotateAllBtn').addEventListener('click', () => {
  mergeState.pages.forEach((p) => { p.rotation = (p.rotation + 90) % 360; });
  renderMergeUI();
});

document.getElementById('mergeReverseBtn').addEventListener('click', () => {
  mergeState.pages.reverse();
  renderMergeUI();
});

document.getElementById('mergeRestoreBtn').addEventListener('click', () => {
  if (!mergeState.deletedBackup.length) {
    showToast('当前没有可恢复的已删除页面');
    return;
  }
  mergeState.pages.push(...mergeState.deletedBackup);
  mergeState.deletedBackup = [];
  renderMergeUI();
  showToast('已恢复全部被移除页面');
});

document.getElementById('mergeClearBtn').addEventListener('click', () => {
  mergeState.sources = [];
  mergeState.pages = [];
  mergeState.deletedBackup = [];
  renderMergeUI();
});

document.getElementById('mergeExportBtn').addEventListener('click', async () => {
  if (!mergeState.pages.length) return;
  const btn = document.getElementById('mergeExportBtn');
  btn.disabled = true;
  btn.textContent = '正在本地合并生成...';
  try {
    const outDoc = await PDFLib.PDFDocument.create();
    const loadedMap = new Map();
    for (const src of mergeState.sources) {
      loadedMap.set(src.id, await PDFLib.PDFDocument.load(src.bytes, { updateMetadata: false }));
    }

    for (const item of mergeState.pages) {
      const srcDoc = loadedMap.get(item.sourceId);
      const [copied] = await outDoc.copyPages(srcDoc, [item.pageIndex]);
      if (item.rotation !== 0) {
        const origAngle = copied.getRotation().angle || 0;
        copied.setRotation(PDFLib.degrees((origAngle + item.rotation) % 360));
      }
      outDoc.addPage(copied);
    }

    if (document.getElementById('mergeScrubMeta').checked) {
      scrubPdfDocMetadataInPlace(outDoc);
    }

    const outBytes = await outDoc.save({ updateFieldAppearances: false });
    let name = document.getElementById('mergeOutputName').value.trim() || '合并编排文档_隐私工坊.pdf';
    if (!name.toLowerCase().endsWith('.pdf')) name += '.pdf';
    triggerDownload(outBytes, name, 'application/pdf');
    showToast(`合并成功！共 ${mergeState.pages.length} 页（${formatBytes(outBytes.length)}）`);
  } catch (err) {
    console.error(err);
    showToast(`合并导出失败：${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '合并并下载新 PDF';
  }
});

// ==================== MODULE 2: SPLIT & EXTRACT ====================
const splitState = {
  fileName: '',
  bytes: null,
  numPages: 0,
  selectedPages: new Set(),
};

const splitDropzone = document.getElementById('splitDropzone');
const splitFileInput = document.getElementById('splitFileInput');
const splitWorkspace = document.getElementById('splitWorkspace');
const splitRangeInput = document.getElementById('splitRangeInput');
const splitChunkSize = document.getElementById('splitChunkSize');

bindDropzone(splitDropzone, splitFileInput, (files) => handleSplitFile(files[0]));

async function handleSplitFile(file) {
  if (!file) return;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdfJsDoc = await openPdfJsDoc(bytes);
    splitState.fileName = file.name;
    splitState.bytes = bytes;
    splitState.numPages = pdfJsDoc.numPages;
    splitState.selectedPages = new Set(Array.from({ length: Math.min(2, pdfJsDoc.numPages) }, (_, i) => i + 1));

    splitDropzone.classList.add('hidden');
    splitWorkspace.classList.remove('hidden');

    document.getElementById('splitFileSummary').innerHTML = `
      <div><strong>${escapeHtml(file.name)}</strong> <span class="muted-meta">· 共 ${pdfJsDoc.numPages} 页 · ${formatBytes(bytes.length)}</span></div>
      <span class="badge-emerald">已就绪</span>
    `;

    splitRangeInput.value = formatPagesToRange([...splitState.selectedPages]);
    updateSplitRangePreview();
    updateSplitChunkHint();

    const grid = document.getElementById('splitThumbGrid');
    grid.innerHTML = '';
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const { canvas } = await renderPdfPageToCanvas(pdfJsDoc, p, 0.3);
      const card = document.createElement('div');
      card.className = `page-card${splitState.selectedPages.has(p) ? ' selected' : ''}`;
      card.dataset.page = String(p);
      card.innerHTML = `
        <div class="page-card-head">
          <span class="page-num-pill">第 ${p} 页</span>
          <span class="muted-meta sel-mark">${splitState.selectedPages.has(p) ? '已选' : '未选'}</span>
        </div>
        <div class="page-canvas-wrap"></div>
      `;
      card.querySelector('.page-canvas-wrap').appendChild(canvas);
      card.addEventListener('click', () => {
        if (splitState.selectedPages.has(p)) {
          splitState.selectedPages.delete(p);
        } else {
          splitState.selectedPages.add(p);
        }
        splitRangeInput.value = formatPagesToRange([...splitState.selectedPages]);
        syncSplitCardHighlights();
        updateSplitRangePreview();
      });
      grid.appendChild(card);
    }
    await pdfJsDoc.destroy();
  } catch (err) {
    console.error(err);
    showToast(`解析 PDF 失败：${err.message}`, true);
  }
}

function syncSplitCardHighlights() {
  document.querySelectorAll('#splitThumbGrid .page-card').forEach((card) => {
    const p = parseInt(card.dataset.page, 10);
    const active = splitState.selectedPages.has(p);
    card.classList.toggle('selected', active);
    const mark = card.querySelector('.sel-mark');
    if (mark) mark.textContent = active ? '已选' : '未选';
  });
}

function updateSplitRangePreview() {
  const infoEl = document.getElementById('splitRangeInfo');
  const { pages, error } = parsePageRange(splitRangeInput.value, splitState.numPages);
  if (error) {
    infoEl.textContent = error;
    infoEl.classList.add('error');
    document.getElementById('splitExtractBtn').disabled = true;
    return null;
  }
  infoEl.classList.remove('error');
  const previewList = pages.length > 12 ? `${pages.slice(0, 12).join('、')} ... 共 ${pages.length} 页` : pages.join('、');
  infoEl.textContent = `已解析 ${pages.length} 页：第 ${previewList} 页`;
  document.getElementById('splitExtractBtn').disabled = false;
  splitState.selectedPages = new Set(pages);
  syncSplitCardHighlights();
  return pages;
}

function updateSplitChunkHint() {
  const n = Math.max(1, parseInt(splitChunkSize.value, 10) || 1);
  const filesCount = Math.ceil(splitState.numPages / n);
  document.getElementById('splitChunkHint').textContent = `将拆分为 ${filesCount} 份独立 PDF`;
}

splitRangeInput.addEventListener('input', updateSplitRangePreview);
splitChunkSize.addEventListener('input', updateSplitChunkHint);

document.querySelectorAll('#splitQuickChips .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const total = splitState.numPages;
    if (!total) return;
    const preset = btn.dataset.preset;
    let pages = [];
    if (preset === 'all') pages = Array.from({ length: total }, (_, i) => i + 1);
    else if (preset === 'odd') pages = Array.from({ length: total }, (_, i) => i + 1).filter((n) => n % 2 === 1);
    else if (preset === 'even') pages = Array.from({ length: total }, (_, i) => i + 1).filter((n) => n % 2 === 0);
    else if (preset === 'first-half') pages = Array.from({ length: Math.ceil(total / 2) }, (_, i) => i + 1);
    else if (preset === 'second-half') {
      const start = Math.ceil(total / 2) + 1;
      pages = start <= total ? Array.from({ length: total - start + 1 }, (_, i) => start + i) : [total];
    } else if (preset === 'first') pages = [1];
    splitRangeInput.value = formatPagesToRange(pages);
    updateSplitRangePreview();
  });
});

document.getElementById('splitExtractBtn').addEventListener('click', async () => {
  const pages = updateSplitRangePreview();
  if (!pages || !pages.length) return;
  try {
    const srcDoc = await PDFLib.PDFDocument.load(splitState.bytes, { updateMetadata: false });
    const outDoc = await PDFLib.PDFDocument.create();
    const indices = pages.map((p) => p - 1);
    const copied = await outDoc.copyPages(srcDoc, indices);
    copied.forEach((p) => outDoc.addPage(p));
    scrubPdfDocMetadataInPlace(outDoc);
    const outBytes = await outDoc.save({ updateFieldAppearances: false });
    const filename = `${stripExt(splitState.fileName)}_提取${pages.length}页.pdf`;
    triggerDownload(outBytes, filename, 'application/pdf');
    showToast(`提取成功！已导出 ${pages.length} 页（${formatBytes(outBytes.length)}）`);
  } catch (err) {
    console.error(err);
    showToast(`提取失败：${err.message}`, true);
  }
});

document.getElementById('splitZipAllBtn').addEventListener('click', async () => {
  if (!splitState.bytes) return;
  const btn = document.getElementById('splitZipAllBtn');
  btn.disabled = true;
  btn.textContent = '正在拆分并打包 ZIP...';
  try {
    const chunkSize = Math.max(1, parseInt(splitChunkSize.value, 10) || 1);
    const srcDoc = await PDFLib.PDFDocument.load(splitState.bytes, { updateMetadata: false });
    const total = srcDoc.getPageCount();
    const baseName = stripExt(splitState.fileName);
    const zipEntries = {};

    for (let start = 0; start < total; start += chunkSize) {
      const end = Math.min(total, start + chunkSize);
      const subDoc = await PDFLib.PDFDocument.create();
      const indices = [];
      for (let i = start; i < end; i++) indices.push(i);
      const copied = await subDoc.copyPages(srcDoc, indices);
      copied.forEach((p) => subDoc.addPage(p));
      scrubPdfDocMetadataInPlace(subDoc);
      const subBytes = await subDoc.save({ updateFieldAppearances: false });
      const label = chunkSize === 1
        ? `${baseName}_第${String(start + 1).padStart(2, '0')}页.pdf`
        : `${baseName}_第${String(start + 1).padStart(2, '0')}-${String(end).padStart(2, '0')}页.pdf`;
      zipEntries[label] = subBytes;
    }

    const zipped = fflate.zipSync(zipEntries, { level: 6 });
    triggerDownload(zipped, `${baseName}_拆分包.zip`, 'application/zip');
    showToast(`拆分打包完成！共 ${Object.keys(zipEntries).length} 份 PDF（${formatBytes(zipped.length)}）`);
  } catch (err) {
    console.error(err);
    showToast(`拆分 ZIP 失败：${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '一键拆分为独立 PDF 压缩包 (.zip)';
  }
});

document.getElementById('splitClearBtn').addEventListener('click', () => {
  splitState.bytes = null;
  splitState.numPages = 0;
  splitDropzone.classList.remove('hidden');
  splitWorkspace.classList.add('hidden');
});

// ==================== MODULE 3: PDF TO HD IMAGES ====================
const toImgState = {
  fileName: '',
  bytes: null,
  numPages: 0,
  rendered: [], // { pageNum, width, height, bytes, dataUrl, ext }
};

const toImgDropzone = document.getElementById('toImgDropzone');
const toImgFileInput = document.getElementById('toImgFileInput');
const toImgWorkspace = document.getElementById('toImgWorkspace');
const toImgFormat = document.getElementById('toImgFormat');
const toImgQuality = document.getElementById('toImgQuality');

bindDropzone(toImgDropzone, toImgFileInput, (files) => handleToImgFile(files[0]));

toImgQuality.addEventListener('input', () => {
  document.getElementById('toImgQualityVal').textContent = `${toImgQuality.value}%`;
});

async function handleToImgFile(file) {
  if (!file) return;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdfJsDoc = await openPdfJsDoc(bytes);
    toImgState.fileName = file.name;
    toImgState.bytes = bytes;
    toImgState.numPages = pdfJsDoc.numPages;
    toImgState.rendered = [];
    await pdfJsDoc.destroy();

    toImgDropzone.classList.add('hidden');
    toImgWorkspace.classList.remove('hidden');
    document.getElementById('toImgFileSummary').innerHTML = `
      <div><strong>${escapeHtml(file.name)}</strong> <span class="muted-meta">· 共 ${toImgState.numPages} 页 · ${formatBytes(bytes.length)}</span></div>
      <span class="badge-emerald">点击下方按钮立即高清导出</span>
    `;
    document.getElementById('toImgRange').value = '';
    await renderToImgPages();
  } catch (err) {
    console.error(err);
    showToast(`打开 PDF 失败：${err.message}`, true);
  }
}

function getToImgTargetPages() {
  const raw = document.getElementById('toImgRange').value.trim();
  if (!raw) return Array.from({ length: toImgState.numPages }, (_, i) => i + 1);
  const { pages, error } = parsePageRange(raw, toImgState.numPages);
  if (error) {
    showToast(error, true);
    return null;
  }
  return pages;
}

async function renderToImgPages() {
  if (!toImgState.bytes) return [];
  const targetPages = getToImgTargetPages();
  if (!targetPages) return [];

  const scale = parseFloat(document.getElementById('toImgScale').value) || 2;
  const mime = toImgFormat.value;
  const ext = mime === 'image/jpeg' ? 'jpg' : 'png';
  const quality = parseInt(toImgQuality.value, 10) / 100;

  const progWrap = document.getElementById('toImgProgress');
  const progFill = document.getElementById('toImgProgressFill');
  const progText = document.getElementById('toImgProgressText');
  progWrap.classList.remove('hidden');

  const grid = document.getElementById('toImgGrid');
  grid.innerHTML = '';
  toImgState.rendered = [];

  const pdfJsDoc = await openPdfJsDoc(toImgState.bytes);
  try {
    for (let i = 0; i < targetPages.length; i++) {
      const p = targetPages[i];
      progFill.style.width = `${Math.round(((i + 1) / targetPages.length) * 100)}%`;
      progText.textContent = `正在本地渲染第 ${p} 页（${i + 1}/${targetPages.length}）...`;

      const { canvas, width, height } = await renderPdfPageToCanvas(pdfJsDoc, p, scale);
      const blob = await new Promise((res) => canvas.toBlob(res, mime, quality));
      const imgBytes = new Uint8Array(await blob.arrayBuffer());
      const dataUrl = canvas.toDataURL(mime, quality);

      const entry = { pageNum: p, width, height, bytes: imgBytes, dataUrl, ext, mime };
      toImgState.rendered.push(entry);

      const card = document.createElement('div');
      card.className = 'img-result-card';
      card.innerHTML = `
        <img src="${dataUrl}" alt="第 ${p} 页高清预览" />
        <div class="img-result-meta">
          <strong>第 ${p} 页</strong>
          <span>${width}×${height} px · ${formatBytes(imgBytes.length)}</span>
        </div>
        <button type="button" class="btn btn-secondary btn-sm full-width">下载单页 ${ext.toUpperCase()}</button>
      `;
      card.querySelector('button').addEventListener('click', () => {
        triggerDownload(entry.bytes, `${stripExt(toImgState.fileName)}_第${String(p).padStart(2, '0')}页.${ext}`, mime);
      });
      grid.appendChild(card);
    }
  } finally {
    await pdfJsDoc.destroy();
    progWrap.classList.add('hidden');
  }

  return toImgState.rendered;
}

document.getElementById('toImgRenderBtn').addEventListener('click', async () => {
  const list = await renderToImgPages();
  if (list.length) showToast(`已渲染 ${list.length} 页高清预览图`);
});

document.getElementById('toImgZipBtn').addEventListener('click', async () => {
  const list = await renderToImgPages();
  if (!list.length) return;
  const baseName = stripExt(toImgState.fileName);
  const zipEntries = {};
  for (const item of list) {
    zipEntries[`${baseName}_第${String(item.pageNum).padStart(2, '0')}页.${item.ext}`] = item.bytes;
  }
  const zipped = fflate.zipSync(zipEntries, { level: 3 });
  triggerDownload(zipped, `${baseName}_高清图片包.zip`, 'application/zip');
  showToast(`已打包 ${list.length} 张高清图（${formatBytes(zipped.length)}）`);
});

document.getElementById('toImgLongBtn').addEventListener('click', async () => {
  const list = await renderToImgPages();
  if (!list.length) return;
  const mime = toImgFormat.value;
  const ext = mime === 'image/jpeg' ? 'jpg' : 'png';
  const quality = parseInt(toImgQuality.value, 10) / 100;
  const gap = 16;

  // Load rendered images to stitch vertically with safe max-height guard
  const loadedImgs = await Promise.all(list.map((item) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = item.dataUrl;
  })));

  const rawMaxW = Math.max(...loadedImgs.map((im) => im.width));
  const rawTotalH = loadedImgs.reduce((sum, im) => sum + im.height, 0) + gap * (loadedImgs.length - 1);
  const maxSafeH = 15000;
  const ratio = rawTotalH > maxSafeH ? maxSafeH / rawTotalH : 1;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(rawMaxW * ratio));
  outCanvas.height = Math.max(1, Math.round(rawTotalH * ratio));
  const ctx = outCanvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

  let y = 0;
  for (const im of loadedImgs) {
    const drawW = Math.round(im.width * ratio);
    const drawH = Math.round(im.height * ratio);
    const x = Math.round((outCanvas.width - drawW) / 2);
    ctx.drawImage(im, x, y, drawW, drawH);
    y += drawH + Math.round(gap * ratio);
  }

  const blob = await new Promise((res) => outCanvas.toBlob(res, mime, quality));
  const outBytes = new Uint8Array(await blob.arrayBuffer());
  triggerDownload(outBytes, `${stripExt(toImgState.fileName)}_高清长图.${ext}`, mime);
  showToast(`高清长图拼接完成（${outCanvas.width}×${outCanvas.height} px，${formatBytes(outBytes.length)}）`);
});

document.getElementById('toImgClearBtn').addEventListener('click', () => {
  toImgState.bytes = null;
  toImgState.rendered = [];
  toImgDropzone.classList.remove('hidden');
  toImgWorkspace.classList.add('hidden');
});

// ==================== MODULE 4: IMAGES / INVOICES TO A4 PDF ====================
const img2PdfState = {
  items: [], // { uid, name, dataUrl, width, height, size, rotation }
  nextUid: 1,
};

const img2PdfDropzone = document.getElementById('img2PdfDropzone');
const img2PdfFileInput = document.getElementById('img2PdfFileInput');
const img2PdfWorkspace = document.getElementById('img2PdfWorkspace');
const img2PdfGrid = document.getElementById('img2PdfGrid');

bindDropzone(img2PdfDropzone, img2PdfFileInput, handleImg2PdfFiles);
document.getElementById('img2PdfAddMoreBtn').addEventListener('click', () => img2PdfFileInput.click());

async function handleImg2PdfFiles(files) {
  const imgs = files.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(f.name));
  if (!imgs.length) {
    showToast('请选择 PNG / JPG / WebP 格式图片', true);
    return;
  }

  for (const file of imgs) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const dims = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve({ width: im.naturalWidth, height: im.naturalHeight });
      im.onerror = reject;
      im.src = dataUrl;
    });
    img2PdfState.items.push({
      uid: img2PdfState.nextUid++,
      name: file.name,
      dataUrl,
      width: dims.width,
      height: dims.height,
      size: file.size,
      rotation: 0,
    });
  }
  renderImg2PdfUI();
}

function renderImg2PdfUI() {
  const has = img2PdfState.items.length > 0;
  img2PdfDropzone.classList.toggle('hidden', has);
  img2PdfWorkspace.classList.toggle('hidden', !has);
  document.getElementById('img2PdfCountBadge').textContent = `已导入 ${img2PdfState.items.length} 张图`;
  if (!has) return;

  img2PdfGrid.innerHTML = '';
  img2PdfState.items.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'page-card';
    card.innerHTML = `
      <div class="page-card-head">
        <span class="page-num-pill">#${idx + 1}</span>
        <span class="muted-meta" title="${escapeHtml(item.name)}">${item.width}×${item.height}</span>
      </div>
      <div class="page-canvas-wrap">
        <img src="${item.dataUrl}" alt="${escapeHtml(item.name)}" style="transform: rotate(${item.rotation}deg);" />
      </div>
      <div class="page-card-actions">
        <button type="button" class="mini-act-btn" data-act="left">←</button>
        <button type="button" class="mini-act-btn" data-act="right">→</button>
        <button type="button" class="mini-act-btn" data-act="rotate">↻90°</button>
        <button type="button" class="mini-act-btn danger" data-act="delete">✕</button>
      </div>
    `;
    card.querySelectorAll('.mini-act-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        if (act === 'left' && idx > 0) {
          [img2PdfState.items[idx - 1], img2PdfState.items[idx]] = [img2PdfState.items[idx], img2PdfState.items[idx - 1]];
        } else if (act === 'right' && idx < img2PdfState.items.length - 1) {
          [img2PdfState.items[idx + 1], img2PdfState.items[idx]] = [img2PdfState.items[idx], img2PdfState.items[idx + 1]];
        } else if (act === 'rotate') {
          item.rotation = (item.rotation + 90) % 360;
        } else if (act === 'delete') {
          img2PdfState.items.splice(idx, 1);
        }
        renderImg2PdfUI();
      });
    });
    img2PdfGrid.appendChild(card);
  });
}

async function normalizeImageToPngBytes(item) {
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = item.dataUrl;
  });
  const rotated90 = item.rotation === 90 || item.rotation === 270;
  const w = rotated90 ? img.naturalHeight : img.naturalWidth;
  const h = rotated90 ? img.naturalWidth : img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.rotate((item.rotation * Math.PI) / 180);
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.94));
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: w, height: h };
}

document.getElementById('img2PdfExportBtn').addEventListener('click', async () => {
  if (!img2PdfState.items.length) return;
  const btn = document.getElementById('img2PdfExportBtn');
  btn.disabled = true;
  btn.textContent = '正在合成标准 PDF...';
  try {
    const pageSizeOpt = document.getElementById('img2PdfPageSize').value;
    const layoutOpt = document.getElementById('img2PdfLayout').value;
    const margin = parseFloat(document.getElementById('img2PdfMargin').value) || 0;
    const pdfDoc = await PDFLib.PDFDocument.create();

    const embeddedList = [];
    for (const item of img2PdfState.items) {
      const norm = await normalizeImageToPngBytes(item);
      const pdfImg = await pdfDoc.embedJpg(norm.bytes);
      embeddedList.push({ pdfImg, width: norm.width, height: norm.height });
    }

    if (pageSizeOpt === 'fit-image') {
      for (const entry of embeddedList) {
        const page = pdfDoc.addPage([entry.width, entry.height]);
        page.drawImage(entry.pdfImg, { x: 0, y: 0, width: entry.width, height: entry.height });
      }
    } else {
      const [pw, ph] = pageSizeOpt === 'a4-landscape' ? [841.89, 595.28] : [595.28, 841.89];
      if (layoutOpt === 'double') {
        const slotGap = 20;
        const availW = Math.max(40, pw - margin * 2);
        const slotH = Math.max(40, (ph - margin * 2 - slotGap) / 2);

        for (let i = 0; i < embeddedList.length; i += 2) {
          const page = pdfDoc.addPage([pw, ph]);
          const topEntry = embeddedList[i];
          const botEntry = embeddedList[i + 1];

          const drawInBox = (entry, boxY) => {
            const scale = Math.min(availW / entry.width, slotH / entry.height);
            const dw = entry.width * scale;
            const dh = entry.height * scale;
            const dx = margin + (availW - dw) / 2;
            const dy = boxY + (slotH - dh) / 2;
            page.drawImage(entry.pdfImg, { x: dx, y: dy, width: dw, height: dh });
          };

          drawInBox(topEntry, margin + slotH + slotGap);
          if (botEntry) drawInBox(botEntry, margin);
        }
      } else {
        const availW = Math.max(40, pw - margin * 2);
        const availH = Math.max(40, ph - margin * 2);
        for (const entry of embeddedList) {
          const page = pdfDoc.addPage([pw, ph]);
          const scale = Math.min(availW / entry.width, availH / entry.height);
          const dw = entry.width * scale;
          const dh = entry.height * scale;
          const dx = margin + (availW - dw) / 2;
          const dy = margin + (availH - dh) / 2;
          page.drawImage(entry.pdfImg, { x: dx, y: dy, width: dw, height: dh });
        }
      }
    }

    scrubPdfDocMetadataInPlace(pdfDoc);
    const outBytes = await pdfDoc.save({ updateFieldAppearances: false });
    let name = document.getElementById('img2PdfOutputName').value.trim() || '报销发票合集_A4标准.pdf';
    if (!name.toLowerCase().endsWith('.pdf')) name += '.pdf';
    triggerDownload(outBytes, name, 'application/pdf');
    showToast(`已合成 ${pdfDoc.getPageCount()} 页 PDF（${formatBytes(outBytes.length)}）`);
  } catch (err) {
    console.error(err);
    showToast(`合成 PDF 失败：${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '一键合成标准 A4 PDF';
  }
});

document.getElementById('img2PdfClearBtn').addEventListener('click', () => {
  img2PdfState.items = [];
  renderImg2PdfUI();
});

// ==================== MODULE 5: CHINESE ANTI-GARBLED WATERMARK ====================
const wmState = {
  fileName: '',
  bytes: null,
  pdfJsDoc: null,
  numPages: 0,
  currentPage: 1,
  color: '#DC2626',
};

const wmDropzone = document.getElementById('wmDropzone');
const wmFileInput = document.getElementById('wmFileInput');
const wmWorkspace = document.getElementById('wmWorkspace');

bindDropzone(wmDropzone, wmFileInput, (files) => handleWmFile(files[0]));

function getWmConfig() {
  let text = document.getElementById('wmTextInput').value.trim() || '仅供核验使用，他用无效';
  if (document.getElementById('wmAppendDate').checked) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    text = `${text} ${y}-${m}-${d}`;
  }
  return {
    text,
    color: wmState.color,
    opacity: parseInt(document.getElementById('wmOpacity').value, 10) / 100,
    fontSize: parseInt(document.getElementById('wmFontSize').value, 10),
    angleDeg: parseInt(document.getElementById('wmAngle').value, 10),
    density: document.getElementById('wmDensity').value,
  };
}

/**
 * Draws crisp Chinese diagonal tiled watermark onto a transparent canvas of arbitrary size.
 * Used identically for live WYSIWYG overlay AND high-res PDF PNG embedding (zero font-encoding crashes!).
 */
function drawWatermarkOnCanvas(canvas, width, height, cfg, dpiScale = 1) {
  canvas.width = Math.max(1, Math.round(width * dpiScale));
  canvas.height = Math.max(1, Math.round(height * dpiScale));
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.scale(dpiScale, dpiScale);
  ctx.globalAlpha = cfg.opacity;
  ctx.fillStyle = cfg.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Scale font proportionally relative to A4 width (595pt) so preview & PDF match 1:1
  const scaledFont = Math.max(10, cfg.fontSize * (width / 595));
  ctx.font = `700 ${scaledFont.toFixed(1)}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`;

  const rad = (cfg.angleDeg * Math.PI) / 180;

  if (cfg.density === 'center') {
    ctx.translate(width / 2, height / 2);
    ctx.rotate(rad);
    const bigFont = scaledFont * 1.85;
    ctx.font = `800 ${bigFont.toFixed(1)}px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`;
    ctx.fillText(cfg.text, 0, 0);
    ctx.restore();
    return;
  }

  const gridMap = {
    sparse: { cols: 2, rows: 3 },
    medium: { cols: 3, rows: 4 },
    dense: { cols: 4, rows: 6 },
  };
  const { cols, rows } = gridMap[cfg.density] || gridMap.medium;
  const stepX = width / cols;
  const stepY = height / rows;

  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const offsetX = r % 2 === 1 ? stepX * 0.5 : 0;
      const cx = c * stepX + offsetX;
      const cy = r * stepY + stepY * 0.35;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rad);
      ctx.fillText(cfg.text, 0, 0);
      ctx.restore();
    }
  }
  ctx.restore();
}

async function handleWmFile(file) {
  if (!file) return;
  try {
    if (wmState.pdfJsDoc) {
      await wmState.pdfJsDoc.destroy();
      wmState.pdfJsDoc = null;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdfJsDoc = await openPdfJsDoc(bytes);
    wmState.fileName = file.name;
    wmState.bytes = bytes;
    wmState.pdfJsDoc = pdfJsDoc;
    wmState.numPages = pdfJsDoc.numPages;
    wmState.currentPage = 1;

    wmDropzone.classList.add('hidden');
    wmWorkspace.classList.remove('hidden');
    document.getElementById('wmFileName').textContent = file.name;
    document.getElementById('wmFileMeta').textContent = `${pdfJsDoc.numPages} 页 · ${formatBytes(bytes.length)}`;

    await renderWmThumbStrip();
    await renderWmMainPreview();
  } catch (err) {
    console.error(err);
    showToast(`打开水印目标 PDF 失败：${err.message}`, true);
  }
}

async function renderWmThumbStrip() {
  const strip = document.getElementById('wmThumbStrip');
  strip.innerHTML = '';
  const maxThumbs = Math.min(wmState.numPages, 24);
  for (let p = 1; p <= maxThumbs; p++) {
    const item = document.createElement('div');
    item.className = `wm-mini-thumb${p === wmState.currentPage ? ' active' : ''}`;
    item.dataset.page = String(p);
    const { canvas } = await renderPdfPageToCanvas(wmState.pdfJsDoc, p, 0.22);
    item.appendChild(canvas);
    const label = document.createElement('span');
    label.textContent = `第 ${p} 页`;
    item.appendChild(label);
    item.addEventListener('click', () => {
      wmState.currentPage = p;
      renderWmMainPreview();
    });
    strip.appendChild(item);
  }
}

async function renderWmMainPreview() {
  if (!wmState.pdfJsDoc) return;
  const baseCanvas = document.getElementById('wmBaseCanvas');
  const overlayCanvas = document.getElementById('wmOverlayCanvas');
  await renderPdfPageToCanvas(wmState.pdfJsDoc, wmState.currentPage, 1.0, baseCanvas);

  document.getElementById('wmPageIndicator').textContent = `第 ${wmState.currentPage} / ${wmState.numPages} 页`;
  document.getElementById('wmPrevPageBtn').disabled = wmState.currentPage <= 1;
  document.getElementById('wmNextPageBtn').disabled = wmState.currentPage >= wmState.numPages;

  document.querySelectorAll('#wmThumbStrip .wm-mini-thumb').forEach((el) => {
    el.classList.toggle('active', parseInt(el.dataset.page, 10) === wmState.currentPage);
  });

  drawWatermarkOnCanvas(overlayCanvas, baseCanvas.width, baseCanvas.height, getWmConfig(), 1);
}

function refreshWmOverlayOnly() {
  if (!wmState.pdfJsDoc) return;
  const baseCanvas = document.getElementById('wmBaseCanvas');
  const overlayCanvas = document.getElementById('wmOverlayCanvas');
  drawWatermarkOnCanvas(overlayCanvas, baseCanvas.width, baseCanvas.height, getWmConfig(), 1);
}

document.getElementById('wmPrevPageBtn').addEventListener('click', () => {
  if (wmState.currentPage > 1) {
    wmState.currentPage--;
    renderWmMainPreview();
  }
});

document.getElementById('wmNextPageBtn').addEventListener('click', () => {
  if (wmState.currentPage < wmState.numPages) {
    wmState.currentPage++;
    renderWmMainPreview();
  }
});

document.querySelectorAll('#wmPresets .preset-pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#wmPresets .preset-pill').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('wmTextInput').value = btn.dataset.text;
    refreshWmOverlayOnly();
  });
});

document.querySelectorAll('.color-swatch').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    wmState.color = btn.dataset.color;
    document.getElementById('wmColorPicker').value = wmState.color;
    refreshWmOverlayOnly();
  });
});

document.getElementById('wmColorPicker').addEventListener('input', (e) => {
  wmState.color = e.target.value;
  document.querySelectorAll('.color-swatch').forEach((b) => b.classList.remove('active'));
  refreshWmOverlayOnly();
});

['wmTextInput', 'wmAppendDate', 'wmDensity'].forEach((id) => {
  document.getElementById(id).addEventListener('input', refreshWmOverlayOnly);
  document.getElementById(id).addEventListener('change', refreshWmOverlayOnly);
});

document.getElementById('wmOpacity').addEventListener('input', (e) => {
  document.getElementById('wmOpacityVal').textContent = `${e.target.value}%`;
  refreshWmOverlayOnly();
});
document.getElementById('wmFontSize').addEventListener('input', (e) => {
  document.getElementById('wmFontSizeVal').textContent = `${e.target.value} px`;
  refreshWmOverlayOnly();
});
document.getElementById('wmAngle').addEventListener('input', (e) => {
  document.getElementById('wmAngleVal').textContent = `${e.target.value}°`;
  refreshWmOverlayOnly();
});

document.getElementById('wmExportBtn').addEventListener('click', async () => {
  if (!wmState.bytes) return;
  const btn = document.getElementById('wmExportBtn');
  btn.disabled = true;
  btn.textContent = '正在嵌入防盗中文水印...';
  try {
    const cfg = getWmConfig();
    const pdfDoc = await PDFLib.PDFDocument.load(wmState.bytes, { updateMetadata: false });
    const pages = pdfDoc.getPages();

    // Cache PNG watermark overlays by page dimensions so identical A4 pages embed only once!
    const embedCache = new Map();
    const offCanvas = document.createElement('canvas');

    for (const page of pages) {
      const { width, height } = page.getSize();
      const key = `${Math.round(width)}x${Math.round(height)}`;
      let wmImg = embedCache.get(key);
      if (!wmImg) {
        drawWatermarkOnCanvas(offCanvas, width, height, cfg, 2);
        const blob = await new Promise((res) => offCanvas.toBlob(res, 'image/png'));
        const pngBytes = new Uint8Array(await blob.arrayBuffer());
        wmImg = await pdfDoc.embedPng(pngBytes);
        embedCache.set(key, wmImg);
      }
      page.drawImage(wmImg, { x: 0, y: 0, width, height });
    }

    if (document.getElementById('wmScrubMeta').checked) {
      scrubPdfDocMetadataInPlace(pdfDoc);
    }

    const outBytes = await pdfDoc.save({ updateFieldAppearances: false });
    const filename = `${stripExt(wmState.fileName)}_已加防盗水印.pdf`;
    triggerDownload(outBytes, filename, 'application/pdf');
    showToast(`防盗水印添加完成！共覆盖 ${pages.length} 页（${formatBytes(outBytes.length)}）`);
  } catch (err) {
    console.error(err);
    showToast(`生成水印 PDF 失败：${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '生成并下载防盗水印 PDF';
  }
});

document.getElementById('wmClearBtn').addEventListener('click', async () => {
  if (wmState.pdfJsDoc) {
    await wmState.pdfJsDoc.destroy();
    wmState.pdfJsDoc = null;
  }
  wmState.bytes = null;
  wmDropzone.classList.remove('hidden');
  wmWorkspace.classList.add('hidden');
});

// ==================== MODULE 6: PRIVACY METADATA INSPECTOR & SCRUBBER ====================
const privacyState = {
  fileName: '',
  bytes: null,
  scrubbedBytes: null,
};

const privacyDropzone = document.getElementById('privacyDropzone');
const privacyFileInput = document.getElementById('privacyFileInput');
const privacyWorkspace = document.getElementById('privacyWorkspace');

bindDropzone(privacyDropzone, privacyFileInput, (files) => handlePrivacyFile(files[0]));

function formatDateSafe(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleString('zh-CN', { hour12: false });
  } catch {
    return String(d);
  }
}

async function inspectPdfMetadata(bytes) {
  const doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false });
  const hasXmp = Boolean(doc.catalog && doc.catalog.lookup(PDFLib.PDFName.of('Metadata')));
  const fields = [
    { label: '作者姓名 (Author)', value: doc.getAuthor() || '', level: 'high', tip: '暴露文档作者真实姓名或工号' },
    { label: '制作软件 (Creator)', value: doc.getCreator() || '', level: 'high', tip: '暴露内部办公软件与版本信息' },
    { label: 'PDF 生成引擎 (Producer)', value: doc.getProducer() || '', level: 'med', tip: '暴露导出工具链或系统环境' },
    { label: '文档标题 (Title)', value: doc.getTitle() || '', level: 'med', tip: '可能包含原始内部草稿命名' },
    { label: '主题摘要 (Subject)', value: doc.getSubject() || '', level: 'med', tip: '包含文档内部业务分类描述' },
    { label: '关键词标签 (Keywords)', value: doc.getKeywords() || '', level: 'med', tip: '包含内部检索关键词标签' },
    { label: '原始创建时间 (CreationDate)', value: formatDateSafe(doc.getCreationDate()), level: 'med', tip: '暴露原始起草日期与时区' },
    { label: '最后修改时间 (ModificationDate)', value: formatDateSafe(doc.getModificationDate()), level: 'med', tip: '暴露最后一次编辑时间戳' },
    { label: 'XMP 扩展元数据流', value: hasXmp ? '检测到嵌套 XML 元数据块' : '', level: 'high', tip: '可能潜藏修订历史与设备路径' },
  ];
  const populated = fields.filter((f) => Boolean(f.value));
  const highCount = populated.filter((f) => f.level === 'high').length;
  const score = Math.max(15, 100 - highCount * 20 - (populated.length - highCount) * 8);
  return { fields, populatedCount: populated.length, highCount, score, pageCount: doc.getPageCount() };
}

async function handlePrivacyFile(file) {
  if (!file) return;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const report = await inspectPdfMetadata(bytes);
    privacyState.fileName = file.name;
    privacyState.bytes = bytes;
    privacyState.scrubbedBytes = null;

    privacyDropzone.classList.add('hidden');
    privacyWorkspace.classList.remove('hidden');
    document.getElementById('privacyAfterCard').classList.add('hidden');
    renderPrivacyReport(file.name, bytes.length, report);
  } catch (err) {
    console.error(err);
    showToast(`扫描 PDF 元数据失败：${err.message}`, true);
  }
}

function renderPrivacyReport(fileName, byteLen, report) {
  const ring = document.getElementById('privacyScoreRing');
  ring.textContent = String(report.score);
  ring.classList.remove('risk-high', 'risk-med');

  const headline = document.getElementById('privacyHeadline');
  const subline = document.getElementById('privacySubline');

  if (report.populatedCount === 0) {
    headline.textContent = '隐私安全极佳：未检测到隐藏元数据痕迹';
  } else if (report.highCount > 0 || report.populatedCount >= 4) {
    ring.classList.add('risk-high');
    headline.textContent = `高隐私风险：发现 ${report.populatedCount} 项隐藏元数据信息`;
  } else {
    ring.classList.add('risk-med');
    headline.textContent = `中度隐私风险：发现 ${report.populatedCount} 项文档属性`;
  }
  subline.textContent = `${fileName} · 共 ${report.pageCount} 页 · ${formatBytes(byteLen)}`;

  const tbody = document.getElementById('privacyMetaTableBody');
  tbody.innerHTML = '';
  for (const field of report.fields) {
    const tr = document.createElement('tr');
    const hasVal = Boolean(field.value);
    const badge = hasVal
      ? `<span class="risk-tag ${field.level === 'high' ? 'high' : 'med'}">${field.level === 'high' ? '高风险泄露' : '建议擦除'} · ${field.tip}</span>`
      : `<span class="risk-tag safe">安全 · 无残留</span>`;
    tr.innerHTML = `
      <td><strong>${escapeHtml(field.label)}</strong></td>
      <td>${hasVal ? escapeHtml(field.value) : '<span class="meta-empty">（空）</span>'}</td>
      <td>${badge}</td>
    `;
    tbody.appendChild(tr);
  }
}

document.getElementById('privacyScrubBtn').addEventListener('click', async () => {
  if (!privacyState.bytes) return;
  const btn = document.getElementById('privacyScrubBtn');
  btn.disabled = true;
  btn.textContent = '正在彻底擦除并二次复检...';
  try {
    const doc = await PDFLib.PDFDocument.load(privacyState.bytes, { updateMetadata: false });
    scrubPdfDocMetadataInPlace(doc);
    const outBytes = await doc.save({ updateFieldAppearances: false });
    privacyState.scrubbedBytes = outBytes;

    // Forensic re-verification in memory!
    const afterReport = await inspectPdfMetadata(outBytes);
    renderPrivacyReport(`${stripExt(privacyState.fileName)}_已擦除隐私.pdf`, outBytes.length, afterReport);

    const afterCard = document.getElementById('privacyAfterCard');
    afterCard.classList.remove('hidden');
    document.getElementById('privacyAfterSummary').textContent =
      `擦除完成并通过二次解析校验：剩余敏感字段 ${afterReport.populatedCount} 项（安全分 ${afterReport.score}/100）`;

    const filename = `${stripExt(privacyState.fileName)}_隐私已擦除.pdf`;
    triggerDownload(outBytes, filename, 'application/pdf');
    showToast(`全部元数据已彻底擦除！剩余风险项：${afterReport.populatedCount}`);
  } catch (err) {
    console.error(err);
    showToast(`擦除失败：${err.message}`, true);
  } finally {
    btn.disabled = false;
    btn.textContent = '一键彻底擦除全部隐私元数据并导出';
  }
});

document.getElementById('privacyRedownloadBtn').addEventListener('click', () => {
  if (!privacyState.scrubbedBytes) return;
  triggerDownload(privacyState.scrubbedBytes, `${stripExt(privacyState.fileName)}_隐私已擦除.pdf`, 'application/pdf');
});

document.getElementById('privacyClearBtn').addEventListener('click', () => {
  privacyState.bytes = null;
  privacyState.scrubbedBytes = null;
  privacyDropzone.classList.remove('hidden');
  privacyWorkspace.classList.add('hidden');
});

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Signal readiness for verification harness
window.__PDF_STUDIO_READY__ = true;
