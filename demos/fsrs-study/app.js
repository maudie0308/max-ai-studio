/* ==========================================================================
 * 忆轨 FSRS v1.0 — 核心应用引擎
 * 100% 离线零外链：ts-fsrs v6.0.1 + markdown-it + KaTeX + fflate + Pure SVG
 * ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'yigui_fsrs_v1_state';
  const IDB_NAME = 'yigui_fsrs_db';
  const IDB_STORE = 'snapshots';
  const IDB_KEY = 'current';
  const DAY_MS = 86400000;

  const FSRS = window.FSRS;
  const md = window.markdownit({ html: false, breaks: true, linkify: false });

  /* ===================== 工具函数 ===================== */
  function dateKeyLocal(d) {
    const dt = d instanceof Date ? d : new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * DAY_MS);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function formatIntervalZh(dueDate, nowDate) {
    const diffMs = Math.max(0, new Date(dueDate).getTime() - nowDate.getTime());
    const mins = diffMs / 60000;
    if (mins < 1.5) return '1 分钟';
    if (mins < 60) return `${Math.round(mins)} 分钟`;
    const hours = mins / 60;
    if (hours < 23.5) return `${Math.round(hours)} 小时`;
    const days = hours / 24;
    if (days < 30) return `${Math.max(1, Math.round(days))} 天`;
    if (days < 365) return `${(days / 30).toFixed(1).replace(/\.0$/, '')} 个月`;
    return `${(days / 365).toFixed(1).replace(/\.0$/, '')} 年`;
  }

  function stateLabel(st) {
    switch (Number(st)) {
      case 0: return '新卡';
      case 1: return '学习中';
      case 2: return '复习中';
      case 3: return '重学中';
      default: return '新卡';
    }
  }

  function plainSummary(markdown) {
    return String(markdown || '')
      .replace(/\{\{c\d+::([\s\S]*?)(?:::[\s\S]*?)?\}\}/g, '$1')
      .replace(/\$\$[\s\S]*?\$\$/g, ' [公式] ')
      .replace(/\$([^$\n]+)\$/g, '$1')
      .replace(/[#>*`_\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ===================== FSRS v6 引擎封装 ===================== */
  function buildScheduler(settings) {
    const retention = Math.min(0.97, Math.max(0.75, Number(settings.request_retention || 0.9)));
    const maxInt = Math.min(36500, Math.max(30, Number(settings.maximum_interval || 365)));
    return FSRS.fsrs(
      FSRS.generatorParameters({
        request_retention: retention,
        maximum_interval: maxInt,
        enable_fuzz: false,
        enable_short_term: true
      })
    );
  }

  function toFsrsCard(raw) {
    const base = FSRS.createEmptyCard(new Date());
    if (!raw) return base;
    return {
      due: raw.due ? new Date(raw.due) : base.due,
      stability: Number(raw.stability || 0),
      difficulty: Number(raw.difficulty || 0),
      scheduled_days: Number(raw.scheduled_days || 0),
      reps: Number(raw.reps || 0),
      lapses: Number(raw.lapses || 0),
      learning_steps: Number(raw.learning_steps || 0),
      state: Number(raw.state || 0),
      last_review: raw.last_review ? new Date(raw.last_review) : undefined
    };
  }

  function serializeFsrsCard(card) {
    return {
      due: card.due instanceof Date ? card.due.toISOString() : new Date(card.due).toISOString(),
      stability: Number(card.stability || 0),
      difficulty: Number(card.difficulty || 0),
      scheduled_days: Number(card.scheduled_days || 0),
      reps: Number(card.reps || 0),
      lapses: Number(card.lapses || 0),
      learning_steps: Number(card.learning_steps || 0),
      state: Number(card.state || 0),
      last_review: card.last_review
        ? (card.last_review instanceof Date ? card.last_review.toISOString() : new Date(card.last_review).toISOString())
        : null
    };
  }

  /* ===================== 渲染管道：Markdown + KaTeX + Cloze ===================== */
  function renderMathInFragment(text) {
    // 渲染行内与块级 KaTeX 公式（用于挖空内部等片段）
    let out = String(text || '');
    out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
      try {
        return window.katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false, strict: false });
      } catch (e) {
        return escapeHtml(expr);
      }
    });
    out = out.replace(/(?<!\\)\$([^\n$]+?)\$/g, (_, expr) => {
      if (!expr.trim()) return '$' + expr + '$';
      try {
        return window.katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false, strict: false });
      } catch (e) {
        return escapeHtml(expr);
      }
    });
    return out;
  }

  function renderRichCard(rawMarkdown, options) {
    const opts = options || {};
    const revealAll = Boolean(opts.revealed);
    const peekedSet = opts.peekedClozes || new Set();
    let src = String(rawMarkdown || '');

    // Step 1: 保护代码块与行内代码，避免其中的 $ 或 {{c1::}} 被误处理
    const codeTokens = [];
    src = src.replace(/```[\s\S]*?```/g, (m) => {
      const key = `@@YGCODE_${codeTokens.length}@@`;
      codeTokens.push(m);
      return key;
    });
    src = src.replace(/`[^`\n]+`/g, (m) => {
      const key = `@@YGCODE_${codeTokens.length}@@`;
      codeTokens.push(m);
      return key;
    });

    // Step 2: 提取原生 Cloze 挖空 {{c1::答案}} 或 {{c1::答案::提示}}
    const clozeTokens = [];
    src = src.replace(/\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g, (_, num, answer, hint) => {
      const idx = clozeTokens.length;
      const key = `@@YGCLOZE_${idx}@@`;
      const isShown = revealAll || peekedSet.has(idx);
      let html;
      if (isShown) {
        const inner = renderMathInFragment(answer.trim());
        // 如果内部不是 KaTeX HTML，则支持基础加粗/行内代码
        const safeInner = inner.includes('katex') ? inner : md.renderInline(answer.trim());
        html = `<span class="cloze-revealed" data-cloze-idx="${idx}">${safeInner}</span>`;
      } else {
        const label = hint && hint.trim() ? hint.trim() : `挖空 c${num} · 点击或按 Space 揭晓`;
        html = `<span class="cloze-blank" data-cloze-idx="${idx}" title="点击揭晓此空">[ ${escapeHtml(label)} ]</span>`;
      }
      clozeTokens.push(html);
      return key;
    });

    // Step 3: 提取 KaTeX 块级公式 $$...$$ 与行内公式 $...$
    const mathTokens = [];
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
      const key = `@@YGMATH_${mathTokens.length}@@`;
      // 若块级公式内部包含之前提取的 @@YGCLOZE_i@@，将其在渲染后替换或分别渲染
      if (expr.includes('@@YGCLOZE_')) {
        // 拆成带挖空混合公式渲染
        const parts = expr.split(/(@@YGCLOZE_\d+@@)/g);
        const pieces = parts.map((p) => {
          if (/^@@YGCLOZE_\d+@@$/.test(p)) return p;
          const t = p.trim();
          if (!t) return '';
          try {
            return window.katex.renderToString(t, { displayMode: false, throwOnError: false, strict: false });
          } catch (e) {
            return escapeHtml(t);
          }
        });
        mathTokens.push(`<div class="katex-display" style="display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;">${pieces.join('')}</div>`);
      } else {
        try {
          mathTokens.push(window.katex.renderToString(expr.trim(), { displayMode: true, throwOnError: false, strict: false }));
        } catch (e) {
          mathTokens.push(`<pre>${escapeHtml(expr)}</pre>`);
        }
      }
      return key;
    });

    src = src.replace(/(?<!\\)\$([^\n$]+?)\$/g, (_, expr) => {
      if (!expr.trim()) return '$' + expr + '$';
      const key = `@@YGMATH_${mathTokens.length}@@`;
      if (expr.includes('@@YGCLOZE_')) {
        const parts = expr.split(/(@@YGCLOZE_\d+@@)/g);
        const pieces = parts.map((p) => {
          if (/^@@YGCLOZE_\d+@@$/.test(p)) return p;
          const t = p.trim();
          if (!t) return '';
          try {
            return window.katex.renderToString(t, { displayMode: false, throwOnError: false, strict: false });
          } catch (e) {
            return escapeHtml(t);
          }
        });
        mathTokens.push(`<span class="inline-math-cloze">${pieces.join('')}</span>`);
      } else {
        try {
          mathTokens.push(window.katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false, strict: false }));
        } catch (e) {
          mathTokens.push(`<code>${escapeHtml(expr)}</code>`);
        }
      }
      return key;
    });

    // Step 4: 还原代码块并交由 markdown-it 渲染
    codeTokens.forEach((rawCode, i) => {
      src = src.replace(`@@YGCODE_${i}@@`, () => rawCode);
    });
    let html = md.render(src);

    // Step 5: 回填 KaTeX 与 Cloze HTML
    mathTokens.forEach((mHtml, i) => {
      html = html.replace(`@@YGMATH_${i}@@`, () => mHtml);
    });
    clozeTokens.forEach((cHtml, i) => {
      html = html.replace(`@@YGCLOZE_${i}@@`, () => cHtml);
    });

    return html;
  }

  /* ===================== 双层离线持久化（IndexedDB + localStorage） ===================== */
  const Persistence = {
    idbReady: false,
    openDB() {
      return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') return resolve(null);
        try {
          const req = indexedDB.open(IDB_NAME, 1);
          req.onupgradeneeded = (ev) => {
            const db = ev.target.result;
            if (!db.objectStoreNames.contains(IDB_STORE)) {
              db.createObjectStore(IDB_STORE);
            }
          };
          req.onsuccess = () => {
            Persistence.idbReady = true;
            resolve(req.result);
          };
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    },
    async load() {
      let lsObj = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) lsObj = JSON.parse(raw);
      } catch (e) {
        lsObj = null;
      }

      let idbObj = null;
      try {
        const db = await this.openDB();
        if (db) {
          idbObj = await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, 'readonly');
            const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
          });
        }
      } catch (e) {
        idbObj = null;
      }

      if (idbObj && lsObj) {
        return (idbObj.updatedAt || 0) >= (lsObj.updatedAt || 0) ? idbObj : lsObj;
      }
      return idbObj || lsObj || null;
    },
    async save(stateObj) {
      stateObj.updatedAt = Date.now();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stateObj));
      } catch (e) {
        // 忽略容量限制，交由 IndexedDB 承接
      }
      try {
        const db = await this.openDB();
        if (db) {
          await new Promise((resolve) => {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(stateObj, IDB_KEY);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          });
        }
      } catch (e) {
        // 忽略 file:// 特殊环境 IndexedDB 限制，localStorage 已持久化
      }
    }
  };

  /* ===================== 初始默认牌组与体验学习种子构建 ===================== */
  function createInitialState(withDemoHistory) {
    const now = new Date();
    const settings = {
      request_retention: 0.9,
      maximum_interval: 365,
      theme: 'light',
      pomoFocusMins: 25,
      pomoBreakMins: 5,
      pomoSound: true
    };
    const sched = buildScheduler(settings);
    const decks = window.YIGUI_SEED.BUILTIN_DECKS.map((d) => ({ ...d }));

    const cards = window.YIGUI_SEED.BUILTIN_CARDS.map((c, idx) => {
      let fsrsCard = FSRS.createEmptyCard(now);

      if (withDemoHistory) {
        // 前 15 张代表卡模拟真实 FSRS v6 历史复习，一部分今日到期（用于开箱展示真实 S/D/R 与 4 档间隔），一部分分布在未来 1~6 天
        if (idx === 0) {
          // 旗舰首卡 mp-01：模拟真实历史复习（Hard -> Good -> 今日到期），呈现典型 S≈7~10天、D≈5.1、R≈89~91% 黄金复习窗口
          const t1 = addDays(now, -12);
          let step1 = sched.repeat(FSRS.createEmptyCard(t1), t1)[FSRS.Rating.Good].card;
          const t1b = new Date(t1.getTime() + 15 * 60000);
          step1 = sched.repeat(step1, t1b)[FSRS.Rating.Good].card;
          const t2 = addDays(now, -7);
          let step2 = sched.repeat(step1, t2)[FSRS.Rating.Good].card;
          step2.due = new Date(now.getTime() - 12 * 3600 * 1000);
          fsrsCard = step2;
        } else if (idx % 5 === 0 && idx <= 45) {
          // 每个牌组各有 2 张复习中今日到期卡（排在旗舰首卡之后）
          const t1 = addDays(now, -12);
          const s1 = sched.repeat(FSRS.createEmptyCard(t1), t1)[FSRS.Rating.Easy].card;
          s1.due = new Date(now.getTime() - (50 - idx) * 180000);
          fsrsCard = s1;
        } else if (idx % 3 === 1 && idx <= 50) {
          // 均匀分布到未来 +1 ~ +6 天到期，让 7 日负荷预测柱状图饱满真实
          const offsetFuture = (Math.floor(idx / 3) % 6) + 1;
          const t1 = addDays(now, -10);
          const s1 = sched.repeat(FSRS.createEmptyCard(t1), t1)[FSRS.Rating.Easy].card;
          const t2 = addDays(now, -3);
          const s2 = sched.repeat(s1, t2)[FSRS.Rating.Good].card;
          s2.due = addDays(now, offsetFuture);
          fsrsCard = s2;
        } else if (idx % 7 === 2 && idx <= 50) {
          // 少量已掌握长稳定度卡（S >= 14天）
          const t1 = addDays(now, -22);
          const s1 = sched.repeat(FSRS.createEmptyCard(t1), t1)[FSRS.Rating.Easy].card;
          const t2 = addDays(now, -11);
          const s2 = sched.repeat(s1, t2)[FSRS.Rating.Easy].card;
          s2.due = addDays(now, 12 + (idx % 10));
          fsrsCard = s2;
        }
      }

      return {
        id: c.id,
        deckId: c.deckId,
        type: c.type || '挖空考点卡',
        tags: Array.isArray(c.tags) ? [...c.tags] : [],
        front: c.front,
        back: c.back,
        createdAt: addDays(now, -30).toISOString(),
        fsrs: serializeFsrsCard(fsrsCard)
      };
    });

    // 生成真实自然的 365 天历史活跃热力图（含最近 14 天连续打卡）
    const dailyCounts = {};
    if (withDemoHistory) {
      let seed = 20261226;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      for (let d = 364; d >= 0; d--) {
        const dt = addDays(now, -d);
        const key = dateKeyLocal(dt);
        if (d === 0) {
          dailyCounts[key] = 8; // 今日已刷 8 次，继续刷会实时叠加
        } else if (d <= 14) {
          dailyCounts[key] = 10 + Math.floor(rand() * 24);
        } else {
          const r = rand();
          // 越近期越勤奋
          const activeProb = d < 90 ? 0.72 : d < 200 ? 0.56 : 0.42;
          if (r < activeProb) {
            dailyCounts[key] = 4 + Math.floor(rand() * 28);
          }
        }
      }
    }

    return {
      version: '1.0',
      engine: 'ts-fsrs@6.0.1',
      updatedAt: Date.now(),
      settings,
      decks,
      cards,
      dailyCounts,
      reviewLogs: [],
      pomoCompletedToday: 0,
      pomoLastDate: dateKeyLocal(now)
    };
  }

  /* ===================== 全局运行状态 ===================== */
  let state = null;
  let scheduler = null;
  let activeView = 'study';
  let activeDeckId = 'all'; // 'all' 或具体 deck.id
  let practiceAheadMode = false;
  let currentCardId = null;
  let isAnswerRevealed = false;
  let peekedClozes = new Set();
  let lastReviewUndo = null;
  let editingCardId = null;
  let parsedImportQueue = [];

  // 番茄钟运行状态
  const pomo = {
    mode: 'focus', // 'focus' | 'break'
    running: false,
    remainingSec: 25 * 60,
    timerId: null
  };

  /* ===================== DOM 快捷引用 ===================== */
  const $ = (id) => document.getElementById(id);

  function toast(msg, type) {
    const box = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type || ''}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }

  /* ===================== 核心队列与 FSRS 统计计算 ===================== */
  function isCardDue(card, now) {
    return new Date(card.fsrs.due).getTime() <= now.getTime();
  }

  function getDeckCards(deckId) {
    if (!deckId || deckId === 'all') return state.cards;
    return state.cards.filter((c) => c.deckId === deckId);
  }

  function getStudyQueue(deckId, includeAhead) {
    const now = new Date();
    const pool = getDeckCards(deckId);
    const due = pool.filter((c) => isCardDue(c, now));
    // 优先复习中/学习中到期卡，再刷未学新卡
    due.sort((a, b) => {
      const aRev = a.fsrs.state > 0 ? 0 : 1;
      const bRev = b.fsrs.state > 0 ? 0 : 1;
      if (aRev !== bRev) return aRev - bRev;
      return new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime();
    });
    if (due.length > 0 || !includeAhead) return due;
    return [...pool].sort((a, b) => new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime());
  }

  function computeStreakDays() {
    const now = new Date();
    let streak = 0;
    for (let i = 0; i < 366; i++) {
      const key = dateKeyLocal(addDays(now, -i));
      if ((state.dailyCounts[key] || 0) > 0) {
        streak++;
      } else if (i === 0) {
        continue; // 今天还没刷完不算断签，继续查昨天
      } else {
        break;
      }
    }
    return streak;
  }

  function computeAverageRetention() {
    const now = new Date();
    const reviewed = state.cards.filter((c) => c.fsrs.state > 0 && c.fsrs.stability > 0);
    if (reviewed.length === 0) return state.settings.request_retention || 0.9;
    let sum = 0;
    reviewed.forEach((c) => {
      const r = scheduler.retrievability(toFsrsCard(c.fsrs), now);
      sum += Number.isFinite(r) ? r : 0.9;
    });
    return sum / reviewed.length;
  }

  function getCardDeck(deckId) {
    return state.decks.find((d) => d.id === deckId) || state.decks[0];
  }

  /* ===================== 主刷卡舞台渲染 ===================== */
  function selectNextCard(keepCurrentIfValid) {
    const queue = getStudyQueue(activeDeckId, practiceAheadMode);
    if (queue.length === 0) {
      currentCardId = null;
      return;
    }
    if (keepCurrentIfValid && currentCardId && queue.some((c) => c.id === currentCardId)) {
      return;
    }
    currentCardId = queue[0].id;
    isAnswerRevealed = false;
    peekedClozes = new Set();
  }

  function renderDeckRail() {
    const now = new Date();
    const listEl = $('deckList');
    const allDue = state.cards.filter((c) => isCardDue(c, now)).length;
    const allNew = state.cards.filter((c) => c.fsrs.state === 0).length;
    const allMastered = state.cards.filter((c) => c.fsrs.stability >= 7).length;
    const allPct = state.cards.length ? Math.round((allMastered / state.cards.length) * 100) : 0;

    let html = `
      <div class="deck-item ${activeDeckId === 'all' ? 'active' : ''}" data-deck-id="all">
        <div class="deck-item-top">
          <span class="deck-icon" style="background:linear-gradient(135deg,#4f46e5,#06b6d4)">全</span>
          <span class="deck-name">全部牌组混合复习</span>
        </div>
        <div class="deck-counts">
          <span class="cnt-pill ${allDue > 0 ? 'cnt-due' : 'cnt-ok'}">待复习 ${allDue}</span>
          <span class="cnt-pill cnt-new">新卡 ${allNew}</span>
          <span class="cnt-total">${state.cards.length}张</span>
        </div>
        <div class="deck-bar-track"><div class="deck-bar-fill" style="width:${allPct}%;background:#4f46e5"></div></div>
      </div>
    `;

    state.decks.forEach((d) => {
      const cards = state.cards.filter((c) => c.deckId === d.id);
      const dueCnt = cards.filter((c) => isCardDue(c, now)).length;
      const newCnt = cards.filter((c) => c.fsrs.state === 0).length;
      const mastered = cards.filter((c) => c.fsrs.stability >= 7).length;
      const pct = cards.length ? Math.round((mastered / cards.length) * 100) : 0;
      html += `
        <div class="deck-item ${activeDeckId === d.id ? 'active' : ''}" data-deck-id="${escapeHtml(d.id)}">
          <div class="deck-item-top">
            <span class="deck-icon" style="background:${escapeHtml(d.color || '#4f46e5')}">${escapeHtml(d.icon || d.name.slice(0, 1))}</span>
            <span class="deck-name" title="${escapeHtml(d.name)}">${escapeHtml(d.name)}</span>
          </div>
          <div class="deck-counts">
            <span class="cnt-pill ${dueCnt > 0 ? 'cnt-due' : 'cnt-ok'}">${dueCnt > 0 ? '待复习 ' + dueCnt : '已清空'}</span>
            <span class="cnt-pill cnt-new">新卡 ${newCnt}</span>
            <span class="cnt-total">${cards.length}张</span>
          </div>
          <div class="deck-bar-track"><div class="deck-bar-fill" style="width:${pct}%;background:${escapeHtml(d.color || '#4f46e5')}"></div></div>
        </div>
      `;
    });

    listEl.innerHTML = html;
    listEl.querySelectorAll('.deck-item').forEach((el) => {
      el.addEventListener('click', () => {
        activeDeckId = el.getAttribute('data-deck-id');
        practiceAheadMode = false;
        selectNextCard(false);
        renderAll();
      });
    });

    // 今日 KPI
    const todayKey = dateKeyLocal(now);
    $('kpiTodayReviewed').textContent = state.dailyCounts[todayKey] || 0;
    $('kpiStreakDays').textContent = `${computeStreakDays()} 天`;
    $('kpiAvgRetention').textContent = `${Math.round(computeAverageRetention() * 100)}%`;
    $('kpiTotalCards').textContent = state.cards.length;
  }

  function renderStudyStage() {
    const now = new Date();
    const deckObj = activeDeckId === 'all' ? null : getCardDeck(activeDeckId);
    const queue = getStudyQueue(activeDeckId, practiceAheadMode);
    $('stageDeckName').textContent = deckObj ? deckObj.name : '全部牌组混合复习';
    $('stageProgressPill').textContent = practiceAheadMode
      ? `提前预习模式 · ${queue.length} 张`
      : `今日待复习 ${queue.length} 张`;
    $('undoReviewBtn').disabled = !lastReviewUndo;

    const card = state.cards.find((c) => c.id === currentCardId);
    if (!card) {
      $('flashcardBox').classList.add('hidden');
      $('emptyDoneBox').classList.remove('hidden');
      $('editCurrentCardBtn').disabled = true;
      renderRightDock(null);
      return;
    }

    $('flashcardBox').classList.remove('hidden');
    $('emptyDoneBox').classList.add('hidden');
    $('editCurrentCardBtn').disabled = false;

    const cDeck = getCardDeck(card.deckId);
    const stateBadge = $('cardStateBadge');
    stateBadge.textContent = stateLabel(card.fsrs.state);
    stateBadge.className = `state-badge state-${card.fsrs.state || 0}`;
    $('cardTypeBadge').textContent = card.type || '记忆卡片';
    $('cardDeckChip').textContent = cDeck ? cDeck.name : '默认牌组';
    $('cardTagsRow').innerHTML = (card.tags || [])
      .slice(0, 4)
      .map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`)
      .join('');

    // 渲染正面（含 Cloze 与 KaTeX）
    const frontEl = $('cardFrontRender');
    frontEl.innerHTML = renderRichCard(card.front, {
      revealed: isAnswerRevealed,
      peekedClozes
    });
    // 点击单个挖空块可局部揭晓
    frontEl.querySelectorAll('.cloze-blank').forEach((span) => {
      span.addEventListener('click', () => {
        const idx = Number(span.getAttribute('data-cloze-idx'));
        peekedClozes.add(idx);
        renderStudyStage();
      });
    });

    // 渲染背面与操作按钮
    if (isAnswerRevealed) {
      $('cardAnswerDivider').classList.remove('hidden');
      $('cardBackRender').classList.remove('hidden');
      $('cardBackRender').innerHTML = renderRichCard(card.back || '*（此卡暂无额外背面解析）*', { revealed: true });
      $('revealActionBar').classList.add('hidden');
      $('ratingActionBar').classList.remove('hidden');

      // 使用真实 ts-fsrs v6 计算 4 档精确下一次复习间隔
      const preview = scheduler.repeat(toFsrsCard(card.fsrs), now);
      $('rateInt1').textContent = formatIntervalZh(preview[FSRS.Rating.Again].card.due, now);
      $('rateInt2').textContent = formatIntervalZh(preview[FSRS.Rating.Hard].card.due, now);
      $('rateInt3').textContent = formatIntervalZh(preview[FSRS.Rating.Good].card.due, now);
      $('rateInt4').textContent = formatIntervalZh(preview[FSRS.Rating.Easy].card.due, now);
    } else {
      $('cardAnswerDivider').classList.add('hidden');
      $('cardBackRender').classList.add('hidden');
      $('revealActionBar').classList.remove('hidden');
      $('ratingActionBar').classList.add('hidden');
    }

    renderRightDock(card);
  }

  /* ===================== 真实 FSRS v6 评分处理 ===================== */
  function submitRating(ratingNum) {
    const card = state.cards.find((c) => c.id === currentCardId);
    if (!card) return;
    const now = new Date();
    const todayKey = dateKeyLocal(now);

    // 记录撤销快照
    lastReviewUndo = {
      cardId: card.id,
      prevFsrs: JSON.parse(JSON.stringify(card.fsrs)),
      todayKey,
      prevCount: state.dailyCounts[todayKey] || 0
    };

    const fsrsObj = toFsrsCard(card.fsrs);
    const result = scheduler.repeat(fsrsObj, now)[ratingNum];
    card.fsrs = serializeFsrsCard(result.card);

    state.dailyCounts[todayKey] = (state.dailyCounts[todayKey] || 0) + 1;
    state.reviewLogs.push({
      cardId: card.id,
      deckId: card.deckId,
      rating: ratingNum,
      at: now.toISOString(),
      stability: Number(result.card.stability.toFixed(2)),
      difficulty: Number(result.card.difficulty.toFixed(2)),
      scheduledDays: result.card.scheduled_days
    });
    if (state.reviewLogs.length > 2000) {
      state.reviewLogs = state.reviewLogs.slice(-2000);
    }

    const ratingNames = { 1: '重来', 2: '困难', 3: '良好', 4: '简单' };
    const nextStr = formatIntervalZh(result.card.due, now);
    toast(`已评「${ratingNames[ratingNum]}」 · 下次复习：${nextStr}（S=${result.card.stability.toFixed(1)}天）`, 'success');

    Persistence.save(state);
    selectNextCard(false);
    renderAll();
  }

  function undoLastReview() {
    if (!lastReviewUndo) return;
    const card = state.cards.find((c) => c.id === lastReviewUndo.cardId);
    if (card) {
      card.fsrs = lastReviewUndo.prevFsrs;
      state.dailyCounts[lastReviewUndo.todayKey] = lastReviewUndo.prevCount;
      state.reviewLogs.pop();
      currentCardId = card.id;
      isAnswerRevealed = true;
      lastReviewUndo = null;
      Persistence.save(state);
      toast('已撤销上一次 FSRS 评分并恢复卡片状态', 'warn');
      renderAll();
    }
  }

  /* ===================== 纯 SVG 可视化引擎 ===================== */
  function bindSvgTooltips(container) {
    const tip = $('svgTooltip');
    container.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('mouseenter', (e) => {
        tip.textContent = el.getAttribute('data-tip');
        tip.classList.remove('hidden');
        tip.style.left = `${Math.min(window.innerWidth - 190, e.clientX + 12)}px`;
        tip.style.top = `${Math.max(8, e.clientY - 32)}px`;
      });
      el.addEventListener('mousemove', (e) => {
        tip.style.left = `${Math.min(window.innerWidth - 190, e.clientX + 12)}px`;
        tip.style.top = `${Math.max(8, e.clientY - 32)}px`;
      });
      el.addEventListener('mouseleave', () => tip.classList.add('hidden'));
    });
  }

  function renderRightDock(card) {
    const now = new Date();
    let curS = 2.3;
    let curD = 5.0;
    let curR = 1.0;
    let goodS = 6.8;
    let elapsedDays = 0;

    if (card) {
      const fCard = toFsrsCard(card.fsrs);
      const preview = scheduler.repeat(fCard, now);
      goodS = Math.max(0.5, preview[FSRS.Rating.Good].card.stability);
      if (fCard.state > 0 && fCard.stability > 0) {
        curS = fCard.stability;
        curD = fCard.difficulty;
        const rVal = scheduler.retrievability(fCard, now);
        curR = Number.isFinite(rVal) ? rVal : 0.9;
        if (fCard.last_review) {
          elapsedDays = Math.max(0, (now.getTime() - fCard.last_review.getTime()) / DAY_MS);
        }
      } else {
        curS = preview[FSRS.Rating.Good].card.stability;
        curD = preview[FSRS.Rating.Good].card.difficulty;
        curR = 1.0;
        goodS = Math.max(curS * 2.2, preview[FSRS.Rating.Easy].card.stability);
      }

      $('telemetryCardMeta').textContent = `已复习 ${fCard.reps} 次 · 遗忘 ${fCard.lapses} 次`;
      $('metricS').textContent = fCard.state > 0 ? `${curS.toFixed(1)} 天` : '新卡';
      $('metricD').textContent = fCard.state > 0 ? curD.toFixed(2) : '初始';
      $('metricR').textContent = `${(curR * 100).toFixed(1)}%`;
    } else {
      $('telemetryCardMeta').textContent = '今日队列已清空';
      $('metricS').textContent = '--';
      $('metricD').textContent = '--';
      $('metricR').textContent = `${Math.round(computeAverageRetention() * 100)}%`;
    }

    // 1. 渲染当前卡片 FSRS 遗忘曲线 SVG
    renderForgettingCurveSvg($('forgettingCurveChart'), {
      curS: Math.max(0.4, curS),
      goodS: Math.max(1.0, goodS),
      curD,
      elapsedDays,
      curR,
      targetR: state.settings.request_retention || 0.9
    });

    // 2. 渲染右栏紧凑 365 天热力图 SVG
    renderHeatmapSvg($('heatmapChartMini'), { compact: true });

    // 3. 渲染未来 7 日预测柱状图 SVG
    renderForecastSvg($('forecastChartMini'));
  }

  function renderForgettingCurveSvg(container, cfg) {
    const W = 340, H = 142;
    const pad = { top: 18, right: 14, bottom: 22, left: 36 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;
    const maxDay = Math.max(24, Math.min(45, Math.ceil(Math.max(cfg.curS * 3.2, cfg.goodS * 1.5))));
    const minR = 0.45;
    const xOf = (day) => pad.left + (day / maxDay) * cw;
    const yOf = (r) => {
      const clamped = Math.max(minR, Math.min(1, r));
      return pad.top + ((1 - clamped) / (1 - minR)) * ch;
    };

    const buildPath = (stab) => {
      const pts = [];
      for (let i = 0; i <= 48; i++) {
        const d = (i / 48) * maxDay;
        const r = scheduler.model.forgettingCurve({ stability: stab, difficulty: cfg.curD || 5 }, d);
        pts.push(`${i === 0 ? 'M' : 'L'}${xOf(d).toFixed(1)},${yOf(r).toFixed(1)}`);
      }
      return pts.join(' ');
    };

    const curPath = buildPath(cfg.curS);
    const goodPath = buildPath(cfg.goodS);
    const areaPath = `${curPath} L${xOf(maxDay).toFixed(1)},${yOf(minR).toFixed(1)} L${xOf(0).toFixed(1)},${yOf(minR).toFixed(1)} Z`;
    const targetY = yOf(cfg.targetR);
    const markerDay = Math.min(maxDay, cfg.elapsedDays);
    const markerX = xOf(markerDay);
    const markerY = yOf(cfg.curR);

    const isDark = document.body.getAttribute('data-theme') === 'dark';
    const gridClr = isDark ? '#253352' : '#e2e8f0';
    const txtClr = isDark ? '#94a3b8' : '#64748b';
    const badgeBg = isDark ? '#1e293b' : '#ffffff';

    const yTicks = [1.0, 0.9, 0.75, 0.5];
    const xTicks = [0, Math.round(maxDay / 3), Math.round((maxDay * 2) / 3), maxDay];
    const labelX = Math.max(pad.left + 8, Math.min(W - 84, markerX + 9));
    const labelY = markerY < pad.top + 28 ? markerY + 18 : markerY - 8;

    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="FSRS 遗忘曲线">
        <defs>
          <linearGradient id="fcAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#4f46e5" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="#4f46e5" stop-opacity="0.02"/>
          </linearGradient>
        </defs>
        ${yTicks.map((t) => `
          <line x1="${pad.left}" y1="${yOf(t).toFixed(1)}" x2="${W - pad.right}" y2="${yOf(t).toFixed(1)}" stroke="${gridClr}" stroke-width="1"/>
          <text x="${pad.left - 5}" y="${(yOf(t) + 3.5).toFixed(1)}" text-anchor="end" fill="${txtClr}" font-size="9.5">${Math.round(t * 100)}%</text>
        `).join('')}
        ${xTicks.map((d) => `
          <text x="${xOf(d).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="${txtClr}" font-size="9.5">${d}天</text>
        `).join('')}
        <line x1="${pad.left}" y1="${targetY.toFixed(1)}" x2="${W - pad.right}" y2="${targetY.toFixed(1)}" stroke="#f59e0b" stroke-width="1.3" stroke-dasharray="4 3"/>
        <path d="${areaPath}" fill="url(#fcAreaGrad)"/>
        <path d="${goodPath}" fill="none" stroke="#10b981" stroke-width="2.1" stroke-dasharray="5 3" stroke-linecap="round"/>
        <path d="${curPath}" fill="none" stroke="#4f46e5" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="${markerX.toFixed(1)}" cy="${markerY.toFixed(1)}" r="4.8" fill="#4f46e5" stroke="#ffffff" stroke-width="2"
                data-tip="当前经过 ${markerDay.toFixed(1)} 天 · 提取率 ${(cfg.curR * 100).toFixed(1)}% · S=${cfg.curS.toFixed(1)}天"/>
        <rect x="${(labelX - 3).toFixed(1)}" y="${(labelY - 10).toFixed(1)}" width="54" height="14" rx="4" fill="${badgeBg}" opacity="0.92"/>
        <text x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" fill="#4f46e5" font-size="9.5" font-weight="800">R=${(cfg.curR * 100).toFixed(0)}%</text>
        <text x="${W - pad.right - 2}" y="${(targetY + 11).toFixed(1)}" text-anchor="end" fill="#d97706" font-size="9" font-weight="700">目标线 ${Math.round(cfg.targetR * 100)}%</text>
      </svg>
    `;
    bindSvgTooltips(container);
  }

  function renderHeatmapSvg(container, opts) {
    const compact = Boolean(opts && opts.compact);
    const now = new Date();
    // 严格生成 53 周 × 7 天 = 365+ 天热力图，右端对齐今天
    const todayDow = now.getDay(); // 0=Sun..6=Sat
    const totalWeeks = 53;
    const totalDays = (totalWeeks - 1) * 7 + todayDow + 1;
    const startDate = addDays(now, -(totalDays - 1));

    const cell = compact ? 5.2 : 11;
    const gap = compact ? 1.15 : 2.6;
    const step = cell + gap;
    const leftPad = compact ? 2 : 24;
    const topPad = compact ? 13 : 18;
    const W = leftPad + totalWeeks * step + 4;
    const H = topPad + 7 * step + (compact ? 14 : 22);

    const isDark = document.body.getAttribute('data-theme') === 'dark';
    const palette = isDark
      ? ['#1e293b', '#064e3b', '#047857', '#10b981', '#34d399']
      : ['#e9eef5', '#a7f3d0', '#34d399', '#059669', '#065f46'];
    const txtClr = isDark ? '#94a3b8' : '#64748b';

    let rects = '';
    let monthLabels = '';
    let lastMonth = -1;
    let lastLabelCol = -10;
    let totalYearReviews = 0;

    for (let i = 0; i < totalDays; i++) {
      const dt = addDays(startDate, i);
      const col = Math.floor(i / 7);
      const row = i % 7;
      const key = dateKeyLocal(dt);
      const cnt = state.dailyCounts[key] || 0;
      totalYearReviews += cnt;

      let lvl = 0;
      if (cnt >= 24) lvl = 4;
      else if (cnt >= 15) lvl = 3;
      else if (cnt >= 7) lvl = 2;
      else if (cnt >= 1) lvl = 1;

      const x = leftPad + col * step;
      const y = topPad + row * step;
      rects += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cell}" height="${cell}" rx="${compact ? 1.2 : 2.3}" fill="${palette[lvl]}" data-tip="${key} · 复习 ${cnt} 次"/>`;

      if (row === 0 && dt.getMonth() !== lastMonth && col < totalWeeks - 3) {
        lastMonth = dt.getMonth();
        const minGap = compact ? 7 : 4;
        if (col - lastLabelCol >= minGap) {
          lastLabelCol = col;
          monthLabels += `<text x="${x.toFixed(1)}" y="${topPad - 4}" fill="${txtClr}" font-size="${compact ? 8 : 10}">${lastMonth + 1}月</text>`;
        }
      }
    }

    if (compact) {
      $('heatmapSummary').textContent = `近一年 ${totalYearReviews} 次复习`;
    }

    const dayAxis = compact
      ? ''
      : [
          { r: 1, lbl: '一' },
          { r: 3, lbl: '三' },
          { r: 5, lbl: '五' }
        ]
          .map((d) => `<text x="4" y="${(topPad + d.r * step + cell - 1).toFixed(1)}" fill="${txtClr}" font-size="10">${d.lbl}</text>`)
          .join('');

    const legY = topPad + 7 * step + (compact ? 4 : 8);
    const legX = W - (compact ? 74 : 118);
    const legBox = compact ? 6 : 10;
    const legend = `
      <text x="${legX - 18}" y="${legY + legBox - 1}" fill="${txtClr}" font-size="${compact ? 8 : 10}">少</text>
      ${palette
        .map((c, idx) => `<rect x="${legX + idx * (legBox + 2.5)}" y="${legY}" width="${legBox}" height="${legBox}" rx="1.6" fill="${c}"/>`)
        .join('')}
      <text x="${legX + 5 * (legBox + 2.5) + 3}" y="${legY + legBox - 1}" fill="${txtClr}" font-size="${compact ? 8 : 10}">多</text>
    `;

    container.innerHTML = `<svg viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" role="img" aria-label="365天学习热力图">${monthLabels}${dayAxis}${rects}${legend}</svg>`;
    bindSvgTooltips(container);
  }

  function renderForecastSvg(container) {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const labels = ['今天', '+1天', '+2天', '+3天', '+4天', '+5天', '+6天'];
    const counts = [0, 0, 0, 0, 0, 0, 0];

    state.cards.forEach((c) => {
      const dueMs = new Date(c.fsrs.due).getTime();
      const diffDay = Math.floor((dueMs - todayStart) / DAY_MS);
      if (diffDay <= 0) counts[0]++;
      else if (diffDay < 7) counts[diffDay]++;
    });

    const total7 = counts.reduce((a, b) => a + b, 0);
    $('forecastTotalLabel').textContent = `未来 7 日 ${total7} 张到期`;

    const W = 340, H = 96;
    const pad = { top: 18, right: 8, bottom: 20, left: 8 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;
    const maxV = Math.max(4, ...counts);
    const slotW = cw / 7;
    const barW = 24;

    const isDark = document.body.getAttribute('data-theme') === 'dark';
    const txtClr = isDark ? '#94a3b8' : '#64748b';

    const bars = counts
      .map((v, i) => {
        const bh = Math.max(3, (v / maxV) * ch);
        const x = pad.left + i * slotW + (slotW - barW) / 2;
        const y = pad.top + ch - bh;
        const fill = i === 0 ? '#4f46e5' : '#38bdf8';
        return `
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${bh.toFixed(1)}" rx="4" fill="${fill}" opacity="${i === 0 ? 1 : 0.82}"
                data-tip="${labels[i]} 待复习：${v} 张"/>
          <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" fill="${i === 0 ? '#4f46e5' : txtClr}" font-size="10" font-weight="700">${v}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle" fill="${txtClr}" font-size="9.5">${labels[i]}</text>
        `;
      })
      .join('');

    container.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="未来7日待复习预测">${bars}</svg>`;
    bindSvgTooltips(container);
  }

  /* ===================== 视图 2：卡片库管理 ===================== */
  function renderBrowserView() {
    const deckSel = $('browserDeckFilter');
    const prevVal = deckSel.value;
    deckSel.innerHTML = `<option value="all">全部牌组</option>` +
      state.decks.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('');
    if ([...deckSel.options].some((o) => o.value === prevVal)) deckSel.value = prevVal;

    const dFilter = deckSel.value;
    const sFilter = $('browserStateFilter').value;
    const q = $('browserSearchInput').value.trim().toLowerCase();
    const tagQ = $('browserTagFilter').value.trim().toLowerCase();
    const now = new Date();

    const filtered = state.cards.filter((c) => {
      if (dFilter !== 'all' && c.deckId !== dFilter) return false;
      if (sFilter === 'due' && !isCardDue(c, now)) return false;
      if (sFilter !== 'all' && sFilter !== 'due' && String(c.fsrs.state) !== sFilter) return false;
      if (q && !(c.front + ' ' + c.back + ' ' + (c.tags || []).join(' ')).toLowerCase().includes(q)) return false;
      if (tagQ && !(c.tags || []).some((t) => t.toLowerCase().includes(tagQ))) return false;
      return true;
    });

    $('browserCountTag').textContent = `筛选结果 ${filtered.length} / ${state.cards.length} 张`;
    const tbody = $('browserTableBody');

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:36px;color:var(--text-muted)">没有匹配条件的卡片，试试放宽筛选或新建卡片。</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((c) => {
        const deck = getCardDeck(c.deckId);
        const sTxt = c.fsrs.state > 0 ? `${c.fsrs.stability.toFixed(1)}d / ${c.fsrs.difficulty.toFixed(1)}` : '新卡';
        const tagsHtml = (c.tags || []).slice(0, 3).map((t) => `<span class="tag-chip">#${escapeHtml(t)}</span>`).join(' ');
        return `
          <tr>
            <td><span class="deck-chip">${escapeHtml(deck ? deck.name : '')}</span></td>
            <td><div class="summary-text" title="${escapeHtml(plainSummary(c.front))}">${escapeHtml(plainSummary(c.front))}</div></td>
            <td>${tagsHtml}</td>
            <td><span class="state-badge state-${c.fsrs.state}">${stateLabel(c.fsrs.state)}</span></td>
            <td style="font-family:var(--font-mono);font-size:12px;">${sTxt}</td>
            <td>
              <button class="btn btn-ghost btn-xs" data-act="study" data-cid="${escapeHtml(c.id)}">刷卡</button>
              <button class="btn btn-ghost btn-xs" data-act="edit" data-cid="${escapeHtml(c.id)}">编辑</button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-cid');
        const act = btn.getAttribute('data-act');
        if (act === 'edit') {
          openCardModal(cid);
        } else if (act === 'study') {
          const target = state.cards.find((x) => x.id === cid);
          if (target) {
            activeDeckId = target.deckId;
            practiceAheadMode = true;
            currentCardId = target.id;
            isAnswerRevealed = false;
            peekedClozes = new Set();
            switchView('study');
          }
        }
      });
    });
  }

  /* ===================== 视图 3：批量导入 / 导出中心 ===================== */
  function populateDeckDropdowns() {
    const opts = state.decks.map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)}</option>`).join('');
    ['importTargetDeck', 'editCardDeck'].forEach((id) => {
      const sel = $(id);
      const prev = sel.value;
      sel.innerHTML = opts;
      if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
    });
    const expSel = $('exportDeckSelect');
    const prevExp = expSel.value;
    expSel.innerHTML = `<option value="all">全部牌组（共 ${state.cards.length} 张）</option>` + opts;
    if ([...expSel.options].some((o) => o.value === prevExp)) expSel.value = prevExp;
  }

  // RFC-4180 CSV 解析器（支持引号内逗号与换行）
  function parseDelimitedRows(text, delim) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const next = clean[i + 1];
      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
    if (field.length > 0 || row.length > 0) {
      row.push(field);
      rows.push(row);
    }
    return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
  }

  function parseMarkdownDeck(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    // 按 ## 标题分段，或按 --- 分隔
    const blocks = clean.includes('\n## ') || clean.startsWith('## ')
      ? clean.split(/(?=^##\s+)/m).filter((b) => b.trim())
      : clean.split(/\n-{3,}\n/).filter((b) => b.trim());

    const cards = [];
    blocks.forEach((blk) => {
      const lines = blk.trim().split('\n');
      let frontLines = [];
      let backLines = [];
      let tags = [];
      let section = 'front';

      lines.forEach((line) => {
        const tagMatch = line.match(/^(?:Tags?|标签)\s*[:：]\s*(.+)$/i);
        if (tagMatch) {
          tags = tagMatch[1].split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean);
          return;
        }
        const aMatch = line.match(/^(?:A|Answer|答案|解析)\s*[:：]\s*(.*)$/i);
        if (aMatch && section === 'front') {
          section = 'back';
          if (aMatch[1].trim()) backLines.push(aMatch[1].trim());
          return;
        }
        if (section === 'front') {
          const qClean = line.replace(/^##\s*(?:Q\s*[:：]\s*)?/i, '').trim();
          if (qClean) frontLines.push(qClean);
        } else {
          backLines.push(line);
        }
      });

      const front = frontLines.join('\n').trim();
      const back = backLines.join('\n').trim();
      if (front) {
        cards.push({ front, back: back || '（已从 Markdown 导入）', tags });
      }
    });
    return cards;
  }

  function parseImportText(raw, format) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return [];
    let fmt = format;
    if (fmt === 'auto') {
      if (/^##\s+/m.test(trimmed) || /^(?:A|答案)\s*[:：]/m.test(trimmed)) {
        fmt = 'md';
      } else if (trimmed.includes('\t')) {
        fmt = 'tsv';
      } else {
        fmt = 'csv';
      }
    }
    if (fmt === 'md') return parseMarkdownDeck(trimmed);
    const rows = parseDelimitedRows(trimmed, fmt === 'tsv' ? '\t' : ',');
    const result = [];
    rows.forEach((r, idx) => {
      const f = (r[0] || '').trim();
      const b = (r[1] || '').trim();
      const tRaw = (r[2] || '').trim();
      // 跳过常见表头行
      if (idx === 0 && /^(正面|问题|front|question)$/i.test(f)) return;
      if (!f) return;
      const tags = tRaw ? tRaw.split(/[,，;|]/).map((x) => x.trim()).filter(Boolean) : [];
      result.push({ front: f, back: b || '（已批量导入）', tags });
    });
    return result;
  }

  function refreshImportPreview() {
    const raw = $('importRawText').value;
    const fmt = $('importFormatSelect').value;
    parsedImportQueue = parseImportText(raw, fmt);
    const btn = $('confirmImportCardsBtn');
    const status = $('importParseStatus');
    const list = $('importPreviewList');

    if (parsedImportQueue.length === 0) {
      btn.disabled = true;
      status.textContent = '等待输入有效卡片内容...';
      list.innerHTML = '';
      return;
    }

    btn.disabled = false;
    status.textContent = `成功解析 ${parsedImportQueue.length} 张卡片（支持挖空与 KaTeX 公式）`;
    list.innerHTML = parsedImportQueue
      .slice(0, 8)
      .map((c, i) => `
        <div class="imp-row">
          <div class="imp-q">${i + 1}. ${escapeHtml(plainSummary(c.front).slice(0, 90))}</div>
          <div class="imp-a">背面：${escapeHtml(plainSummary(c.back).slice(0, 90))}${c.tags.length ? ' · 标签：' + escapeHtml(c.tags.join(', ')) : ''}</div>
        </div>
      `)
      .join('') + (parsedImportQueue.length > 8 ? `<div class="imp-row" style="text-align:center;color:var(--text-muted)">... 其余 ${parsedImportQueue.length - 8} 张卡片将在确认后一并导入</div>` : '');
  }

  function triggerDownloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 300);
  }

  function exportJsonSnapshot() {
    const stamp = dateKeyLocal(new Date()).replace(/-/g, '');
    const payload = JSON.stringify(state, null, 2);
    triggerDownloadBlob(new Blob([payload], { type: 'application/json;charset=utf-8' }), `忆轨FSRS_全量快照_${stamp}.json`);
    toast(`已导出 JSON 全量快照（含 ${state.cards.length} 张卡片与 365 天记录）`, 'success');
  }

  function exportTsvDeck() {
    const targetId = $('exportDeckSelect').value;
    const cards = targetId === 'all' ? state.cards : state.cards.filter((c) => c.deckId === targetId);
    const cleanCell = (s) => String(s || '').replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
    const lines = ['正面\t背面\t标签'];
    cards.forEach((c) => {
      lines.push(`${cleanCell(c.front)}\t${cleanCell(c.back)}\t${(c.tags || []).join(',')}`);
    });
    const stamp = dateKeyLocal(new Date()).replace(/-/g, '');
    const bom = '\uFEFF';
    triggerDownloadBlob(new Blob([bom + lines.join('\n')], { type: 'text/tab-separated-values;charset=utf-8' }), `忆轨FSRS_卡包导出_${stamp}.tsv`);
    toast(`已导出标准 TSV 卡包（${cards.length} 张卡片）`, 'success');
  }

  function exportFullZipBackup() {
    if (!window.fflate || !window.fflate.zipSync) {
      toast('内置 ZIP 引擎未就绪', 'warn');
      return;
    }
    const enc = new TextEncoder();
    const stamp = dateKeyLocal(new Date()).replace(/-/g, '');
    const files = {};
    files['snapshot.json'] = enc.encode(JSON.stringify(state, null, 2));

    const report = [
      '忆轨 FSRS v1.0 离线全量备份档案',
      `导出时间：${new Date().toLocaleString()}`,
      `牌组总数：${state.decks.length}`,
      `卡片总数：${state.cards.length}`,
      `连续打卡：${computeStreakDays()} 天`,
      `目标记忆保持率：${Math.round((state.settings.request_retention || 0.9) * 100)}%`,
      '',
      '恢复方法：打开忆轨 FSRS -> 批量导入导出 -> 导入本压缩包中的 snapshot.json 即可完整还原全部卡片与 FSRS 排期。'
    ].join('\n');
    files['备份说明.txt'] = enc.encode(report);

    state.decks.forEach((d) => {
      const safeName = d.name.replace(/[\\/:*?"<>|]/g, '_');
      const dCards = state.cards.filter((c) => c.deckId === d.id);
      const tsvLines = ['正面\t背面\t标签'];
      const mdLines = [`# ${d.name}\n`];
      dCards.forEach((c) => {
        const f1 = c.front.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
        const b1 = c.back.replace(/\t/g, ' ').replace(/\r?\n/g, '<br>');
        tsvLines.push(`${f1}\t${b1}\t${(c.tags || []).join(',')}`);
        mdLines.push(`## Q: ${c.front}\nA: ${c.back}\nTags: ${(c.tags || []).join(', ')}\n`);
      });
      files[`decks_tsv/${safeName}.tsv`] = enc.encode('\uFEFF' + tsvLines.join('\n'));
      files[`decks_md/${safeName}.md`] = enc.encode(mdLines.join('\n'));
    });

    const zipped = window.fflate.zipSync(files, { level: 6 });
    triggerDownloadBlob(new Blob([zipped], { type: 'application/zip' }), `忆轨FSRS_全量离线备份_${stamp}.zip`);
    toast(`已打包导出完整 ZIP 备份（含 JSON + ${state.decks.length} 套 TSV/MD）`, 'success');
  }

  function importJsonSnapshotFile(rawText) {
    try {
      const parsed = JSON.parse(rawText);
      if (!parsed || !Array.isArray(parsed.decks) || !Array.isArray(parsed.cards)) {
        throw new Error('JSON 快照缺少 decks 或 cards 字段');
      }
      const mode = document.querySelector('input[name="snapshotMode"]:checked')?.value || 'replace';
      if (mode === 'replace') {
        state = {
          version: parsed.version || '1.0',
          engine: 'ts-fsrs@6.0.1',
          updatedAt: Date.now(),
          settings: { ...state.settings, ...(parsed.settings || {}) },
          decks: parsed.decks,
          cards: parsed.cards,
          dailyCounts: parsed.dailyCounts || {},
          reviewLogs: parsed.reviewLogs || [],
          pomoCompletedToday: parsed.pomoCompletedToday || 0,
          pomoLastDate: parsed.pomoLastDate || dateKeyLocal(new Date())
        };
        scheduler = buildScheduler(state.settings);
        activeDeckId = 'all';
        selectNextCard(false);
        toast(`快照覆盖恢复成功：${state.decks.length} 个牌组，${state.cards.length} 张卡片`, 'success');
      } else {
        const existingDeckIds = new Set(state.decks.map((d) => d.id));
        parsed.decks.forEach((d) => {
          if (!existingDeckIds.has(d.id)) state.decks.push(d);
        });
        const existingCardIds = new Set(state.cards.map((c) => c.id));
        let added = 0;
        parsed.cards.forEach((c) => {
          if (!existingCardIds.has(c.id)) {
            state.cards.push(c);
            added++;
          }
        });
        Object.entries(parsed.dailyCounts || {}).forEach(([k, v]) => {
          state.dailyCounts[k] = Math.max(state.dailyCounts[k] || 0, Number(v || 0));
        });
        toast(`快照合并成功：新增 ${added} 张卡片`, 'success');
      }
      Persistence.save(state);
      renderAll();
    } catch (err) {
      toast(`快照导入失败：${err.message}`, 'warn');
    }
  }

  /* ===================== 视图 4：FSRS 算法与全景看板 ===================== */
  function renderAnalyticsView() {
    const totalRev = Object.values(state.dailyCounts).reduce((a, b) => a + Number(b || 0), 0);
    const mastered = state.cards.filter((c) => c.fsrs.stability >= 7).length;
    const pct = state.cards.length ? Math.round((mastered / state.cards.length) * 100) : 0;
    const avgR = computeAverageRetention();
    const targetPct = Math.round((state.settings.request_retention || 0.9) * 100);

    $('anTotalReviews').textContent = totalRev;
    $('anMasteredCount').textContent = mastered;
    $('anMasteredPct').textContent = `占总卡池 ${pct}%（共 ${state.cards.length} 张）`;
    $('anAvgR').textContent = `${(avgR * 100).toFixed(1)}%`;
    $('anTargetR').textContent = `${targetPct}%`;
    $('anStreakBadge').textContent = `连续打卡 ${computeStreakDays()} 天`;

    $('retentionSlider').value = targetPct;
    $('retentionSliderVal').textContent = `${targetPct}%`;
    $('maxIntervalInput').value = state.settings.maximum_interval || 365;

    // 完整 365 天热力图
    renderHeatmapSvg($('heatmapChartFull'), { compact: false });

    // 多稳定度 FSRS 遗忘曲线对比图
    const container = $('forgettingCurveFull');
    const W = 540, H = 210;
    const pad = { top: 18, right: 20, bottom: 28, left: 40 };
    const cw = W - pad.left - pad.right;
    const ch = H - pad.top - pad.bottom;
    const maxD = 60;
    const xOf = (d) => pad.left + (d / maxD) * cw;
    const yOf = (r) => pad.top + (1 - r) * ch;
    const isDark = document.body.getAttribute('data-theme') === 'dark';
    const gridClr = isDark ? '#253352' : '#e2e8f0';
    const txtClr = isDark ? '#94a3b8' : '#64748b';

    const series = [
      { s: 2, label: '初学 S=2天', color: '#f59e0b' },
      { s: 7, label: '巩固 S=7天', color: '#0284c7' },
      { s: 21, label: '熟练 S=21天', color: '#4f46e5' },
      { s: 60, label: '牢记 S=60天', color: '#10b981' }
    ];

    const paths = series.map((ser) => {
      const pts = [];
      for (let i = 0; i <= 50; i++) {
        const d = (i / 50) * maxD;
        const r = scheduler.model.forgettingCurve({ stability: ser.s, difficulty: 5 }, d);
        pts.push(`${i === 0 ? 'M' : 'L'}${xOf(d).toFixed(1)},${yOf(r).toFixed(1)}`);
      }
      const endR = scheduler.model.forgettingCurve({ stability: ser.s, difficulty: 5 }, maxD);
      return `
        <path d="${pts.join(' ')}" fill="none" stroke="${ser.color}" stroke-width="2.4" stroke-linecap="round"/>
        <text x="${xOf(maxD) - 4}" y="${Math.max(24, yOf(endR) - 5).toFixed(1)}" text-anchor="end" fill="${ser.color}" font-size="10" font-weight="700">${ser.label}</text>
      `;
    }).join('');

    const targetY = yOf(state.settings.request_retention || 0.9);
    container.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}">
        ${[1.0, 0.9, 0.75, 0.5, 0.25].map((t) => `
          <line x1="${pad.left}" y1="${yOf(t).toFixed(1)}" x2="${W - pad.right}" y2="${yOf(t).toFixed(1)}" stroke="${gridClr}" stroke-width="1"/>
          <text x="${pad.left - 6}" y="${(yOf(t) + 3.5).toFixed(1)}" text-anchor="end" fill="${txtClr}" font-size="10">${Math.round(t * 100)}%</text>
        `).join('')}
        ${[0, 10, 20, 30, 40, 50, 60].map((d) => `
          <text x="${xOf(d).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="${txtClr}" font-size="10">${d}天</text>
        `).join('')}
        <line x1="${pad.left}" y1="${targetY.toFixed(1)}" x2="${W - pad.right}" y2="${targetY.toFixed(1)}" stroke="#ef4444" stroke-width="1.3" stroke-dasharray="5 3"/>
        ${paths}
      </svg>
    `;

    // 各牌组掌握度条
    const barsEl = $('deckMasteryBars');
    barsEl.innerHTML = state.decks.map((d) => {
      const cards = state.cards.filter((c) => c.deckId === d.id);
      const tot = Math.max(1, cards.length);
      const nMaster = cards.filter((c) => c.fsrs.stability >= 7).length;
      const nRev = cards.filter((c) => c.fsrs.state === 2 && c.fsrs.stability < 7).length;
      const nLearn = cards.filter((c) => c.fsrs.state === 1 || c.fsrs.state === 3).length;
      const nNew = cards.filter((c) => c.fsrs.state === 0).length;
      return `
        <div class="m-bar-item">
          <div class="m-bar-head">
            <span>${escapeHtml(d.name)}</span>
            <span style="color:var(--text-muted);font-weight:600">牢记 ${nMaster} · 复习 ${nRev} · 学习 ${nLearn} · 新卡 ${nNew}</span>
          </div>
          <div class="m-bar-track">
            <div class="m-seg-mastered" style="width:${(nMaster / tot) * 100}%"></div>
            <div class="m-seg-review" style="width:${(nRev / tot) * 100}%"></div>
            <div class="m-seg-learning" style="width:${(nLearn / tot) * 100}%"></div>
            <div class="m-seg-new" style="width:${(nNew / tot) * 100}%"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  /* ===================== 卡片新建 / 编辑弹窗 ===================== */
  function openCardModal(cardId) {
    editingCardId = cardId || null;
    populateDeckDropdowns();
    const delBtn = $('deleteCardModalBtn');

    if (editingCardId) {
      const card = state.cards.find((c) => c.id === editingCardId);
      if (!card) return;
      $('cardModalTitle').textContent = '编辑记忆卡片';
      $('editCardDeck').value = card.deckId;
      $('editCardType').value = card.type || '挖空考点卡';
      $('editCardTags').value = (card.tags || []).join(', ');
      $('editCardFront').value = card.front;
      $('editCardBack').value = card.back;
      delBtn.classList.remove('hidden');
    } else {
      $('cardModalTitle').textContent = '新建记忆卡片';
      $('editCardDeck').value = activeDeckId !== 'all' ? activeDeckId : state.decks[0].id;
      $('editCardType').value = '挖空考点卡';
      $('editCardTags').value = '';
      $('editCardFront').value = '';
      $('editCardBack').value = '';
      delBtn.classList.add('hidden');
    }

    updateEditorPreview();
    $('cardModalBackdrop').classList.remove('hidden');
    $('editCardFront').focus();
  }

  function closeCardModal() {
    $('cardModalBackdrop').classList.add('hidden');
    editingCardId = null;
  }

  function updateEditorPreview() {
    const front = $('editCardFront').value;
    const back = $('editCardBack').value;
    const reveal = $('previewRevealCheck').checked;
    const fHtml = renderRichCard(front || '*（正面预览将在此实时渲染）*', { revealed: reveal });
    const bHtml = back.trim() ? `<hr style="border:none;border-top:1px dashed var(--border-strong);margin:12px 0;">` + renderRichCard(back, { revealed: true }) : '';
    $('editLivePreview').innerHTML = fHtml + bHtml;
  }

  function insertAtCursor(textarea, snippet) {
    const start = textarea.selectionStart || 0;
    const end = textarea.selectionEnd || 0;
    const sel = textarea.value.slice(start, end);
    const inserted = sel ? snippet.replace('内容', sel) : snippet;
    textarea.value = textarea.value.slice(0, start) + inserted + textarea.value.slice(end);
    textarea.focus();
    textarea.selectionStart = textarea.selectionEnd = start + inserted.length;
    updateEditorPreview();
  }

  /* ===================== 番茄专注计时器 + Web Audio 柔和和弦提示音 ===================== */
  function playGentleChime() {
    if (!state.settings.pomoSound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6 温暖大三和弦
      const now = ctx.currentTime;
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.14 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.95);
      });
    } catch (e) {
      // 忽略自动播放策略异常
    }
  }

  function formatMmSs(sec) {
    const m = Math.floor(Math.max(0, sec) / 60);
    const s = Math.max(0, sec) % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderPomodoroUi() {
    const txt = formatMmSs(pomo.remainingSec);
    $('pomoTimeDisplay').textContent = txt;
    $('pomoClockBig').textContent = txt;
    $('pomoPhaseBadge').textContent = pomo.mode === 'focus' ? '专注' : '休息';
    $('pomoToggleBtn').classList.toggle('running', pomo.running);
    $('pomoStartPauseBtn').textContent = pomo.running ? '暂停计时' : (pomo.mode === 'focus' ? '开始专注' : '开始休息');
    $('pomoModeFocus').classList.toggle('active', pomo.mode === 'focus');
    $('pomoModeBreak').classList.toggle('active', pomo.mode === 'break');
    $('pomoSessionsLabel').textContent = `今日 ${state.pomoCompletedToday || 0} 番茄`;
    $('pomoFocusMins').value = state.settings.pomoFocusMins || 25;
    $('pomoBreakMins').value = state.settings.pomoBreakMins || 5;
    $('pomoSoundCheck').checked = state.settings.pomoSound !== false;
  }

  function setPomoMode(mode) {
    if (pomo.timerId) {
      clearInterval(pomo.timerId);
      pomo.timerId = null;
    }
    pomo.running = false;
    pomo.mode = mode;
    pomo.remainingSec = (mode === 'focus' ? (state.settings.pomoFocusMins || 25) : (state.settings.pomoBreakMins || 5)) * 60;
    renderPomodoroUi();
  }

  function togglePomoRun() {
    if (pomo.running) {
      clearInterval(pomo.timerId);
      pomo.timerId = null;
      pomo.running = false;
    } else {
      pomo.running = true;
      pomo.timerId = setInterval(() => {
        pomo.remainingSec--;
        if (pomo.remainingSec <= 0) {
          clearInterval(pomo.timerId);
          pomo.timerId = null;
          pomo.running = false;
          playGentleChime();
          const today = dateKeyLocal(new Date());
          if (state.pomoLastDate !== today) {
            state.pomoCompletedToday = 0;
            state.pomoLastDate = today;
          }
          if (pomo.mode === 'focus') {
            state.pomoCompletedToday = (state.pomoCompletedToday || 0) + 1;
            Persistence.save(state);
            toast(`完成 1 个番茄专注！已自动切换至 ${state.settings.pomoBreakMins || 5} 分钟短休`, 'success');
            setPomoMode('break');
          } else {
            toast('休息结束，继续下一轮科学刷卡！', 'success');
            setPomoMode('focus');
          }
        } else {
          renderPomodoroUi();
        }
      }, 1000);
    }
    renderPomodoroUi();
  }

  /* ===================== 视图切换与总渲染 ===================== */
  function switchView(viewName) {
    activeView = viewName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const isAct = btn.getAttribute('data-view') === viewName;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    document.querySelectorAll('.view-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === `view-${viewName}`);
    });
    renderAll();
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.body.setAttribute('data-theme', t);
    state.settings.theme = t;
  }

  function renderAll() {
    populateDeckDropdowns();
    renderPomodoroUi();
    if (activeView === 'study') {
      renderDeckRail();
      selectNextCard(true);
      renderStudyStage();
    } else if (activeView === 'browser') {
      renderBrowserView();
    } else if (activeView === 'io') {
      refreshImportPreview();
      $('storageHealthBox').textContent = Persistence.idbReady
        ? '存储引擎状态：IndexedDB + localStorage 双层离线自动持久化运行正常'
        : '存储引擎状态：localStorage 本地离线自动持久化运行正常';
    } else if (activeView === 'analytics') {
      renderAnalyticsView();
    }
  }

  /* ===================== 事件绑定 ===================== */
  function bindEvents() {
    // 顶部导航切换
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.getAttribute('data-view')));
    });

    // 主题切换
    $('themeToggleBtn').addEventListener('click', () => {
      applyTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
      Persistence.save(state);
      renderAll();
    });

    // 顶部快捷按钮
    $('topNewCardBtn').addEventListener('click', () => openCardModal(null));
    $('browserNewCardBtn').addEventListener('click', () => openCardModal(null));
    $('topQuickBackupBtn').addEventListener('click', exportJsonSnapshot);

    // 刷卡操作
    $('showAnswerBtn').addEventListener('click', () => {
      isAnswerRevealed = true;
      renderStudyStage();
    });
    $('peekClozeBtn').addEventListener('click', () => {
      for (let i = 0; i < 20; i++) peekedClozes.add(i);
      renderStudyStage();
    });
    [1, 2, 3, 4].forEach((r) => {
      $(`rateBtn${r}`).addEventListener('click', () => submitRating(r));
    });
    $('undoReviewBtn').addEventListener('click', undoLastReview);
    $('editCurrentCardBtn').addEventListener('click', () => {
      if (currentCardId) openCardModal(currentCardId);
    });
    $('studyAllPreviewBtn').addEventListener('click', () => {
      practiceAheadMode = !practiceAheadMode;
      selectNextCard(false);
      renderAll();
      toast(practiceAheadMode ? '已开启提前刷卡模式（包含未到期卡片）' : '已切回 FSRS 智能到期队列');
    });
    $('practiceAheadBtn').addEventListener('click', () => {
      practiceAheadMode = true;
      selectNextCard(false);
      renderAll();
    });
    $('switchAllDecksBtn').addEventListener('click', () => {
      activeDeckId = 'all';
      practiceAheadMode = false;
      selectNextCard(false);
      renderAll();
    });

    // 卡片库筛选
    ['browserDeckFilter', 'browserStateFilter'].forEach((id) => {
      $(id).addEventListener('change', renderBrowserView);
    });
    ['browserSearchInput', 'browserTagFilter'].forEach((id) => {
      $(id).addEventListener('input', renderBrowserView);
    });

    // 卡片编辑弹窗
    $('closeCardModalBtn').addEventListener('click', closeCardModal);
    $('cancelCardModalBtn').addEventListener('click', closeCardModal);
    $('editCardFront').addEventListener('input', updateEditorPreview);
    $('editCardBack').addEventListener('input', updateEditorPreview);
    $('previewRevealCheck').addEventListener('change', updateEditorPreview);
    $('insClozeBtn').addEventListener('click', () => insertAtCursor($('editCardFront'), '{{c1::核心知识点}}'));
    $('insInlineMathBtn').addEventListener('click', () => insertAtCursor($('editCardFront'), '$E = mc^2$'));
    $('insBlockMathBtn').addEventListener('click', () => insertAtCursor($('editCardFront'), '\n$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$\n'));
    $('insCodeBtn').addEventListener('click', () => insertAtCursor($('editCardBack'), '\n```python\ndef demo():\n    return "ok"\n```\n'));

    $('saveCardModalBtn').addEventListener('click', () => {
      const deckId = $('editCardDeck').value;
      const type = $('editCardType').value.trim() || '挖空考点卡';
      const tags = $('editCardTags').value.split(/[,，]/).map((s) => s.trim()).filter(Boolean);
      const front = $('editCardFront').value.trim();
      const back = $('editCardBack').value.trim();
      if (!front) {
        toast('请至少填写卡片正面问题内容', 'warn');
        return;
      }
      if (editingCardId) {
        const c = state.cards.find((x) => x.id === editingCardId);
        if (c) {
          c.deckId = deckId;
          c.type = type;
          c.tags = tags;
          c.front = front;
          c.back = back;
        }
        toast('卡片修改已保存', 'success');
      } else {
        const newCard = {
          id: uid('card'),
          deckId,
          type,
          tags,
          front,
          back,
          createdAt: new Date().toISOString(),
          fsrs: serializeFsrsCard(FSRS.createEmptyCard(new Date()))
        };
        state.cards.unshift(newCard);
        currentCardId = newCard.id;
        isAnswerRevealed = false;
        peekedClozes = new Set();
        toast('已新建记忆卡片并加入今日学习队列', 'success');
      }
      Persistence.save(state);
      closeCardModal();
      renderAll();
    });

    $('deleteCardModalBtn').addEventListener('click', () => {
      if (!editingCardId) return;
      state.cards = state.cards.filter((c) => c.id !== editingCardId);
      if (currentCardId === editingCardId) currentCardId = null;
      Persistence.save(state);
      closeCardModal();
      toast('已删除该卡片', 'warn');
      renderAll();
    });

    // 新建牌组弹窗
    $('openNewDeckBtn').addEventListener('click', () => {
      $('newDeckName').value = '';
      $('newDeckSub').value = '';
      $('deckModalBackdrop').classList.remove('hidden');
      $('newDeckName').focus();
    });
    const closeDeckModal = () => $('deckModalBackdrop').classList.add('hidden');
    $('closeDeckModalBtn').addEventListener('click', closeDeckModal);
    $('cancelDeckModalBtn').addEventListener('click', closeDeckModal);
    $('confirmNewDeckBtn').addEventListener('click', () => {
      const name = $('newDeckName').value.trim();
      if (!name) {
        toast('请输入牌组名称', 'warn');
        return;
      }
      const deck = {
        id: uid('deck'),
        name,
        subtitle: $('newDeckSub').value.trim() || '自定义离线学习牌组',
        category: $('newDeckCat').value.trim() || '自定义',
        color: $('newDeckColor').value || '#4f46e5',
        icon: name.slice(0, 1)
      };
      state.decks.push(deck);
      activeDeckId = deck.id;
      Persistence.save(state);
      closeDeckModal();
      toast(`已创建牌组「${name}」`, 'success');
      renderAll();
    });

    // 批量导入导出
    $('importRawText').addEventListener('input', refreshImportPreview);
    $('importFormatSelect').addEventListener('change', refreshImportPreview);
    $('chooseCardsFileBtn').addEventListener('click', () => $('importCardsFileInput').click());
    $('importCardsFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        $('importRawText').value = String(reader.result || '');
        refreshImportPreview();
        toast(`已读取文件「${file.name}」`, 'success');
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    $('fillSampleCsvBtn').addEventListener('click', () => {
      $('importFormatSelect').value = 'csv';
      $('importRawText').value =
        '正面,背面,标签\n' +
        '"柯西-施瓦茨不等式：$\\left(\\sum a_i b_i\\right)^2 \\le {{c1::$(\\sum a_i^2)(\\sum b_i^2)$}}$","等号成立当且仅当向量 $a$ 与 $b$ 线性相关。","数学,不等式"\n' +
        '"TCP 拥塞控制四个核心算法？","慢启动（Slow Start）、拥塞避免、快重传（3个重复ACK）、快恢复。","计算机网络,面试"\n' +
        '"The policy proved {{c1::counterproductive::适得其反的}} in the long run.","counterproductive /ˌkaʊn.tə.prəˈdʌk.tɪv/ 事与愿违的、适得其反的。","雅思,高频词"';
      refreshImportPreview();
    });

    $('fillSampleMdBtn').addEventListener('click', () => {
      $('importFormatSelect').value = 'md';
      $('importRawText').value =
        '## Q: 什么是 CAP 定理？分布式系统为何只能三选二？\n' +
        'A: 一致性（Consistency）、可用性（Availability）、分区容错性（Partition Tolerance）。网络分区 $P$ 必然存在，因此工程上只能在 **CP（如 ZooKeeper/etcd）** 与 **AP（如 Eureka/Cassandra）** 之间权衡。\n' +
        'Tags: 分布式,架构面试\n\n' +
        '## Q: 傅里叶级数中，周期函数可分解为 {{c1::正弦与余弦谐波}} 的线性叠加。\n' +
        'A: 狄利克雷充分条件保证分段光滑周期函数的傅里叶级数在连续点收敛于 $f(x)$。\n' +
        'Tags: 高等数学,信号';
      refreshImportPreview();
    });

    $('confirmImportCardsBtn').addEventListener('click', () => {
      if (parsedImportQueue.length === 0) return;
      const targetDeckId = $('importTargetDeck').value || state.decks[0].id;
      const now = new Date();
      let count = 0;
      parsedImportQueue.forEach((item) => {
        state.cards.unshift({
          id: uid('imp'),
          deckId: targetDeckId,
          type: item.front.includes('{{c') ? '挖空考点卡' : '批量导入卡',
          tags: item.tags.length ? item.tags : ['批量导入'],
          front: item.front,
          back: item.back,
          createdAt: now.toISOString(),
          fsrs: serializeFsrsCard(FSRS.createEmptyCard(now))
        });
        count++;
      });
      Persistence.save(state);
      $('importRawText').value = '';
      parsedImportQueue = [];
      refreshImportPreview();
      toast(`成功导入 ${count} 张卡片至目标牌组！`, 'success');
      renderAll();
    });

    $('exportJsonSnapshotBtn').addEventListener('click', exportJsonSnapshot);
    $('exportTsvBtn').addEventListener('click', exportTsvDeck);
    $('exportZipBackupBtn').addEventListener('click', exportFullZipBackup);
    $('triggerImportSnapshotBtn').addEventListener('click', () => $('importSnapshotFileInput').click());
    $('importSnapshotFileInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => importJsonSnapshotFile(String(reader.result || ''));
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    // FSRS 参数调节
    $('retentionSlider').addEventListener('input', (e) => {
      $('retentionSliderVal').textContent = `${e.target.value}%`;
    });
    $('saveFsrsParamsBtn').addEventListener('click', () => {
      state.settings.request_retention = Number($('retentionSlider').value) / 100;
      state.settings.maximum_interval = Math.max(30, Number($('maxIntervalInput').value) || 365);
      scheduler = buildScheduler(state.settings);
      Persistence.save(state);
      toast(`FSRS v6 参数已更新：目标保持率 ${Math.round(state.settings.request_retention * 100)}%`, 'success');
      renderAll();
    });
    $('resetDemoProgressBtn').addEventListener('click', () => {
      const now = new Date();
      state.cards.forEach((c) => {
        c.fsrs = serializeFsrsCard(FSRS.createEmptyCard(now));
      });
      state.dailyCounts = {};
      state.reviewLogs = [];
      lastReviewUndo = null;
      selectNextCard(false);
      Persistence.save(state);
      toast('已清空所有学习记录，全部卡片已重置为新卡状态', 'warn');
      renderAll();
    });

    // 番茄钟事件
    $('pomoToggleBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      $('pomoPopover').classList.toggle('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!$('pomoWrap').contains(e.target)) {
        $('pomoPopover').classList.add('hidden');
      }
    });
    $('pomoModeFocus').addEventListener('click', () => setPomoMode('focus'));
    $('pomoModeBreak').addEventListener('click', () => setPomoMode('break'));
    $('pomoStartPauseBtn').addEventListener('click', togglePomoRun);
    $('pomoResetBtn').addEventListener('click', () => setPomoMode(pomo.mode));
    $('pomoTestChimeBtn').addEventListener('click', () => {
      playGentleChime();
      toast('已播放柔和专注结束和弦提示音');
    });
    $('pomoFocusMins').addEventListener('change', (e) => {
      state.settings.pomoFocusMins = Math.min(120, Math.max(1, Number(e.target.value) || 25));
      if (!pomo.running && pomo.mode === 'focus') pomo.remainingSec = state.settings.pomoFocusMins * 60;
      Persistence.save(state);
      renderPomodoroUi();
    });
    $('pomoBreakMins').addEventListener('change', (e) => {
      state.settings.pomoBreakMins = Math.min(60, Math.max(1, Number(e.target.value) || 5));
      if (!pomo.running && pomo.mode === 'break') pomo.remainingSec = state.settings.pomoBreakMins * 60;
      Persistence.save(state);
      renderPomodoroUi();
    });
    $('pomoSoundCheck').addEventListener('change', (e) => {
      state.settings.pomoSound = e.target.checked;
      Persistence.save(state);
    });

    // 全局键盘快捷键（Space 翻面，1/2/3/4 评分，Z 撤销，E 编辑，P 番茄钟）
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
      if (!$('cardModalBackdrop').classList.contains('hidden') || !$('deckModalBackdrop').classList.contains('hidden')) {
        if (e.key === 'Escape') {
          closeCardModal();
          closeDeckModal();
        }
        return;
      }

      if (e.key.toLowerCase() === 'p') {
        e.preventDefault();
        $('pomoPopover').classList.toggle('hidden');
        return;
      }

      if (activeView !== 'study') return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (currentCardId && !isAnswerRevealed) {
          isAnswerRevealed = true;
          renderStudyStage();
        }
      } else if (isAnswerRevealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        submitRating(Number(e.key));
      } else if (e.key.toLowerCase() === 'z' && !e.metaKey && !e.ctrlKey) {
        if (lastReviewUndo) {
          e.preventDefault();
          undoLastReview();
        }
      } else if (e.key.toLowerCase() === 'e' && !e.metaKey && !e.ctrlKey) {
        if (currentCardId) {
          e.preventDefault();
          openCardModal(currentCardId);
        }
      }
    });
  }

  /* ===================== 初始化入口 ===================== */
  async function boot() {
    const saved = await Persistence.load();
    if (saved && Array.isArray(saved.decks) && Array.isArray(saved.cards) && saved.cards.length > 0) {
      state = saved;
      if (!state.settings) state.settings = {};
      if (!state.dailyCounts) state.dailyCounts = {};
      if (!state.reviewLogs) state.reviewLogs = [];
    } else {
      state = createInitialState(true);
      await Persistence.save(state);
    }

    scheduler = buildScheduler(state.settings);
    applyTheme(state.settings.theme || 'light');
    pomo.remainingSec = (state.settings.pomoFocusMins || 25) * 60;

    // 暴露轻量调试接口便于自动化回归测试
    window.__YIGUI__ = {
      getState: () => state,
      getScheduler: () => scheduler,
      getCurrentCard: () => state.cards.find((c) => c.id === currentCardId) || null,
      importSnapshotString: (str) => importJsonSnapshotFile(str),
      exportSnapshotString: () => JSON.stringify(state)
    };

    bindEvents();
    selectNextCard(false);
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
