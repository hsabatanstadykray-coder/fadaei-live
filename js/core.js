/* Fadaei Live — shared core: state, storage, formatting, icons, small helpers. */
(() => {
  'use strict';

  const F = (window.Fadaei = window.Fadaei || {});
  const STORAGE_KEY = 'fadaei.v2.state';
  const CACHE_KEY = 'fadaei.v2.apiCache';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const DEFAULTS = Object.freeze({
    favorites: [],
    recent: [],
    lastChannel: '',
    category: 'all',
    sort: 'default',
    apiBase: '',
    autoplay: true,
    autoFailover: true,
    preferFresh: true,
    volume: 0.85,
    muted: false,
    onboardingDone: false,
  });

  const state = {
    ...DEFAULTS,
    channels: [],
    categories: [],
    source: 'local',
    lastSync: 0,
    query: '',
    letter: '',
    playableOnly: false,
    favoritesOnly: false,
    screen: 'home',
    refreshing: false,
    resolved: new Map(),
    apiOnline: null,
    reorder: false,
    groups: [],
    group: '',
    grouped: true,
    groupLimit: 10,
  };

  /* ---------- storage ---------- */

  function readJSON(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* storage full or blocked — the app still works for this session */
    }
  }

  function loadState() {
    const saved = readJSON(STORAGE_KEY, null);
    if (!saved || typeof saved !== 'object') return state;
    for (const key of Object.keys(DEFAULTS)) {
      if (saved[key] !== undefined) state[key] = saved[key];
    }
    if (!Array.isArray(state.favorites)) state.favorites = [];
    if (!Array.isArray(state.recent)) state.recent = [];
    if (!Number.isFinite(state.volume)) state.volume = 0.85;
    state.muted = Boolean(state.muted);
    state.playableOnly = false;
    state.favoritesOnly = false;
    return state;
  }

  let saveTimer = 0;
  function saveState(immediate = false) {
    const persist = () => {
      writeJSON(STORAGE_KEY, {
        favorites: state.favorites,
        recent: state.recent.slice(0, 30),
        lastChannel: state.lastChannel,
        category: state.category,
        sort: state.sort,
        apiBase: state.apiBase,
        autoplay: state.autoplay,
        autoFailover: state.autoFailover,
        preferFresh: state.preferFresh,
        volume: state.volume,
        muted: state.muted,
        onboardingDone: state.onboardingDone,
      });
    };
    if (immediate) {
      clearTimeout(saveTimer);
      persist();
      return;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 180);
  }

  /* ---------- Arabic-aware search ---------- */

  const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  const AR_DIGITS = { '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9', '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9' };

  function normalize(text) {
    return String(text || '')
      .toLowerCase()
      .replace(AR_DIACRITICS, '')
      .replace(/[٠-٩۰-۹]/g, (d) => AR_DIGITS[d] || d)
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const collator = new Intl.Collator('ar', { sensitivity: 'base', numeric: true, ignorePunctuation: true });

  function naturalCompare(a, b) {
    return collator.compare(a || '', b || '');
  }

  const AR_LETTERS = ['ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
  const LETTER_ORDER = new Map([...AR_LETTERS, ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter, index) => [letter, index]));

  function firstLetter(name) {
    const clean = normalize(name).replace(/^ال(?=\S)/, '');
    const first = Array.from(clean)[0] || '#';
    const upper = first.toUpperCase();
    if (/[\u0621-\u064A]/.test(first)) return AR_LETTERS.includes(first) ? first : 'ا';
    if (/[A-Z]/.test(upper)) return upper;
    return '#';
  }

  function letterSort(a, b) {
    const ai = LETTER_ORDER.has(a) ? LETTER_ORDER.get(a) : 999;
    const bi = LETTER_ORDER.has(b) ? LETTER_ORDER.get(b) : 999;
    return ai - bi;
  }

  /* ---------- formatting ---------- */

  const numberFormat = new Intl.NumberFormat('en-US');

  function formatNumber(value) {
    return numberFormat.format(Number(value) || 0);
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const total = Math.floor(seconds);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }

  function timeAgo(timestamp) {
    if (!timestamp) return 'لم يتم التحديث بعد';
    const diff = Date.now() - timestamp;
    if (diff < 45_000) return 'الآن';
    const minutes = Math.round(diff / 60_000);
    if (minutes < 60) return `قبل ${minutes} دقيقة`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `قبل ${hours} ساعة`;
    const days = Math.round(hours / 24);
    if (days < 30) return `قبل ${days} يوم`;
    return new Date(timestamp).toLocaleDateString('ar', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function debounce(fn, delay = 140) {
    let timer = 0;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function hostOf(url) {
    try {
      return new URL(url).host;
    } catch {
      return '';
    }
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /* ---------- icons ---------- */

  const ICONS = {
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="4.5" width="3.6" height="15" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.9" y="4.5" width="3.6" height="15" rx="1.2" fill="currentColor" stroke="none"/>',
    volume: '<path d="M11 5 6.5 9H3v6h3.5L11 19z"/><path d="M15 8.5a5 5 0 0 1 0 7M17.8 6a8.5 8.5 0 0 1 0 12"/>',
    mute: '<path d="M11 5 6.5 9H3v6h3.5L11 19z"/><path d="m16 9.5 4 5M20 9.5l-4 5"/>',
    fullscreen: '<path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    'fullscreen-exit': '<path d="M3 8h3a2 2 0 0 0 2-2V3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M21 16h-3a2 2 0 0 0-2 2v3"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    'heart-fill': '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" fill="currentColor" stroke="none"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.1"/><path d="M20 4.5V11h-6.5"/>',
    sort: '<path d="M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
    flame: '<path d="M12 22c4 0 7-2.7 7-6.4 0-3-1.8-5.4-4.2-7.6.2 2-1 3.3-1 3.3s-.6-5.6-4.8-8.8c.2 4.6-4 6.7-4 11.4C5 19.1 8 22 12 22Z"/><path d="M9.5 17.5c0 1.4 1.1 2.5 2.5 2.5s2.5-1.1 2.5-2.5c0-1.2-.7-2.1-1.7-3.1-.1.9-.6 1.5-.6 1.5s-.4-2.2-1.9-3.3c.1 1.8-.8 2.6-.8 4.9Z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0Z"/><path d="M8 5H4v2a4 4 0 0 0 4 4M16 5h4v2a4 4 0 0 1-4 4M12 13v5M8 21h8M9 18h6"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 0-4H13a2 2 0 0 1 0-4h2a6 6 0 0 0 6-6c0-2.2-4-4-9-4Z"/><circle cx="7.5" cy="10" r=".9" fill="currentColor"/><circle cx="9.5" cy="6.5" r=".9" fill="currentColor"/><circle cx="14.5" cy="6.5" r=".9" fill="currentColor"/>',
    signal: '<path d="M4 20h2M9 20v-5M14 20V9M19 20V4"/>',
    server: '<rect x="3.5" y="4" width="17" height="6" rx="2"/><rect x="3.5" y="14" width="17" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
    quality: '<path d="M4 7h16v10H4z"/><path d="M8 12h2m3 0h3"/>',
    stats: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
    sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6Z"/><path d="M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9Z"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    up: '<path d="m6 14 6-6 6 6"/>',
    down: '<path d="m6 10 6 6 6-6"/>',
    wifi: '<path d="M2.5 8.5a14 14 0 0 1 19 0M5.5 12a9.5 9.5 0 0 1 13 0M8.5 15.5a5 5 0 0 1 7 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1"/>',
    rotate: '<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v5h-5M20 15a8 8 0 0 1-14 3l-2-2M4 20v-5h5"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
    eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 4 5.7 4 9s-1.5 6.5-4 9c-2.5-2.5-4-5.7-4-9s1.5-6.5 4-9Z"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    film: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    layers: '<path d="m12 3 9 4.8-9 4.8-9-4.8Z"/><path d="m3 12.2 9 4.8 9-4.8M3 16.4l9 4.8 9-4.8"/>',
    tv: '<rect x="2.5" y="7" width="19" height="13.5" rx="3"/><path d="m8 3 4 4 4-4"/>',
    home: '<path d="m3 10.5 9-7.5 9 7.5V21a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  };

  function icon(name, className = '') {
    const body = ICONS[name] || ICONS.tv;
    return `<svg class="ic ${className}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  }

  /* ---------- toasts ---------- */

  const toastState = { queue: [], busy: false };

  function toast(message, options = {}) {
    const { tone = 'info', duration = 2600, action = null } = options;
    toastState.queue.push({ message, tone, duration, action });
    if (!toastState.busy) runToastQueue();
  }

  function runToastQueue() {
    const host = document.getElementById('toasts');
    const next = toastState.queue.shift();
    if (!host || !next) {
      toastState.busy = false;
      return;
    }
    toastState.busy = true;
    const el = document.createElement('div');
    el.className = `toast toast-${next.tone}`;
    el.innerHTML = `<span class="toast-dot"></span><span class="toast-text">${esc(next.message)}</span>`;
    if (next.action) {
      const button = document.createElement('button');
      button.className = 'toast-action';
      button.textContent = next.action.label;
      button.addEventListener('click', () => {
        next.action.onClick?.();
        dismiss();
      });
      el.appendChild(button);
    }
    host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    let closed = false;
    const dismiss = () => {
      if (closed) return;
      closed = true;
      el.classList.remove('show');
      setTimeout(() => {
        el.remove();
        runToastQueue();
      }, 220);
    };
    const timer = setTimeout(dismiss, next.duration);
    el.addEventListener('click', (event) => {
      if (event.target.closest('.toast-action')) return;
      clearTimeout(timer);
      dismiss();
    });
  }

  /* ---------- native bridge ---------- */

  const native = window.FadaeiNative || null;

  const Native = {
    present: Boolean(native),
    proxy(url, headers, acceptSsl) {
      if (!native || typeof native.proxy !== 'function') return '';
      try {
        const value = native.proxy(String(url || ''), JSON.stringify(headers || {}), Boolean(acceptSsl));
        return typeof value === 'string' && value.startsWith('http') ? value : '';
      } catch {
        return '';
      }
    },
    setFullscreen(value) {
      try {
        native?.setFullscreen?.(Boolean(value));
      } catch {}
    },
    setKeepScreenOn(value) {
      try {
        native?.setKeepScreenOn?.(Boolean(value));
      } catch {}
    },
    setPlayerActive(value) {
      try {
        native?.setPlayerActive?.(Boolean(value));
      } catch {}
    },
    openExternal(url) {
      try {
        if (native?.openExternal) {
          native.openExternal(String(url));
          return true;
        }
      } catch {}
      return false;
    },
    back() {
      try {
        return native?.appBack?.() === true;
      } catch {
        return false;
      }
    },
  };

  F.core = {
    $, $$, state, DEFAULTS, STORAGE_KEY, CACHE_KEY,
    loadState, saveState, readJSON, writeJSON,
    normalize, naturalCompare, firstLetter, letterSort, AR_LETTERS, collator,
    formatNumber, formatTime, timeAgo, esc, debounce, clamp, hostOf, sleep,
    icon, toast, Native,
  };
})();
