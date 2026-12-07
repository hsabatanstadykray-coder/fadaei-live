/* Fadaei Live — data layer: bundled snapshot, live API, search, sorting and stream resolution. */
(() => {
  'use strict';

  const F = window.Fadaei;
  const {
    state, normalize, naturalCompare, firstLetter, letterSort,
    readJSON, writeJSON, CACHE_KEY, sleep,
  } = F.core;

  const DEFAULT_API = 'https://mob.ytvplus.buzz/ytvplus';
  const API_CACHE_TTL = 6 * 60 * 60 * 1000;
  const STREAM_CACHE_TTL = 8 * 60 * 1000;
  const TOPIC_TO_CATEGORY = {
    arabic_sport: 'all',
    hot_now: 'hot_now',
    bein_sport: 'bein_sport',
    shahid: 'shahid',
    alwan: 'alwan',
  };

  let refreshPromise = null;

  function apiBase() {
    return String(state.apiBase || DEFAULT_API).replace(/\/+$/, '');
  }

  function categoryTitle(key) {
    return state.categories.find((category) => category.key === key)?.title || key;
  }

  function prepare(channel, order) {
    const streams = Array.isArray(channel.streams) ? channel.streams.filter((stream) => stream && stream.url) : [];
    channel.streams = streams;
    channel.localStreams = streams.slice();
    channel.categories = Array.isArray(channel.categories) && channel.categories.length ? channel.categories : ['all'];
    channel.category_titles = Array.isArray(channel.category_titles) ? channel.category_titles : [];
    channel._order = order;
    channel._search = normalize(`${channel.name} ${channel.category_titles.join(' ')} ${channel.categories.map(categoryTitle).join(' ')}`);
    channel._name = normalize(channel.name);
    channel._letter = firstLetter(channel.name);
    channel._playable = streams.length > 0;
    channel.img = channel.img || '';
    return channel;
  }

  function reindex(channel) {
    channel._search = normalize(`${channel.name} ${channel.category_titles.join(' ')} ${channel.categories.map(categoryTitle).join(' ')}`);
    channel._name = normalize(channel.name);
    channel._letter = firstLetter(channel.name);
    channel._playable = (channel.streams || []).length > 0;
  }

  function recomputeCategories() {
    const bundled = Array.isArray(window.FADAEI_DATA?.categories) ? window.FADAEI_DATA.categories : [];
    const categoryMap = new Map(bundled.map((category) => [category.key, { ...category }]));
    for (const channel of state.channels) {
      for (const key of channel.categories) {
        if (!categoryMap.has(key)) categoryMap.set(key, { key, title: categoryTitle(key), topic: key });
      }
    }
    state.categories = Array.from(categoryMap.values()).map((category) => {
      const members = state.channels.filter((channel) => channel.categories.includes(category.key));
      return {
        ...category,
        count: members.length,
        available: members.filter((channel) => (channel.streams || []).length > 0).length,
      };
    });
  }

  function loadBundled() {
    const snapshot = window.FADAEI_DATA;
    if (!snapshot || !Array.isArray(snapshot.channels)) {
      throw new Error('Bundled channel data is missing.');
    }
    if (!state.apiBase) state.apiBase = snapshot.api_base || DEFAULT_API;
    state.channels = snapshot.channels.map((channel, index) => prepare({ ...channel }, index));
    state.categories = (snapshot.categories || []).map((category) => ({ ...category }));
    state.dataDate = snapshot.generated_at || '';
    recomputeCategories();

    const cache = readJSON(CACHE_KEY, null);
    if (cache && cache.ts && Date.now() - cache.ts < API_CACHE_TTL && cache.topics) {
      mergeTopics(cache.topics, { fromCache: true });
      state.lastSync = cache.ts;
      state.source = 'cache';
    }
    return state.channels.length;
  }

  function normalizeApiChannel(raw, topic) {
    const id = raw.id_live || raw.id || raw.name;
    const categoryKey = TOPIC_TO_CATEGORY[topic] || topic || 'all';
    const categories = Array.isArray(raw.categories) && raw.categories.length ? raw.categories.slice() : [categoryKey];
    if (categoryKey && !categories.includes(categoryKey)) categories.push(categoryKey);
    const titles = Array.isArray(raw.category_titles) && raw.category_titles.length
      ? raw.category_titles.slice()
      : categories.map(categoryTitle);
    return {
      id,
      name: raw.name || raw.title || 'قناة',
      img: raw.img_url || raw.img || '',
      type: raw.type || 'tv',
      live: raw.live !== false,
      categories,
      category_titles: titles,
      streams: [],
      localStreams: [],
      stream_error: '',
      fromApi: true,
    };
  }

  function mergeTopics(topics, options = {}) {
    if (!topics || typeof topics !== 'object') return 0;
    const existing = new Map(state.channels.map((channel) => [channel.id, channel]));
    let added = 0;
    let updated = 0;

    for (const [topic, list] of Object.entries(topics)) {
      if (!Array.isArray(list)) continue;
      const categoryKey = TOPIC_TO_CATEGORY[topic] || topic || 'all';
      for (const raw of list) {
        if (!raw) continue;
        const id = raw.id_live || raw.id || raw.name;
        if (!id) continue;
        let channel = existing.get(id);
        if (!channel) {
          channel = prepare(normalizeApiChannel(raw, topic), state.channels.length);
          state.channels.push(channel);
          existing.set(id, channel);
          added += 1;
        } else {
          let touched = false;
          if (categoryKey && !channel.categories.includes(categoryKey)) {
            channel.categories.push(categoryKey);
            touched = true;
          }
          if (!channel.category_titles.includes(categoryTitle(categoryKey))) {
            channel.category_titles.push(categoryTitle(categoryKey));
            touched = true;
          }
          if (raw.name && raw.name !== channel.name && !channel._name) {
            channel.name = raw.name;
            touched = true;
          }
          if (!channel.img && (raw.img_url || raw.img)) {
            channel.img = raw.img_url || raw.img;
            touched = true;
          }
          if (touched) {
            reindex(channel);
            updated += 1;
          }
        }
      }
    }

    if (added || updated) {
      recomputeCategories();
      state.channels.forEach((channel, index) => {
        channel._order = index;
        channel._playable = (channel.streams || []).length > 0;
      });
      F.groups?.build?.(state.channels);
    }
    if (!options.fromCache && (added || updated)) {
      state.dataRevision = (state.dataRevision || 0) + 1;
    }
    return added;
  }

  async function fetchTopic(topic, timeout) {
    const url = `${apiBase()}/channels?topic=${encodeURIComponent(topic)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        mode: 'cors',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      let list = payload;
      if (!Array.isArray(list)) {
        list = payload?.data || payload?.channels || payload?.results || [];
      }
      if (!Array.isArray(list)) throw new Error('Unexpected API response');
      return list;
    } finally {
      clearTimeout(timer);
    }
  }

  async function refresh(options = {}) {
    if (refreshPromise) return refreshPromise;
    const { silent = false, timeout = 13_000 } = options;
    if (!state.channels.length) loadBundled();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      state.apiOnline = false;
      if (!silent) F.core.toast('لا يوجد اتصال بالإنترنت؛ نعرض النسخة المحفوظة.', { tone: 'warn' });
      return { ok: false, added: 0, topics: 0 };
    }

    state.refreshing = true;
    F.core.saveState();
    refreshPromise = (async () => {
      const topicsToFetch = state.categories.length
        ? state.categories.map((category) => category.topic || category.key)
        : ['arabic_sport', 'hot_now', 'bein_sport', 'shahid', 'alwan'];
      const uniqueTopics = Array.from(new Set(topicsToFetch));
      const results = await Promise.allSettled(uniqueTopics.map((topic) => fetchTopic(topic, timeout)));
      const topics = {};
      let successes = 0;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled' && Array.isArray(result.value)) {
          topics[uniqueTopics[index]] = result.value;
          successes += 1;
        }
      });

      if (!successes) {
        state.apiOnline = false;
        state.refreshing = false;
        if (!silent) F.core.toast('تعذّر الوصول إلى المصدر؛ نعرض النسخة المحفوظة.', { tone: 'warn' });
        return { ok: false, added: 0, topics: 0 };
      }

      const added = mergeTopics(topics);
      state.apiOnline = true;
      state.source = 'live';
      state.lastSync = Date.now();
      state.refreshing = false;
      writeJSON(CACHE_KEY, { ts: state.lastSync, topics });
      F.core.saveState(true);
      if (!silent) {
        F.core.toast(added ? `تم تحديث القنوات وإضافة ${added} قناة جديدة.` : 'تم تحديث القنوات من المصدر.', { tone: 'success' });
      }
      return { ok: true, added, topics: successes };
    })();

    try {
      return await refreshPromise;
    } finally {
      refreshPromise = null;
      state.refreshing = false;
    }
  }

  function decodeMaybeJSON(value) {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return value;
    try {
      return JSON.parse(trimmed);
    } catch {
      return value;
    }
  }

  function streamFromPayload(inner, fallbackName) {
    if (!inner) return null;
    inner = decodeMaybeJSON(inner);
    if (typeof inner === 'string') {
      if (!/^https?:\/\//i.test(inner)) return null;
      return { name: fallbackName || 'سيرفر', url: inner, headers: {}, user_agent: '', accept_ssl: false, mediatype: '' };
    }
    if (Array.isArray(inner)) {
      for (const item of inner) {
        const stream = streamFromPayload(item, fallbackName);
        if (stream) return stream;
      }
      return null;
    }
    if (typeof inner !== 'object') return null;

    let url = inner.url || inner.stream || inner.link || inner.src || '';
    let meta = { ...inner };
    if (typeof url === 'string') {
      const decoded = decodeMaybeJSON(url);
      if (decoded && typeof decoded === 'object') {
        meta = { ...inner, ...decoded };
        url = meta.url || meta.stream || meta.link || meta.src || '';
      } else {
        url = decoded;
      }
    }
    if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url.trim())) return null;
    const headers = meta.headers && typeof meta.headers === 'object' ? { ...meta.headers } : {};
    return {
      name: meta.name || fallbackName || 'سيرفر',
      url: url.trim(),
      headers,
      user_agent: meta.user_agent || meta.userAgent || (typeof meta.agent === 'string' && /Mozilla|AppleWebKit|okhttp|OSCAR/i.test(meta.agent) ? meta.agent : ''),
      accept_ssl: meta.accept_ssl === true || meta.acceptSsl === true || meta.acceptSSL === '1' || meta.acceptSSL === 1 || meta.acceptSSL === true,
      mediatype: String(meta.mediatype || meta.type || '').toLowerCase(),
    };
  }

  function parseStreamResponse(payload) {
    const streams = [];
    const seen = new Set();
    const push = (stream) => {
      if (!stream || !stream.url || seen.has(stream.url)) return;
      seen.add(stream.url);
      streams.push(stream);
    };

    const list = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload?.streams)
          ? payload.streams
          : payload?.data
            ? [payload.data]
            : payload
              ? [payload]
              : [];

    for (const item of list) {
      if (!item) continue;
      const name = item.name || item.data?.name || '';
      if (item.data) {
        const inner = item.data;
        if (Array.isArray(inner)) {
          for (const sub of inner) push(streamFromPayload(sub, name));
        } else {
          push(streamFromPayload(inner, name));
        }
      } else {
        push(streamFromPayload(item, name));
      }
    }

    return streams.map((stream, index) => ({
      ...stream,
      name: stream.name || `سيرفر ${index + 1}`,
    }));
  }

  async function resolveStreams(channel, options = {}) {
    if (!channel) throw new Error('قناة غير معروفة');
    const { force = false, timeout = 13_000 } = options;
    const key = `${apiBase()}|${channel.id}`;
    const cached = state.resolved.get(key);
    if (!force && cached && Date.now() - cached.ts < STREAM_CACHE_TTL && cached.streams.length) {
      channel.streams = cached.streams.slice();
      channel.streamsSource = 'api';
      channel._playable = true;
      return channel.streams;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('لا يوجد اتصال بالإنترنت');
    }

    const url = `${apiBase()}/stream?id_live=${encodeURIComponent(channel.id)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    let response;
    try {
      response = await fetch(url, {
        cache: 'no-store',
        credentials: 'omit',
        mode: 'cors',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const streams = parseStreamResponse(payload);
    if (!streams.length) {
      throw new Error(payload?.message || 'لم يُرجع المصدر روابط بث لهذه القناة');
    }
    state.resolved.set(key, { ts: Date.now(), streams });
    channel.streams = streams.slice();
    channel.streamsSource = 'api';
    channel._streamsAt = Date.now();
    channel._playable = true;
    return channel.streams;
  }

  function baseForScreen() {
    if (state.screen === 'favorites') {
      return state.favorites.map((id) => findById(id)).filter(Boolean);
    }
    if (state.screen === 'channels') {
      let list = state.channels;
      if (state.group) list = list.filter((channel) => (channel.groups || []).includes(state.group));
      if (state.category !== 'all') list = list.filter((channel) => channel.categories.includes(state.category));
      return list;
    }
    return state.channels;
  }

  function queryMatches(channel, query) {
    if (!query) return true;
    const tokens = normalize(query).split(' ').filter(Boolean);
    return tokens.every((token) => channel._search.includes(token));
  }

  function sortChannels(list, sort, favoriteOrder = null) {
    const items = list.slice();
    switch (sort) {
      case 'name':
        return items.sort((a, b) => naturalCompare(a.name, b.name));
      case 'name-desc':
        return items.sort((a, b) => naturalCompare(b.name, a.name));
      case 'servers':
        return items.sort((a, b) => (b.streams?.length || 0) - (a.streams?.length || 0) || naturalCompare(a.name, b.name));
      case 'recent':
        return items.sort((a, b) => {
          const ai = state.recent.indexOf(a.id);
          const bi = state.recent.indexOf(b.id);
          if (ai === -1 && bi === -1) return naturalCompare(a.name, b.name);
          if (ai === -1) return 1;
          if (bi === -1) return -1;
          return ai - bi;
        });
      case 'favorites':
        return items.sort((a, b) => {
          const af = state.favorites.includes(a.id) ? 0 : 1;
          const bf = state.favorites.includes(b.id) ? 0 : 1;
          return af - bf || naturalCompare(a.name, b.name);
        });
      default:
        if (favoriteOrder) {
          const order = new Map(favoriteOrder.map((id, index) => [id, index]));
          return items.sort((a, b) => (order.get(a.id) ?? 9999) - (order.get(b.id) ?? 9999));
        }
        return items.sort((a, b) => a._order - b._order);
    }
  }

  function filteredChannels() {
    const favoriteOrder = state.screen === 'favorites' ? state.favorites : null;
    let list = baseForScreen();

    if (state.playableOnly) list = list.filter((channel) => (channel.streams || []).length > 0);
    if (state.favoritesOnly && state.screen !== 'favorites') list = list.filter((channel) => state.favorites.includes(channel.id));
    if (state.letter) list = list.filter((channel) => channel._letter === state.letter);
    if (state.query) list = list.filter((channel) => queryMatches(channel, state.query));

    const sort = state.screen === 'favorites' && state.sort === 'default' ? 'default' : state.sort;
    return sortChannels(list, sort, favoriteOrder);
  }

  function letters() {
    let list = baseForScreen();
    if (state.playableOnly) list = list.filter((channel) => (channel.streams || []).length > 0);
    if (state.query) list = list.filter((channel) => queryMatches(channel, state.query));
    const counts = new Map();
    for (const channel of list) counts.set(channel._letter, (counts.get(channel._letter) || 0) + 1);
    return Array.from(counts, ([letter, count]) => ({ letter, count })).sort((a, b) => letterSort(a.letter, b.letter));
  }

  function findById(id) {
    return state.channels.find((channel) => channel.id === id) || null;
  }

  function neighbors(id) {
    let list = filteredChannels().filter((channel) => (channel.streams || []).length > 0 || channel.id === id);
    if (!list.length) list = state.channels.filter((channel) => (channel.streams || []).length > 0).sort((a, b) => naturalCompare(a.name, b.name));
    const index = list.findIndex((channel) => channel.id === id);
    if (index === -1) {
      const fallback = state.channels.filter((channel) => (channel.streams || []).length > 0).sort((a, b) => naturalCompare(a.name, b.name));
      const fi = fallback.findIndex((channel) => channel.id === id);
      return {
        previous: fi > 0 ? fallback[fi - 1] : fallback[fallback.length - 1] || null,
        next: fi >= 0 && fi < fallback.length - 1 ? fallback[fi + 1] : fallback[0] || null,
        index: fi,
        total: fallback.length,
      };
    }
    return {
      previous: list[(index - 1 + list.length) % list.length] || null,
      next: list[(index + 1) % list.length] || null,
      index,
      total: list.length,
    };
  }

  function stats() {
    const playable = state.channels.filter((channel) => (channel.streams || []).length > 0).length;
    return {
      channels: state.channels.length,
      streams: state.channels.reduce((total, channel) => total + (channel.streams?.length || 0), 0),
      playable,
      categories: state.categories.length,
      favorites: state.favorites.length,
      lastSync: state.lastSync,
      source: state.source,
    };
  }

  function toggleFavorite(id) {
    const index = state.favorites.indexOf(id);
    if (index === -1) state.favorites.unshift(id);
    else state.favorites.splice(index, 1);
    F.core.saveState();
    return index === -1;
  }

  function markRecent(id) {
    state.recent = [id, ...state.recent.filter((value) => value !== id)].slice(0, 30);
    state.lastChannel = id;
    F.core.saveState();
  }

  function moveFavorite(id, direction) {
    const index = state.favorites.indexOf(id);
    if (index === -1) return;
    const next = index + direction;
    if (next < 0 || next >= state.favorites.length) return;
    [state.favorites[index], state.favorites[next]] = [state.favorites[next], state.favorites[index]];
    F.core.saveState(true);
  }

  function clearApiCache() {
    try {
      localStorage.removeItem(CACHE_KEY);
    } catch {}
    state.resolved.clear();
  }

  F.data = {
    DEFAULT_API, apiBase, loadBundled, refresh, resolveStreams, parseStreamResponse,
    filteredChannels, letters, findById, neighbors, stats, toggleFavorite, markRecent,
    moveFavorite, clearApiCache, recomputeCategories, categoryTitle, sortChannels, queryMatches,
  };
})();
