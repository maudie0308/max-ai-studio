/* ==========================================================================
   图印卡片 v1.0 — 核心渲染、多卡滑动预览与 2x/3x 高清导出引擎
   依赖：markdown-it (MIT) / html-to-image (MIT) / highlight.js (BSD-3) /
        KaTeX (MIT) / fflate (MIT) — 100% 本地离线零外链
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'tuyin_card_studio_state_v1';

  const SKINS = window.CARD_SKINS || [];
  const RATIOS = window.CARD_RATIOS || [];
  const TEMPLATES = window.CARD_TEMPLATES || [];

  const state = {
    templateId: TEMPLATES[0]?.id || 'viral-checklist',
    markdown: TEMPLATES[0]?.markdown || '',
    skin: TEMPLATES[0]?.skin || 'cream-note',
    ratio: TEMPLATES[0]?.ratio || '3:4',
    viewMode: 'carousel', // 'carousel' | 'focus'
    exportScale: 2,       // 2 | 3
    showAuthor: true,
    author: TEMPLATES[0]?.author || '@深度效率笔记',
    showWatermark: true,
    watermark: TEMPLATES[0]?.watermark || '图印卡片 · 收藏即赚到',
    showPageNum: true,
    fontScale: 100,
    padding: 26,
    shadow: 'soft',       // 'none' | 'soft' | 'elevated'
    activeIndex: 0,
    cards: [],
  };

  // DOM 引用
  const els = {
    templateSelect: document.getElementById('templateSelect'),
    ratioGroup: document.getElementById('ratioGroup'),
    scaleToggle: document.getElementById('scaleToggle'),
    btnExportCurrent: document.getElementById('btnExportCurrent'),
    btnExportZip: document.getElementById('btnExportZip'),
    btnExportLong: document.getElementById('btnExportLong'),
    docStats: document.getElementById('docStats'),
    mdFileInput: document.getElementById('mdFileInput'),
    imgFileInput: document.getElementById('imgFileInput'),
    btnImportMd: document.getElementById('btnImportMd'),
    btnSaveMd: document.getElementById('btnSaveMd'),
    syntaxBar: document.getElementById('syntaxBar'),
    btnInsertImg: document.getElementById('btnInsertImg'),
    mdEditor: document.getElementById('mdEditor'),
    editorSyncLabel: document.getElementById('editorSyncLabel'),
    skinGrid: document.getElementById('skinGrid'),
    chkShowAuthor: document.getElementById('chkShowAuthor'),
    inputAuthor: document.getElementById('inputAuthor'),
    chkShowWatermark: document.getElementById('chkShowWatermark'),
    inputWatermark: document.getElementById('inputWatermark'),
    chkShowPageNum: document.getElementById('chkShowPageNum'),
    rangeFontScale: document.getElementById('rangeFontScale'),
    valFontScale: document.getElementById('valFontScale'),
    rangePadding: document.getElementById('rangePadding'),
    valPadding: document.getElementById('valPadding'),
    shadowGroup: document.getElementById('shadowGroup'),
    activeCardBadge: document.getElementById('activeCardBadge'),
    activeCardDim: document.getElementById('activeCardDim'),
    viewModeGroup: document.getElementById('viewModeGroup'),
    btnPrevCard: document.getElementById('btnPrevCard'),
    btnNextCard: document.getElementById('btnNextCard'),
    btnDupCard: document.getElementById('btnDupCard'),
    btnDelCard: document.getElementById('btnDelCard'),
    stageViewport: document.getElementById('stageViewport'),
    cardTrack: document.getElementById('cardTrack'),
    cardNavStrip: document.getElementById('cardNavStrip'),
    toastStack: document.getElementById('toastStack'),
    exportOverlay: document.getElementById('exportOverlay'),
    exportTitle: document.getElementById('exportTitle'),
    exportSub: document.getElementById('exportSub'),
    exportProgressFill: document.getElementById('exportProgressFill'),
    exportStage: document.getElementById('exportStage'),
  };

  /* ------------------------------------------------------------------------
     Markdown-it + Highlight.js + KaTeX + Callout + Checklist 安全渲染管线
     ------------------------------------------------------------------------ */

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const md = window.markdownit({
    html: false,
    breaks: true,
    linkify: true,
    typographer: true,
  });

  // 定制代码块渲染为精致 macOS 终端卡片窗口
  md.renderer.rules.fence = function (tokens, idx) {
    const token = tokens[idx];
    const info = (token.info || '').trim();
    const langRaw = info.split(/\s+/)[0] || '';
    const langLabel = langRaw || 'CODE';
    const rawCode = token.content;
    let highlighted = '';

    try {
      if (window.hljs && langRaw && window.hljs.getLanguage(langRaw)) {
        highlighted = window.hljs.highlight(rawCode, { language: langRaw, ignoreIllegals: true }).value;
      } else if (window.hljs) {
        highlighted = window.hljs.highlightAuto(rawCode).value;
      } else {
        highlighted = escapeHtml(rawCode);
      }
    } catch (_err) {
      highlighted = escapeHtml(rawCode);
    }

    return (
      '<div class="code-window">' +
        '<div class="code-window-bar">' +
          '<span class="code-dots"><span></span><span></span><span></span></span>' +
          '<span class="code-lang">' + escapeHtml(langLabel) + '</span>' +
        '</div>' +
        '<pre><code class="hljs language-' + escapeHtml(langRaw || 'text') + '">' + highlighted + '</code></pre>' +
      '</div>'
    );
  };

  // KaTeX 公式预保护 & 后回填（严格跳过围栏代码块与行内代码）
  function renderMarkdownRich(rawMd) {
    const mathTokens = [];
    const codeTokens = [];

    // 1) 临时提取围栏代码块和行内代码，避免其中的 $ 被误识别为公式
    let working = rawMd.replace(/```[\s\S]*?```/g, (m) => {
      const id = codeTokens.length;
      codeTokens.push(m);
      return `@@CODEFENCE_${id}@@`;
    });

    working = working.replace(/`[^`\n]+`/g, (m) => {
      const id = codeTokens.length;
      codeTokens.push(m);
      return `@@INLINECODE_${id}@@`;
    });

    // 2) 提取块级公式 $$ ... $$
    working = working.replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr) => {
      const id = mathTokens.length;
      let html = '';
      try {
        html = window.katex
          ? '<div class="math-block">' + window.katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false }) + '</div>'
          : '<div class="math-block">' + escapeHtml(expr.trim()) + '</div>';
      } catch (_e) {
        html = '<div class="math-block">' + escapeHtml(expr.trim()) + '</div>';
      }
      mathTokens.push(html);
      return `\n\n@@MATHBLOCK_${id}@@\n\n`;
    });

    // 3) 提取行内公式 $ ... $（避免货币数字如 ¥19.9 或 $50 误判：要求非空白首尾且不跨行）
    working = working.replace(/(^|[^\\$])\$([^\s$][^$\n]*?[^\s$]|[^\s$])\$/g, (full, pre, expr) => {
      // 若纯数字金额如 $100 则保留原文
      if (/^\d[\d,.]*$/.test(expr.trim())) return full;
      const id = mathTokens.length;
      let html = '';
      try {
        html = window.katex
          ? window.katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false })
          : escapeHtml(expr.trim());
      } catch (_e) {
        html = escapeHtml(expr.trim());
      }
      mathTokens.push(html);
      return `${pre}@@MATHINLINE_${id}@@`;
    });

    // 4) 还原代码片段以便 markdown-it 正常高亮
    working = working.replace(/@@INLINECODE_(\d+)@@/g, (_m, i) => codeTokens[Number(i)]);
    working = working.replace(/@@CODEFENCE_(\d+)@@/g, (_m, i) => codeTokens[Number(i)]);

    // 5) 渲染 Markdown HTML
    let html = md.render(working);

    // 6) 回填 KaTeX 渲染后的公式 HTML
    html = html.replace(/<p>@@MATHBLOCK_(\d+)@@<\/p>/g, (_m, i) => mathTokens[Number(i)]);
    html = html.replace(/@@MATHBLOCK_(\d+)@@/g, (_m, i) => mathTokens[Number(i)]);
    html = html.replace(/@@MATHINLINE_(\d+)@@/g, (_m, i) => mathTokens[Number(i)]);

    // 7) DOM 后处理：转换 [!TIP]/[!NOTE]/[!IMPORTANT]/[!WARNING]/[!QUOTE] 提示框 & 清单勾选徽章
    const holder = document.createElement('div');
    holder.innerHTML = html;

    // 处理 Callout 引用卡片
    const CALLOUT_LABELS = {
      TIP: '实用技巧',
      NOTE: '要点备注',
      IMPORTANT: '核心结论',
      WARNING: '避坑提醒',
      QUOTE: '金句摘录',
    };

    holder.querySelectorAll('blockquote').forEach((bq) => {
      const firstP = bq.querySelector('p');
      if (!firstP) return;
      const rawHtml = firstP.innerHTML.trim();
      const match = rawHtml.match(/^\[!(TIP|NOTE|IMPORTANT|WARNING|QUOTE)\]\s*([^\n<]*)?(?:<br\s*\/?>)?([\s\S]*)$/i);
      if (!match) return;

      const kind = match[1].toUpperCase();
      const customTitle = (match[2] || '').trim();
      const restFirstP = (match[3] || '').trim();

      const box = document.createElement('div');
      box.className = `callout-box callout-${kind.toLowerCase()}`;

      if (kind !== 'QUOTE' || customTitle) {
        const titleEl = document.createElement('div');
        titleEl.className = 'callout-title';
        titleEl.textContent = customTitle || CALLOUT_LABELS[kind] || kind;
        box.appendChild(titleEl);
      }

      if (restFirstP) {
        const p = document.createElement('p');
        p.innerHTML = restFirstP;
        box.appendChild(p);
      }

      let sibling = firstP.nextElementSibling;
      while (sibling) {
        const next = sibling.nextElementSibling;
        box.appendChild(sibling);
        sibling = next;
      }

      bq.replaceWith(box);
    });

    // 处理勾选清单徽章 (- [x] / - [ ])
    holder.querySelectorAll('ul').forEach((ul) => {
      const items = Array.from(ul.children).filter((n) => n.tagName === 'LI');
      let hasChecklist = false;
      items.forEach((li) => {
        const target = li.firstElementChild && li.firstElementChild.tagName === 'P' ? li.firstElementChild : li;
        const m = target.innerHTML.match(/^\s*\[([ xX])\]\s+([\s\S]*)$/);
        if (m) {
          hasChecklist = true;
          const checked = m[1].toLowerCase() === 'x';
          li.classList.add('check-item');
          target.innerHTML = m[2];
          const badge = document.createElement('span');
          badge.className = 'check-badge ' + (checked ? 'is-done' : 'is-todo');
          badge.textContent = checked ? '✓' : '';
          li.insertBefore(badge, li.firstChild);
        }
      });
      if (hasChecklist) {
        ul.classList.add('checklist');
      }
    });

    return holder.innerHTML;
  }

  /* ------------------------------------------------------------------------
     智能分卡解析（严格忽略代码块内部的 ---）
     ------------------------------------------------------------------------ */

  function splitMarkdownIntoCards(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const chunks = [];
    let current = [];
    let inFence = false;
    let startLine = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*```/.test(line)) {
        inFence = !inFence;
        current.push(line);
        continue;
      }
      if (!inFence && /^\s*---\s*$/.test(line)) {
        chunks.push({ raw: current.join('\n').trim(), startLine, endLine: i - 1 });
        current = [];
        startLine = i + 1;
      } else {
        current.push(line);
      }
    }
    chunks.push({ raw: current.join('\n').trim(), startLine, endLine: lines.length - 1 });

    const valid = chunks.filter((c) => c.raw.length > 0);
    if (valid.length === 0) {
      valid.push({ raw: '# 新建空白卡片\n\n开始输入你的 Markdown 内容...', startLine: 0, endLine: 0 });
    }

    return valid.map((chunk, idx) => {
      let bodyMd = chunk.raw;
      let badge = '';

      // 提取顶部 <!-- badge: xxx --> 指令
      bodyMd = bodyMd.replace(/<!--\s*badge:\s*([\s\S]*?)-->/i, (_m, b) => {
        badge = b.trim();
        return '';
      }).trim();

      // 提取卡片短标题用于导航和导出命名
      const headingMatch = bodyMd.match(/^#{1,3}\s+(.+)$/m);
      const rawTitle = headingMatch
        ? headingMatch[1].replace(/[*_`~$\\]/g, '').trim()
        : (badge || `卡片 ${idx + 1}`);

      return {
        index: idx,
        badge,
        title: rawTitle,
        markdown: bodyMd,
        raw: chunk.raw,
        startLine: chunk.startLine,
        endLine: chunk.endLine,
      };
    });
  }

  function sanitizeFilename(name, fallback) {
    const cleaned = String(name || '')
      .replace(/[\\/:*?"<>|\r\n\t]+/g, '')
      .replace(/\s+/g, '')
      .slice(0, 12);
    return cleaned || fallback;
  }

  function getCardFileName(card, idx, total) {
    const num = String(idx + 1).padStart(2, '0');
    if (idx === 0) return `${num}_封面卡.png`;
    if (total >= 2 && idx === total - 1) return `${num}_尾页卡.png`;
    const short = sanitizeFilename(card.badge || card.title, `内容卡${num}`);
    return `${num}_${short}.png`;
  }

  function getCardRoleLabel(idx, total) {
    if (idx === 0) return '封面卡';
    if (total >= 2 && idx === total - 1) return '尾页卡';
    return `正文卡 ${idx + 1}`;
  }

  function getRatioConfig() {
    return RATIOS.find((r) => r.id === state.ratio) || RATIOS[0];
  }

  function getRatioClass() {
    return 'ratio-' + state.ratio.replace(':', '-');
  }

  /* ------------------------------------------------------------------------
     构建单张卡片或长图 DOM
     ------------------------------------------------------------------------ */

  function createCardCanvasNode(card, idx, total, isLongMode) {
    const canvas = document.createElement('div');
    const classes = [
      'card-canvas',
      `skin-${state.skin}`,
      getRatioClass(),
      `shadow-${state.shadow}`,
    ];
    if (idx === 0) classes.push('is-cover-card');
    canvas.className = classes.join(' ');
    canvas.style.setProperty('--card-font-scale', (state.fontScale / 100).toFixed(2));
    canvas.style.setProperty('--card-pad', `${state.padding}px`);

    const inner = document.createElement('div');
    inner.className = 'card-inner';

    // 页眉（作者 + 页码）
    const header = document.createElement('header');
    const showHeader = state.showAuthor || (state.showPageNum && !isLongMode);
    header.className = 'card-header' + (showHeader ? '' : ' is-hidden');

    const authorEl = document.createElement('div');
    authorEl.className = 'card-author-badge' + (state.showAuthor ? '' : ' is-hidden');
    authorEl.innerHTML =
      '<span class="author-dot"></span>' +
      '<span class="author-text">' + escapeHtml(state.author || '@图印卡片') + '</span>';

    const pageEl = document.createElement('div');
    pageEl.className = 'card-page-pill' + (state.showPageNum ? '' : ' is-hidden');
    pageEl.textContent = isLongMode
      ? `长图 · ${total} 节`
      : `${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

    header.appendChild(authorEl);
    header.appendChild(pageEl);
    inner.appendChild(header);

    // 卡片正文
    const body = document.createElement('div');
    body.className = 'card-body';

    if (isLongMode) {
      // 长图一镜到底模式：无缝串联全部卡片章节
      state.cards.forEach((c, cIdx) => {
        if (cIdx > 0) {
          const divider = document.createElement('div');
          divider.className = 'long-section-divider';
          divider.innerHTML = `<span class="long-section-num">PART ${String(cIdx + 1).padStart(2, '0')}</span>`;
          body.appendChild(divider);
        }
        if (c.badge) {
          const bRow = document.createElement('div');
          bRow.className = 'card-badge-row';
          bRow.innerHTML = `<span class="card-topic-badge">${escapeHtml(c.badge)}</span>`;
          body.appendChild(bRow);
        }
        const sectionWrap = document.createElement('div');
        sectionWrap.className = 'long-section-content';
        sectionWrap.innerHTML = renderMarkdownRich(c.markdown);
        body.appendChild(sectionWrap);
      });
    } else {
      if (card.badge) {
        const badgeRow = document.createElement('div');
        badgeRow.className = 'card-badge-row';
        badgeRow.innerHTML = `<span class="card-topic-badge">${escapeHtml(card.badge)}</span>`;
        inner.appendChild(badgeRow);
      }
      body.innerHTML = renderMarkdownRich(card.markdown);
    }

    inner.appendChild(body);

    // 页脚（水印 + 滑动提示）
    const footer = document.createElement('footer');
    footer.className = 'card-footer' + (state.showWatermark ? '' : ' is-hidden');

    const wm = document.createElement('span');
    wm.className = 'card-watermark';
    wm.textContent = state.watermark || '';

    const mark = document.createElement('span');
    mark.className = 'card-footer-mark';
    if (isLongMode) {
      mark.textContent = '图印长图 · 完';
    } else if (total > 1 && idx < total - 1) {
      mark.textContent = idx === 0 ? '向右滑动 →' : 'NEXT →';
    } else {
      mark.textContent = 'END · 欢迎收藏';
    }

    footer.appendChild(wm);
    footer.appendChild(mark);
    inner.appendChild(footer);

    canvas.appendChild(inner);
    return canvas;
  }

  /* ------------------------------------------------------------------------
     完整 UI 渲染与状态同步
     ------------------------------------------------------------------------ */

  function renderPreview(scrollToActive) {
    state.cards = splitMarkdownIntoCards(state.markdown);
    if (state.activeIndex >= state.cards.length) {
      state.activeIndex = state.cards.length - 1;
    }
    if (state.activeIndex < 0) state.activeIndex = 0;

    const total = state.cards.length;
    const charCount = state.markdown.replace(/\s+/g, '').length;
    els.docStats.textContent = `共 ${total} 张卡 · ${charCount} 字`;

    const ratioCfg = getRatioConfig();
    const isLong = state.ratio === 'long';
    const isFocus = !isLong && state.viewMode === 'focus';

    els.stageViewport.classList.toggle('is-long-mode', isLong);
    els.stageViewport.classList.toggle('is-focus-mode', isFocus);

    const activeCard = state.cards[state.activeIndex];
    const roleLabel = isLong ? '一镜到底长图' : getCardRoleLabel(state.activeIndex, total);
    els.activeCardBadge.textContent = isLong
      ? `长图一镜到底模式 · 已串联 ${total} 节内容`
      : `第 ${state.activeIndex + 1} / ${total} 张 · ${roleLabel}`;
    els.editorSyncLabel.textContent = `当前定位：第 ${state.activeIndex + 1} 张 · ${getCardRoleLabel(state.activeIndex, total)}`;

    const expW = ratioCfg.width * state.exportScale;
    const expH = ratioCfg.height ? `${ratioCfg.height * state.exportScale}` : '自适应';
    els.activeCardDim.textContent = `输出规格：${expW} × ${expH} px (${state.exportScale}x)`;

    // 渲染舞台卡片
    els.cardTrack.innerHTML = '';

    if (isLong) {
      const slot = document.createElement('div');
      slot.className = 'card-slot is-active';
      const slotTag = document.createElement('div');
      slotTag.className = 'card-slot-tag';
      slotTag.textContent = `长图一镜到底 · ${total} 节`;
      const slotInner = document.createElement('div');
      slotInner.className = 'card-slot-inner';
      slotInner.appendChild(createCardCanvasNode(state.cards[0], 0, total, true));
      slot.appendChild(slotTag);
      slot.appendChild(slotInner);
      els.cardTrack.appendChild(slot);
    } else {
      const indicesToRender = isFocus ? [state.activeIndex] : state.cards.map((_, i) => i);
      indicesToRender.forEach((idx) => {
        const card = state.cards[idx];
        const slot = document.createElement('div');
        slot.className = 'card-slot' + (idx === state.activeIndex ? ' is-active' : '');
        slot.dataset.index = String(idx);

        const slotTag = document.createElement('div');
        slotTag.className = 'card-slot-tag';
        slotTag.textContent = `${String(idx + 1).padStart(2, '0')} · ${getCardRoleLabel(idx, total)}`;

        const slotInner = document.createElement('div');
        slotInner.className = 'card-slot-inner';
        const cardNode = createCardCanvasNode(card, idx, total, false);
        slotInner.appendChild(cardNode);

        slot.appendChild(slotTag);
        slot.appendChild(slotInner);
        slot.addEventListener('click', () => {
          if (state.activeIndex !== idx) {
            state.activeIndex = idx;
            updateActiveHighlight(false);
          }
        });

        els.cardTrack.appendChild(slot);

        // 轻量内容溢出检测提示
        requestAnimationFrame(() => {
          const bodyEl = cardNode.querySelector('.card-body');
          if (bodyEl && bodyEl.scrollHeight > bodyEl.clientHeight + 8) {
            const tip = document.createElement('div');
            tip.className = 'card-overflow-tip';
            tip.textContent = '内容略满 · 建议调小字号或用 --- 分卡';
            slot.appendChild(tip);
          }
        });
      });
    }

    // 渲染底部页码索引条
    els.cardNavStrip.innerHTML = '';
    state.cards.forEach((card, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-pill' + (idx === state.activeIndex ? ' is-active' : '');
      const shortTitle = (card.title || '').slice(0, 8);
      btn.textContent = `${String(idx + 1).padStart(2, '0')} ${idx === 0 ? '封面卡' : shortTitle}`;
      btn.addEventListener('click', () => {
        state.activeIndex = idx;
        if (state.viewMode === 'focus' && !isLong) {
          renderPreview(false);
        } else {
          updateActiveHighlight(true);
        }
        jumpEditorToCard(idx);
      });
      els.cardNavStrip.appendChild(btn);
    });

    if (scrollToActive && !isLong && !isFocus) {
      scrollActiveSlotIntoView();
    }

    saveState();
  }

  function updateActiveHighlight(shouldScroll) {
    const total = state.cards.length;
    const isLong = state.ratio === 'long';
    els.activeCardBadge.textContent = isLong
      ? `长图一镜到底模式 · 已串联 ${total} 节内容`
      : `第 ${state.activeIndex + 1} / ${total} 张 · ${getCardRoleLabel(state.activeIndex, total)}`;
    els.editorSyncLabel.textContent = `当前定位：第 ${state.activeIndex + 1} 张 · ${getCardRoleLabel(state.activeIndex, total)}`;

    els.cardTrack.querySelectorAll('.card-slot').forEach((slot) => {
      slot.classList.toggle('is-active', Number(slot.dataset.index) === state.activeIndex);
    });
    els.cardNavStrip.querySelectorAll('.nav-pill').forEach((pill, i) => {
      pill.classList.toggle('is-active', i === state.activeIndex);
    });
    if (shouldScroll) {
      scrollActiveSlotIntoView();
    }
  }

  function scrollActiveSlotIntoView() {
    const activeSlot = els.cardTrack.querySelector(`.card-slot[data-index="${state.activeIndex}"]`);
    if (activeSlot && typeof activeSlot.scrollIntoView === 'function') {
      activeSlot.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }

  function jumpEditorToCard(idx) {
    const card = state.cards[idx];
    if (!card) return;
    const lines = els.mdEditor.value.split('\n');
    let offset = 0;
    for (let i = 0; i < card.startLine && i < lines.length; i++) {
      offset += lines[i].length + 1;
    }
    els.mdEditor.focus();
    els.mdEditor.setSelectionRange(offset, offset);
  }

  function syncActiveCardFromCursor() {
    const pos = els.mdEditor.selectionStart || 0;
    const before = els.mdEditor.value.slice(0, pos);
    const currentLine = before.split('\n').length - 1;
    for (let i = 0; i < state.cards.length; i++) {
      const c = state.cards[i];
      if (currentLine >= c.startLine && currentLine <= c.endLine + 1) {
        if (state.activeIndex !== i) {
          state.activeIndex = i;
          if (state.viewMode === 'focus' && state.ratio !== 'long') {
            renderPreview(false);
          } else {
            updateActiveHighlight(true);
          }
        }
        break;
      }
    }
  }

  /* ------------------------------------------------------------------------
     高质量离线导出引擎（html-to-image MIT + fflate MIT）
     完全支持 http://127.0.0.1 与 file:// 零报错、零外链导出 2x / 3x PNG 与 ZIP
     ------------------------------------------------------------------------ */

  function showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = 'toast' + (type ? ` is-${type}` : '');
    toast.textContent = message;
    els.toastStack.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  function setExportOverlay(visible, title, sub, percent) {
    els.exportOverlay.hidden = !visible;
    if (title) els.exportTitle.textContent = title;
    if (sub) els.exportSub.textContent = sub;
    if (typeof percent === 'number') {
      els.exportProgressFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    }
  }

  function dataUrlToUint8Array(dataUrl) {
    const parts = dataUrl.split(',');
    const bin = atob(parts[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  }

  function triggerDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function renderNodeToCanvas(cardNode, pixelRatio) {
    els.exportStage.innerHTML = '';
    els.exportStage.appendChild(cardNode);

    // 等待浏览器布局稳定
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

    const rect = cardNode.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    const hasKatex = Boolean(cardNode.querySelector('.katex'));

    // 传入预内联的 base64 KaTeX @font-face（或空串 ""）彻底避免 html-to-image 访问 document.styleSheets，
    // 确保在 file:// 与 http:// 下都 0 SecurityError、0 CORS 报错且公式字体 100% 精准！
    const fontEmbedCSS = hasKatex ? (window.__KATEX_FONT_FACE_CSS__ || '') : '';

    const canvas = await window.htmlToImage.toCanvas(cardNode, {
      width,
      height,
      pixelRatio,
      cacheBust: false,
      fontEmbedCSS,
      skipAutoScale: true,
    });

    els.exportStage.innerHTML = '';
    return canvas;
  }

  async function renderCardPngBytes(idx, pixelRatio) {
    const total = state.cards.length;
    const isLong = state.ratio === 'long';
    const card = state.cards[idx] || state.cards[0];
    const node = createCardCanvasNode(card, idx, total, isLong);
    const canvas = await renderNodeToCanvas(node, pixelRatio);
    const dataUrl = canvas.toDataURL('image/png');
    return {
      bytes: dataUrlToUint8Array(dataUrl),
      width: canvas.width,
      height: canvas.height,
      canvas,
      filename: isLong ? '图印卡片_一镜到底长图.png' : getCardFileName(card, idx, total),
    };
  }

  async function exportCurrentCardPng(silentReturn) {
    try {
      setExportOverlay(true, '正在渲染高清卡片 PNG...', `清晰度 ${state.exportScale}x · 纯本地离线渲染`, 45);
      const res = await renderCardPngBytes(state.activeIndex, state.exportScale);
      setExportOverlay(true, '渲染完成', `${res.filename} (${res.width}×${res.height})`, 100);
      const blob = new Blob([res.bytes], { type: 'image/png' });
      if (!silentReturn) {
        triggerDownloadBlob(blob, res.filename);
        showToast(`已导出高清卡片：${res.filename}（${res.width}×${res.height}px）`, 'success');
      }
      return res;
    } catch (err) {
      console.error(err);
      showToast('导出失败：' + (err.message || err), 'error');
      throw err;
    } finally {
      setTimeout(() => setExportOverlay(false), 180);
    }
  }

  async function exportAllCardsZip(silentReturn) {
    const total = state.cards.length;
    const wasLong = state.ratio === 'long';
    try {
      setExportOverlay(true, `正在批量渲染全部 ${total} 张卡片...`, '正在逐页生成无损高清 PNG', 5);
      const files = {};
      const manifest = [];

      for (let i = 0; i < total; i++) {
        const card = state.cards[i];
        const filename = getCardFileName(card, i, total);
        setExportOverlay(
          true,
          `正在渲染卡片 ${i + 1} / ${total}`,
          `${filename} (${state.exportScale}x 高清)`,
          Math.round(((i + 0.3) / total) * 88)
        );
        // 即使当前在长图预览，批量 ZIP 依然按 3:4 独立多卡逐张打包！
        const prevRatio = state.ratio;
        if (wasLong) state.ratio = '3:4';
        const node = createCardCanvasNode(card, i, total, false);
        if (wasLong) state.ratio = prevRatio;

        const canvas = await renderNodeToCanvas(node, state.exportScale);
        const bytes = dataUrlToUint8Array(canvas.toDataURL('image/png'));
        files[filename] = bytes;
        manifest.push({ filename, width: canvas.width, height: canvas.height, size: bytes.length });
      }

      setExportOverlay(true, '正在离线打包 ZIP...', `共 ${total} 张高清卡片`, 95);
      const zipped = window.fflate.zipSync(files, { level: 0 });
      const firstTitle = sanitizeFilename(state.cards[0]?.title, '知识卡片');
      const zipFilename = `图印卡片_${firstTitle}_${total}张高清包.zip`;

      const blob = new Blob([zipped], { type: 'application/zip' });
      if (!silentReturn) {
        triggerDownloadBlob(blob, zipFilename);
        showToast(`批量导出成功：${zipFilename}（含 ${total} 张高清 PNG）`, 'success');
      }
      return { bytes: zipped, filename: zipFilename, manifest };
    } catch (err) {
      console.error(err);
      showToast('批量导出 ZIP 失败：' + (err.message || err), 'error');
      throw err;
    } finally {
      setTimeout(() => setExportOverlay(false), 180);
    }
  }

  async function exportStitchedLongImage(silentReturn) {
    const total = state.cards.length;
    try {
      if (state.ratio === 'long') {
        setExportOverlay(true, '正在渲染一镜到底长图...', `${state.exportScale}x 高清长图`, 55);
        const res = await renderCardPngBytes(0, state.exportScale);
        const blob = new Blob([res.bytes], { type: 'image/png' });
        if (!silentReturn) {
          triggerDownloadBlob(blob, res.filename);
          showToast(`已导出一镜到底长图（${res.width}×${res.height}px）`, 'success');
        }
        return res;
      }

      // 多卡模式：逐张渲染后无缝垂直拼接成单张完整知识长图
      setExportOverlay(true, `正在拼接 ${total} 张卡片为高清长图...`, '离线逐卡渲染中', 8);
      const canvases = [];
      for (let i = 0; i < total; i++) {
        setExportOverlay(
          true,
          `长图渲染中 (${i + 1} / ${total})`,
          getCardFileName(state.cards[i], i, total),
          Math.round(((i + 0.5) / total) * 85)
        );
        const node = createCardCanvasNode(state.cards[i], i, total, false);
        const c = await renderNodeToCanvas(node, state.exportScale);
        canvases.push(c);
      }

      const gap = 16 * state.exportScale;
      const pad = 20 * state.exportScale;
      const maxW = Math.max(...canvases.map((c) => c.width));
      const totalH = pad * 2 + canvases.reduce((sum, c) => sum + c.height, 0) + gap * Math.max(0, canvases.length - 1);

      const stitched = document.createElement('canvas');
      stitched.width = maxW + pad * 2;
      stitched.height = totalH;
      const ctx = stitched.getContext('2d');

      // 根据当前皮肤深浅铺底色
      const skinMeta = SKINS.find((s) => s.id === state.skin);
      ctx.fillStyle = skinMeta && skinMeta.darkCode ? '#0b101b' : '#f1f5f9';
      ctx.fillRect(0, 0, stitched.width, stitched.height);

      let y = pad;
      for (const c of canvases) {
        const x = Math.round((stitched.width - c.width) / 2);
        ctx.drawImage(c, x, y);
        y += c.height + gap;
      }

      setExportOverlay(true, '正在生成长图 PNG...', `${stitched.width}×${stitched.height}px`, 96);
      const bytes = dataUrlToUint8Array(stitched.toDataURL('image/png'));
      const firstTitle = sanitizeFilename(state.cards[0]?.title, '知识长图');
      const filename = `图印卡片_${firstTitle}_拼接长图.png`;
      const blob = new Blob([bytes], { type: 'image/png' });

      if (!silentReturn) {
        triggerDownloadBlob(blob, filename);
        showToast(`已导出拼接长图：${filename}（${stitched.width}×${stitched.height}px）`, 'success');
      }
      return { bytes, width: stitched.width, height: stitched.height, filename };
    } catch (err) {
      console.error(err);
      showToast('导出长图失败：' + (err.message || err), 'error');
      throw err;
    } finally {
      setTimeout(() => setExportOverlay(false), 180);
    }
  }

  /* ------------------------------------------------------------------------
     快捷语法插入与卡片增删改
     ------------------------------------------------------------------------ */

  const SNIPPETS = {
    split: '\n\n---\n\n<!-- badge: 新卡片标签 -->\n## 新卡片标题\n\n在此输入本页核心内容...\n',
    badge: '<!-- badge: 干货精选 -->\n',
    callout: '\n> [!TIP] 核心亮点\n> 在这里写下一句最值得读者收藏的金句或方法论总结。\n',
    checklist: '\n- [x] 已完成的核心动作一\n- [x] 已完成的核心动作二\n- [ ] 待执行的下一步计划\n',
    code: '\n```python\ndef greet(name: str) -> str:\n    return f"你好，{name}！欢迎使用图印卡片"\n```\n',
    math: '\n$$E = mc^2, \\qquad \\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}$$\n',
    table: '\n| 方案维度 | 传统手工排版 | 图印卡片工坊 |\n|---|---|---|\n| 制作耗时 | 40 分钟 | **30 秒出图** |\n| 风格统一 | 易跑版错位 | **10 套皮肤一键换** |\n',
  };

  function insertAtCursor(snippet) {
    const ta = els.mdEditor;
    const start = ta.selectionStart || 0;
    const end = ta.selectionEnd || 0;
    const val = ta.value;
    ta.value = val.slice(0, start) + snippet + val.slice(end);
    const nextPos = start + snippet.length;
    ta.focus();
    ta.setSelectionRange(nextPos, nextPos);
    state.markdown = ta.value;
    renderPreview(false);
    syncActiveCardFromCursor();
  }

  function duplicateActiveCard() {
    const cards = splitMarkdownIntoCards(state.markdown);
    if (!cards.length) return;
    const copy = cards[state.activeIndex].raw;
    const rawList = cards.map((c) => c.raw);
    rawList.splice(state.activeIndex + 1, 0, copy);
    state.markdown = rawList.join('\n\n---\n\n');
    state.activeIndex += 1;
    els.mdEditor.value = state.markdown;
    renderPreview(true);
    showToast('已复制当前卡片', 'success');
  }

  function deleteActiveCard() {
    const cards = splitMarkdownIntoCards(state.markdown);
    if (cards.length <= 1) {
      showToast('至少保留 1 张卡片', 'error');
      return;
    }
    const rawList = cards.map((c) => c.raw);
    rawList.splice(state.activeIndex, 1);
    state.markdown = rawList.join('\n\n---\n\n');
    state.activeIndex = Math.max(0, state.activeIndex - 1);
    els.mdEditor.value = state.markdown;
    renderPreview(true);
    showToast('已删除该卡片');
  }

  /* ------------------------------------------------------------------------
     本地持久化与控件初始化
     ------------------------------------------------------------------------ */

  function saveState() {
    try {
      const payload = {
        templateId: state.templateId,
        markdown: state.markdown,
        skin: state.skin,
        ratio: state.ratio,
        viewMode: state.viewMode,
        exportScale: state.exportScale,
        showAuthor: state.showAuthor,
        author: state.author,
        showWatermark: state.showWatermark,
        watermark: state.watermark,
        showPageNum: state.showPageNum,
        fontScale: state.fontScale,
        padding: state.padding,
        shadow: state.shadow,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (_e) {
      // file:// 或隐私模式禁用 localStorage 时静默忽略
    }
  }

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.markdown === 'string' && parsed.markdown.trim()) {
        Object.assign(state, parsed);
      }
    } catch (_e) {
      // ignore
    }
  }

  function buildControls() {
    // 1. 模板下拉
    els.templateSelect.innerHTML = '';
    TEMPLATES.forEach((tpl) => {
      const opt = document.createElement('option');
      opt.value = tpl.id;
      opt.textContent = tpl.name;
      els.templateSelect.appendChild(opt);
    });
    els.templateSelect.value = state.templateId;

    // 2. 画幅比例按钮组
    els.ratioGroup.innerHTML = '';
    RATIOS.forEach((r) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ratio-btn' + (r.id === state.ratio ? ' is-active' : '');
      btn.dataset.ratio = r.id;
      btn.textContent = r.label;
      btn.addEventListener('click', () => {
        state.ratio = r.id;
        els.ratioGroup.querySelectorAll('.ratio-btn').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.ratio === r.id);
        });
        renderPreview(false);
      });
      els.ratioGroup.appendChild(btn);
    });

    // 3. 10 套皮肤网格按钮
    els.skinGrid.innerHTML = '';
    SKINS.forEach((skin) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skin-chip' + (skin.id === state.skin ? ' is-active' : '');
      btn.dataset.skin = skin.id;
      btn.title = `${skin.name} · ${skin.tag}`;
      btn.innerHTML =
        '<span class="skin-dots">' +
          skin.swatches.map((hex) => `<span class="skin-dot" style="background:${hex}"></span>`).join('') +
        '</span>' +
        `<span class="skin-chip-name">${escapeHtml(skin.name)}</span>`;
      btn.addEventListener('click', () => {
        setSkin(skin.id);
      });
      els.skinGrid.appendChild(btn);
    });

    syncInputsFromState();
  }

  function syncInputsFromState() {
    els.mdEditor.value = state.markdown;
    els.chkShowAuthor.checked = state.showAuthor;
    els.inputAuthor.value = state.author;
    els.chkShowWatermark.checked = state.showWatermark;
    els.inputWatermark.value = state.watermark;
    els.chkShowPageNum.checked = state.showPageNum;
    els.rangeFontScale.value = String(state.fontScale);
    els.valFontScale.textContent = `${state.fontScale}%`;
    els.rangePadding.value = String(state.padding);
    els.valPadding.textContent = String(state.padding);

    els.skinGrid.querySelectorAll('.skin-chip').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.skin === state.skin);
    });
    els.ratioGroup.querySelectorAll('.ratio-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.ratio === state.ratio);
    });
    els.shadowGroup.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.shadow === state.shadow);
    });
    els.scaleToggle.querySelectorAll('.scale-btn').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.scale) === state.exportScale);
    });
    els.viewModeGroup.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.view === state.viewMode);
    });
  }

  function setSkin(skinId) {
    state.skin = skinId;
    els.skinGrid.querySelectorAll('.skin-chip').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.skin === skinId);
    });
    renderPreview(false);
  }

  function applyTemplate(tplId) {
    const tpl = TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    state.templateId = tpl.id;
    state.markdown = tpl.markdown;
    state.skin = tpl.skin;
    state.ratio = tpl.ratio;
    state.author = tpl.author;
    state.watermark = tpl.watermark;
    state.activeIndex = 0;
    syncInputsFromState();
    renderPreview(true);
    showToast(`已载入模板：${tpl.name}`, 'success');
  }

  function bindEvents() {
    let debounceTimer = null;
    els.mdEditor.addEventListener('input', () => {
      state.markdown = els.mdEditor.value;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        renderPreview(false);
        syncActiveCardFromCursor();
      }, 110);
    });

    els.mdEditor.addEventListener('click', syncActiveCardFromCursor);
    els.mdEditor.addEventListener('keyup', syncActiveCardFromCursor);

    els.templateSelect.addEventListener('change', (e) => {
      applyTemplate(e.target.value);
    });

    // 清晰度 2x / 3x
    els.scaleToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.scale-btn');
      if (!btn) return;
      state.exportScale = Number(btn.dataset.scale) || 2;
      syncInputsFromState();
      renderPreview(false);
    });

    // 视图模式
    els.viewModeGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.viewMode = btn.dataset.view;
      syncInputsFromState();
      renderPreview(false);
    });

    // 阴影控制
    els.shadowGroup.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.shadow = btn.dataset.shadow;
      syncInputsFromState();
      renderPreview(false);
    });

    // 页眉页脚、字号、边距实时联动
    els.chkShowAuthor.addEventListener('change', () => {
      state.showAuthor = els.chkShowAuthor.checked;
      renderPreview(false);
    });
    els.inputAuthor.addEventListener('input', () => {
      state.author = els.inputAuthor.value;
      renderPreview(false);
    });
    els.chkShowWatermark.addEventListener('change', () => {
      state.showWatermark = els.chkShowWatermark.checked;
      renderPreview(false);
    });
    els.inputWatermark.addEventListener('input', () => {
      state.watermark = els.inputWatermark.value;
      renderPreview(false);
    });
    els.chkShowPageNum.addEventListener('change', () => {
      state.showPageNum = els.chkShowPageNum.checked;
      renderPreview(false);
    });
    els.rangeFontScale.addEventListener('input', () => {
      state.fontScale = Number(els.rangeFontScale.value);
      els.valFontScale.textContent = `${state.fontScale}%`;
      renderPreview(false);
    });
    els.rangePadding.addEventListener('input', () => {
      state.padding = Number(els.rangePadding.value);
      els.valPadding.textContent = String(state.padding);
      renderPreview(false);
    });

    // 翻卡与增删
    els.btnPrevCard.addEventListener('click', () => {
      if (state.activeIndex > 0) {
        state.activeIndex -= 1;
        state.viewMode === 'focus' ? renderPreview(false) : updateActiveHighlight(true);
      }
    });
    els.btnNextCard.addEventListener('click', () => {
      if (state.activeIndex < state.cards.length - 1) {
        state.activeIndex += 1;
        state.viewMode === 'focus' ? renderPreview(false) : updateActiveHighlight(true);
      }
    });
    els.btnDupCard.addEventListener('click', duplicateActiveCard);
    els.btnDelCard.addEventListener('click', deleteActiveCard);

    // 语法快捷插入
    els.syntaxBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-insert]');
      if (!btn) return;
      const key = btn.dataset.insert;
      if (SNIPPETS[key]) insertAtCursor(SNIPPETS[key]);
    });

    // 本地图片离线转 DataURL 插入
    els.btnInsertImg.addEventListener('click', () => els.imgFileInput.click());
    els.imgFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const alt = sanitizeFilename(file.name.replace(/\.[^.]+$/, ''), '配图');
        insertAtCursor(`\n![${alt}](${reader.result})\n`);
        showToast(`已离线嵌入本地图片：${file.name}`, 'success');
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    // 导入 / 保存 Markdown 文件
    els.btnImportMd.addEventListener('click', () => els.mdFileInput.click());
    els.mdFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.markdown = String(reader.result || '');
        state.activeIndex = 0;
        els.mdEditor.value = state.markdown;
        renderPreview(true);
        showToast(`已导入文稿：${file.name}`, 'success');
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    els.btnSaveMd.addEventListener('click', () => {
      const title = sanitizeFilename(state.cards[0]?.title, '图印卡片文稿');
      const blob = new Blob([state.markdown], { type: 'text/markdown;charset=utf-8' });
      triggerDownloadBlob(blob, `${title}.md`);
      showToast(`已保存源码：${title}.md`, 'success');
    });

    // 三大高清导出按钮
    els.btnExportCurrent.addEventListener('click', () => exportCurrentCardPng(false));
    els.btnExportZip.addEventListener('click', () => exportAllCardsZip(false));
    els.btnExportLong.addEventListener('click', () => exportStitchedLongImage(false));

    // 拖拽 .md 文件到编辑器直接打开
    els.mdEditor.addEventListener('dragover', (e) => e.preventDefault());
    els.mdEditor.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file && /\.(md|markdown|txt)$/i.test(file.name)) {
        e.preventDefault();
        const reader = new FileReader();
        reader.onload = () => {
          state.markdown = String(reader.result || '');
          state.activeIndex = 0;
          els.mdEditor.value = state.markdown;
          renderPreview(true);
          showToast(`已拖入文稿：${file.name}`, 'success');
        };
        reader.readAsText(file, 'utf-8');
      }
    });
  }

  /* ------------------------------------------------------------------------
     初始化启动 & 暴露标准接口供测试脚本调用
     ------------------------------------------------------------------------ */

  loadSavedState();
  buildControls();
  bindEvents();
  renderPreview(false);

  window.__CARD_STUDIO_API__ = {
    getState: () => ({
      templateId: state.templateId,
      skin: state.skin,
      ratio: state.ratio,
      cardCount: state.cards.length,
      activeIndex: state.activeIndex,
      exportScale: state.exportScale,
      skinsCount: SKINS.length,
      templatesCount: TEMPLATES.length,
    }),
    setSkin,
    applyTemplate,
    setRatio: (r) => {
      state.ratio = r;
      syncInputsFromState();
      renderPreview(false);
    },
    setActiveIndex: (i) => {
      state.activeIndex = i;
      updateActiveHighlight(true);
    },
    exportCurrentPngBase64: async () => {
      const res = await exportCurrentCardPng(true);
      let bin = '';
      for (let i = 0; i < res.bytes.length; i++) bin += String.fromCharCode(res.bytes[i]);
      return { filename: res.filename, width: res.width, height: res.height, byteLength: res.bytes.length, base64: btoa(bin) };
    },
    exportAllZipBase64: async () => {
      const res = await exportAllCardsZip(true);
      let bin = '';
      for (let i = 0; i < res.bytes.length; i++) bin += String.fromCharCode(res.bytes[i]);
      return { filename: res.filename, byteLength: res.bytes.length, manifest: res.manifest, base64: btoa(bin) };
    },
    exportLongPngBase64: async () => {
      const res = await exportStitchedLongImage(true);
      let bin = '';
      for (let i = 0; i < res.bytes.length; i++) bin += String.fromCharCode(res.bytes[i]);
      return { filename: res.filename, width: res.width, height: res.height, byteLength: res.bytes.length, base64: btoa(bin) };
    },
  };
})();
