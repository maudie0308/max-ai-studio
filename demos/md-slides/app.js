/* ==========================================================================
   笔映幻灯 · 核心离线引擎
   MIT / BSD-3-Clause 本地预打包：markdown-it + KaTeX + highlight.js + PptxGenJS + fflate
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'biying_slide_studio_v1';
  const THEMES = window.BIYING_THEMES || [];
  const TEMPLATES = window.BIYING_TEMPLATES || [];

  const state = {
    markdown: '',
    themeId: 'academic-crimson',
    templateId: 'academic-defense',
    slides: [],
    currentIndex: 0,
    presenterOpen: false,
    presenterNotesOpen: true,
    presenterNotesFontSize: 17,
    timerSeconds: 0,
    timerRunning: false,
    timerInterval: null,
  };

  // ==================== DOM 引用 ====================
  const els = {
    templateSelect: document.getElementById('template-select'),
    themePills: document.getElementById('theme-pills'),
    mdEditor: document.getElementById('md-editor'),
    editorDropzone: document.getElementById('editor-dropzone'),
    deckStats: document.getElementById('deck-stats'),
    cursorSlideLabel: document.getElementById('cursor-slide-label'),
    slideCounter: document.getElementById('slide-counter'),
    slideLayoutBadge: document.getElementById('slide-layout-badge'),
    stageViewport: document.getElementById('stage-viewport'),
    stageScaler: document.getElementById('stage-scaler'),
    slideCanvas: document.getElementById('slide-canvas'),
    notesPreview: document.getElementById('notes-preview'),
    thumbnailStrip: document.getElementById('thumbnail-strip'),
    printDeck: document.getElementById('print-deck'),
    toast: document.getElementById('toast'),
    fileMdInput: document.getElementById('file-md-input'),
    fileImgInput: document.getElementById('file-img-input'),
    // Presenter DOM
    presenterOverlay: document.getElementById('presenter-overlay'),
    presenterDeckTitle: document.getElementById('presenter-deck-title'),
    presenterThemeTag: document.getElementById('presenter-theme-tag'),
    presenterStageWrap: document.getElementById('presenter-stage-wrap'),
    presenterScaler: document.getElementById('presenter-scaler'),
    presenterCanvas: document.getElementById('presenter-canvas'),
    presenterTeleprompter: document.getElementById('presenter-teleprompter'),
    presenterNotesBody: document.getElementById('presenter-notes-body'),
    presenterNextTitle: document.getElementById('presenter-next-title'),
    presenterCounter: document.getElementById('presenter-counter'),
    presenterProgressFill: document.getElementById('presenter-progress-fill'),
    presenterTimer: document.getElementById('presenter-timer'),
    btnTimerToggle: document.getElementById('btn-timer-toggle'),
    btnPresenterNotes: document.getElementById('btn-presenter-notes'),
  };

  // ==================== Markdown-it + Highlight.js 实例 ====================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const mdParser = window.markdownit({
    html: false,
    linkify: false,
    typographer: false,
    breaks: false,
    highlight: function (code, lang) {
      const cleanLang = (lang || '').trim().toLowerCase();
      let highlighted = escapeHtml(code);
      if (window.hljs) {
        try {
          if (cleanLang && window.hljs.getLanguage(cleanLang)) {
            highlighted = window.hljs.highlight(code, { language: cleanLang, ignoreIllegals: true }).value;
          } else {
            highlighted = window.hljs.highlightAuto(code).value;
          }
        } catch (_) {
          highlighted = escapeHtml(code);
        }
      }
      const badge = cleanLang || 'CODE';
      return (
        '<div class="code-panel">' +
        '<div class="code-panel-head">' +
        '<span class="code-dots"><i></i><i></i><i></i></span>' +
        '<span class="code-lang">' + escapeHtml(badge) + '</span>' +
        '</div>' +
        '<pre><code class="hljs">' + highlighted + '</code></pre>' +
        '</div>'
      );
    },
  });

  // 覆写 fence 渲染，避免外层再套多余 <pre><code>
  mdParser.renderer.rules.fence = function (tokens, idx) {
    const token = tokens[idx];
    const info = token.info ? token.info.trim().split(/\s+/)[0] : '';
    return mdParser.options.highlight(token.content, info);
  };

  // ==================== Toast 工具 ====================
  let toastTimer = null;
  function showToast(msg, ms = 2400) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), ms);
  }

  // ==================== 幻灯片拆分器（保护代码块与公式块） ====================
  function splitRawSlides(markdown) {
    const lines = markdown.replace(/\r\n/g, '\n').split('\n');
    const chunks = [];
    let current = [];
    let startOffset = 0;
    let offset = 0;
    let inFence = false;
    let fenceChar = '';
    let inMathBlock = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // 检查代码块开关
      const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
      if (fenceMatch && !inMathBlock) {
        if (!inFence) {
          inFence = true;
          fenceChar = fenceMatch[1][0];
        } else if (trimmed[0] === fenceChar && trimmed.replace(new RegExp(fenceChar, 'g'), '').trim() === '') {
          inFence = false;
          fenceChar = '';
        }
      } else if (!inFence && trimmed === '$$') {
        inMathBlock = !inMathBlock;
      }

      if (!inFence && !inMathBlock && /^-{3,}$/.test(trimmed)) {
        chunks.push({
          raw: current.join('\n').trim(),
          startOffset,
          endOffset: offset,
        });
        current = [];
        offset += line.length + 1;
        startOffset = offset;
      } else {
        current.push(line);
        offset += line.length + 1;
      }
    }

    chunks.push({
      raw: current.join('\n').trim(),
      startOffset,
      endOffset: offset,
    });

    const filtered = chunks.filter((c) => c.raw.length > 0);
    if (filtered.length === 0) {
      return [{ raw: '# 空白幻灯片\n\n在左侧输入 Markdown 内容即可实时渲染', startOffset: 0, endOffset: 0 }];
    }
    return filtered;
  }

  // ==================== 单页指令解析（notes / layout / tag） ====================
  function parseSlideChunk(chunk, index) {
    let body = chunk.raw;
    const notesParts = [];

    // 提取 <!-- notes: ... -->
    body = body.replace(/<!--\s*notes?\s*:([\s\S]*?)-->/gi, (_, content) => {
      const cleaned = content.trim();
      if (cleaned) notesParts.push(cleaned);
      return '';
    });

    let layout = '';
    body = body.replace(/<!--\s*layout\s*:\s*([a-z0-9_-]+)\s*-->/gi, (_, val) => {
      layout = val.trim().toLowerCase();
      return '';
    });

    let tag = '';
    body = body.replace(/<!--\s*tag\s*:\s*([\s\S]*?)-->/gi, (_, val) => {
      tag = val.trim();
      return '';
    });

    // 清理其余 HTML 注释
    body = body.replace(/<!--[\s\S]*?-->/g, '').trim();

    // 提取本页标题（用于大纲、缩略图与下一页预告）
    const titleMatch = body.match(/^#{1,3}\s+(.+)$/m);
    const title = titleMatch ? stripInlineMarkdown(titleMatch[1]) : `第 ${index + 1} 页`;

    // 自动识别版式
    const hasColsDirective = /:::\s*cols[\s\S]*?:::/i.test(body) || layout === 'cols';
    if (!layout) {
      const nonEmptyLines = body.split('\n').map((l) => l.trim()).filter(Boolean);
      const startsWithH1 = /^#\s+/.test(nonEmptyLines[0] || '');
      const hasRichBlock = /```|\|.*\|/m.test(body) || /^[-*+]\s+/m.test(body);
      if (index === 0 && startsWithH1 && !hasRichBlock) {
        layout = 'cover';
      } else if (startsWithH1 && nonEmptyLines.length <= 3 && !hasRichBlock) {
        layout = 'section';
      } else if (hasColsDirective) {
        layout = 'cols';
      } else {
        layout = 'standard';
      }
    }

    return {
      index,
      raw: chunk.raw,
      body,
      title,
      tag,
      layout,
      notes: notesParts.join('\n\n'),
      startOffset: chunk.startOffset,
      endOffset: chunk.endOffset,
    };
  }

  function stripInlineMarkdown(str) {
    return String(str)
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => latexToUnicode(m))
      .replace(/\$([^$\n]+?)\$/g, (_, m) => latexToUnicode(m))
      .trim();
  }

  // ==================== KaTeX 离线公式保护与渲染 ====================
  function renderMarkdownSegment(segment) {
    const codeProtections = [];
    const mathBlocks = [];
    const mathInlines = [];

    // 1. 先保护代码块与行内代码，避免里面出现 $ 被误当公式
    let text = segment.replace(/(`{3,}|~{3,})[\s\S]*?\1/g, (match) => {
      const idx = codeProtections.push(match) - 1;
      return `@@CODE_FENCE_${idx}@@`;
    });
    text = text.replace(/`[^`\n]+`/g, (match) => {
      const idx = codeProtections.push(match) - 1;
      return `@@CODE_INLINE_${idx}@@`;
    });

    // 2. 提取块级公式 $$ ... $$
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
      const idx = mathBlocks.push(tex.trim()) - 1;
      return `\n\n@@MATH_BLOCK_${idx}@@\n\n`;
    });

    // 3. 提取行内公式 $ ... $（避免货币符号如 $100）
    text = text.replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (full, tex) => {
      if (/^\d[\d,.]*$/.test(tex.trim())) return full;
      const idx = mathInlines.push(tex.trim()) - 1;
      return `@@MATH_INLINE_${idx}@@`;
    });

    // 4. 还原代码块与行内代码占位符
    text = text.replace(/@@CODE_(?:FENCE|INLINE)_(\d+)@@/g, (_, idx) => codeProtections[Number(idx)]);

    // 5. markdown-it 解析 HTML
    let html = mdParser.render(text);

    // 6. 升级 Callout 提示框（> [!TIP] / [!IMPORTANT] / [!NOTE] / [!WARNING]）
    const calloutLabels = {
      TIP: { label: '实用建议', cls: 'callout-tip' },
      IMPORTANT: { label: '核心结论', cls: 'callout-important' },
      NOTE: { label: '补充说明', cls: 'callout-note' },
      WARNING: { label: '注意事项', cls: 'callout-warning' },
    };
    html = html.replace(
      /<blockquote>\s*<p>\[!(TIP|IMPORTANT|NOTE|WARNING)\]\s*(?:<br\s*\/?>|\n)?([\s\S]*?)<\/blockquote>/gi,
      (_, type, rest) => {
        const meta = calloutLabels[type.toUpperCase()] || calloutLabels.NOTE;
        return (
          `<div class="callout-box ${meta.cls}">` +
          `<div class="callout-label">${meta.label}</div>` +
          `<p>${rest}</div>`
        );
      }
    );

    // 7. 渲染并回填 KaTeX 块级公式
    html = html.replace(/<p>\s*@@MATH_BLOCK_(\d+)@@\s*<\/p>|@@MATH_BLOCK_(\d+)@@/g, (_, a, b) => {
      const tex = mathBlocks[Number(a ?? b)] || '';
      let rendered = escapeHtml(tex);
      if (window.katex) {
        try {
          rendered = window.katex.renderToString(tex, {
            displayMode: true,
            output: 'html',
            throwOnError: false,
            strict: false,
          });
        } catch (_) {
          rendered = `<code>${escapeHtml(tex)}</code>`;
        }
      }
      return `<div class="math-display-box">${rendered}</div>`;
    });

    // 8. 渲染并回填 KaTeX 行内公式
    html = html.replace(/@@MATH_INLINE_(\d+)@@/g, (_, idx) => {
      const tex = mathInlines[Number(idx)] || '';
      if (window.katex) {
        try {
          return window.katex.renderToString(tex, {
            displayMode: false,
            output: 'html',
            throwOnError: false,
            strict: false,
          });
        } catch (_) {
          return `<code>${escapeHtml(tex)}</code>`;
        }
      }
      return `<code>${escapeHtml(tex)}</code>`;
    });

    return html;
  }

  // ==================== 将单页渲染为完整 16:9 HTML 内容 ====================
  function renderSlideContentHtml(slide, totalSlides, deckTitle) {
    let innerHtml = '';
    const body = slide.body;

    // 检查 ::: cols ... ||| ... ::: 双栏块
    const colsRegex = /:::\s*cols\s*\n([\s\S]*?)\n:::/i;
    const colsMatch = body.match(colsRegex);

    if (colsMatch) {
      const before = body.slice(0, colsMatch.index).trim();
      const after = body.slice(colsMatch.index + colsMatch[0].length).trim();
      const parts = colsMatch[1].split(/^\s*\|\|\|\s*$/m);
      const leftMd = (parts[0] || '').trim();
      const rightMd = (parts.slice(1).join('\n') || '').trim();

      if (before) innerHtml += renderMarkdownSegment(before);
      innerHtml +=
        '<div class="slide-cols">' +
        `<div class="slide-col">${renderMarkdownSegment(leftMd)}</div>` +
        `<div class="slide-col">${renderMarkdownSegment(rightMd)}</div>` +
        '</div>';
      if (after) innerHtml += renderMarkdownSegment(after);
    } else if (slide.layout === 'cols' && /^\s*\|\|\|\s*$/m.test(body)) {
      const parts = body.split(/^\s*\|\|\|\s*$/m);
      innerHtml =
        '<div class="slide-cols">' +
        `<div class="slide-col">${renderMarkdownSegment(parts[0].trim())}</div>` +
        `<div class="slide-col">${renderMarkdownSegment(parts.slice(1).join('\n').trim())}</div>` +
        '</div>';
    } else {
      innerHtml = renderMarkdownSegment(body);
    }

    const kickerHtml = slide.tag ? `<div class="slide-kicker">${escapeHtml(slide.tag)}</div>` : '';
    const footerTitle = escapeHtml(deckTitle || '笔映幻灯演示文稿');

    return (
      '<div class="slide-top-bar"></div>' +
      kickerHtml +
      `<div class="slide-inner">${innerHtml}</div>` +
      '<div class="slide-footer">' +
      `<span>${footerTitle}</span>` +
      `<span class="slide-page-num">${slide.index + 1} / ${totalSlides}</span>` +
      '</div>'
    );
  }

  function getDeckTitle() {
    if (state.slides.length > 0) {
      return state.slides[0].title || '笔映幻灯演说稿';
    }
    return '笔映幻灯演说稿';
  }

  function getThemeById(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function layoutLabel(layout) {
    const map = {
      cover: '封面版式',
      section: '章节过渡',
      cols: '双栏对比',
      standard: '标准内容',
    };
    return map[layout] || '标准内容';
  }

  // ==================== 舞台缩放（精准等比 1280x720） ====================
  function fitScaler(containerEl, scalerEl, padding = 24) {
    if (!containerEl || !scalerEl) return;
    const rect = containerEl.getBoundingClientRect();
    const availW = Math.max(120, rect.width - padding);
    const availH = Math.max(80, rect.height - padding);
    const scale = Math.min(availW / 1280, availH / 720);
    scalerEl.style.transform = `scale(${scale.toFixed(4)})`;
  }

  // ==================== 完整重渲染管线 ====================
  function parseAndRender(keepIndex = true) {
    const rawChunks = splitRawSlides(state.markdown);
    state.slides = rawChunks.map((c, i) => parseSlideChunk(c, i));

    if (!keepIndex || state.currentIndex >= state.slides.length) {
      state.currentIndex = Math.max(0, Math.min(state.currentIndex, state.slides.length - 1));
    }

    const charCount = state.markdown.replace(/\s+/g, '').length;
    els.deckStats.textContent = `共 ${state.slides.length} 页 · ${charCount} 字`;

    renderCurrentSlide();
    renderThumbnails();
    if (state.presenterOpen) {
      renderPresenterSlide();
    }
    persistState();
  }

  function applySlideToCanvas(canvasEl, slide) {
    const total = state.slides.length;
    const deckTitle = getDeckTitle();
    canvasEl.setAttribute('data-theme', state.themeId);
    canvasEl.className = `slide-canvas layout-${slide.layout}`;
    canvasEl.innerHTML = renderSlideContentHtml(slide, total, deckTitle);
  }

  function renderCurrentSlide() {
    const slide = state.slides[state.currentIndex];
    if (!slide) return;
    applySlideToCanvas(els.slideCanvas, slide);

    els.slideCounter.textContent = `第 ${state.currentIndex + 1} / ${state.slides.length} 页`;
    els.cursorSlideLabel.textContent = `第 ${state.currentIndex + 1} 页 · ${slide.title.slice(0, 12)}`;
    els.slideLayoutBadge.textContent = layoutLabel(slide.layout);

    if (slide.notes) {
      els.notesPreview.textContent = slide.notes;
      els.notesPreview.classList.remove('empty');
    } else {
      els.notesPreview.textContent = '本页暂未编写演讲者备注，可在左侧添加 <!-- notes: 演讲提词内容 --> 同步至提词器与 PPTX 备注栏。';
      els.notesPreview.classList.add('empty');
    }

    // 同步高亮缩略图
    const thumbs = els.thumbnailStrip.querySelectorAll('.thumb-item');
    thumbs.forEach((node, idx) => {
      node.classList.toggle('active', idx === state.currentIndex);
    });
    const activeThumb = thumbs[state.currentIndex];
    if (activeThumb && activeThumb.scrollIntoView) {
      activeThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
    }
  }

  function renderThumbnails() {
    const total = state.slides.length;
    const deckTitle = getDeckTitle();
    const frag = document.createDocumentFragment();

    state.slides.forEach((slide, idx) => {
      const btn = document.createElement('div');
      btn.className = 'thumb-item' + (idx === state.currentIndex ? ' active' : '');
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', idx === state.currentIndex ? 'true' : 'false');
      btn.setAttribute('title', `第 ${idx + 1} 页：${slide.title}`);

      const wrap = document.createElement('div');
      wrap.className = 'thumb-canvas-wrap';

      const miniCanvas = document.createElement('div');
      miniCanvas.className = `slide-canvas layout-${slide.layout}`;
      miniCanvas.setAttribute('data-theme', state.themeId);
      miniCanvas.innerHTML = renderSlideContentHtml(slide, total, deckTitle);
      wrap.appendChild(miniCanvas);

      const badge = document.createElement('span');
      badge.className = 'thumb-badge';
      badge.textContent = `${idx + 1}`;

      btn.appendChild(wrap);
      btn.appendChild(badge);

      if (slide.notes) {
        const dot = document.createElement('span');
        dot.className = 'thumb-note-dot';
        dot.title = '含演讲者备注';
        btn.appendChild(dot);
      }

      btn.addEventListener('click', () => {
        goToSlide(idx, true);
      });

      frag.appendChild(btn);
    });

    const addBtn = document.createElement('button');
    addBtn.className = 'thumb-add-btn';
    addBtn.type = 'button';
    addBtn.innerHTML = '<span style="font-size:20px;line-height:1">+</span><span>新增一页</span>';
    addBtn.addEventListener('click', appendNewSlide);
    frag.appendChild(addBtn);

    els.thumbnailStrip.innerHTML = '';
    els.thumbnailStrip.appendChild(frag);
  }

  function goToSlide(index, focusEditor = false) {
    const target = Math.max(0, Math.min(index, state.slides.length - 1));
    state.currentIndex = target;
    renderCurrentSlide();
    if (state.presenterOpen) {
      renderPresenterSlide();
    }
    if (focusEditor && state.slides[target]) {
      const pos = state.slides[target].startOffset;
      els.mdEditor.focus();
      els.mdEditor.setSelectionRange(pos, pos);
    }
  }

  function appendNewSlide() {
    const addition = `\n\n---\n\n<!-- tag: 新增页面 -->\n## 第 ${state.slides.length + 1} 页标题\n\n- 在这里补充核心观点与关键数据\n- 支持行内公式 $E = mc^2$ 与代码高亮\n\n<!-- notes:\n这里编写本页演讲备注。\n-->\n`;
    state.markdown = state.markdown.trimEnd() + addition;
    els.mdEditor.value = state.markdown;
    state.currentIndex = state.slides.length;
    parseAndRender(true);
    els.mdEditor.scrollTop = els.mdEditor.scrollHeight;
    showToast('已新增 1 页幻灯片');
  }

  function duplicateCurrentSlide() {
    const cur = state.slides[state.currentIndex];
    if (!cur) return;
    const rawList = state.slides.map((s) => s.raw);
    rawList.splice(state.currentIndex + 1, 0, cur.raw);
    state.markdown = rawList.join('\n\n---\n\n');
    els.mdEditor.value = state.markdown;
    state.currentIndex += 1;
    parseAndRender(true);
    showToast(`已复制第 ${state.currentIndex} 页`);
  }

  function deleteCurrentSlide() {
    if (state.slides.length <= 1) {
      showToast('至少保留 1 页幻灯片');
      return;
    }
    const rawList = state.slides.map((s) => s.raw);
    rawList.splice(state.currentIndex, 1);
    state.markdown = rawList.join('\n\n---\n\n');
    els.mdEditor.value = state.markdown;
    state.currentIndex = Math.max(0, state.currentIndex - 1);
    parseAndRender(true);
    showToast('已删除当前页');
  }

  // 光标定位同步当前预览页
  function syncSlideFromCursor() {
    const pos = els.mdEditor.selectionStart;
    for (let i = 0; i < state.slides.length; i++) {
      const s = state.slides[i];
      if (pos >= s.startOffset && pos <= s.endOffset + 4) {
        if (state.currentIndex !== i) {
          state.currentIndex = i;
          renderCurrentSlide();
        }
        return;
      }
    }
  }

  // ==================== 8 套主题与 6 套模板初始化 ====================
  function renderThemePills() {
    els.themePills.innerHTML = '';
    THEMES.forEach((t) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-pill' + (t.id === state.themeId ? ' active' : '');
      btn.dataset.themeId = t.id;
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', t.id === state.themeId ? 'true' : 'false');
      btn.title = `${t.name}（${t.tag}）`;
      btn.innerHTML =
        `<span class="swatch-dots">` +
        `<span class="swatch-dot" style="background:${t.swatches[0]}"></span>` +
        `<span class="swatch-dot" style="background:${t.swatches[1]}"></span>` +
        `</span>` +
        `<span>${t.name}</span>`;
      btn.addEventListener('click', () => setTheme(t.id));
      els.themePills.appendChild(btn);
    });
  }

  function setTheme(themeId) {
    state.themeId = themeId;
    els.themePills.querySelectorAll('.theme-pill').forEach((btn) => {
      const active = btn.dataset.themeId === themeId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    renderCurrentSlide();
    renderThumbnails();
    if (state.presenterOpen) renderPresenterSlide();
    persistState();
    const theme = getThemeById(themeId);
    showToast(`已切换主题：${theme.name}`);
  }

  function renderTemplateSelect() {
    els.templateSelect.innerHTML = '';
    TEMPLATES.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      opt.textContent = tpl.name;
      els.templateSelect.appendChild(opt);
    });
    els.templateSelect.value = state.templateId;
  }

  function loadTemplate(templateId, silent = false) {
    const tpl = TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0];
    state.templateId = tpl.id;
    state.themeId = tpl.defaultTheme || state.themeId;
    state.markdown = tpl.markdown;
    state.currentIndex = typeof tpl.defaultSlideIndex === 'number' ? tpl.defaultSlideIndex : 0;
    els.templateSelect.value = tpl.id;
    els.mdEditor.value = state.markdown;
    renderThemePills();
    parseAndRender(true);
    if (!silent) {
      showToast(`已载入模板：${tpl.name}`);
    }
  }

  // ==================== 快捷插入语法 ====================
  function insertAtCursor(snippet) {
    const ta = els.mdEditor;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    const before = ta.value.slice(0, start);
    const after = ta.value.slice(end);
    ta.value = before + snippet + after;
    const nextPos = start + snippet.length;
    ta.focus();
    ta.setSelectionRange(nextPos, nextPos);
    state.markdown = ta.value;
    parseAndRender(true);
    syncSlideFromCursor();
  }

  const SNIPPETS = {
    slide: '\n\n---\n\n<!-- tag: 新章节 -->\n## 新幻灯片标题\n\n- 要点一\n- 要点二\n',
    cols: '\n::: cols\n### 左侧栏标题\n\n- 左侧要点 1\n- 左侧要点 2\n\n|||\n\n### 右侧栏标题\n\n- 右侧要点 1\n- 右侧要点 2\n:::\n',
    math: '\n$$\\mathcal{L}(\\theta) = \\frac{1}{N}\\sum_{i=1}^{N} (y_i - \\hat{y}_i)^2 + \\lambda \\|\\theta\\|_2^2$$\n',
    table: '\n| 维度 | 方案 A | 方案 B | 提升幅度 |\n|---|---:|---:|---:|\n| 效率 | 120 ms | 38 ms | +68% |\n| 成本 | ¥10,000 | ¥4,200 | -58% |\n',
    code: '\n```python\ndef compute_score(items):\n    return round(sum(items) / max(1, len(items)), 2)\n```\n',
    callout: '\n> [!IMPORTANT]\n> **核心结论**：在此填写需要观众一眼记住的关键洞察。\n',
    notes: '\n<!-- notes:\n在这里输入本页演讲者提词备注，不会出现在主画面中，但会自动同步到全屏提词器与导出 PPTX 的备注栏。\n-->\n',
  };

  // ==================== 全屏演讲与提词器模式 ====================
  function formatTimer(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function startTimer() {
    clearInterval(state.timerInterval);
    state.timerRunning = true;
    els.btnTimerToggle.textContent = '暂停';
    state.timerInterval = setInterval(() => {
      state.timerSeconds += 1;
      els.presenterTimer.textContent = formatTimer(state.timerSeconds);
    }, 1000);
  }

  function pauseTimer() {
    clearInterval(state.timerInterval);
    state.timerRunning = false;
    els.btnTimerToggle.textContent = '继续';
  }

  function renderPresenterSlide() {
    const slide = state.slides[state.currentIndex];
    if (!slide) return;
    applySlideToCanvas(els.presenterCanvas, slide);
    els.presenterDeckTitle.textContent = getDeckTitle();
    els.presenterThemeTag.textContent = getThemeById(state.themeId).name;
    els.presenterCounter.textContent = `${state.currentIndex + 1} / ${state.slides.length}`;
    const pct = ((state.currentIndex + 1) / Math.max(1, state.slides.length)) * 100;
    els.presenterProgressFill.style.width = `${pct.toFixed(1)}%`;

    els.presenterNotesBody.style.fontSize = `${state.presenterNotesFontSize}px`;
    els.presenterNotesBody.textContent = slide.notes || '（本页无演讲备注，按 N 键可隐藏右侧提词栏以最大化演示画面）';

    const nextSlide = state.slides[state.currentIndex + 1];
    els.presenterNextTitle.textContent = nextSlide ? `第 ${nextSlide.index + 1} 页：${nextSlide.title}` : '已是最后一页（演示结束）';

    requestAnimationFrame(() => fitScaler(els.presenterStageWrap, els.presenterScaler, 28));
  }

  function openPresenterMode() {
    state.presenterOpen = true;
    els.presenterOverlay.classList.remove('hidden');
    els.presenterTeleprompter.classList.toggle('hidden', !state.presenterNotesOpen);
    els.btnPresenterNotes.classList.toggle('p-btn-active', state.presenterNotesOpen);
    renderPresenterSlide();
    if (!state.timerRunning) startTimer();
  }

  function closePresenterMode() {
    state.presenterOpen = false;
    els.presenterOverlay.classList.add('hidden');
    pauseTimer();
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function togglePresenterNotes() {
    state.presenterNotesOpen = !state.presenterNotesOpen;
    els.presenterTeleprompter.classList.toggle('hidden', !state.presenterNotesOpen);
    els.btnPresenterNotes.classList.toggle('p-btn-active', state.presenterNotesOpen);
    requestAnimationFrame(() => fitScaler(els.presenterStageWrap, els.presenterScaler, 28));
  }

  // ==================== LaTeX -> 可编辑 Unicode 数学排版（用于原生 PPTX 文本框） ====================
  function latexToUnicode(tex) {
    let s = String(tex || '').trim();
    const replacements = [
      [/\\mathcal\{([A-Za-z])\}/g, '$1'],
      [/\\text\{([^}]*)\}/g, '$1'],
      [/\\mathrm\{([^}]*)\}/g, '$1'],
      [/\\mathbf\{([^}]*)\}/g, '$1'],
      [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1) / ($2)'],
      [/\\sqrt\{([^{}]+)\}/g, '√($1)'],
      [/\\sum(?![A-Za-z])/g, '∑'],
      [/\\prod(?![A-Za-z])/g, '∏'],
      [/\\int(?![A-Za-z])/g, '∫'],
      [/\\infty(?![A-Za-z])/g, '∞'],
      [/\\partial(?![A-Za-z])/g, '∂'],
      [/\\nabla(?![A-Za-z])/g, '∇'],
      [/\\approx(?![A-Za-z])/g, '≈'],
      [/\\neq(?![A-Za-z])/g, '≠'],
      [/\\(?:le|leq)(?![A-Za-z])/g, '≤'],
      [/\\(?:ge|geq)(?![A-Za-z])/g, '≥'],
      [/\\times(?![A-Za-z])/g, '×'],
      [/\\cdot(?![A-Za-z])/g, '·'],
      [/\\pm(?![A-Za-z])/g, '±'],
      [/\\parallel(?![A-Za-z])/g, '∥'],
      [/\\mid(?![A-Za-z])/g, ' | '],
      [/\\neg(?![A-Za-z])/g, '¬'],
      [/\\(?:to|rightarrow)(?![A-Za-z])/g, '→'],
      [/\\Rightarrow(?![A-Za-z])/g, '⇒'],
      [/\\alpha(?![A-Za-z])/g, 'α'],
      [/\\beta(?![A-Za-z])/g, 'β'],
      [/\\gamma(?![A-Za-z])/g, 'γ'],
      [/\\delta(?![A-Za-z])/g, 'δ'],
      [/\\Delta(?![A-Za-z])/g, 'Δ'],
      [/\\theta(?![A-Za-z])/g, 'θ'],
      [/\\lambda(?![A-Za-z])/g, 'λ'],
      [/\\mu(?![A-Za-z])/g, 'μ'],
      [/\\sigma(?![A-Za-z])/g, 'σ'],
      [/\\tau(?![A-Za-z])/g, 'τ'],
      [/\\pi(?![A-Za-z])/g, 'π'],
      [/\\omega(?![A-Za-z])/g, 'ω'],
      [/\\log(?![A-Za-z])/g, 'log'],
      [/\\max(?![A-Za-z])/g, 'max'],
      [/\\min(?![A-Za-z])/g, 'min'],
      [/\\hat\{([A-Za-z])\}/g, '$1̂'],
      [/\\left|\\right|\\,/g, ' '],
      [/\\%/g, '%'],
      [/\\\|/g, '‖'],
      [/\^2(?![A-Za-z0-9])/g, '²'],
      [/\^3(?![A-Za-z0-9])/g, '³'],
      [/\^\{([^{}]+)\}/g, '^($1)'],
      [/_\{([^{}]+)\}/g, '_$1'],
    ];
    for (const [re, rep] of replacements) {
      s = s.replace(re, rep);
    }
    return s.replace(/[{}]/g, '').replace(/\s{2,}/g, ' ').trim();
  }

  // ==================== 结构化块级 AST 解析（为 PptxGenJS 提供精准排版） ====================
  function parseMarkdownToBlocks(mdText) {
    const lines = mdText.replace(/\r\n/g, '\n').split('\n');
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) {
        i++;
        continue;
      }

      // 代码块
      const fenceMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
      if (fenceMatch) {
        const fenceChar = fenceMatch[1][0];
        const lang = fenceMatch[2].trim() || 'code';
        const codeLines = [];
        i++;
        while (i < lines.length) {
          const t = lines[i].trim();
          if (t[0] === fenceChar && t.replace(new RegExp(fenceChar, 'g'), '').trim() === '') {
            i++;
            break;
          }
          codeLines.push(lines[i]);
          i++;
        }
        blocks.push({ type: 'code', lang, text: codeLines.join('\n') });
        continue;
      }

      // 块级公式 $$ ... $$
      if (trimmed.startsWith('$$')) {
        if (trimmed.length > 4 && trimmed.endsWith('$$')) {
          blocks.push({ type: 'math', text: trimmed.slice(2, -2).trim() });
          i++;
          continue;
        }
        const mathLines = [trimmed.slice(2)];
        i++;
        while (i < lines.length) {
          const cur = lines[i].trim();
          if (cur.endsWith('$$')) {
            mathLines.push(cur.slice(0, -2));
            i++;
            break;
          }
          mathLines.push(lines[i]);
          i++;
        }
        blocks.push({ type: 'math', text: mathLines.join('\n').trim() });
        continue;
      }

      // 标题
      const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
      if (headingMatch) {
        blocks.push({
          type: 'heading',
          level: headingMatch[1].length,
          text: stripInlineMarkdown(headingMatch[2]),
        });
        i++;
        continue;
      }

      // Markdown 表格
      if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[i + 1])) {
        const parseRow = (rowStr) =>
          rowStr
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => stripInlineMarkdown(cell.trim()));
        const header = parseRow(lines[i]);
        const rows = [];
        i += 2;
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(parseRow(lines[i]));
          i++;
        }
        blocks.push({ type: 'table', header, rows });
        continue;
      }

      // Callout / Blockquote
      if (trimmed.startsWith('>')) {
        const quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        let kind = 'NOTE';
        let joined = quoteLines.join('\n').trim();
        const tagM = joined.match(/^\[!(TIP|IMPORTANT|NOTE|WARNING)\]\s*/i);
        if (tagM) {
          kind = tagM[1].toUpperCase();
          joined = joined.slice(tagM[0].length).trim();
        }
        blocks.push({ type: 'callout', kind, text: stripInlineMarkdown(joined) });
        continue;
      }

      // 列表（无序/有序）
      if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
        const items = [];
        while (i < lines.length && /^([-*+]|\d+\.)\s+/.test(lines[i].trim())) {
          items.push(lines[i].trim().replace(/^([-*+]|\d+\.)\s+/, ''));
          i++;
        }
        blocks.push({ type: 'list', items });
        continue;
      }

      // 图片（支持本地嵌入 data:image/...）
      const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      if (imgMatch) {
        blocks.push({ type: 'image', alt: imgMatch[1], src: imgMatch[2] });
        i++;
        continue;
      }

      // 普通段落
      const paraLines = [trimmed];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,3}\s+|[-*+]\s+|\d+\.\s+|>|```|\$\$)/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
    }

    return blocks;
  }

  // 解析行内加粗与行内公式为 PptxGenJS TextProps 数组
  function toPptxInlineRuns(rawText, baseStyle) {
    const cleanMath = rawText.replace(/(?<!\\)\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (_, m) => latexToUnicode(m));
    const parts = [];
    const regex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let last = 0;
    let m;
    while ((m = regex.exec(cleanMath)) !== null) {
      if (m.index > last) {
        parts.push({ text: cleanMath.slice(last, m.index), options: { ...baseStyle } });
      }
      const token = m[0];
      if (token.startsWith('**')) {
        parts.push({
          text: token.slice(2, -2),
          options: { ...baseStyle, bold: true },
        });
      } else {
        parts.push({
          text: token.slice(1, -1),
          options: { ...baseStyle, fontFace: 'Consolas', bold: true },
        });
      }
      last = regex.lastIndex;
    }
    if (last < cleanMath.length) {
      parts.push({ text: cleanMath.slice(last), options: { ...baseStyle } });
    }
    return parts.length ? parts : [{ text: cleanMath, options: { ...baseStyle } }];
  }

  // 渲染一组 AST 块到指定矩形区域（自动防溢出）
  function renderBlocksToPptx(pptx, pSlide, blocks, rect, palette, isCol = false) {
    let y = rect.y;
    const maxY = rect.y + rect.h;
    const fontMain = 'Microsoft YaHei';

    for (const blk of blocks) {
      if (y >= maxY - 0.25) break;

      if (blk.type === 'heading') {
        const fs = blk.level === 1 ? 26 : blk.level === 2 ? 22 : isCol ? 15 : 17;
        const h = blk.level <= 2 ? 0.52 : 0.36;
        pSlide.addText(blk.text, {
          x: rect.x,
          y,
          w: rect.w,
          h,
          fontFace: fontMain,
          fontSize: fs,
          bold: true,
          color: blk.level === 3 ? palette.accent : palette.title,
          valign: 'middle',
          margin: 2,
        });
        y += h + 0.08;
        if (blk.level === 2 && !isCol) {
          pSlide.addShape(pptx.ShapeType.rect, {
            x: rect.x,
            y: y - 0.04,
            w: rect.w,
            h: 0.025,
            fill: { color: palette.cardBorder },
            line: { color: palette.cardBorder, width: 0 },
          });
          y += 0.08;
        }
      } else if (blk.type === 'paragraph') {
        const estLines = Math.max(1, Math.ceil(blk.text.length / (isCol ? 26 : 54)));
        const h = Math.min(maxY - y, Math.max(0.32, estLines * 0.25 + 0.08));
        pSlide.addText(
          toPptxInlineRuns(blk.text, {
            fontFace: fontMain,
            fontSize: isCol ? 12.5 : 14,
            color: palette.text,
          }),
          { x: rect.x, y, w: rect.w, h, valign: 'top', margin: 2 }
        );
        y += h + 0.08;
      } else if (blk.type === 'list') {
        const runs = [];
        let totalLines = 0;
        blk.items.forEach((item, idx) => {
          const cleanLen = stripInlineMarkdown(item).length;
          totalLines += Math.max(1, Math.ceil(cleanLen / (isCol ? 24 : 50)));
          const itemRuns = toPptxInlineRuns(item, {
            fontFace: fontMain,
            fontSize: isCol ? 12 : 14,
            color: palette.text,
          });
          if (itemRuns.length > 0) {
            itemRuns[0].options.bullet = { code: '2022', color: palette.accent };
            itemRuns[0].options.paraSpaceAfter = 5;
          }
          if (idx < blk.items.length - 1) {
            itemRuns[itemRuns.length - 1].options.breakLine = true;
          }
          runs.push(...itemRuns);
        });
        const h = Math.min(maxY - y, Math.max(0.45, totalLines * 0.26 + blk.items.length * 0.08));
        pSlide.addText(runs, {
          x: rect.x,
          y,
          w: rect.w,
          h,
          valign: 'top',
          margin: 2,
        });
        y += h + 0.1;
      } else if (blk.type === 'math') {
        const pretty = latexToUnicode(blk.text);
        const h = Math.min(maxY - y, 0.72);
        pSlide.addShape(pptx.ShapeType.rect, {
          x: rect.x,
          y,
          w: rect.w,
          h,
          fill: { color: palette.mathBg },
          line: { color: palette.cardBorder, width: 1 },
        });
        pSlide.addShape(pptx.ShapeType.rect, {
          x: rect.x,
          y,
          w: 0.07,
          h,
          fill: { color: palette.accent },
          line: { color: palette.accent, width: 0 },
        });
        pSlide.addText(pretty, {
          x: rect.x + 0.14,
          y: y + 0.05,
          w: rect.w - 0.22,
          h: h - 0.1,
          fontFace: 'Cambria Math',
          fontSize: isCol ? 13 : 15,
          bold: true,
          color: palette.title,
          align: 'center',
          valign: 'middle',
        });
        y += h + 0.12;
      } else if (blk.type === 'table') {
        const colCount = Math.max(1, blk.header.length);
        const colW = Array(colCount).fill(Number((rect.w / colCount).toFixed(2)));
        const tableRows = [];
        tableRows.push(
          blk.header.map((cell) => ({
            text: cell,
            options: {
              bold: true,
              color: palette.tableHeadFg,
              fill: { color: palette.tableHeadBg },
              fontFace: fontMain,
              fontSize: isCol ? 10.5 : 12,
              valign: 'middle',
              margin: [4, 6, 4, 6],
            },
          }))
        );
        blk.rows.forEach((row, rIdx) => {
          const isEven = rIdx % 2 === 1;
          const isLast = rIdx === blk.rows.length - 1;
          const cells = [];
          for (let c = 0; c < colCount; c++) {
            cells.push({
              text: row[c] || '',
              options: {
                bold: isLast,
                color: isLast ? palette.accent : palette.text,
                fill: { color: isEven ? palette.tableAltBg : palette.cardBg },
                fontFace: fontMain,
                fontSize: isCol ? 10.5 : 11.5,
                valign: 'middle',
                margin: [4, 6, 4, 6],
              },
            });
          }
          tableRows.push(cells);
        });
        const rowH = isCol ? 0.34 : 0.38;
        const estH = Math.min(maxY - y, tableRows.length * rowH + 0.06);
        pSlide.addTable(tableRows, {
          x: rect.x,
          y,
          w: rect.w,
          colW,
          rowH,
          border: { pt: 0.75, color: palette.cardBorder },
          autoPage: false,
        });
        y += estH + 0.14;
      } else if (blk.type === 'code') {
        const codeLines = blk.text.split('\n');
        const bodyH = Math.min(maxY - y - 0.3, Math.max(0.95, codeLines.length * 0.21 + 0.2));
        const totalH = bodyH + 0.28;
        pSlide.addShape(pptx.ShapeType.rect, {
          x: rect.x,
          y,
          w: rect.w,
          h: totalH,
          fill: { color: palette.codeBg },
          line: { color: palette.cardBorder, width: 0.75 },
        });
        pSlide.addText(blk.lang.toUpperCase(), {
          x: rect.x + 0.14,
          y: y + 0.04,
          w: rect.w - 0.28,
          h: 0.22,
          fontFace: 'Consolas',
          fontSize: 9.5,
          bold: true,
          color: palette.accent,
        });
        pSlide.addText(blk.text, {
          x: rect.x + 0.14,
          y: y + 0.26,
          w: rect.w - 0.28,
          h: bodyH - 0.06,
          fontFace: 'Consolas',
          fontSize: isCol ? 9.5 : 11,
          color: palette.codeFg,
          valign: 'top',
        });
        y += totalH + 0.12;
      } else if (blk.type === 'callout') {
        const estLines = Math.max(1, Math.ceil(blk.text.length / (isCol ? 26 : 58)));
        const h = Math.min(maxY - y, Math.max(0.56, estLines * 0.23 + 0.3));
        const labelMap = { TIP: '实用建议', IMPORTANT: '核心结论', NOTE: '补充说明', WARNING: '注意事项' };
        const barColor = blk.kind === 'WARNING' ? 'D97706' : blk.kind === 'TIP' ? '059669' : palette.accent;
        pSlide.addShape(pptx.ShapeType.rect, {
          x: rect.x,
          y,
          w: rect.w,
          h,
          fill: { color: palette.calloutBg },
          line: { color: palette.cardBorder, width: 0.75 },
        });
        pSlide.addShape(pptx.ShapeType.rect, {
          x: rect.x,
          y,
          w: 0.07,
          h,
          fill: { color: barColor },
          line: { color: barColor, width: 0 },
        });
        pSlide.addText(
          [
            {
              text: `${labelMap[blk.kind] || '要点提示'}：`,
              options: { fontFace: fontMain, fontSize: 11.5, bold: true, color: barColor },
            },
            {
              text: blk.text,
              options: { fontFace: fontMain, fontSize: 11.5, color: palette.text },
            },
          ],
          {
            x: rect.x + 0.16,
            y: y + 0.06,
            w: rect.w - 0.24,
            h: h - 0.12,
            valign: 'middle',
          }
        );
        y += h + 0.12;
      } else if (blk.type === 'image' && blk.src.startsWith('data:image/')) {
        const h = Math.min(maxY - y, 2.4);
        try {
          pSlide.addImage({
            data: blk.src,
            x: rect.x,
            y,
            w: Math.min(rect.w, 4.2),
            h,
            sizing: { type: 'contain', w: Math.min(rect.w, 4.2), h },
          });
          y += h + 0.12;
        } catch (_) {
          // 忽略非法图片数据
        }
      }
    }
    return y;
  }

  // ==================== 导出 1：真正可编辑 .pptx (PptxGenJS MIT) ====================
  async function buildPptxInstance() {
    if (typeof window.PptxGenJS !== 'function') {
      throw new Error('PptxGenJS 离线引擎未就绪');
    }
    const pptx = new window.PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in (16:9)
    pptx.author = '笔映幻灯离线工坊';
    pptx.title = getDeckTitle();
    pptx.subject = 'Markdown 离线生成的可编辑演示文稿';

    const theme = getThemeById(state.themeId);
    const pal = theme.pptx;
    const deckTitle = getDeckTitle();
    const total = state.slides.length;
    const fontMain = 'Microsoft YaHei';

    for (const slide of state.slides) {
      const pSlide = pptx.addSlide();

      if (slide.layout === 'cover' || slide.layout === 'section') {
        pSlide.background = { color: pal.coverBg };
        // 顶部主题装饰条
        pSlide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 13.333,
          h: 0.12,
          fill: { color: pal.accent2 },
          line: { color: pal.accent2, width: 0 },
        });
        // 左侧垂直强调条
        pSlide.addShape(pptx.ShapeType.rect, {
          x: 0.78,
          y: 1.85,
          w: 0.1,
          h: 3.4,
          fill: { color: pal.accent2 },
          line: { color: pal.accent2, width: 0 },
        });

        let cy = 1.85;
        if (slide.tag) {
          pSlide.addText(slide.tag, {
            x: 1.12,
            y: cy,
            w: 10.8,
            h: 0.42,
            fontFace: fontMain,
            fontSize: 13,
            bold: true,
            color: pal.accent2,
          });
          cy += 0.5;
        }

        const blocks = parseMarkdownToBlocks(slide.body);
        const hBlock = blocks.find((b) => b.type === 'heading');
        const others = blocks.filter((b) => b !== hBlock);

        pSlide.addText(hBlock ? hBlock.text : slide.title, {
          x: 1.12,
          y: cy,
          w: 11.2,
          h: 1.65,
          fontFace: fontMain,
          fontSize: 34,
          bold: true,
          color: pal.coverTitle,
          valign: 'middle',
        });
        cy += 1.75;

        others.forEach((blk, idx) => {
          const txt = blk.text || (blk.items ? blk.items.join(' · ') : '');
          if (!txt) return;
          pSlide.addText(stripInlineMarkdown(txt), {
            x: 1.12,
            y: cy,
            w: 11.0,
            h: 0.52,
            fontFace: fontMain,
            fontSize: idx === 0 ? 18 : 14,
            bold: idx === 0,
            color: idx === 0 ? pal.coverTitle : pal.coverSub,
          });
          cy += 0.56;
        });

        pSlide.addText(`${slide.index + 1} / ${total}`, {
          x: 11.4,
          y: 6.95,
          w: 1.3,
          h: 0.3,
          fontFace: fontMain,
          fontSize: 11,
          bold: true,
          color: pal.coverSub,
          align: 'right',
        });
      } else {
        // 标准页 / 双栏页
        pSlide.background = { color: pal.slideBg };
        // 顶部装饰条
        pSlide.addShape(pptx.ShapeType.rect, {
          x: 0,
          y: 0,
          w: 13.333,
          h: 0.09,
          fill: { color: pal.accent },
          line: { color: pal.accent, width: 0 },
        });

        let curY = 0.28;
        if (slide.tag) {
          pSlide.addText(slide.tag, {
            x: 0.62,
            y: curY,
            w: 9.0,
            h: 0.3,
            fontFace: fontMain,
            fontSize: 11,
            bold: true,
            color: pal.accent,
          });
          curY += 0.3;
        }

        const colsRegex = /:::\s*cols\s*\n([\s\S]*?)\n:::/i;
        const colsMatch = slide.body.match(colsRegex);

        if (colsMatch) {
          const before = slide.body.slice(0, colsMatch.index).trim();
          const after = slide.body.slice(colsMatch.index + colsMatch[0].length).trim();
          const parts = colsMatch[1].split(/^\s*\|\|\|\s*$/m);
          const leftBlocks = parseMarkdownToBlocks((parts[0] || '').trim());
          const rightBlocks = parseMarkdownToBlocks(parts.slice(1).join('\n').trim());

          if (before) {
            curY = renderBlocksToPptx(
              pptx,
              pSlide,
              parseMarkdownToBlocks(before),
              { x: 0.62, y: curY, w: 12.1, h: 1.8 },
              pal,
              false
            );
          }

          const colH = after ? Math.max(2.6, 5.65 - curY) : Math.max(3.2, 6.72 - curY);
          // 左右卡片背景
          pSlide.addShape(pptx.ShapeType.rect, {
            x: 0.62,
            y: curY,
            w: 5.9,
            h: colH,
            fill: { color: pal.cardBg },
            line: { color: pal.cardBorder, width: 1 },
          });
          pSlide.addShape(pptx.ShapeType.rect, {
            x: 6.81,
            y: curY,
            w: 5.9,
            h: colH,
            fill: { color: pal.cardBg },
            line: { color: pal.cardBorder, width: 1 },
          });

          renderBlocksToPptx(
            pptx,
            pSlide,
            leftBlocks,
            { x: 0.8, y: curY + 0.14, w: 5.54, h: colH - 0.24 },
            pal,
            true
          );
          renderBlocksToPptx(
            pptx,
            pSlide,
            rightBlocks,
            { x: 6.99, y: curY + 0.14, w: 5.54, h: colH - 0.24 },
            pal,
            true
          );

          if (after) {
            renderBlocksToPptx(
              pptx,
              pSlide,
              parseMarkdownToBlocks(after),
              { x: 0.62, y: curY + colH + 0.12, w: 12.1, h: Math.max(0.65, 6.75 - (curY + colH + 0.12)) },
              pal,
              false
            );
          }
        } else {
          const blocks = parseMarkdownToBlocks(slide.body);
          renderBlocksToPptx(
            pptx,
            pSlide,
            blocks,
            { x: 0.62, y: curY, w: 12.1, h: 6.72 - curY },
            pal,
            false
          );
        }

        // 页脚分隔线与页码
        pSlide.addShape(pptx.ShapeType.rect, {
          x: 0.62,
          y: 6.88,
          w: 12.1,
          h: 0.015,
          fill: { color: pal.cardBorder },
          line: { color: pal.cardBorder, width: 0 },
        });
        pSlide.addText(deckTitle, {
          x: 0.62,
          y: 6.95,
          w: 9.0,
          h: 0.32,
          fontFace: fontMain,
          fontSize: 10.5,
          color: pal.muted,
        });
        pSlide.addText(`${slide.index + 1} / ${total}`, {
          x: 11.2,
          y: 6.95,
          w: 1.52,
          h: 0.32,
          fontFace: fontMain,
          fontSize: 10.5,
          bold: true,
          color: pal.accent,
          align: 'right',
        });
      }

      // 写入原生 PowerPoint 演讲者备注
      if (slide.notes) {
        pSlide.addNotes(slide.notes);
      }
    }

    return pptx;
  }

  function safeFileStem() {
    return getDeckTitle()
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .slice(0, 36) || '笔映幻灯演示稿';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
  }

  async function exportEditablePptx() {
    try {
      showToast('正在生成可编辑 .pptx 演示文稿...', 4000);
      const pptx = await buildPptxInstance();
      const fileName = `${safeFileStem()}.pptx`;
      const blob = await pptx.write({ outputType: 'blob' });
      triggerDownload(blob, fileName);
      showToast(`已导出可编辑 PPTX：${fileName}（WPS / PowerPoint 可直接改字）`, 3200);
      return blob;
    } catch (err) {
      console.error(err);
      showToast('PPTX 导出失败：' + (err && err.message ? err.message : '未知错误'), 4000);
      return null;
    }
  }

  // ==================== 导出 2：单文件零外链离线交互演说稿 HTML ====================
  function extractSlideThemeCss() {
    if (window.__SLIDE_THEME_CSS__) {
      return window.__SLIDE_THEME_CSS__;
    }
    const collected = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch (_) {
        continue;
      }
      if (!rules) continue;
      const href = sheet.href || '';
      if (href.includes('katex')) continue;
      for (const r of Array.from(rules)) {
        const txt = r.cssText || '';
        if (
          txt.includes('.slide-') ||
          txt.includes('.math-display-box') ||
          txt.includes('.code-panel') ||
          txt.includes('.hljs-') ||
          txt.includes('.callout-') ||
          txt.startsWith(':root')
        ) {
          collected.push(txt);
        }
      }
    }
    return collected.join('\n');
  }

  function buildStandaloneHtmlString() {
    const deckTitle = getDeckTitle();
    const theme = getThemeById(state.themeId);
    const total = state.slides.length;
    const slidesPayload = state.slides.map((s) => ({
      index: s.index,
      layout: s.layout,
      title: s.title,
      notes: s.notes,
      html: renderSlideContentHtml(s, total, deckTitle),
    }));

    const katexInlineCss = window.__KATEX_INLINE_CSS__ || '';
    const slideCss = extractSlideThemeCss();
    const safeSlidesJson = JSON.stringify(slidesPayload).replace(/<\/script/gi, '<\\/script');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(deckTitle)} — 离线交互演说稿</title>
<link rel="icon" href="data:," />
<style>
${katexInlineCss}
${slideCss}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#050811;color:#f8fafc;font-family:var(--font-sans)}
.deck-shell{display:flex;flex-direction:column;width:100vw;height:100vh}
.deck-bar{height:48px;padding:0 18px;display:flex;align-items:center;justify-content:space-between;background:rgba(15,23,42,.94);border-bottom:1px solid #1e293b}
.deck-title{font-size:14px;font-weight:700;display:flex;align-items:center;gap:8px}
.deck-tag{font-size:11px;padding:2px 8px;border-radius:999px;background:rgba(56,189,248,.16);color:#38bdf8}
.deck-btns{display:flex;align-items:center;gap:8px}
.d-btn{height:28px;padding:0 11px;border-radius:6px;border:1px solid #334155;background:#1e293b;color:#e2e8f0;font-family:var(--font-sans);font-size:12px;font-weight:600;cursor:pointer}
.d-btn:hover{background:#334155}
.d-btn.active{background:#2563eb;border-color:#60a5fa;color:#fff}
.deck-main{flex:1;min-height:0;display:flex;overflow:hidden}
.deck-stage{flex:1;display:flex;align-items:center;justify-content:center;padding:18px;overflow:hidden}
.deck-scaler{width:1280px;height:720px;flex-shrink:0;transform-origin:center center;border-radius:6px;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,.7)}
.deck-notes{width:320px;background:#0f172a;border-left:1px solid #1e293b;padding:16px;display:flex;flex-direction:column;gap:10px}
.deck-notes.hidden{display:none}
.deck-notes h4{margin:0;font-size:13px;color:#38bdf8;border-bottom:1px solid #1e293b;padding-bottom:8px}
.deck-notes-body{flex:1;overflow-y:auto;font-size:16px;line-height:1.7;color:#e2e8f0;white-space:pre-wrap}
.deck-foot{background:rgba(15,23,42,.96);border-top:1px solid #1e293b}
.deck-prog{height:4px;background:#1e293b}.deck-prog-fill{height:100%;background:linear-gradient(90deg,#2563eb,#38bdf8);transition:width .2s}
.deck-nav{height:44px;display:flex;align-items:center;justify-content:center;gap:16px;font-size:13px;font-weight:700}
@media print{@page{size:1280px 720px;margin:0}html,body{width:1280px;height:auto;overflow:visible!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}.deck-shell{display:none!important}.print-all{display:block!important}.print-page{width:1280px;height:720px;page-break-after:always;break-after:page}}
.print-all{display:none}
</style>
</head>
<body>
<div class="deck-shell">
  <div class="deck-bar">
    <div class="deck-title"><span>${escapeHtml(deckTitle)}</span><span class="deck-tag">${escapeHtml(theme.name)} · 离线交互版</span></div>
    <div class="deck-btns">
      <button id="btn-notes" class="d-btn">演讲备注 (N)</button>
      <button id="btn-fs" class="d-btn">全屏 (F)</button>
      <button id="btn-print" class="d-btn">打印 PDF</button>
    </div>
  </div>
  <div class="deck-main">
    <div id="stage" class="deck-stage">
      <div id="scaler" class="deck-scaler">
        <div id="canvas" class="slide-canvas" data-theme="${escapeHtml(state.themeId)}"></div>
      </div>
    </div>
    <aside id="notes" class="deck-notes hidden">
      <h4>演讲者提词备注</h4>
      <div id="notes-body" class="deck-notes-body"></div>
    </aside>
  </div>
  <div class="deck-foot">
    <div class="deck-prog"><div id="prog" class="deck-prog-fill"></div></div>
    <div class="deck-nav">
      <button id="btn-prev" class="d-btn">← 上一页</button>
      <span id="cnt">1 / ${total}</span>
      <button id="btn-next" class="d-btn">下一页 →</button>
    </div>
  </div>
</div>
<div id="print-all" class="print-all"></div>
<script>
(function(){
  const SLIDES=${safeSlidesJson};
  const THEME=${JSON.stringify(state.themeId)};
  let idx=0,showNotes=false;
  const stage=document.getElementById('stage'),scaler=document.getElementById('scaler'),canvas=document.getElementById('canvas');
  const notesEl=document.getElementById('notes'),notesBody=document.getElementById('notes-body'),cnt=document.getElementById('cnt'),prog=document.getElementById('prog'),btnNotes=document.getElementById('btn-notes');
  function fit(){const r=stage.getBoundingClientRect();const s=Math.min((r.width-28)/1280,(r.height-28)/720);scaler.style.transform='scale('+Math.max(0.15,s).toFixed(4)+')';}
  function render(){
    const s=SLIDES[idx];
    canvas.className='slide-canvas layout-'+s.layout;
    canvas.setAttribute('data-theme',THEME);
    canvas.innerHTML=s.html;
    notesBody.textContent=s.notes||'（本页无演讲备注）';
    cnt.textContent=(idx+1)+' / '+SLIDES.length;
    prog.style.width=(((idx+1)/SLIDES.length)*100).toFixed(1)+'%';
    requestAnimationFrame(fit);
  }
  function step(d){idx=Math.max(0,Math.min(SLIDES.length-1,idx+d));render();}
  document.getElementById('btn-prev').onclick=()=>step(-1);
  document.getElementById('btn-next').onclick=()=>step(1);
  btnNotes.onclick=()=>{showNotes=!showNotes;notesEl.classList.toggle('hidden',!showNotes);btnNotes.classList.toggle('active',showNotes);requestAnimationFrame(fit);};
  document.getElementById('btn-fs').onclick=()=>{if(!document.fullscreenElement){document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{});}else{document.exitFullscreen&&document.exitFullscreen().catch(()=>{});}};
  document.getElementById('btn-print').onclick=()=>{
    const pa=document.getElementById('print-all');
    pa.innerHTML=SLIDES.map(s=>'<div class="print-page"><div class="slide-canvas layout-'+s.layout+'" data-theme="'+THEME+'">'+s.html+'</div></div>').join('');
    window.print();
  };
  window.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key===' '||e.key==='PageDown'){e.preventDefault();step(1);}
    else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();step(-1);}
    else if(e.key==='Home'){idx=0;render();}
    else if(e.key==='End'){idx=SLIDES.length-1;render();}
    else if(e.key==='n'||e.key==='N'){btnNotes.click();}
    else if(e.key==='f'||e.key==='F'){document.getElementById('btn-fs').click();}
  });
  window.addEventListener('resize',fit);
  render();
})();
</script>
</body>
</html>`;
  }

  function exportStandaloneHtml() {
    const htmlStr = buildStandaloneHtmlString();
    const fileName = `${safeFileStem()}_离线演说稿.html`;
    const blob = new Blob([htmlStr], { type: 'text/html;charset=utf-8' });
    triggerDownload(blob, fileName);
    showToast(`已导出零外链离线 HTML：${fileName}`, 3000);
    return htmlStr;
  }

  // ==================== 导出 3：精准 16:9 打印 / 另存高清 PDF ====================
  function exportPrintPdf() {
    const total = state.slides.length;
    const deckTitle = getDeckTitle();
    els.printDeck.innerHTML = state.slides
      .map(
        (s) =>
          `<div class="print-slide-page"><div class="slide-canvas layout-${s.layout}" data-theme="${state.themeId}">${renderSlideContentHtml(s, total, deckTitle)}</div></div>`
      )
      .join('');
    showToast('已准备 16:9 高清打印视图，请在打印弹窗勾选「背景图形」后另存为 PDF', 3500);
    setTimeout(() => window.print(), 120);
  }

  // ==================== 导出 4：fflate 源码与演说稿打包 ZIP ====================
  function exportBundleZip() {
    if (!window.fflate || typeof window.fflate.zipSync !== 'function') {
      showToast('ZIP 打包引擎未就绪');
      return null;
    }
    const stem = safeFileStem();
    const htmlStr = buildStandaloneHtmlString();
    const notesTxt = state.slides
      .map((s) => `=== 第 ${s.index + 1} 页：${s.title} ===\n${s.notes || '（本页无备注）'}`)
      .join('\n\n');

    const enc = window.fflate.strToU8;
    const zipped = window.fflate.zipSync(
      {
        [`${stem}.md`]: enc(state.markdown),
        [`${stem}_离线演说稿.html`]: enc(htmlStr),
        [`${stem}_演讲提词稿.txt`]: enc(notesTxt),
      },
      { level: 6 }
    );
    const blob = new Blob([zipped], { type: 'application/zip' });
    const fileName = `${stem}_全套演说源码包.zip`;
    triggerDownload(blob, fileName);
    showToast(`已打包导出源码包：${fileName}`, 3000);
    return blob;
  }

  // ==================== 本地自动保存 ====================
  function persistState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          markdown: state.markdown,
          themeId: state.themeId,
          templateId: state.templateId,
          currentIndex: state.currentIndex,
        })
      );
    } catch (_) {
      // 隐私模式忽略
    }
  }

  function restoreOrInit() {
    let restored = false;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.markdown === 'string' && parsed.markdown.trim().length > 10) {
          state.markdown = parsed.markdown;
          state.themeId = parsed.themeId || 'academic-crimson';
          state.templateId = parsed.templateId || 'academic-defense';
          state.currentIndex = typeof parsed.currentIndex === 'number' ? parsed.currentIndex : 0;
          restored = true;
        }
      }
    } catch (_) {
      restored = false;
    }

    renderTemplateSelect();
    if (restored) {
      els.templateSelect.value = state.templateId;
      els.mdEditor.value = state.markdown;
      renderThemePills();
      parseAndRender(true);
    } else {
      loadTemplate('academic-defense', true);
    }
  }

  // ==================== 事件绑定 ====================
  function bindEvents() {
    let debounceTimer = null;
    els.mdEditor.addEventListener('input', () => {
      state.markdown = els.mdEditor.value;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        parseAndRender(true);
        syncSlideFromCursor();
      }, 65);
    });

    els.mdEditor.addEventListener('click', syncSlideFromCursor);
    els.mdEditor.addEventListener('keyup', (e) => {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(e.key)) {
        syncSlideFromCursor();
      }
    });

    // Tab 缩进与快捷分页
    els.mdEditor.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        insertAtCursor('  ');
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        insertAtCursor(SNIPPETS.slide);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        persistState();
        showToast('已自动保存至本机浏览器缓存');
      }
    });

    // 拖拽导入 .md
    els.editorDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      els.editorDropzone.classList.add('drag-over');
    });
    els.editorDropzone.addEventListener('dragleave', () => {
      els.editorDropzone.classList.remove('drag-over');
    });
    els.editorDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      els.editorDropzone.classList.remove('drag-over');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.markdown = String(reader.result || '');
        els.mdEditor.value = state.markdown;
        state.currentIndex = 0;
        parseAndRender(false);
        showToast(`已导入文稿：${file.name}`);
      };
      reader.readAsText(file, 'utf-8');
    });

    // 模板下拉切换
    els.templateSelect.addEventListener('change', (e) => {
      loadTemplate(e.target.value, false);
    });

    // 快捷插入按钮
    document.querySelectorAll('[data-insert]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.insert;
        if (type === 'image') {
          els.fileImgInput.click();
        } else if (SNIPPETS[type]) {
          insertAtCursor(SNIPPETS[type]);
        }
      });
    });

    // 本地图片嵌入（离线 Base64）
    els.fileImgInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        insertAtCursor(`\n![${file.name}](${reader.result})\n`);
        showToast(`已嵌入离线图片：${file.name}`);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    // 导入 / 保存 Markdown
    document.getElementById('btn-import-md').addEventListener('click', () => els.fileMdInput.click());
    els.fileMdInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.markdown = String(reader.result || '');
        els.mdEditor.value = state.markdown;
        state.currentIndex = 0;
        parseAndRender(false);
        showToast(`已导入文稿：${file.name}`);
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    document.getElementById('btn-save-md').addEventListener('click', () => {
      const blob = new Blob([state.markdown], { type: 'text/markdown;charset=utf-8' });
      const fileName = `${safeFileStem()}.md`;
      triggerDownload(blob, fileName);
      showToast(`已保存源文件：${fileName}`);
    });

    // 舞台分页控制
    document.getElementById('btn-prev-slide').addEventListener('click', () => goToSlide(state.currentIndex - 1));
    document.getElementById('btn-next-slide').addEventListener('click', () => goToSlide(state.currentIndex + 1));
    document.getElementById('btn-dup-slide').addEventListener('click', duplicateCurrentSlide);
    document.getElementById('btn-del-slide').addEventListener('click', deleteCurrentSlide);
    document.getElementById('btn-add-note-quick').addEventListener('click', () => {
      const cur = state.slides[state.currentIndex];
      if (!cur) return;
      const rawList = state.slides.map((s) => s.raw);
      rawList[state.currentIndex] = cur.raw + '\n\n<!-- notes:\n这里补充本页演讲提词备注。\n-->';
      state.markdown = rawList.join('\n\n---\n\n');
      els.mdEditor.value = state.markdown;
      parseAndRender(true);
      showToast('已在本页末尾插入演讲者备注模板');
    });

    // 顶部主操作按钮
    document.getElementById('btn-present').addEventListener('click', openPresenterMode);
    document.getElementById('btn-export-pptx').addEventListener('click', exportEditablePptx);
    document.getElementById('btn-export-html').addEventListener('click', exportStandaloneHtml);
    document.getElementById('btn-export-pdf').addEventListener('click', exportPrintPdf);
    document.getElementById('btn-export-zip').addEventListener('click', exportBundleZip);

    // 全屏演讲器按钮
    document.getElementById('btn-presenter-exit').addEventListener('click', closePresenterMode);
    document.getElementById('btn-presenter-notes').addEventListener('click', togglePresenterNotes);
    document.getElementById('btn-presenter-fs').addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {});
      } else {
        document.exitFullscreen && document.exitFullscreen().catch(() => {});
      }
    });
    document.getElementById('btn-p-prev').addEventListener('click', () => goToSlide(state.currentIndex - 1));
    document.getElementById('btn-p-next').addEventListener('click', () => goToSlide(state.currentIndex + 1));
    els.btnTimerToggle.addEventListener('click', () => (state.timerRunning ? pauseTimer() : startTimer()));
    document.getElementById('btn-timer-reset').addEventListener('click', () => {
      state.timerSeconds = 0;
      els.presenterTimer.textContent = '00:00';
    });
    document.getElementById('btn-tp-smaller').addEventListener('click', () => {
      state.presenterNotesFontSize = Math.max(13, state.presenterNotesFontSize - 2);
      els.presenterNotesBody.style.fontSize = `${state.presenterNotesFontSize}px`;
    });
    document.getElementById('btn-tp-larger').addEventListener('click', () => {
      state.presenterNotesFontSize = Math.min(28, state.presenterNotesFontSize + 2);
      els.presenterNotesBody.style.fontSize = `${state.presenterNotesFontSize}px`;
    });

    // 全局键盘快捷键
    window.addEventListener('keydown', (e) => {
      if (e.key === 'F5') {
        e.preventDefault();
        openPresenterMode();
        return;
      }
      if (!state.presenterOpen) return;
      if (e.key === 'Escape') {
        closePresenterMode();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        goToSlide(state.currentIndex + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToSlide(state.currentIndex - 1);
      } else if (e.key === 'Home') {
        goToSlide(0);
      } else if (e.key === 'End') {
        goToSlide(state.slides.length - 1);
      } else if (e.key === 'n' || e.key === 'N') {
        togglePresenterNotes();
      } else if (e.key === 'f' || e.key === 'F') {
        document.getElementById('btn-presenter-fs').click();
      }
    });

    // 舞台自适应监听
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => {
        fitScaler(els.stageViewport, els.stageScaler, 20);
        if (state.presenterOpen) {
          fitScaler(els.presenterStageWrap, els.presenterScaler, 28);
        }
      });
      ro.observe(els.stageViewport);
      ro.observe(els.presenterStageWrap);
    }
    window.addEventListener('resize', () => {
      fitScaler(els.stageViewport, els.stageScaler, 20);
      if (state.presenterOpen) {
        fitScaler(els.presenterStageWrap, els.presenterScaler, 28);
      }
    });
  }

  // 暴露干净的调试/E2E 自动化验证接口
  window.__BIYING_APP__ = {
    getState: () => ({
      themeId: state.themeId,
      templateId: state.templateId,
      slideCount: state.slides.length,
      currentIndex: state.currentIndex,
      presenterOpen: state.presenterOpen,
    }),
    setTheme,
    loadTemplate,
    goToSlide,
    openPresenterMode,
    closePresenterMode,
    togglePresenterNotes,
    generatePptxBase64: async () => {
      const pptx = await buildPptxInstance();
      return await pptx.write({ outputType: 'base64' });
    },
    buildStandaloneHtmlString,
    exportBundleZipBytes: () => {
      const stem = safeFileStem();
      const enc = window.fflate.strToU8;
      const zipped = window.fflate.zipSync({
        [`${stem}.md`]: enc(state.markdown),
        [`${stem}_离线演说稿.html`]: enc(buildStandaloneHtmlString()),
      });
      return zipped.length;
    },
  };

  // ==================== 启动 ====================
  bindEvents();
  restoreOrInit();
  requestAnimationFrame(() => fitScaler(els.stageViewport, els.stageScaler, 20));
})();
