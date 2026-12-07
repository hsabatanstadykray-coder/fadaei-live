/* Fadaei Live — screens, cards, sheets, navigation and user actions. */
(() => {
  'use strict';

  const F = window.Fadaei;
  const { $, $$, state, esc, icon, formatNumber, timeAgo, debounce, Native, toast } = F.core;

  const SORTS = [
    { key: 'default', label: 'الترتيب الافتراضي', hint: 'حسب ترتيب الدليل' },
    { key: 'name', label: 'أبجدي: أ ← ي', hint: 'أسماء القنوات تصاعدياً' },
    { key: 'name-desc', label: 'أبجدي: ي ← أ', hint: 'أسماء القنوات تنازلياً' },
    { key: 'servers', label: 'الأكثر سيرفرات', hint: 'القنوات ذات الخيارات الأكثر أولاً' },
    { key: 'recent', label: 'آخر ما شاهدت', hint: 'الأحدث مشاهدة أولاً' },
    { key: 'favorites', label: 'المفضلة أولاً', hint: 'قنواتك المحفوظة في الأعلى' },
  ];

  const CATEGORY_ICONS = { all: 'grid', hot_now: 'flame', bein_sport: 'trophy', shahid: 'star', alwan: 'palette' };
  const GROUP_PAGE = 10;
  const GROUP_CHIP_LIMIT = 28;

  let observer = null;
  let featuredId = '';
  let installPrompt = null;
  let sheetOpen = false;
  let searchFrame = 0;
  let returnScroll = 0;

  const PAGE_SIZE = 54;

  function currentSortLabel() {
    return SORTS.find((sort) => sort.key === state.sort)?.label || SORTS[0].label;
  }

  function sourceInfo() {
    if (state.refreshing) return { label: 'تحديث…', tone: 'busy' };
    if (state.source === 'live') return { label: 'مباشر', tone: 'live' };
    if (state.source === 'cache') return { label: 'مخزّنة', tone: 'cache' };
    if (state.apiOnline === false) return { label: 'دون اتصال', tone: 'offline' };
    return { label: 'محفوظة', tone: 'local' };
  }

  function updateSourceUI() {
    const info = sourceInfo();
    const label = document.getElementById('sourceLabel');
    const button = document.getElementById('sourceBtn');
    if (label) label.textContent = info.label;
    if (button) {
      button.dataset.tone = info.tone;
      button.classList.toggle('is-busy', state.refreshing);
      button.title = info.tone === 'live'
        ? `القنوات محدّثة من المصدر ${state.lastSync ? timeAgo(state.lastSync) : ''}`
        : 'عرض النسخة المحفوظة — اضغط للتحديث';
    }
  }

  function updateNav() {
    $$('[data-nav]').forEach((link) => {
      const active = link.dataset.nav === state.screen;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function logoHTML(channel, className = '') {
    const letter = (channel?.name || '?').trim().charAt(0);
    const img = channel?.img
      ? `<img src="${esc(channel.img.replace(/^http:\/\//, 'https://'))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.parentElement.classList.add('logo-fallback')">`
      : '';
    return `<span class="logo ${className}"><span class="logo-letter">${esc(letter)}</span>${img}</span>`;
  }

  function channelMeta(channel) {
    const category = (channel.categories || []).map((key) => F.data.categoryTitle(key)).find((title) => title && title !== 'كل القنوات');
    const serverCount = (channel.streams || []).length;
    if (!serverCount) return { text: category || 'بدون رابط بث', muted: true };
    return { text: `${category || 'قناة'} • ${serverCount} سيرفر`, muted: false };
  }

  function card(channel, options = {}) {
    const meta = channelMeta(channel);
    const fav = state.favorites.includes(channel.id);
    const reorder = Boolean(options.reorder);
    const index = options.index ?? 0;
    return `<article class="ch-card ${meta.muted ? 'is-unavailable' : ''}" data-id="${esc(channel.id)}">
      <button class="ch-main" data-action="play" data-id="${esc(channel.id)}" aria-label="تشغيل ${esc(channel.name)}">
        <span class="ch-logo">${logoHTML(channel)}${!meta.muted ? '<i class="live-dot" aria-hidden="true"></i>' : ''}</span>
        <span class="ch-copy">
          <b>${esc(channel.name)}</b>
          <small>${esc(meta.text)}</small>
        </span>
        <span class="ch-play" aria-hidden="true">${icon(meta.muted ? 'signal' : 'play')}</span>
      </button>
      <div class="ch-side">
        ${reorder ? `<div class="reorder-btns">
          <button class="mini-btn" data-action="move-fav" data-id="${esc(channel.id)}" data-dir="-1" ${index === 0 ? 'disabled' : ''} aria-label="أعلى">${icon('up')}</button>
          <button class="mini-btn" data-action="move-fav" data-id="${esc(channel.id)}" data-dir="1" aria-label="أسفل">${icon('down')}</button>
        </div>` : ''}
        <button class="fav-btn ${fav ? 'is-fav' : ''}" data-action="fav" data-id="${esc(channel.id)}" aria-label="${fav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}" aria-pressed="${fav}">
          ${icon(fav ? 'heart-fill' : 'heart')}
        </button>
      </div>
    </article>`;
  }

  function railCard(channel) {
    const fav = state.favorites.includes(channel.id);
    return `<article class="rail-card" data-id="${esc(channel.id)}">
      <button class="rail-main" data-action="play" data-id="${esc(channel.id)}" aria-label="تشغيل ${esc(channel.name)}">
        <span class="rail-logo">${logoHTML(channel)}
          ${(channel.streams || []).length ? '<i class="live-dot"></i>' : ''}
          <span class="rail-play">${icon('play')}</span>
        </span>
        <span class="rail-name">${esc(channel.name)}</span>
        <span class="rail-sub">${(channel.streams || []).length ? `${channel.streams.length} سيرفر` : 'بدون بث'}</span>
      </button>
      <button class="rail-fav ${fav ? 'is-fav' : ''}" data-action="fav" data-id="${esc(channel.id)}" aria-label="مفضلة" aria-pressed="${fav}">
        ${icon(fav ? 'heart-fill' : 'heart')}
      </button>
    </article>`;
  }

  function sectionHead(title, iconName, action = '', count = '') {
    return `<div class="section-head">
      <div class="section-title"><span class="section-icon">${icon(iconName)}</span><h2>${esc(title)}</h2>${count ? `<span class="section-count">${esc(count)}</span>` : ''}</div>
      ${action || ''}
    </div>`;
  }

  function displayGroups() {
    const groups = state.groups || [];
    const list = groups.filter((group) => group.id !== 'misc' && group.count >= 2 && group.available > 0);
    const misc = groups.find((group) => group.id === 'misc' && group.available > 0);
    if (misc) list.push(misc);
    return list;
  }

  function groupCard(group) {
    if (!group) return '';
    const logos = (group.channels || []).slice(0, 3).map((channel) => logoHTML(channel, 'group-logo')).join('');
    return `<button class="group-card" data-action="group" data-id="${esc(group.id)}" aria-label="فتح قسم ${esc(group.title)}">
      <span class="group-icon">${icon(group.icon || 'tv')}</span>
      <span class="group-copy"><b>${esc(group.title)}</b><small>${formatNumber(group.count)} قناة${group.available ? ` • ${formatNumber(group.available)} متاحة` : ''}</small></span>
      <span class="group-stack" aria-hidden="true">${logos}</span>
      <span class="group-arrow">${icon('chevron')}</span>
    </button>`;
  }

  function groupRailSection(group) {
    const channels = (group.channels || []).slice(0, group.count <= 18 ? group.count : 14);
    if (!channels.length) return '';
    return `<section class="section group-rail" data-group="${esc(group.id)}">
      ${sectionHead(group.title, group.icon || 'tv', `<button class="ghost-link" data-action="group" data-id="${esc(group.id)}">كل القنوات ${icon('chevron')}</button>`, formatNumber(group.count))}
      <div class="rail">${channels.map(railCard).join('')}</div>
    </section>`;
  }

  function renderGroupChips() {
    const groups = displayGroups().filter((group) => group.id !== 'misc');
    let visible = groups.slice(0, GROUP_CHIP_LIMIT);
    if (state.group) {
      const selected = groups.find((group) => group.id === state.group);
      if (selected && !visible.includes(selected)) visible = [selected, ...visible];
    }
    const allChip = `<button class="chip ${!state.group ? 'active' : ''}" data-action="group" data-id="">كل الأقسام</button>`;
    return allChip + visible.map((group) => `<button class="chip ${state.group === group.id ? 'active' : ''}" data-action="group" data-id="${esc(group.id)}">
      ${esc(group.title)} <span>${formatNumber(group.count)}</span>
    </button>`).join('');
  }

  function groupedViewActive() {
    return Boolean(
      state.grouped
      && !state.group
      && !state.query
      && !state.letter
      && !state.playableOnly
      && !state.favoritesOnly
      && state.category === 'all'
      && state.sort === 'default'
    );
  }

  function renderGroupSections() {
    const groups = displayGroups();
    const limit = Math.max(GROUP_PAGE, state.groupLimit || GROUP_PAGE);
    const visible = groups.slice(0, limit);
    let html = visible.map((group) => {
      const channels = (group.channels || []).slice(0, group.count <= 18 ? group.count : 12);
      if (!channels.length) return '';
      return `<section class="group-section" data-section="${esc(group.id)}">
        <div class="section-head group-head">
          <div class="section-title">
            <span class="section-icon">${icon(group.icon || 'tv')}</span>
            <h2>${esc(group.title)}</h2>
            <span class="section-count">${formatNumber(group.count)}</span>
          </div>
          <button class="ghost-link" data-action="group" data-id="${esc(group.id)}">عرض القسم ${icon('chevron')}</button>
        </div>
        <div class="rail">${channels.map(railCard).join('')}</div>
      </section>`;
    }).join('');
    if (limit < groups.length) {
      html += `<button class="btn wide load-more" data-action="load-groups">عرض أقسام أخرى ${icon('down')} <small>${formatNumber(groups.length - limit)} قسم متبقٍ</small></button>`;
    }
    return html;
  }

  function featuredChannel() {
    if (featuredId) {
      const saved = F.data.findById(featuredId);
      if (saved) return saved;
    }
    const pool = state.channels.filter((channel) => channel.categories.includes('hot_now') && (channel.streams || []).length);
    const fallback = state.channels.filter((channel) => (channel.streams || []).length);
    const list = pool.length ? pool : fallback;
    if (!list.length) return state.channels[0] || null;
    const day = Math.floor(Date.now() / 86_400_000);
    const pick = list[day % list.length];
    featuredId = pick.id;
    return pick;
  }

  function renderHome() {
    const stats = F.data.stats();
    const hero = featuredChannel();
    const recent = state.recent.map((id) => F.data.findById(id)).filter(Boolean).slice(0, 12);
    const hot = state.channels.filter((channel) => channel.categories.includes('hot_now') && (channel.streams || []).length).slice(0, 14);
    const favorites = state.favorites.map((id) => F.data.findById(id)).filter(Boolean).slice(0, 14);
    const suggestions = state.channels.filter((channel) => (channel.streams || []).length).slice(0, 12);
    const heroFav = hero && state.favorites.includes(hero.id);
    const groupCards = F.groups?.featured?.(8) || [];
    const groupRails = ['mbc', 'bein', 'sport']
      .map((id) => state.groups.find((group) => group.id === id))
      .filter((group, index, list) => group && list.indexOf(group) === index && (group.channels || []).length);

    const categoryCards = state.categories.map((category) => `
      <button class="cat-card cat-${esc(category.key)}" data-action="category" data-key="${esc(category.key)}">
        <span class="cat-icon">${icon(CATEGORY_ICONS[category.key] || 'tv')}</span>
        <span class="cat-copy"><b>${esc(category.title)}</b><small>${formatNumber(category.available || 0)} قناة متاحة</small></span>
        <span class="cat-arrow">${icon('chevron')}</span>
      </button>`).join('');

    return `
      ${hero ? `<section class="hero" style="--hero-img:url('${esc(hero.img.replace(/^http:\/\//, 'https://'))}')">
        <div class="hero-art" aria-hidden="true">
          <span class="orbit orbit-a"></span>
          <span class="orbit orbit-b"></span>
          <span class="orbit orbit-c"></span>
          <span class="orbit-dot dot-a"></span>
          <span class="orbit-dot dot-b"></span>
          <div class="hero-logo-wrap">${logoHTML(hero, 'hero-logo')}</div>
        </div>
        <div class="hero-copy">
          <span class="eyebrow"><i class="pulse-dot"></i> بث مباشر الآن</span>
          <h1>${esc(hero.name)}</h1>
          <p>${esc((hero.categories || []).map((key) => F.data.categoryTitle(key)).find((title) => title !== 'كل القنوات') || 'قناة فضائية')} ${(hero.streams || []).length ? `• ${hero.streams.length} سيرفر متاح` : ''}</p>
          <div class="hero-actions">
            <button class="btn primary big" data-action="play" data-id="${esc(hero.id)}">${icon('play')} شاهد الآن</button>
            <button class="btn ghost big ${heroFav ? 'is-fav' : ''}" data-action="fav" data-id="${esc(hero.id)}" aria-pressed="${heroFav}">${icon(heroFav ? 'heart-fill' : 'heart')} ${heroFav ? 'في المفضلة' : 'أضف للمفضلة'}</button>
          </div>
        </div>
      </section>` : ''}

      <section class="quick-stats">
        <div><span>${icon('tv')}</span><b>${formatNumber(stats.channels)}</b><small>قناة في الدليل</small></div>
        <div><span>${icon('signal')}</span><b>${formatNumber(stats.playable)}</b><small>قناة قابلة للتشغيل</small></div>
        <div><span>${icon('server')}</span><b>${formatNumber(stats.streams)}</b><small>رابط بث محفوظ</small></div>
        <div><span>${icon('heart')}</span><b>${formatNumber(stats.favorites)}</b><small>في مفضلتك</small></div>
      </section>

      ${recent.length ? `<section class="section">
        ${sectionHead('تابع المشاهدة', 'clock', `<button class="ghost-link" data-action="nav" data-screen="channels">كل القنوات ${icon('chevron')}</button>`)}
        <div class="rail">${recent.map(railCard).join('')}</div>
      </section>` : ''}

      <section class="section">
        ${sectionHead('تصفّح حسب التصنيف', 'grid')}
        <div class="cat-grid">${categoryCards}</div>
      </section>

      ${groupCards.length ? `<section class="section">
        ${sectionHead('أقسام القنوات', 'layers', `<button class="ghost-link" data-action="nav" data-screen="channels">كل الأقسام ${icon('chevron')}</button>`)}
        <div class="group-grid">${groupCards.map(groupCard).join('')}</div>
      </section>` : ''}

      ${favorites.length ? `<section class="section">
        ${sectionHead('من مفضلتك', 'heart', `<button class="ghost-link" data-action="nav" data-screen="favorites">عرض الكل ${icon('chevron')}</button>`)}
        <div class="rail">${favorites.map(railCard).join('')}</div>
      </section>` : ''}

      ${hot.length ? `<section class="section">
        ${sectionHead('الأكثر مشاهدة', 'flame', `<button class="ghost-link" data-action="category" data-key="hot_now">عرض الكل ${icon('chevron')}</button>`, `${hot.length}`)}
        <div class="rail">${hot.map(railCard).join('')}</div>
      </section>` : ''}

      ${groupRails.map(groupRailSection).join('')}

      <section class="section">
        ${sectionHead('القنوات', 'tv', `<button class="ghost-link" data-action="nav" data-screen="channels">فهرس كامل ${icon('chevron')}</button>`)}
        <div class="channel-grid compact">${suggestions.slice(0, 6).map((channel) => card(channel)).join('')}</div>
        <button class="btn wide" data-action="nav" data-screen="channels">${icon('grid')} استعرض كل القنوات</button>
      </section>

      <footer class="page-footer">
        <p>فضائي واجهة عرض فقط، لا يستضيف أي محتوى. الحقوق محفوظة لأصحاب القنوات.</p>
        <span class="footer-badge">${icon('signal')} ${state.source === 'live' ? 'متصل بالمصدر' : 'بيانات محفوظة'}</span>
      </footer>`;
  }

  function renderCategoryChips() {
    const items = [{ key: 'all', title: 'الكل', count: state.channels.length }].concat(state.categories);
    return items.map((category) => `<button class="chip ${state.category === category.key ? 'active' : ''}" data-action="category" data-key="${esc(category.key)}">
      ${esc(category.title)} <span>${formatNumber(category.count ?? 0)}</span>
    </button>`).join('');
  }

  function renderLetters() {
    const letters = F.data.letters();
    if (!letters.length) return '';
    return `<div class="letter-rail" aria-label="تصفية حسب الحرف">
      <button class="letter-chip ${!state.letter ? 'active' : ''}" data-action="letter" data-letter="">الكل</button>
      ${letters.map((item) => `<button class="letter-chip ${state.letter === item.letter ? 'active' : ''}" data-action="letter" data-letter="${esc(item.letter)}" title="${formatNumber(item.count)} قناة">${esc(item.letter)}</button>`).join('')}
    </div>`;
  }

  function resultSummary(list) {
    const playable = list.filter((channel) => (channel.streams || []).length > 0).length;
    const parts = [`${formatNumber(list.length)} قناة`];
    if (playable && playable !== list.length) parts.push(`${formatNumber(playable)} متاحة للتشغيل`);
    if (state.group) parts.push(F.groups?.byId?.(state.group)?.title || 'قسم');
    else if (state.category !== 'all' && state.screen === 'channels') parts.push(F.data.categoryTitle(state.category));
    return parts.join(' • ');
  }

  function renderChannelResults() {
    const host = document.getElementById('channelResults');
    if (!host) return;
    const all = F.data.filteredChannels();
    const limit = Math.min(all.length, state.limit || PAGE_SIZE);
    const list = all.slice(0, limit);
    const summary = document.getElementById('resultCount');

    if (groupedViewActive() && displayGroups().length) {
      if (summary) summary.textContent = `${formatNumber(displayGroups().length)} قسم • ${formatNumber(all.length)} قناة`;
      host.className = 'group-sections';
      host.innerHTML = renderGroupSections();
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      return;
    }

    host.className = 'channel-grid';
    if (summary) summary.textContent = resultSummary(all);

    if (!list.length) {
      host.innerHTML = `<div class="empty-state">
        <span class="empty-icon">${icon('search')}</span>
        <h3>لا توجد قنوات مطابقة</h3>
        <p>جرّب اسماً آخر، أو أزل بعض عوامل التصفية.</p>
        <button class="btn primary" data-action="clear-filters">مسح التصفية</button>
      </div>`;
      if (observer) observer.disconnect();
      return;
    }

    const withHeadings = state.sort === 'name' || state.sort === 'name-desc';
    let html = '';
    let lastLetter = '';
    list.forEach((channel, index) => {
      if (withHeadings && channel._letter !== lastLetter) {
        lastLetter = channel._letter;
        html += `<div class="letter-heading" id="letter-${esc(channel._letter)}"><span>${esc(channel._letter)}</span></div>`;
      }
      html += card(channel, { reorder: false, index });
    });
    if (limit < all.length) {
      html += `<button class="btn wide load-more" data-action="load-more">عرض المزيد ${icon('down')} <small>${formatNumber(all.length - limit)} متبقية</small></button>`;
    }
    host.innerHTML = html;

    if (observer) observer.disconnect();
    const sentinel = document.getElementById('channelSentinel');
    if (sentinel && limit < all.length) {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          state.limit = Math.min(all.length, (state.limit || PAGE_SIZE) + PAGE_SIZE);
          renderChannelResults();
        }
      }, { rootMargin: '700px 0px' });
      observer.observe(sentinel);
    }
  }

  function renderChannels() {
    const sortLabel = currentSortLabel();
    const filterCount = Number(Boolean(state.playableOnly)) + Number(Boolean(state.favoritesOnly)) + Number(Boolean(state.letter));
    const group = state.group ? F.groups?.byId?.(state.group) : null;
    const title = group ? group.title : state.category === 'all' ? 'كل القنوات' : F.data.categoryTitle(state.category);
    const html = `
      <section class="page-head">
        <div>
          <span class="eyebrow"><i class="pulse-dot"></i> ${group ? 'قسم القنوات' : 'دليل البث'}</span>
          <h1>${esc(title)}</h1>
          <p id="resultCount" aria-live="polite"></p>
        </div>
        <div class="head-actions">
          ${group ? `<button class="btn icon-text" data-action="group" data-id="">${icon('layers')} <span>كل الأقسام</span></button>` : ''}
          <button class="btn icon-text" data-action="open-sort">${icon('sort')} <span>${esc(sortLabel)}</span></button>
        </div>
      </section>

      <div class="search-wrap">
        <label class="searchbox">
          ${icon('search')}
          <input id="channelSearch" type="search" inputmode="search" autocomplete="off" spellcheck="false" placeholder="ابحث عن قناة… مثال: بي إن، الكاس، شاهد" value="${esc(state.query)}" aria-label="بحث في القنوات">
          <button class="search-clear ${state.query ? '' : 'is-hidden'}" data-action="clear-search" aria-label="مسح البحث">${icon('close')}</button>
        </label>
        <button class="filter-btn ${filterCount ? 'has-filter' : ''}" data-action="open-filters" aria-label="عوامل التصفية">
          ${icon('filter')}${filterCount ? `<span>${filterCount}</span>` : ''}
        </button>
      </div>

      <div class="chips categories">${renderCategoryChips()}</div>
      <div class="chips groups" aria-label="أقسام القنوات">${renderGroupChips()}</div>

      <div class="toolbar">
        <div class="filter-row">
          ${!state.group ? `<button class="pill ${state.grouped ? 'active' : ''}" data-action="toggle-grouped">${icon('layers')} ${state.grouped ? 'عرض الأقسام' : 'عرض كقائمة'}</button>` : ''}
          <button class="pill ${state.playableOnly ? 'active' : ''}" data-action="toggle-filter" data-filter="playable">${icon('signal')} متاحة الآن</button>
          <button class="pill ${state.favoritesOnly ? 'active' : ''}" data-action="toggle-filter" data-filter="favorites">${icon('heart')} المفضلة</button>
          ${state.letter ? `<button class="pill active" data-action="letter" data-letter="">الحرف: ${esc(state.letter)} ${icon('close')}</button>` : ''}
          ${(state.playableOnly || state.favoritesOnly || state.letter || state.query) ? `<button class="pill subtle" data-action="clear-filters">${icon('close')} مسح</button>` : ''}
        </div>
        ${renderLetters()}
      </div>

      <div id="channelResults" class="channel-grid"></div>
      <div id="channelSentinel" class="sentinel" aria-hidden="true"></div>`;

    $('#view').innerHTML = html;
    state.limit = PAGE_SIZE;
    renderChannelResults();
  }

  function renderFavorites() {
    const favorites = state.favorites.map((id) => F.data.findById(id)).filter(Boolean);
    const sorted = state.sort === 'default' ? favorites : F.data.sortChannels(favorites, state.sort);
    const playable = sorted.filter((channel) => (channel.streams || []).length > 0).length;

    if (!sorted.length) {
      return `<section class="page-head"><div><span class="eyebrow"><i class="pulse-dot"></i> قنواتك</span><h1>مفضلتي</h1><p>احفظ القنوات التي تعود إليها دائماً.</p></div></section>
        <div class="empty-state tall">
          <span class="empty-icon">${icon('heart')}</span>
          <h3>مفضلتك فارغة</h3>
          <p>اضغط على القلب بجانب أي قناة لتحفظها هنا، ثم رتّبها كما تحب.</p>
          <button class="btn primary" data-action="nav" data-screen="channels">${icon('tv')} تصفّح القنوات</button>
        </div>`;
    }

    return `<section class="page-head">
        <div><span class="eyebrow"><i class="pulse-dot"></i> قنواتك</span><h1>مفضلتي</h1><p>${formatNumber(sorted.length)} قناة محفوظة${playable ? ` • ${formatNumber(playable)} متاحة` : ''}</p></div>
        <div class="head-actions">
          <button class="btn icon-text ${state.reorder ? 'is-active' : ''}" data-action="toggle-reorder">${icon('sort')} <span>${state.reorder ? 'إنهاء الترتيب' : 'ترتيب'}</span></button>
        </div>
      </section>
      ${state.reorder ? `<div class="reorder-hint">${icon('info')} استخدم الأسهم لتغيير ترتيب القنوات. الترتيب يُحفظ تلقائياً.</div>` : ''}
      <div class="channel-grid">${sorted.map((channel, index) => card(channel, { reorder: state.reorder && state.sort === 'default', index })).join('')}</div>`;
  }

  function toggleHTML(key, label, hint) {
    const on = Boolean(state[key]);
    return `<div class="setting-row">
      <div><b>${esc(label)}</b><small>${esc(hint)}</small></div>
      <button class="switch ${on ? 'on' : ''}" role="switch" aria-checked="${on}" data-action="toggle-setting" data-key="${esc(key)}" aria-label="${esc(label)}"><span></span></button>
    </div>`;
  }

  function renderSettings() {
    const stats = F.data.stats();
    const base = F.data.apiBase();
    const dataDate = state.dataDate ? new Date(state.dataDate).toLocaleDateString('ar', { day: 'numeric', month: 'long', year: 'numeric' }) : 'غير معروف';
    return `
      <section class="page-head">
        <div><span class="eyebrow"><i class="pulse-dot"></i> التطبيق</span><h1>الإعدادات</h1><p>المصدر، المشغل، والبيانات المحفوظة.</p></div>
      </section>

      <section class="settings-card">
        <div class="settings-head"><span class="settings-icon">${icon('wifi')}</span><div><b>المصدر والبيانات</b><small>${state.source === 'live' ? 'متصل بالمصدر' : 'يعمل بالنسخة المحفوظة'}</small></div><span class="status-pill ${sourceInfo().tone}">${sourceInfo().label}</span></div>
        <div class="stat-grid">
          <div><b>${formatNumber(stats.channels)}</b><span>قناة</span></div>
          <div><b>${formatNumber(stats.playable)}</b><span>متاحة</span></div>
          <div><b>${formatNumber(stats.streams)}</b><span>رابط بث</span></div>
          <div><b>${formatNumber(stats.favorites)}</b><span>مفضلة</span></div>
        </div>
        <div class="setting-row">
          <div><b>آخر تحديث من المصدر</b><small>${state.lastSync ? timeAgo(state.lastSync) : 'لم يتم بعد — النسخة المحفوظة من ${esc(dataDate)}'}</small></div>
          <button class="btn small ${state.refreshing ? 'is-loading' : ''}" data-action="refresh">${icon('refresh')} تحديث</button>
        </div>
        <label class="field-label" for="apiInput">عنوان API الأساسي</label>
        <div class="field-row">
          <input id="apiInput" class="text-input" type="url" dir="ltr" spellcheck="false" value="${esc(base)}" placeholder="${esc(F.data.DEFAULT_API)}">
          <button class="btn small primary" data-action="save-api">حفظ</button>
        </div>
        <div class="field-hint">العنوان مأخوذ من ملف القنوات: <code dir="ltr">${esc(F.data.DEFAULT_API)}</code>
          <button class="link-btn" data-action="reset-api">استعادة الافتراضي</button>
        </div>
        <div class="setting-row compact">
          <div><b>البيانات المدمجة</b><small>${formatNumber(state.channels.length)} قناة داخل التطبيق — تعمل دون اتصال</small></div>
          <button class="btn small" data-action="clear-cache">${icon('trash')} مسح الكاش</button>
        </div>
      </section>

      <section class="settings-card">
        <div class="settings-head"><span class="settings-icon">${icon('play')}</span><div><b>المشغل</b><small>تحكّم في تجربة المشاهدة</small></div></div>
        ${toggleHTML('autoplay', 'التشغيل التلقائي', 'ابدأ البث فور فتح القناة')}
        ${toggleHTML('autoFailover', 'التبديل التلقائي', 'جرّب سيرفراً آخر عند فشل البث')}
        ${toggleHTML('preferFresh', 'أحدث روابط البث', 'اطلب الروابط الجديدة من المصدر عند التشغيل')}
        <div class="setting-row">
          <div><b>الصيغ المدعومة</b><small>HLS • DASH • صفحات البث المضمّنة</small></div>
          <span class="tag">مدمج</span>
        </div>
      </section>

      <section class="settings-card">
        <div class="settings-head"><span class="settings-icon">${icon('heart')}</span><div><b>المفضلة والسجل</b><small>محفوظة على هذا الجهاز فقط</small></div></div>
        <div class="setting-row">
          <div><b>سجل المشاهدة</b><small>${formatNumber(state.recent.length)} قناة في آخر المشاهدات</small></div>
          <button class="btn small" data-action="clear-recent">${icon('trash')} مسح</button>
        </div>
        <div class="setting-row">
          <div><b>المفضلة</b><small>${formatNumber(state.favorites.length)} قناة محفوظة</small></div>
          <button class="btn small" data-action="nav" data-screen="favorites">${icon('chevron')} إدارة</button>
        </div>
      </section>

      <section class="settings-card about">
        <div class="settings-head"><span class="settings-icon">${icon('info')}</span><div><b>عن فضائي</b><small>الإصدار 2.1.0</small></div></div>
        <p>مشغّل ودليل قنوات عربي سريع، مع نسخة بيانات مدمجة تعمل دون اتصال وربط مباشر بمصدر القنوات.</p>
        <div class="about-list">
          <div><span>عدد القنوات</span><b>${formatNumber(state.channels.length)}</b></div>
          <div><span>تاريخ البيانات المدمجة</span><b>${esc(dataDate)}</b></div>
          <div><span>المصدر</span><code dir="ltr">${esc(base)}</code></div>
          <div><span>محرّك المشغل</span><b>HLS.js + DASH.js</b></div>
        </div>
        <div class="about-actions">
          <button class="btn small" data-action="open-url" data-url="https://github.com/hsabatanstadykray-coder/fadaei-live">${icon('external')} صفحة المشروع</button>
          <button class="btn small ghost-danger" data-action="reset-app">${icon('refresh')} إعادة ضبط التطبيق</button>
        </div>
        <p class="disclaimer">فضائي لا يستضيف أو يبث أي محتوى بنفسه؛ هو واجهة لعرض روابط متاحة من المصدر. الحقوق محفوظة لأصحاب القنوات ومزوّدي البث.</p>
      </section>

      <footer class="page-footer"><p>صُنع بعناية لمشاهدة أسهل.</p><span class="footer-badge">فضائي 2.1.0</span></footer>`;
  }

  function render() {
    if (!state.channels.length) return;
    updateNav();
    updateSourceUI();
    const view = $('#view');
    if (!view) return;
    if (state.screen === 'channels') renderChannels();
    else if (state.screen === 'favorites') { view.innerHTML = renderFavorites(); dismantleObserver(); }
    else if (state.screen === 'settings') { view.innerHTML = renderSettings(); dismantleObserver(); }
    else { view.innerHTML = renderHome(); dismantleObserver(); }
    requestAnimationFrame(() => view.classList.add('is-ready'));
  }

  function dismantleObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function navigate(screen, options = {}) {
    const allowed = ['home', 'channels', 'favorites', 'settings'];
    if (!allowed.includes(screen)) screen = 'home';
    state.screen = screen;
    state.limit = PAGE_SIZE;
    if (screen !== 'channels') {
      state.query = '';
      state.letter = '';
      state.playableOnly = false;
      state.favoritesOnly = false;
      state.group = '';
    }
    if (screen === 'favorites') state.reorder = false;
    if (!options.keepScroll) window.scrollTo(0, 0);
    const hash = `#/${screen}`;
    if (location.hash !== hash) {
      try {
        history.pushState(null, '', hash);
      } catch {
        location.hash = hash;
      }
    }
    render();
    if (options.focusSearch) {
      requestAnimationFrame(() => {
        const input = document.getElementById('channelSearch');
        input?.focus({ preventScroll: true });
      });
    }
  }

  function syncFromHash() {
    const raw = (location.hash || '#/home').replace(/^#\/?/, '').split('?')[0] || 'home';
    const screen = ['home', 'channels', 'favorites', 'settings'].includes(raw) ? raw : 'home';
    if (screen !== state.screen) {
      state.screen = screen;
      state.limit = PAGE_SIZE;
      if (screen !== 'channels') {
        state.query = '';
        state.letter = '';
        state.group = '';
      }
      render();
      window.scrollTo(0, 0);
    }
  }

  async function refreshNow(options = {}) {
    if (state.refreshing) return;
    state.refreshing = true;
    updateSourceUI();
    render();
    const result = await F.data.refresh({ silent: options.silent });
    if (result.ok) F.groups?.build?.(state.channels);
    state.refreshing = false;
    updateSourceUI();
    render();
    if (result.ok && options.silent && !options.quiet) toast('تم تحديث القنوات من المصدر', { tone: 'success' });
    if (!result.ok && !options.silent) toast('تعذّر الاتصال بالمصدر؛ بقيت النسخة المحفوظة', { tone: 'warn' });
  }

  function toggleFavorite(id) {
    const added = F.data.toggleFavorite(id);
    $$(`[data-action="fav"][data-id="${CSS.escape(id)}"]`).forEach((button) => {
      button.classList.toggle('is-fav', added);
      button.setAttribute('aria-pressed', String(added));
      button.innerHTML = icon(added ? 'heart-fill' : 'heart');
      if (button.classList.contains('rail-fav')) button.innerHTML = icon(added ? 'heart-fill' : 'heart');
      const label = button.getAttribute('aria-label');
      if (label) button.setAttribute('aria-label', added ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة');
      if (button.classList.contains('btn')) button.innerHTML = `${icon(added ? 'heart-fill' : 'heart')} ${added ? 'في المفضلة' : 'أضف للمفضلة'}`;
    });
    const heroButton = document.querySelector('.hero-actions [data-action="fav"]');
    if (heroButton) {
      heroButton.classList.toggle('is-fav', added);
      heroButton.innerHTML = `${icon(added ? 'heart-fill' : 'heart')} ${added ? 'في المفضلة' : 'أضف للمفضلة'}`;
    }
    F.Player.updateFavorite();
    if (state.screen === 'favorites') render();
    if (added) toast('أُضيفت إلى المفضلة', { tone: 'success', duration: 1600 });
  }

  function openSheet(title, body, options = {}) {
    const root = document.getElementById('sheetRoot');
    if (!root) return null;
    root.innerHTML = `<div class="sheet-layer ${options.className || ''}">
      <div class="sheet-scrim" data-action="close-sheet"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-head"><b>${esc(title)}</b><button class="icon-btn" data-action="close-sheet" aria-label="إغلاق">${icon('close')}</button></div>
        <div class="sheet-body">${body}</div>
      </div>
    </div>`;
    sheetOpen = true;
    document.body.classList.add('sheet-open');
    requestAnimationFrame(() => root.querySelector('.sheet-layer')?.classList.add('show'));
    setTimeout(() => root.querySelector('.sheet [data-action="close-sheet"]')?.focus({ preventScroll: true }), 60);
    return root;
  }

  function closeSheet() {
    const root = document.getElementById('sheetRoot');
    if (!root) return;
    const layer = root.querySelector('.sheet-layer');
    if (layer) layer.classList.remove('show');
    sheetOpen = false;
    document.body.classList.remove('sheet-open');
    setTimeout(() => {
      if (!sheetOpen) root.innerHTML = '';
    }, 220);
  }

  function openSortSheet() {
    const rows = SORTS.map((sort) => `<button class="sort-option ${state.sort === sort.key ? 'active' : ''}" data-action="set-sort" data-key="${sort.key}">
      <span class="sort-radio">${state.sort === sort.key ? icon('check') : ''}</span>
      <span><b>${esc(sort.label)}</b><small>${esc(sort.hint)}</small></span>
    </button>`).join('');
    openSheet('ترتيب القنوات', `<div class="sort-list">${rows}</div><p class="sheet-hint">الترتيب يُحفظ ويُطبّق على قائمة القنوات والمفضلة.</p>`);
  }

  function openFiltersSheet() {
    openSheet('عوامل التصفية', `
      <div class="filter-sheet">
        <button class="filter-option ${state.playableOnly ? 'active' : ''}" data-action="toggle-filter" data-filter="playable">
          <span>${icon('signal')}</span><span><b>القنوات المتاحة فقط</b><small>إخفاء القنوات التي لا تحتوي رابط بث</small></span>${state.playableOnly ? icon('check') : ''}
        </button>
        <button class="filter-option ${state.favoritesOnly ? 'active' : ''}" data-action="toggle-filter" data-filter="favorites">
          <span>${icon('heart')}</span><span><b>المفضلة فقط</b><small>عرض القنوات المحفوظة في مفضلتك</small></span>${state.favoritesOnly ? icon('check') : ''}
        </button>
        <button class="filter-option ${state.sort === 'name' ? 'active' : ''}" data-action="open-sort">
          <span>${icon('sort')}</span><span><b>الترتيب</b><small>${esc(currentSortLabel())}</small></span>${icon('chevron')}
        </button>
      </div>
      <button class="btn wide primary" data-action="close-sheet">تم</button>`);
  }

  function confirmDialog(title, message, confirmLabel = 'تأكيد') {
    return new Promise((resolve) => {
      const root = openSheet(title, `<p class="confirm-text">${esc(message)}</p>
        <div class="confirm-actions">
          <button class="btn" data-action="confirm-cancel">إلغاء</button>
          <button class="btn danger" data-action="confirm-ok">${esc(confirmLabel)}</button>
        </div>`);
      if (!root) {
        resolve(false);
        return;
      }
      const done = (value) => {
        closeSheet();
        resolve(value);
      };
      root.querySelector('[data-action="confirm-cancel"]').addEventListener('click', () => done(false));
      root.querySelector('[data-action="confirm-ok"]').addEventListener('click', () => done(true));
      root.querySelectorAll('[data-action="close-sheet"]').forEach((button) => button.addEventListener('click', () => done(false)));
    });
  }

  function onAction(event) {
    const trigger = event.target.closest('[data-action]');
    if (!trigger) return;
    const action = trigger.dataset.action;
    switch (action) {
      case 'nav': {
        event.preventDefault();
        const screen = trigger.dataset.screen || 'home';
        if (screen === 'channels') {
          state.group = '';
          state.category = 'all';
          state.grouped = true;
          state.groupLimit = GROUP_PAGE;
        }
        navigate(screen);
        break;
      }
      case 'play':
        returnScroll = window.scrollY;
        F.Player.open(trigger.dataset.id);
        break;
      case 'fav':
        event.stopPropagation();
        toggleFavorite(trigger.dataset.id);
        break;
      case 'group': {
        state.group = trigger.dataset.id || '';
        state.category = 'all';
        state.letter = '';
        state.query = '';
        state.playableOnly = false;
        state.favoritesOnly = false;
        state.grouped = true;
        state.limit = PAGE_SIZE;
        state.groupLimit = GROUP_PAGE;
        if (state.screen !== 'channels') state.screen = 'channels';
        navigate('channels');
        break;
      }
      case 'toggle-grouped':
        state.grouped = !state.grouped;
        state.category = 'all';
        state.group = '';
        state.limit = PAGE_SIZE;
        render();
        break;
      case 'load-groups':
        state.groupLimit = (state.groupLimit || GROUP_PAGE) + GROUP_PAGE;
        renderChannelResults();
        break;
      case 'category':
        state.category = trigger.dataset.key || 'all';
        state.group = '';
        state.grouped = true;
        state.letter = '';
        state.limit = PAGE_SIZE;
        if (state.screen !== 'channels') state.screen = 'channels';
        navigate('channels');
        break;
      case 'letter': {
        const letter = trigger.dataset.letter || '';
        state.letter = letter;
        state.limit = PAGE_SIZE;
        render();
        break;
      }
      case 'set-sort':
        state.sort = trigger.dataset.key || 'default';
        F.core.saveState(true);
        closeSheet();
        render();
        break;
      case 'open-sort':
        event.preventDefault();
        openSortSheet();
        break;
      case 'open-filters':
        openFiltersSheet();
        break;
      case 'toggle-filter': {
        const filter = trigger.dataset.filter;
        if (filter === 'playable') state.playableOnly = !state.playableOnly;
        if (filter === 'favorites') state.favoritesOnly = !state.favoritesOnly;
        state.limit = PAGE_SIZE;
        if (sheetOpen) closeSheet();
        render();
        break;
      }
      case 'clear-filters':
        state.query = '';
        state.letter = '';
        state.playableOnly = false;
        state.favoritesOnly = false;
        state.category = 'all';
        state.group = '';
        state.grouped = true;
        state.limit = PAGE_SIZE;
        closeSheet();
        render();
        break;
      case 'clear-search':
        state.query = '';
        state.limit = PAGE_SIZE;
        renderChannels();
        requestAnimationFrame(() => document.getElementById('channelSearch')?.focus());
        break;
      case 'load-more':
        state.limit = (state.limit || PAGE_SIZE) + PAGE_SIZE;
        renderChannelResults();
        break;
      case 'refresh':
        event.preventDefault();
        refreshNow();
        break;
      case 'focus-search':
        navigate('channels', { focusSearch: true });
        break;
      case 'toggle-setting': {
        const key = trigger.dataset.key;
        if (!(key in state)) return;
        state[key] = !state[key];
        F.core.saveState(true);
        trigger.classList.toggle('on', Boolean(state[key]));
        trigger.setAttribute('aria-checked', String(Boolean(state[key])));
        break;
      }
      case 'save-api': {
        const input = document.getElementById('apiInput');
        const value = input?.value.trim().replace(/\/+$/, '') || '';
        if (!/^https?:\/\/.+/i.test(value)) {
          toast('أدخل عنواناً صحيحاً يبدأ بـ http أو https', { tone: 'warn' });
          input?.focus();
          return;
        }
        state.apiBase = value;
        F.core.saveState(true);
        F.data.clearApiCache();
        state.resolved.clear();
        toast('تم حفظ عنوان المصدر', { tone: 'success' });
        render();
        refreshNow({ silent: true });
        break;
      }
      case 'reset-api':
        state.apiBase = F.data.DEFAULT_API;
        F.core.saveState(true);
        F.data.clearApiCache();
        state.resolved.clear();
        toast('تمت استعادة العنوان الافتراضي', { tone: 'success' });
        render();
        refreshNow({ silent: true });
        break;
      case 'clear-cache':
        confirmDialog('مسح ذاكرة التخزين المؤقت', 'سيتم مسح نسخة API المحفوظة، وستبقى القنوات المدمجة والمفضلة. هل تريد المتابعة؟', 'مسح').then((ok) => {
          if (!ok) return;
          F.data.clearApiCache();
          state.resolved.clear();
          state.source = 'local';
          state.lastSync = 0;
          toast('تم مسح ذاكرة التخزين المؤقت', { tone: 'success' });
          render();
        });
        break;
      case 'clear-recent':
        confirmDialog('مسح سجل المشاهدة', 'سيتم مسح قائمة آخر المشاهدات. المفضلة لن تتأثر.', 'مسح').then((ok) => {
          if (!ok) return;
          state.recent = [];
          state.lastChannel = '';
          F.core.saveState(true);
          toast('تم مسح السجل', { tone: 'success' });
          render();
        });
        break;
      case 'reset-app':
        confirmDialog('إعادة ضبط التطبيق', 'سيتم مسح المفضلة والسجل والإعدادات المحلية. القنوات المدمجة ستبقى.', 'إعادة الضبط').then((ok) => {
          if (!ok) return;
          try {
            localStorage.removeItem(F.core.STORAGE_KEY);
            localStorage.removeItem(F.core.CACHE_KEY);
          } catch {}
          state.favorites = [];
          state.recent = [];
          state.lastChannel = '';
          state.category = 'all';
          state.sort = 'default';
          state.autoplay = true;
          state.autoFailover = true;
          state.preferFresh = true;
          state.reorder = false;
          state.source = 'local';
          state.lastSync = 0;
          F.data.clearApiCache();
          toast('تمت إعادة ضبط التطبيق', { tone: 'success' });
          navigate('home');
        });
        break;
      case 'toggle-reorder':
        state.reorder = !state.reorder;
        render();
        break;
      case 'move-fav':
        F.data.moveFavorite(trigger.dataset.id, Number(trigger.dataset.dir));
        render();
        break;
      case 'close-sheet':
        closeSheet();
        break;
      case 'open-url':
        event.preventDefault();
        if (!Native.openExternal(trigger.dataset.url)) window.open(trigger.dataset.url, '_blank', 'noopener,noreferrer');
        break;
      case 'install':
        installPrompt?.prompt?.();
        installPrompt = null;
        break;
      default:
        break;
    }
  }

  function onInput(event) {
    if (event.target.id === 'channelSearch') {
      if (searchFrame) cancelAnimationFrame(searchFrame);
      const value = event.target.value;
      searchFrame = requestAnimationFrame(() => {
        state.query = value;
        state.limit = PAGE_SIZE;
        renderChannelResults();
        const clear = document.querySelector('.search-clear');
        clear?.classList.toggle('is-hidden', !value);
      });
    }
  }

  function bind() {
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a[href^="#/"]');
      if (link && !event.target.closest('[data-action]')) {
        event.preventDefault();
        navigate((link.getAttribute('href') || '#/home').replace('#/', '') || 'home');
      }
    });
    document.addEventListener('click', onAction);
    document.addEventListener('input', onInput);
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && sheetOpen) {
        closeSheet();
        event.preventDefault();
      }
      if ((event.key === '/' || (event.key === 'k' && (event.metaKey || event.ctrlKey))) && !F.Player.isOpen()) {
        const tag = (event.target?.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') {
          event.preventDefault();
          navigate('channels', { focusSearch: true });
        }
      }
    });
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      installPrompt = event;
    });
    window.addEventListener('online', () => {
      state.apiOnline = true;
      updateSourceUI();
      toast('عاد الاتصال بالإنترنت', { tone: 'success' });
      if (!state.refreshing) refreshNow({ silent: true });
    });
    window.addEventListener('offline', () => {
      state.apiOnline = false;
      updateSourceUI();
      toast('أنت دون اتصال — تعمل النسخة المحفوظة', { tone: 'warn' });
    });
    window.addEventListener('scroll', () => {
      document.querySelector('.topbar')?.classList.toggle('is-scrolled', window.scrollY > 8);
    }, { passive: true });
  }

  function start() {
    state.screen = (location.hash || '#/home').replace(/^#\/?/, '').split('?')[0] || 'home';
    if (!['home', 'channels', 'favorites', 'settings'].includes(state.screen)) state.screen = 'home';
    state.limit = PAGE_SIZE;
    render();
    requestAnimationFrame(() => {
      const splash = document.getElementById('boot');
      splash?.classList.add('is-gone');
      setTimeout(() => splash?.remove(), 500);
      document.getElementById('app')?.removeAttribute('hidden');
      document.getElementById('view')?.focus({ preventScroll: true });
    });
    if (navigator.onLine !== false) {
      setTimeout(() => refreshNow({ silent: true, quiet: true }), 900);
    }
  }

  F.ui = {
    bind,
    start,
    render,
    navigate,
    toggleFavorite,
    openSheet,
    closeSheet,
    confirmDialog,
    refreshNow,
    onPlayerClosed() {
      if (state.screen === 'home' || state.screen === 'favorites') render();
      else updateSourceUI();
      requestAnimationFrame(() => window.scrollTo(0, returnScroll));
    },
    onPlayerChannelChanged() {
      /* the player updates its own header; recents refresh when it closes */
    },
    onFavoritesChanged() {
      if (state.screen === 'favorites' || state.screen === 'home') render();
    },
    getInstallPrompt: () => installPrompt,
  };
})();
