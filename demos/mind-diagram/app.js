(() => {
  'use strict';

  const {
    MindMap,
    transformMarkdownTo,
    transformToMarkdown,
  } = window.MiaotuMindMap;
  const {
    Transformer,
    Markmap,
    deriveOptions,
    globalCSS: MARKMAP_GLOBAL_CSS,
    fflate,
  } = window.MiaotuMarkmap;
  const mermaid = window.mermaid;
  const TEMPLATES = window.MIAOTU_TEMPLATES;

  const FONT_STACK = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  // ==================== Toast Utility ====================
  let toastTimer = null;
  function showToast(msg, type = 'default') {
    const el = document.getElementById('toastBox');
    el.textContent = msg;
    el.className = 'toast-box show' + (type === 'error' ? ' error' : type === 'success' ? ' success' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 2600);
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

  function downloadText(text, filename, mime = 'text/plain;charset=utf-8') {
    downloadBlob(new Blob([text], { type: mime }), filename);
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => document.body.removeChild(a), 150);
  }

  // ==================== Universal High-DPI SVG -> PNG Converter ====================
  function svgStringToPngDataUrl(svgString, width, height, scale = 2, bgColor = '#ffffff') {
    return new Promise((resolve, reject) => {
      const w = Math.max(100, Math.ceil(width));
      const h = Math.max(100, Math.ceil(height));
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = Math.ceil(w * scale);
          canvas.height = Math.ceil(h * scale);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = bgColor || '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.scale(scale, scale);
          ctx.drawImage(img, 0, 0, w, h);
          const pngUrl = canvas.toDataURL('image/png');
          resolve(pngUrl);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = (e) => reject(new Error('SVG 光栅化失败'));
      const encoded = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
      img.src = encoded;
    });
  }

  function serializeCleanSvg(svgEl, extraCss = '', pad = 28) {
    const clone = svgEl.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

    let bbox;
    try {
      const g = svgEl.querySelector('g');
      bbox = g ? g.getBBox() : svgEl.getBBox();
    } catch {
      bbox = { x: 0, y: 0, width: svgEl.clientWidth || 1000, height: svgEl.clientHeight || 680 };
    }
    const vbAttr = svgEl.getAttribute('viewBox');
    let vx, vy, vw, vh;
    if (vbAttr && (!bbox || bbox.width === 0)) {
      const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
      [vx, vy, vw, vh] = parts;
    } else if (bbox && bbox.width > 0 && bbox.height > 0) {
      vx = bbox.x - pad;
      vy = bbox.y - pad;
      vw = bbox.width + pad * 2;
      vh = bbox.height + pad * 2;
    } else {
      vx = 0;
      vy = 0;
      vw = svgEl.clientWidth || 1000;
      vh = svgEl.clientHeight || 680;
    }

    // For markmap, clear zoom transform on inner <g> so exported SVG shows entire tree unclipped
    const firstG = clone.querySelector('g');
    if (firstG && svgEl.id === 'markmapSvg') {
      firstG.removeAttribute('transform');
    }

    clone.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh}`);
    clone.setAttribute('width', `${Math.ceil(vw)}`);
    clone.setAttribute('height', `${Math.ceil(vh)}`);

    if (extraCss) {
      const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      styleEl.textContent = extraCss;
      clone.insertBefore(styleEl, clone.firstChild);
    }

    const xml = new XMLSerializer().serializeToString(clone);
    return { svgString: xml, width: Math.ceil(vw), height: Math.ceil(vh) };
  }

  // ==================== TAB 1: 自由视觉思维导图 (simple-mind-map) ====================
  const CUSTOM_THEMES = {
    indigoPro: {
      backgroundColor: '#f8fafc',
      lineColor: '#3b82f6',
      lineWidth: 2.5,
      lineStyle: 'curve',
      rootLineKeepSameInCurve: true,
      paddingX: 16,
      paddingY: 9,
      root: {
        fillColor: '#1e3a8a',
        color: '#ffffff',
        borderColor: '#1e40af',
        borderWidth: 0,
        borderRadius: 10,
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      second: {
        fillColor: '#eff6ff',
        color: '#1e3a8a',
        borderColor: '#3b82f6',
        borderWidth: 1.5,
        borderRadius: 8,
        fontSize: 15,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      node: {
        fillColor: '#ffffff',
        color: '#1e293b',
        borderColor: '#cbd5e1',
        borderWidth: 1,
        borderRadius: 6,
        fontSize: 13.5,
        fontFamily: FONT_STACK,
      },
    },
    emeraldFresh: {
      backgroundColor: '#f5fbf8',
      lineColor: '#10b981',
      lineWidth: 2.4,
      lineStyle: 'curve',
      rootLineKeepSameInCurve: true,
      paddingX: 16,
      paddingY: 9,
      root: {
        fillColor: '#065f46',
        color: '#ffffff',
        borderColor: '#047857',
        borderWidth: 0,
        borderRadius: 10,
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      second: {
        fillColor: '#ecfdf5',
        color: '#065f46',
        borderColor: '#10b981',
        borderWidth: 1.5,
        borderRadius: 8,
        fontSize: 15,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      node: {
        fillColor: '#ffffff',
        color: '#1f2937',
        borderColor: '#a7f3d0',
        borderWidth: 1,
        borderRadius: 6,
        fontSize: 13.5,
        fontFamily: FONT_STACK,
      },
    },
    amberExec: {
      backgroundColor: '#fffdf7',
      lineColor: '#d97706',
      lineWidth: 2.4,
      lineStyle: 'curve',
      rootLineKeepSameInCurve: true,
      paddingX: 16,
      paddingY: 9,
      root: {
        fillColor: '#92400e',
        color: '#ffffff',
        borderColor: '#b45309',
        borderWidth: 0,
        borderRadius: 10,
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      second: {
        fillColor: '#fef3c7',
        color: '#78350f',
        borderColor: '#f59e0b',
        borderWidth: 1.5,
        borderRadius: 8,
        fontSize: 15,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      node: {
        fillColor: '#ffffff',
        color: '#292524',
        borderColor: '#fde68a',
        borderWidth: 1,
        borderRadius: 6,
        fontSize: 13.5,
        fontFamily: FONT_STACK,
      },
    },
    midnightDark: {
      backgroundColor: '#0f172a',
      lineColor: '#38bdf8',
      lineWidth: 2.5,
      lineStyle: 'curve',
      rootLineKeepSameInCurve: true,
      paddingX: 16,
      paddingY: 9,
      root: {
        fillColor: '#2563eb',
        color: '#ffffff',
        borderColor: '#60a5fa',
        borderWidth: 1.5,
        borderRadius: 10,
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      second: {
        fillColor: '#1e293b',
        color: '#e2e8f0',
        borderColor: '#38bdf8',
        borderWidth: 1.5,
        borderRadius: 8,
        fontSize: 15,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      node: {
        fillColor: '#1e293b',
        color: '#cbd5e1',
        borderColor: '#334155',
        borderWidth: 1,
        borderRadius: 6,
        fontSize: 13.5,
        fontFamily: FONT_STACK,
      },
    },
    coralEnergy: {
      backgroundColor: '#fff9f8',
      lineColor: '#f43f5e',
      lineWidth: 2.4,
      lineStyle: 'curve',
      rootLineKeepSameInCurve: true,
      paddingX: 16,
      paddingY: 9,
      root: {
        fillColor: '#be123c',
        color: '#ffffff',
        borderColor: '#e11d48',
        borderWidth: 0,
        borderRadius: 10,
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      second: {
        fillColor: '#fff1f2',
        color: '#9f1239',
        borderColor: '#fb7185',
        borderWidth: 1.5,
        borderRadius: 8,
        fontSize: 15,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      node: {
        fillColor: '#ffffff',
        color: '#1e293b',
        borderColor: '#fecdd3',
        borderWidth: 1,
        borderRadius: 6,
        fontSize: 13.5,
        fontFamily: FONT_STACK,
      },
    },
    minimalInk: {
      backgroundColor: '#ffffff',
      lineColor: '#334155',
      lineWidth: 2,
      lineStyle: 'straight',
      lineRadius: 6,
      paddingX: 15,
      paddingY: 8,
      root: {
        fillColor: '#0f172a',
        color: '#ffffff',
        borderColor: '#0f172a',
        borderWidth: 0,
        borderRadius: 6,
        fontSize: 18,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      second: {
        fillColor: '#f1f5f9',
        color: '#0f172a',
        borderColor: '#475569',
        borderWidth: 1.2,
        borderRadius: 6,
        fontSize: 14.5,
        fontWeight: 'bold',
        fontFamily: FONT_STACK,
      },
      node: {
        fillColor: '#ffffff',
        color: '#1e293b',
        borderColor: '#cbd5e1',
        borderWidth: 1,
        borderRadius: 5,
        fontSize: 13,
        fontFamily: FONT_STACK,
      },
    },
  };

  for (const [name, cfg] of Object.entries(CUSTOM_THEMES)) {
    MindMap.defineTheme(name, cfg);
  }

  let mindMap = null;
  let activeNodes = [];
  let currentMmTheme = 'indigoPro';
  let rainbowEnabled = true;
  let activeMmTemplateId = TEMPLATES.mindmap[0].id;

  const RAINBOW_COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#e11d48', '#0284c7'];

  function initMindMap() {
    const container = document.getElementById('mindMapContainer');
    const firstTpl = TEMPLATES.mindmap[0];
    mindMap = new MindMap({
      el: container,
      data: JSON.parse(JSON.stringify(firstTpl.data)),
      layout: firstTpl.layout,
      theme: firstTpl.theme,
      fit: false,
      mousewheelAction: 'zoom',
      enableFreeDrag: false,
      minExportImgCanvasScale: 2,
      exportPaddingX: 36,
      exportPaddingY: 36,
      initRootNodePosition: ['center', 'center'],
      rainbowLinesConfig: {
        open: true,
        colorsList: RAINBOW_COLORS,
      },
    });

    mindMap.on('node_active', (_, nodeList) => {
      activeNodes = nodeList || [];
      const chip = document.getElementById('mmStatusChip');
      if (activeNodes.length > 0) {
        const label = activeNodes[0].getData('text') || '节点';
        chip.textContent = `已选中「${label.slice(0, 18)}」· Tab 加子节点 · Enter 加同级 · 双击编辑`;
      } else {
        chip.textContent = '就绪 · 单击节点后按 Tab 加子节点，双击改字，滚轮缩放';
      }
    });

    mindMap.on('node_tree_render_end', () => {
      // Fit neatly on initial render once
      if (!mindMap._initialFitted) {
        mindMap._initialFitted = true;
        setTimeout(() => {
          try {
            mindMap.view.fit();
          } catch {}
        }, 60);
      }
    });

    renderMindMapQuickRail();
  }

  function renderMindMapQuickRail() {
    const host = document.getElementById('mmQuickTemplates');
    host.innerHTML = '';
    TEMPLATES.mindmap.forEach((tpl) => {
      const btn = document.createElement('button');
      btn.className = 'rail-card' + (tpl.id === activeMmTemplateId ? ' active' : '');
      btn.innerHTML = `
        <div class="rail-card-head">
          <span class="rail-card-title">${tpl.title}</span>
          <span class="rail-card-tag">${tpl.tag}</span>
        </div>
        <div class="rail-card-desc">${tpl.desc}</div>
      `;
      btn.addEventListener('click', () => loadMindMapTemplate(tpl));
      host.appendChild(btn);
    });
  }

  function loadMindMapTemplate(tpl) {
    activeMmTemplateId = tpl.id;
    currentMmTheme = tpl.theme;
    document.getElementById('mmLayoutSelect').value = tpl.layout;
    document.getElementById('mmThemeSelect').value = tpl.theme;
    mindMap.setLayout(tpl.layout);
    mindMap.setTheme(tpl.theme);
    mindMap.setData(JSON.parse(JSON.stringify(tpl.data)));
    setTimeout(() => {
      try {
        mindMap.view.fit();
      } catch {}
    }, 120);
    renderMindMapQuickRail();
    showToast(`已加载模板：${tpl.title}`, 'success');
  }

  function ensureSelectedNode() {
    if (activeNodes.length > 0) return activeNodes[0];
    if (mindMap && mindMap.renderer && mindMap.renderer.root) {
      mindMap.renderer.root.active();
      return mindMap.renderer.root;
    }
    return null;
  }

  async function exportMindMapSvgData() {
    const svgData = await mindMap.doExport.getSvgData();
    let svgStr = svgData.str || (svgData.node ? svgData.node.svg() : '');
    if (!svgStr.includes('xmlns="http://www.w3.org/2000/svg"')) {
      svgStr = svgStr.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const wMatch = svgStr.match(/width="([0-9.]+)"/);
    const hMatch = svgStr.match(/height="([0-9.]+)"/);
    const width = wMatch ? parseFloat(wMatch[1]) : 1200;
    const height = hMatch ? parseFloat(hMatch[1]) : 800;
    return { svgString: svgStr, width, height };
  }

  // Bind Tab 1 Toolbar Events
  document.getElementById('mmAddChild').addEventListener('click', () => {
    ensureSelectedNode();
    mindMap.execCommand('INSERT_CHILD_NODE');
  });

  document.getElementById('mmAddSibling').addEventListener('click', () => {
    const node = ensureSelectedNode();
    if (node && node.isRoot) {
      mindMap.execCommand('INSERT_CHILD_NODE');
    } else {
      mindMap.execCommand('INSERT_NODE');
    }
  });

  document.getElementById('mmToggleFold').addEventListener('click', () => {
    const node = ensureSelectedNode();
    if (!node) return;
    const cur = node.getData('expand');
    mindMap.execCommand('SET_NODE_EXPAND', node, cur === false ? true : false);
  });

  document.getElementById('mmDeleteNode').addEventListener('click', () => {
    if (activeNodes.length === 0) {
      showToast('请先单击选中要删除的子节点', 'error');
      return;
    }
    mindMap.execCommand('REMOVE_NODE');
  });

  document.getElementById('mmUndo').addEventListener('click', () => mindMap.execCommand('BACK'));
  document.getElementById('mmRedo').addEventListener('click', () => mindMap.execCommand('FORWARD'));

  document.getElementById('mmLayoutSelect').addEventListener('change', (e) => {
    mindMap.setLayout(e.target.value);
    setTimeout(() => mindMap.view.fit(), 120);
  });

  document.getElementById('mmThemeSelect').addEventListener('change', (e) => {
    currentMmTheme = e.target.value;
    mindMap.setTheme(currentMmTheme);
  });

  document.getElementById('mmRainbowBtn').addEventListener('click', (e) => {
    rainbowEnabled = !rainbowEnabled;
    e.currentTarget.classList.toggle('active-toggle', rainbowEnabled);
    mindMap.rainbowLines.updateRainLinesConfig({
      open: rainbowEnabled,
      colorsList: RAINBOW_COLORS,
    });
  });

  document.getElementById('mmZoomIn').addEventListener('click', () => mindMap.view.enlarge());
  document.getElementById('mmZoomOut').addEventListener('click', () => mindMap.view.narrow());
  document.getElementById('mmZoomFit').addEventListener('click', () => mindMap.view.fit());
  document.getElementById('mmExpandAll').addEventListener('click', () => {
    mindMap.execCommand('EXPAND_ALL');
    setTimeout(() => mindMap.view.fit(), 120);
  });
  document.getElementById('mmFoldLevel2').addEventListener('click', () => {
    mindMap.execCommand('UNEXPAND_TO_LEVEL', 2);
    setTimeout(() => mindMap.view.fit(), 120);
  });

  document.getElementById('mmExportJsonBtn').addEventListener('click', () => {
    const data = mindMap.getData(false);
    const title = (data?.data?.text || '秒图思维导图').replace(/[\\/:*?"<>|]/g, '_');
    downloadText(JSON.stringify(data, null, 2), `${title}.json`, 'application/json;charset=utf-8');
    showToast('已导出 JSON 思维导图文件', 'success');
  });

  document.getElementById('mmExportMdBtn').addEventListener('click', () => {
    const data = mindMap.getData(false);
    const md = transformToMarkdown(data);
    const title = (data?.data?.text || '秒图思维导图').replace(/[\\/:*?"<>|]/g, '_');
    downloadText(md, `${title}.md`, 'text/markdown;charset=utf-8');
    showToast('已导出 Markdown 大纲文件', 'success');
  });

  document.getElementById('mmSendToMarkmap').addEventListener('click', () => {
    const data = mindMap.getData(false);
    const md = transformToMarkdown(data);
    document.getElementById('mkInput').value = md;
    switchTab('markmap');
    renderMarkmap();
    showToast('已同步到 AI 大纲交互导图', 'success');
  });

  document.getElementById('mmImportBtn').addEventListener('click', () => {
    document.getElementById('mmFileInput').click();
  });

  document.getElementById('mmFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const txt = await file.text();
      if (file.name.endsWith('.json')) {
        const parsed = JSON.parse(txt);
        const rootData = parsed.root ? parsed.root : parsed;
        mindMap.setData(rootData);
      } else {
        const tree = await transformMarkdownTo(txt);
        mindMap.setData(tree);
      }
      setTimeout(() => mindMap.view.fit(), 120);
      showToast(`已成功导入：${file.name}`, 'success');
    } catch (err) {
      showToast('文件解析失败，请确认格式正确', 'error');
    }
  });

  document.getElementById('mmExportSvgBtn').addEventListener('click', async () => {
    try {
      const { svgString } = await exportMindMapSvgData();
      const title = (mindMap.getData(false)?.data?.text || '秒图思维导图').replace(/[\\/:*?"<>|]/g, '_');
      downloadText(svgString, `${title}.svg`, 'image/svg+xml;charset=utf-8');
      showToast('已导出矢量 SVG 图片', 'success');
    } catch (err) {
      showToast('SVG 导出失败：' + err.message, 'error');
    }
  });

  document.getElementById('mmExportPngBtn').addEventListener('click', async () => {
    try {
      const { svgString, width, height } = await exportMindMapSvgData();
      const bg = CUSTOM_THEMES[currentMmTheme]?.backgroundColor || '#ffffff';
      const pngUrl = await svgStringToPngDataUrl(svgString, width, height, 2, bg);
      const title = (mindMap.getData(false)?.data?.text || '秒图思维导图').replace(/[\\/:*?"<>|]/g, '_');
      downloadDataUrl(pngUrl, `${title}_2x高清.png`);
      showToast('已导出 2x 超清 PNG 图片', 'success');
    } catch (err) {
      showToast('PNG 导出失败：' + err.message, 'error');
    }
  });

  // ==================== TAB 2: AI 大纲秒变导图 (Markmap) ====================
  const markmapTransformer = new Transformer();
  let markmapInstance = null;
  let markmapLastRoot = null;

  const MARKMAP_PALETTES = {
    business: ['#1d4ed8', '#0284c7', '#0f766e', '#4f46e5', '#0369a1', '#2563eb'],
    vivid: ['#2563eb', '#059669', '#d97706', '#e11d48', '#7c3aed', '#0891b2'],
    forest: ['#047857', '#0d9488', '#15803d', '#0284c7', '#0f766e', '#65a30d'],
    warm: ['#b45309', '#d97706', '#dc2626', '#9333ea', '#0369a1', '#ea580c'],
  };

  function initMarkmapUI() {
    const sel = document.getElementById('mkTemplateSelect');
    sel.innerHTML = '';
    TEMPLATES.markmap.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      opt.textContent = `${tpl.title}（${tpl.category}）`;
      sel.appendChild(opt);
    });
    document.getElementById('mkInput').value = TEMPLATES.markmap[0].content;
  }

  function countMarkmapNodes(node) {
    if (!node) return 0;
    let c = 1;
    if (node.children) {
      for (const ch of node.children) c += countMarkmapNodes(ch);
    }
    return c;
  }

  function renderMarkmap(expandLevel = -1) {
    const md = document.getElementById('mkInput').value || '# 空白大纲\n- 请输入内容';
    const svg = document.getElementById('markmapSvg');
    const paletteKey = document.getElementById('mkPaletteSelect').value;
    const colors = MARKMAP_PALETTES[paletteKey] || MARKMAP_PALETTES.business;

    const { root } = markmapTransformer.transform(md);
    markmapLastRoot = root;

    const lines = md.split('\n').filter((l) => l.trim()).length;
    const nodeCount = countMarkmapNodes(root);
    document.getElementById('mkStats').textContent = `${lines} 行 · ${nodeCount} 个导图节点`;

    const opts = deriveOptions({
      color: colors,
      colorFreezeLevel: 2,
      duration: 280,
      maxWidth: 320,
      paddingX: 14,
      spacingHorizontal: 78,
      spacingVertical: 7,
      initialExpandLevel: expandLevel,
    });

    if (!markmapInstance) {
      markmapInstance = Markmap.create(svg, opts, root);
    } else {
      markmapInstance.setOptions(opts);
      markmapInstance.setData(root);
    }
    setTimeout(() => {
      try {
        markmapInstance.fit();
      } catch {}
    }, 80);
  }

  let mkDebounce = null;
  document.getElementById('mkInput').addEventListener('input', () => {
    clearTimeout(mkDebounce);
    mkDebounce = setTimeout(() => renderMarkmap(-1), 150);
  });

  document.getElementById('mkTemplateSelect').addEventListener('change', (e) => {
    const tpl = TEMPLATES.markmap.find((t) => t.id === e.target.value);
    if (!tpl) return;
    document.getElementById('mkInput').value = tpl.content;
    renderMarkmap(-1);
    showToast(`已加载大纲模板：${tpl.title}`, 'success');
  });

  document.getElementById('mkPaletteSelect').addEventListener('change', () => renderMarkmap(-1));
  document.getElementById('mkFitBtn').addEventListener('click', () => markmapInstance && markmapInstance.fit());
  document.getElementById('mkZoomIn').addEventListener('click', () => markmapInstance && markmapInstance.rescale(1.25));
  document.getElementById('mkZoomOut').addEventListener('click', () => markmapInstance && markmapInstance.rescale(0.8));
  document.getElementById('mkExpandAll').addEventListener('click', () => renderMarkmap(-1));
  document.getElementById('mkCollapseL2').addEventListener('click', () => renderMarkmap(2));

  document.querySelectorAll('[data-mk-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ta = document.getElementById('mkInput');
      const snip = btn.getAttribute('data-mk-insert');
      const start = ta.selectionStart ?? ta.value.length;
      ta.value = ta.value.slice(0, start) + snip + ta.value.slice(start);
      ta.focus();
      renderMarkmap(-1);
    });
  });

  document.getElementById('mkCopyPromptBtn').addEventListener('click', async () => {
    const promptText =
      '请把接下来的主题整理成清晰的多级 Markdown 思维导图大纲，仅使用 # / ## / ### 标题与 - 无序列表，每条不超过 22 个字，层级清晰、重点加粗，不要输出多余寒暄语。主题是：';
    try {
      await navigator.clipboard.writeText(promptText);
      showToast('已复制 AI 出图提问词，直接粘贴给 DeepSeek / Kimi 即可', 'success');
    } catch {
      showToast('提问词：请用 Markdown 多级标题输出知识大纲', 'success');
    }
  });

  document.getElementById('mkSyncToMindmap').addEventListener('click', async () => {
    try {
      const md = document.getElementById('mkInput').value;
      const tree = await transformMarkdownTo(md);
      switchTab('mindmap');
      mindMap.setData(tree);
      setTimeout(() => mindMap.view.fit(), 120);
      showToast('已导入自由视觉思维导图，可自由切换布局与配色', 'success');
    } catch {
      showToast('转换失败，请检查 Markdown 标题层级', 'error');
    }
  });

  document.getElementById('mkImportMdBtn').addEventListener('click', () => {
    document.getElementById('mkFileInput').click();
  });

  document.getElementById('mkFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    document.getElementById('mkInput').value = await file.text();
    renderMarkmap(-1);
    showToast(`已导入大纲：${file.name}`, 'success');
  });

  function getMarkmapExportSvg() {
    const svg = document.getElementById('markmapSvg');
    const extraCss = `
      ${MARKMAP_GLOBAL_CSS || ''}
      .markmap-foreign, .markmap-foreign div { font-family: ${FONT_STACK}; font-size: 14px; color: #0f172a; line-height: 1.45; }
      svg { background: #ffffff; }
    `;
    return serializeCleanSvg(svg, extraCss, 36);
  }

  document.getElementById('mkExportSvgBtn').addEventListener('click', () => {
    try {
      const { svgString } = getMarkmapExportSvg();
      downloadText(svgString, '秒图_AI大纲导图.svg', 'image/svg+xml;charset=utf-8');
      showToast('已导出矢量 SVG 导图', 'success');
    } catch (err) {
      showToast('SVG 导出失败：' + err.message, 'error');
    }
  });

  document.getElementById('mkExportPngBtn').addEventListener('click', async () => {
    try {
      const { svgString, width, height } = getMarkmapExportSvg();
      const pngUrl = await svgStringToPngDataUrl(svgString, width, height, 2, '#ffffff');
      downloadDataUrl(pngUrl, '秒图_AI大纲导图_2x高清.png');
      showToast('已导出 2x 超清 PNG 图片', 'success');
    } catch (err) {
      showToast('PNG 导出失败：' + err.message, 'error');
    }
  });

  document.getElementById('mkExportHtmlBtn').addEventListener('click', () => {
    try {
      const { svgString } = getMarkmapExportSvg();
      const titleMatch = (document.getElementById('mkInput').value || '').match(/^#\s+(.+)$/m);
      const docTitle = titleMatch ? titleMatch[1].trim() : '秒图离线交互导图';
      const standaloneHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${docTitle.replace(/</g, '&lt;')}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: ${FONT_STACK}; background: #f8fafc; color: #0f172a; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .bar { height: 48px; background: #0f172a; color: #fff; display: flex; align-items: center; justify-content: space-between; padding: 0 16px; font-size: 14px; font-weight: 600; }
  .bar button { background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.22); color: #fff; padding: 5px 10px; border-radius: 6px; cursor: pointer; font-size: 12px; margin-left: 6px; }
  .stage { flex: 1; overflow: hidden; cursor: grab; display: flex; align-items: center; justify-content: center; background: radial-gradient(#cbd5e1 1px, transparent 1px) 0 0 / 20px 20px #ffffff; }
  .stage:active { cursor: grabbing; }
  #wrap { transform-origin: center center; transition: transform 0.06s linear; }
</style>
</head>
<body>
  <div class="bar">
    <span>${docTitle.replace(/</g, '&lt;')}（离线独立版）</span>
    <div>
      <button onclick="zoomBy(0.85)">缩小</button>
      <button onclick="resetView()">重置居中</button>
      <button onclick="zoomBy(1.18)">放大</button>
      <button onclick="window.print()">打印 / 存PDF</button>
    </div>
  </div>
  <div class="stage" id="stage"><div id="wrap">${svgString}</div></div>
  <script>
    var s = 1, tx = 0, ty = 0, drag = false, sx = 0, sy = 0;
    var wrap = document.getElementById('wrap');
    var stage = document.getElementById('stage');
    function apply(){ wrap.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + s + ')'; }
    function zoomBy(k){ s = Math.max(0.25, Math.min(4, s * k)); apply(); }
    function resetView(){ s = 1; tx = 0; ty = 0; apply(); }
    stage.addEventListener('wheel', function(e){ e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.1 : 0.9); }, { passive: false });
    stage.addEventListener('mousedown', function(e){ drag = true; sx = e.clientX - tx; sy = e.clientY - ty; });
    window.addEventListener('mousemove', function(e){ if (!drag) return; tx = e.clientX - sx; ty = e.clientY - sy; apply(); });
    window.addEventListener('mouseup', function(){ drag = false; });
  </script>
</body>
</html>`;
      downloadText(standaloneHtml, `${docTitle.replace(/[\\/:*?"<>|]/g, '_')}_离线导图.html`, 'text/html;charset=utf-8');
      showToast('已导出 100% 离线独立 HTML 文件（断网直接发人可看）', 'success');
    } catch (err) {
      showToast('HTML 导出失败：' + err.message, 'error');
    }
  });

  // ==================== TAB 3: AI 文本秒画流程图 (Mermaid) ====================
  let mmdRenderCounter = 0;
  let mmdScale = 1;
  let mmdPanX = 0;
  let mmdPanY = 0;
  let mmdCurrentTheme = 'default';

  function initMermaidEngine(theme = 'default') {
    mermaid.initialize({
      startOnLoad: false,
      theme,
      securityLevel: 'loose',
      fontFamily: FONT_STACK,
      flowchart: {
        useMaxWidth: false,
        htmlLabels: false,
        curve: 'basis',
      },
      sequence: {
        useMaxWidth: false,
        actorFontFamily: FONT_STACK,
        noteFontFamily: FONT_STACK,
        messageFontFamily: FONT_STACK,
      },
      gantt: {
        useMaxWidth: false,
        fontSize: 13,
      },
      er: {
        useMaxWidth: false,
      },
    });
  }

  function initMermaidUI() {
    initMermaidEngine('default');
    const sel = document.getElementById('mmdTemplateSelect');
    sel.innerHTML = '';
    TEMPLATES.mermaid.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      opt.textContent = `${tpl.title}（${tpl.tag}）`;
      sel.appendChild(opt);
    });
    document.getElementById('mmdInput').value = TEMPLATES.mermaid[0].code;
    setupMermaidPanZoom();
  }

  function applyMermaidTransform() {
    const layer = document.getElementById('mmdRenderTarget');
    layer.style.transform = `translate(${mmdPanX}px, ${mmdPanY}px) scale(${mmdScale})`;
    document.getElementById('mmdZoomChip').textContent = `缩放 ${Math.round(mmdScale * 100)}% · 滚轮缩放，按住鼠标左键拖拽`;
  }

  function fitMermaidView() {
    const viewport = document.getElementById('mmdViewport');
    const svg = document.querySelector('#mmdRenderTarget svg');
    if (!svg || !viewport) return;
    const rect = svg.getBBox ? svg.getBBox() : { width: 800, height: 500 };
    const sw = parseFloat(svg.getAttribute('width')) || rect.width || 800;
    const sh = parseFloat(svg.getAttribute('height')) || rect.height || 500;
    const vw = viewport.clientWidth - 64;
    const vh = viewport.clientHeight - 72;
    if (vw > 0 && vh > 0 && sw > 0 && sh > 0) {
      mmdScale = Math.min(1.2, Math.max(0.35, Math.min(vw / sw, vh / sh)));
    } else {
      mmdScale = 1;
    }
    mmdPanX = 0;
    mmdPanY = 0;
    applyMermaidTransform();
  }

  function setupMermaidPanZoom() {
    const vp = document.getElementById('mmdViewport');
    let dragging = false;
    let startX = 0;
    let startY = 0;

    vp.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        mmdScale = Math.max(0.25, Math.min(3.2, mmdScale * factor));
        applyMermaidTransform();
      },
      { passive: false }
    );

    vp.addEventListener('mousedown', (e) => {
      dragging = true;
      startX = e.clientX - mmdPanX;
      startY = e.clientY - mmdPanY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      mmdPanX = e.clientX - startX;
      mmdPanY = e.clientY - startY;
      applyMermaidTransform();
    });

    window.addEventListener('mouseup', () => {
      dragging = false;
    });
  }

  function autoFixChineseMermaidPunctuation(code) {
    return code
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/【/g, '[')
      .replace(/】/g, ']')
      .replace(/｛/g, '{')
      .replace(/｝/g, '}')
      .replace(/；/g, ';')
      .replace(/——>/g, '-->')
      .replace(/—>/g, '-->')
      .replace(/->/g, '-->')
      .replace(/--->/g, '-->');
  }

  async function renderMermaid(autoFit = false) {
    const code = document.getElementById('mmdInput').value.trim();
    const errBox = document.getElementById('mmdErrorBox');
    const errDetail = document.getElementById('mmdErrorDetail');
    const statusText = document.getElementById('mmdStatusText');
    const target = document.getElementById('mmdRenderTarget');
    const pane = document.getElementById('mmdPreviewPane');

    pane.style.backgroundColor = mmdCurrentTheme === 'dark' ? '#0f172a' : '#f8fafc';

    if (!code) {
      target.innerHTML = '<div style="color:#64748b;font-size:14px;">请在左侧输入 Mermaid 语法或选择模板</div>';
      errBox.classList.remove('visible');
      statusText.textContent = '等待输入';
      return;
    }

    try {
      initMermaidEngine(mmdCurrentTheme);
      await mermaid.parse(code);
      const id = 'mmdSvg_' + ++mmdRenderCounter;
      const { svg } = await mermaid.render(id, code);
      target.innerHTML = svg;
      errBox.classList.remove('visible');
      statusText.textContent = '渲染成功 · 实时同步';
      statusText.style.color = '#059669';
      if (autoFit) {
        setTimeout(fitMermaidView, 40);
      }
    } catch (err) {
      const msg = (err && (err.message || err.str)) ? String(err.message || err.str) : String(err);
      let hint = '';
      if (/[（）【】；]/.test(code)) {
        hint = '提示：检测到全角中文标点（如 （ ）【 】；），点击右上角「尝试一键修复全角标点」通常可立刻解决。\n';
      }
      errDetail.textContent = hint + msg;
      errBox.classList.add('visible');
      statusText.textContent = '语法存在错误';
      statusText.style.color = '#dc2626';
    }
  }

  let mmdDebounce = null;
  document.getElementById('mmdInput').addEventListener('input', () => {
    clearTimeout(mmdDebounce);
    mmdDebounce = setTimeout(() => renderMermaid(false), 220);
  });

  document.getElementById('mmdTemplateSelect').addEventListener('change', (e) => {
    const tpl = TEMPLATES.mermaid.find((t) => t.id === e.target.value);
    if (!tpl) return;
    document.getElementById('mmdInput').value = tpl.code;
    renderMermaid(true);
    showToast(`已加载图表模板：${tpl.title}`, 'success');
  });

  document.getElementById('mmdThemeSelect').addEventListener('change', (e) => {
    mmdCurrentTheme = e.target.value;
    renderMermaid(false);
  });

  function runFixMermaidPunct() {
    const ta = document.getElementById('mmdInput');
    ta.value = autoFixChineseMermaidPunctuation(ta.value);
    renderMermaid(false);
    showToast('已将全角标点与异常箭头自动标准化', 'success');
  }

  document.getElementById('mmdFixPunctBtn').addEventListener('click', runFixMermaidPunct);
  document.getElementById('mmdErrorAutoFix').addEventListener('click', runFixMermaidPunct);

  document.querySelectorAll('[data-mmd-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ta = document.getElementById('mmdInput');
      const snip = btn.getAttribute('data-mmd-insert');
      const start = ta.selectionStart ?? ta.value.length;
      ta.value = ta.value.slice(0, start) + snip + ta.value.slice(start);
      ta.focus();
      renderMermaid(false);
    });
  });

  document.getElementById('mmdZoomIn').addEventListener('click', () => {
    mmdScale = Math.min(3.2, mmdScale * 1.18);
    applyMermaidTransform();
  });
  document.getElementById('mmdZoomOut').addEventListener('click', () => {
    mmdScale = Math.max(0.25, mmdScale * 0.85);
    applyMermaidTransform();
  });
  document.getElementById('mmdZoomReset').addEventListener('click', fitMermaidView);

  document.getElementById('mmdCopyCodeBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(document.getElementById('mmdInput').value);
      showToast('已复制当前 Mermaid 代码', 'success');
    } catch {
      showToast('请手动选中代码复制', 'error');
    }
  });

  document.getElementById('mmdImportBtn').addEventListener('click', () => {
    document.getElementById('mmdFileInput').click();
  });

  document.getElementById('mmdFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    document.getElementById('mmdInput').value = await file.text();
    renderMermaid(true);
    showToast(`已导入图表代码：${file.name}`, 'success');
  });

  function getMermaidExportSvg() {
    const svg = document.querySelector('#mmdRenderTarget svg');
    if (!svg) throw new Error('当前没有可导出的图表');
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    const vb = (clone.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    let w = parseFloat(clone.getAttribute('width')) || (vb.length === 4 ? vb[2] : 1000);
    let h = parseFloat(clone.getAttribute('height')) || (vb.length === 4 ? vb[3] : 700);
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      w = Math.ceil(vb[2]);
      h = Math.ceil(vb[3]);
    }
    clone.setAttribute('width', String(w));
    clone.setAttribute('height', String(h));
    clone.removeAttribute('style');
    const xml = new XMLSerializer().serializeToString(clone);
    return { svgString: xml, width: w, height: h };
  }

  document.getElementById('mmdExportSvgBtn').addEventListener('click', () => {
    try {
      const { svgString } = getMermaidExportSvg();
      downloadText(svgString, '秒图_流程图架构图.svg', 'image/svg+xml;charset=utf-8');
      showToast('已导出高清矢量 SVG', 'success');
    } catch (err) {
      showToast('SVG 导出失败：' + err.message, 'error');
    }
  });

  document.getElementById('mmdExportPngBtn').addEventListener('click', async () => {
    try {
      const { svgString, width, height } = getMermaidExportSvg();
      const scale = parseInt(document.getElementById('mmdScaleSelect').value, 10) || 3;
      const bg = mmdCurrentTheme === 'dark' ? '#0f172a' : '#ffffff';
      const pngUrl = await svgStringToPngDataUrl(svgString, width, height, scale, bg);
      downloadDataUrl(pngUrl, `秒图_流程图架构图_${scale}x高清.png`);
      showToast(`已导出 ${scale}x 高清无水印 PNG`, 'success');
    } catch (err) {
      showToast('PNG 导出失败：' + err.message, 'error');
    }
  });

  // ==================== Tab Switching ====================
  let markmapInitialized = false;
  let mermaidInitialized = false;

  function switchTab(tabName) {
    if (mindMap && mindMap.renderer && mindMap.renderer.textEdit) {
      try {
        mindMap.renderer.textEdit.hideEditTextBox();
      } catch {}
    }
    document.querySelectorAll('.mode-tab').forEach((btn) => {
      const isAct = btn.dataset.tab === tabName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `panel-${tabName}`);
    });

    if (tabName === 'mindmap' && mindMap) {
      setTimeout(() => {
        mindMap.resize();
        mindMap.view.fit();
      }, 60);
    } else if (tabName === 'markmap') {
      if (!markmapInitialized) {
        markmapInitialized = true;
        setTimeout(() => renderMarkmap(-1), 40);
      } else if (markmapInstance) {
        setTimeout(() => markmapInstance.fit(), 60);
      }
    } else if (tabName === 'mermaid') {
      if (!mermaidInitialized) {
        mermaidInitialized = true;
        setTimeout(() => renderMermaid(true), 40);
      } else {
        setTimeout(fitMermaidView, 60);
      }
    }
  }

  document.querySelectorAll('.mode-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // ==================== 18-Template Modal Gallery ====================
  let currentGalleryFilter = 'all';

  function renderTemplateGallery() {
    const grid = document.getElementById('templateGrid');
    grid.innerHTML = '';
    const all = [
      ...TEMPLATES.mindmap.map((t) => ({ ...t, mode: 'mindmap', modeLabel: '自由视觉脑图' })),
      ...TEMPLATES.markmap.map((t) => ({ ...t, mode: 'markmap', modeLabel: 'AI 大纲导图' })),
      ...TEMPLATES.mermaid.map((t) => ({ ...t, mode: 'mermaid', modeLabel: '流程图/架构图' })),
    ];
    const filtered = currentGalleryFilter === 'all' ? all : all.filter((x) => x.mode === currentGalleryFilter);
    filtered.forEach((item) => {
      const card = document.createElement('button');
      card.className = 'tpl-card';
      card.innerHTML = `
        <div class="tpl-card-top">
          <span class="tpl-mode-badge tpl-mode-${item.mode}">${item.modeLabel} · ${item.tag}</span>
          <span class="tpl-cat">${item.category}</span>
        </div>
        <div class="tpl-name">${item.title}</div>
        <div class="tpl-desc">${item.desc}</div>
      `;
      card.addEventListener('click', () => {
        closeTemplateModal();
        if (item.mode === 'mindmap') {
          switchTab('mindmap');
          loadMindMapTemplate(item);
        } else if (item.mode === 'markmap') {
          switchTab('markmap');
          document.getElementById('mkTemplateSelect').value = item.id;
          document.getElementById('mkInput').value = item.content;
          renderMarkmap(-1);
          showToast(`已加载大纲模板：${item.title}`, 'success');
        } else {
          switchTab('mermaid');
          document.getElementById('mmdTemplateSelect').value = item.id;
          document.getElementById('mmdInput').value = item.code;
          renderMermaid(true);
          showToast(`已加载图表模板：${item.title}`, 'success');
        }
      });
      grid.appendChild(card);
    });
  }

  function openTemplateModal() {
    if (mindMap && mindMap.renderer && mindMap.renderer.textEdit) {
      try {
        mindMap.renderer.textEdit.hideEditTextBox();
      } catch {}
    }
    renderTemplateGallery();
    document.getElementById('templateModal').classList.add('open');
  }

  function closeTemplateModal() {
    document.getElementById('templateModal').classList.remove('open');
  }

  document.getElementById('btnOpenTemplates').addEventListener('click', openTemplateModal);
  document.getElementById('btnCloseTemplates').addEventListener('click', closeTemplateModal);
  document.getElementById('templateModal').addEventListener('click', (e) => {
    if (e.target.id === 'templateModal') closeTemplateModal();
  });
  document.querySelectorAll('.filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentGalleryFilter = btn.dataset.filter;
      document.querySelectorAll('.filter-pill').forEach((b) => b.classList.toggle('active', b === btn));
      renderTemplateGallery();
    });
  });

  // ==================== Workspace Offline ZIP Backup (fflate MIT) ====================
  document.getElementById('btnExportWorkspaceZip').addEventListener('click', () => {
    try {
      const mmData = mindMap.getData(false);
      const mmJson = JSON.stringify(mmData, null, 2);
      const mmMd = transformToMarkdown(mmData);
      const mkMd = document.getElementById('mkInput').value;
      const mmdCode = document.getElementById('mmdInput').value;

      const files = {
        '01_自由视觉思维导图.json': fflate.strToU8(mmJson),
        '01_自由视觉思维导图.md': fflate.strToU8(mmMd),
        '02_AI大纲导图.md': fflate.strToU8(mkMd),
        '03_Mermaid流程图架构图.mmd': fflate.strToU8(mmdCode),
      };
      const zipped = fflate.zipSync(files, { level: 6 });
      downloadBlob(new Blob([zipped], { type: 'application/zip' }), '秒图工作区全量离线备份.zip');
      showToast('已一键打包三个模块的离线备份 ZIP', 'success');
    } catch (err) {
      showToast('打包备份失败：' + err.message, 'error');
    }
  });

  // ==================== Expose Test Hooks for Automated QA ====================
  window.__MIAOTU_QA__ = {
    switchTab,
    exportMindMapPng: async () => {
      const { svgString, width, height } = await exportMindMapSvgData();
      const bg = CUSTOM_THEMES[currentMmTheme]?.backgroundColor || '#ffffff';
      return svgStringToPngDataUrl(svgString, width, height, 2, bg);
    },
    exportMindMapSvg: async () => (await exportMindMapSvgData()).svgString,
    exportMarkmapPng: async () => {
      const { svgString, width, height } = getMarkmapExportSvg();
      return svgStringToPngDataUrl(svgString, width, height, 2, '#ffffff');
    },
    exportMarkmapSvg: () => getMarkmapExportSvg().svgString,
    exportMermaidPng: async () => {
      const { svgString, width, height } = getMermaidExportSvg();
      return svgStringToPngDataUrl(svgString, width, height, 2, '#ffffff');
    },
    exportMermaidSvg: () => getMermaidExportSvg().svgString,
    getMindMapData: () => mindMap.getData(false),
    setMindMapLayout: (l) => {
      document.getElementById('mmLayoutSelect').value = l;
      mindMap.setLayout(l);
      setTimeout(() => mindMap.view.fit(), 100);
    },
    setMindMapTheme: (t) => {
      document.getElementById('mmThemeSelect').value = t;
      currentMmTheme = t;
      mindMap.setTheme(t);
    },
    templateCounts: () => ({
      mindmap: TEMPLATES.mindmap.length,
      markmap: TEMPLATES.markmap.length,
      mermaid: TEMPLATES.mermaid.length,
      total: TEMPLATES.mindmap.length + TEMPLATES.markmap.length + TEMPLATES.mermaid.length,
    }),
  };

  // ==================== Boot ====================
  initMindMap();
  initMarkmapUI();
  initMermaidUI();

  window.addEventListener('resize', () => {
    if (mindMap) mindMap.resize();
  });
})();
