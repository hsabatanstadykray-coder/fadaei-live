/* Fadaei Live — full-screen player with HLS/DASH, quality, servers, stats and native proxy support. */
(() => {
  'use strict';

  const F = window.Fadaei;
  const { icon, esc, formatTime, hostOf, state, Native, toast } = F.core;

  const FORBIDDEN_HEADERS = new Set([
    'cookie', 'referer', 'host', 'origin', 'connection', 'content-length', 'accept-encoding',
    'user-agent', 'sec-fetch-dest', 'sec-fetch-mode', 'sec-fetch-site', 'te', 'trailer',
    'transfer-encoding', 'upgrade', 'via', 'expect', 'date', 'dnt', 'keep-alive', 'proxy-connection',
  ]);

  const P = {
    open: false,
    channel: null,
    streams: [],
    index: 0,
    source: 'local',
    fresh: false,
    tech: '',
    hls: null,
    dash: null,
    video: null,
    proxyUsed: false,
    currentStream: null,
    failed: new Set(),
    tried: new Set(),
    retries: 0,
    mediaRecoveries: 0,
    drawer: '',
    drawerOpen: false,
    controlsTimer: 0,
    hideCursorTimer: 0,
    ticker: 0,
    watchdog: 0,
    stallTimer: 0,
    retryTimer: 0,
    sleepTimer: 0,
    sleepAt: 0,
    fullscreen: false,
    scrubbing: false,
    liveWindow: null,
    lastError: null,
    autoplayBlocked: false,
    wakeLock: null,
    fetching: false,
    zoomed: false,
    mutedBefore: false,
  };

  let els = {};

  const TEMPLATE = `
  <div class="player" id="player" hidden aria-hidden="true" role="dialog" aria-modal="true" aria-label="مشغل البث">
    <div class="p-bg"></div>
    <div class="p-frame">
      <header class="p-head">
        <button class="p-icon p-back" data-p="close" aria-label="إغلاق المشغل">${icon('back')}</button>
        <div class="p-ident">
          <div class="p-logo" id="pLogo"></div>
          <div class="p-titles">
            <div class="p-kicker"><span class="p-live"><i></i> مباشر</span><span class="p-source" id="pSource">نسخة محفوظة</span></div>
            <h2 id="pName">القناة</h2>
            <p id="pMeta"></p>
          </div>
        </div>
        <div class="p-head-actions">
          <button class="p-icon" id="pFav" data-p="favorite" aria-label="إضافة إلى المفضلة">${icon('heart')}</button>
          <button class="p-icon" data-p="drawer" data-tab="stats" aria-label="الإحصائيات">${icon('stats')}</button>
          <button class="p-icon" data-p="drawer" data-tab="servers" aria-label="السيرفرات">${icon('server')}</button>
        </div>
      </header>

      <section class="p-stage" id="pStage" aria-label="شاشة البث">
        <div class="p-media" id="pMedia"></div>
        <div class="p-vignette"></div>

        <div class="p-spinner" id="pSpinner" hidden>
          <div class="p-rings"><span></span><span></span><span></span><b>${icon('signal')}</b></div>
          <p id="pSpinnerText">جارٍ تجهيز البث…</p>
          <small id="pSpinnerSub">قد يستغرق بضع ثوانٍ</small>
        </div>

        <div class="p-error" id="pError" hidden>
          <div class="p-error-icon">${icon('signal')}</div>
          <h3 id="pErrorTitle">تعذّر تشغيل البث</h3>
          <p id="pErrorText"></p>
          <div class="p-error-actions">
            <button class="p-btn primary" data-p="retry">${icon('refresh')} إعادة المحاولة</button>
            <button class="p-btn" data-p="refresh-links">${icon('sparkles')} تحديث الروابط</button>
            <button class="p-btn" data-p="drawer" data-tab="servers">${icon('server')} سيرفر آخر</button>
          </div>
          <details class="p-error-details" id="pErrorDetails">
            <summary>تفاصيل تقنية</summary>
            <pre id="pErrorDetail"></pre>
            <div class="p-error-links">
              <button class="p-link" data-p="copy-url">${icon('copy')} نسخ رابط البث</button>
              <button class="p-link" data-p="open-external">${icon('external')} فتح الرابط</button>
            </div>
          </details>
        </div>

        <button class="p-bigplay" id="pBigPlay" data-p="toggle" hidden aria-label="تشغيل">${icon('play')}</button>

        <div class="p-controls" id="pControls">
          <div class="p-progress">
            <div class="p-times">
              <span id="pCur">0:00</span>
              <button class="p-livechip" id="pLive" data-p="live" hidden><i></i> LIVE</button>
              <span id="pDur">—</span>
            </div>
            <div class="p-track" id="pTrack">
              <div class="p-buffer" id="pBuffer"></div>
              <div class="p-played" id="pPlayed"></div>
              <input id="pSeek" class="p-seek" type="range" min="0" max="1000" value="1000" step="1" aria-label="التقدم في البث">
            </div>
          </div>
          <div class="p-bottombar">
            <div class="p-cluster">
              <button class="p-icon p-main" data-p="toggle" aria-label="تشغيل أو إيقاف">${icon('play')}</button>
              <button class="p-icon" data-p="prev" aria-label="القناة السابقة">${icon('chevron')}</button>
              <button class="p-icon p-next-arrow" data-p="next" aria-label="القناة التالية">${icon('chevron')}</button>
              <div class="p-volume">
                <button class="p-icon" data-p="mute" aria-label="كتم الصوت">${icon('volume')}</button>
                <input id="pVolume" class="p-volrange" type="range" min="0" max="1" step="0.01" value="0.85" aria-label="مستوى الصوت">
              </div>
              <span class="p-serverchip" id="pServerChip"></span>
            </div>
            <div class="p-center">
              <span id="pClock">—</span>
            </div>
            <div class="p-cluster p-right">
              <button class="p-icon p-quality-btn" id="pQualityBtn" data-p="drawer" data-tab="quality" aria-label="الجودة">${icon('quality')}<span id="pQualityLabel">تلقائي</span></button>
              <button class="p-icon" data-p="drawer" data-tab="servers" aria-label="السيرفرات">${icon('server')}</button>
              <button class="p-icon" id="pPip" data-p="pip" aria-label="صورة داخل صورة">${icon('pip')}</button>
              <button class="p-icon" data-p="fullscreen" aria-label="ملء الشاشة">${icon('fullscreen')}</button>
            </div>
          </div>
        </div>

        <div class="p-toast" id="pToast" role="status"></div>
      </section>

      <div class="p-scrim" id="pScrim" data-p="drawer-close"></div>
      <aside class="p-drawer" id="pDrawer" aria-hidden="true">
        <div class="p-drawer-head">
          <div><small>المشغل</small><b>خيارات البث</b></div>
          <button class="p-icon" data-p="drawer-close" aria-label="إغلاق الخيارات">${icon('close')}</button>
        </div>
        <div class="p-tabs" role="tablist">
          <button data-p="tab" data-tab="servers" class="active">السيرفرات</button>
          <button data-p="tab" data-tab="quality">الجودة</button>
          <button data-p="tab" data-tab="stats">الإحصائيات</button>
          <button data-p="tab" data-tab="info">المعلومات</button>
        </div>
        <div class="p-drawer-body" id="pDrawerBody"></div>
      </aside>
    </div>
  </div>`;

  function mount() {
    const root = document.getElementById('playerRoot');
    root.innerHTML = TEMPLATE;
    els = {
      root: document.getElementById('player'),
      frame: document.querySelector('.p-frame'),
      stage: document.getElementById('pStage'),
      media: document.getElementById('pMedia'),
      logo: document.getElementById('pLogo'),
      name: document.getElementById('pName'),
      meta: document.getElementById('pMeta'),
      source: document.getElementById('pSource'),
      spinner: document.getElementById('pSpinner'),
      spinnerText: document.getElementById('pSpinnerText'),
      spinnerSub: document.getElementById('pSpinnerSub'),
      error: document.getElementById('pError'),
      errorTitle: document.getElementById('pErrorTitle'),
      errorText: document.getElementById('pErrorText'),
      errorDetail: document.getElementById('pErrorDetail'),
      errorDetails: document.getElementById('pErrorDetails'),
      bigplay: document.getElementById('pBigPlay'),
      controls: document.getElementById('pControls'),
      fav: document.getElementById('pFav'),
      cur: document.getElementById('pCur'),
      dur: document.getElementById('pDur'),
      live: document.getElementById('pLive'),
      buffer: document.getElementById('pBuffer'),
      played: document.getElementById('pPlayed'),
      seek: document.getElementById('pSeek'),
      track: document.getElementById('pTrack'),
      volume: document.getElementById('pVolume'),
      clock: document.getElementById('pClock'),
      serverChip: document.getElementById('pServerChip'),
      qualityLabel: document.getElementById('pQualityLabel'),
      qualityBtn: document.getElementById('pQualityBtn'),
      pip: document.getElementById('pPip'),
      drawer: document.getElementById('pDrawer'),
      drawerBody: document.getElementById('pDrawerBody'),
      scrim: document.getElementById('pScrim'),
      toast: document.getElementById('pToast'),
    };
    bindEvents();
    if (!document.pictureInPictureEnabled) els.pip?.classList.add('is-hidden');
  }

  function logoHTML(channel, sizeClass = '') {
    const letter = (channel?.name || '?').trim().charAt(0);
    const img = channel?.img
      ? `<img src="${esc(channel.img.replace(/^http:\/\//, 'https://'))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.style.display='none';this.parentElement.classList.add('logo-fallback')">`
      : '';
    return `<span class="logo ${sizeClass}"><span class="logo-letter">${esc(letter)}</span>${img}</span>`;
  }

  function channelCategory(channel) {
    for (const key of channel?.categories || []) {
      if (key !== 'all') return F.data.categoryTitle(key);
    }
    return 'قناة فضائية';
  }

  function updateHeader() {
    const channel = P.channel;
    if (!channel) return;
    els.logo.innerHTML = logoHTML(channel);
    els.name.textContent = channel.name;
    const server = P.currentStream?.name || (P.streams.length ? P.streams[0]?.name : '');
    els.meta.textContent = [channelCategory(channel), server, P.streams.length ? `${P.streams.length} سيرفر` : ''].filter(Boolean).join(' • ');
    els.source.textContent = P.fresh ? 'روابط محدّثة' : P.streams.length ? 'روابط محفوظة' : 'بدون روابط';
    els.source.classList.toggle('is-live', P.fresh);
    els.fav.innerHTML = state.favorites.includes(channel.id) ? icon('heart-fill') : icon('heart');
    els.fav.classList.toggle('is-fav', state.favorites.includes(channel.id));
    els.serverChip.textContent = P.currentStream?.name ? `${P.currentStream.name}` : '';
    els.serverChip.hidden = !P.currentStream?.name;
  }

  function showSpinner(text = 'جارٍ تجهيز البث…', sub = 'قد يستغرق بضع ثوانٍ') {
    if (!els.spinner) return;
    els.spinner.hidden = false;
    els.spinnerText.textContent = text;
    els.spinnerSub.textContent = sub;
    els.error.hidden = true;
    els.bigplay.hidden = true;
  }

  function hideSpinner() {
    if (els.spinner) els.spinner.hidden = true;
  }

  function showError(title, message, detail = '') {
    hideSpinner();
    els.error.hidden = false;
    els.errorTitle.textContent = title;
    els.errorText.textContent = message;
    els.errorDetail.textContent = detail || message;
    els.bigplay.hidden = true;
    els.controls.classList.add('is-error');
    clearTimeout(P.watchdog);
    clearTimeout(P.stallTimer);
    showControls(true);
  }

  function hideError() {
    els.error.hidden = true;
    els.controls.classList.remove('is-error');
  }

  function playerToast(message, tone = 'info') {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.className = `p-toast show p-toast-${tone}`;
    clearTimeout(P.toastTimer);
    P.toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2800);
  }

  function showControls(force = false) {
    els.root.classList.add('controls-on');
    clearTimeout(P.controlsTimer);
    if (!force) scheduleHide();
  }

  function scheduleHide() {
    clearTimeout(P.controlsTimer);
    const video = P.video;
    if (!video || video.paused || P.drawerOpen || P.tech === 'embed' || !els.error.hidden) return;
    P.controlsTimer = setTimeout(() => {
      if (P.video && !P.video.paused && !P.drawerOpen) {
        els.root.classList.remove('controls-on');
        els.root.classList.add('cursor-hidden');
      }
    }, 3800);
  }

  function toggleControls() {
    if (els.root.classList.contains('controls-on')) {
      els.root.classList.remove('controls-on');
      els.root.classList.add('cursor-hidden');
    } else {
      els.root.classList.remove('cursor-hidden');
      showControls();
    }
  }

  function kindOf(stream) {
    const type = String(stream?.mediatype || '').toLowerCase();
    const url = String(stream?.url || '');
    if (type === 'dash' || /\.mpd(?:$|[?#])/i.test(url)) return 'dash';
    if (type === 'iframe' || type === 'embed' || /\.html?(?:$|[?#])/i.test(url) || /player\.html/i.test(url)) return 'embed';
    if (type === 'hls' || type === 'm3u8' || /\.m3u8?(?:$|[?#])/i.test(url) || /playlist/i.test(url) || /\.css\?.*x=.*hls/i.test(url)) return 'hls';
    if (/\.mp4(?:$|[?#])|\.webm(?:$|[?#])|\.m4v(?:$|[?#])/i.test(url)) return 'video';
    return 'hls';
  }

  function effectiveHeaders(stream) {
    const headers = { ...(stream?.headers || {}) };
    if (stream?.user_agent && !headers['User-Agent'] && !headers['user-agent']) headers['User-Agent'] = stream.user_agent;
    return headers;
  }

  function proxiedURL(stream, kind) {
    if (!Native.present) return '';
    if (kind !== 'hls') return '';
    return Native.proxy(stream.url, effectiveHeaders(stream), stream.accept_ssl);
  }

  function applyHeadersToXHR(xhr, stream) {
    if (!stream || P.proxyUsed) return;
    const headers = effectiveHeaders(stream);
    for (const [key, value] of Object.entries(headers)) {
      if (!value || FORBIDDEN_HEADERS.has(key.toLowerCase())) continue;
      try {
        xhr.setRequestHeader(key, String(value));
      } catch {}
    }
  }

  function destroyTech() {
    clearTimeout(P.watchdog);
    clearTimeout(P.stallTimer);
    clearTimeout(P.retryTimer);
    if (P.hls) {
      try {
        P.hls.destroy();
      } catch {}
      P.hls = null;
    }
    if (P.dash) {
      try {
        P.dash.reset();
      } catch {}
      P.dash = null;
    }
    if (P.video) {
      try {
        P.video.pause();
        P.video.removeAttribute('src');
        P.video.load();
      } catch {}
      P.video = null;
    }
    els.media.innerHTML = '';
    releaseWakeLock();
    Native.setKeepScreenOn(false);
  }

  function createVideo() {
    const video = document.createElement('video');
    video.className = 'p-video';
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'auto';
    video.volume = state.muted ? 0 : state.volume;
    video.muted = Boolean(state.muted);
    els.media.appendChild(video);
    return video;
  }

  function wireVideo(video) {
    video.addEventListener('playing', () => {
      hideSpinner();
      hideError();
      P.autoplayBlocked = false;
      P.retries = 0;
      P.mediaRecoveries = 0;
      clearTimeout(P.watchdog);
      clearTimeout(P.stallTimer);
      els.bigplay.hidden = true;
      els.root.classList.add('is-playing');
      showControls();
      requestWakeLock();
      Native.setKeepScreenOn(true);
      updatePlayIcon();
    });
    video.addEventListener('play', () => {
      els.bigplay.hidden = true;
      els.root.classList.add('is-playing');
      updatePlayIcon();
      showControls();
      requestWakeLock();
    });
    video.addEventListener('pause', () => {
      els.bigplay.hidden = false;
      els.root.classList.remove('is-playing');
      els.root.classList.add('controls-on');
      clearTimeout(P.controlsTimer);
      updatePlayIcon();
    });
    video.addEventListener('waiting', () => {
      if (!video.paused) {
        els.root.classList.add('is-buffering');
        clearTimeout(P.stallTimer);
        P.stallTimer = setTimeout(() => {
          if (!video.paused && video.readyState < 3) failCurrent('توقّف البث عن الاستجابة');
        }, 22_000);
      }
    });
    video.addEventListener('canplay', () => {
      els.root.classList.remove('is-buffering');
      clearTimeout(P.stallTimer);
    });
    video.addEventListener('error', () => {
      if (P.tech === 'video' || P.tech === 'native') failCurrent('تعذّر تحميل ملف الفيديو');
    });
    video.addEventListener('volumechange', () => {
      if (P.video) {
        state.volume = P.video.volume;
        state.muted = P.video.muted;
        F.core.saveState();
      }
      updateVolumeUI();
    });
    video.addEventListener('timeupdate', updateProgress);
    video.addEventListener('durationchange', updateProgress);
    video.addEventListener('progress', updateProgress);
    video.addEventListener('enterpictureinpicture', () => els.root.classList.add('is-pip'));
    video.addEventListener('leavepictureinpicture', () => els.root.classList.remove('is-pip'));
    video.addEventListener('click', () => toggleControls());
    video.addEventListener('dblclick', () => toggleFullscreen());
  }

  function startWatchdog() {
    clearTimeout(P.watchdog);
    P.watchdog = setTimeout(() => {
      if (P.video && P.video.readyState < 2) failCurrent('انتهت مهلة تجهيز البث');
    }, 22_000);
  }

  function setupStream(index, options = {}) {
    if (!P.streams.length) {
      showError('لا توجد روابط بث', 'لم نجد رابط بث صالحاً لهذه القناة. حدّث الروابط من المصدر أو جرّب قناة أخرى.');
      return;
    }
    P.index = (index + P.streams.length) % P.streams.length;
    const stream = P.streams[P.index];
    if (!stream || !stream.url) return;
    P.tried.add(stream.url);
    if (!options.retry) {
      P.retries = 0;
      P.mediaRecoveries = 0;
    }
    P.currentStream = stream;
    P.lastError = null;
    const kind = kindOf(stream);
    P.tech = kind;
    P.zoomed = false;
    destroyTech();
    hideError();
    hideSpinner();
    els.media.innerHTML = '';
    els.root.classList.remove('is-playing', 'is-buffering', 'is-embed');
    els.bigplay.hidden = true;

    const proxied = proxiedURL(stream, kind);
    P.proxyUsed = Boolean(proxied);
    const url = proxied || stream.url;
    updateHeader();
    renderDrawerIfOpen();
    showSpinner(kind === 'embed' ? 'جارٍ فتح السيرفر…' : 'جارٍ الاتصال بالبث…', stream.name || '');
    startWatchdog();

    if (kind === 'embed') {
      els.root.classList.add('is-embed');
      els.spinner.hidden = true;
      const frame = document.createElement('iframe');
      frame.className = 'p-iframe';
      frame.src = url;
      frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'no-referrer';
      frame.addEventListener('load', () => {
        hideSpinner();
        clearTimeout(P.watchdog);
      });
      els.media.appendChild(frame);
      showControls(true);
      updatePlayIcon();
      return;
    }

    const video = createVideo();
    P.video = video;
    wireVideo(video);

    if (kind === 'hls') {
      const Hls = window.Hls;
      if (Hls && Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 60,
          maxBufferLength: 30,
          maxMaxBufferLength: 60,
          liveSyncDurationCount: 3,
          liveMaxLatencyDurationCount: 8,
          startLevel: -1,
          capLevelToPlayerSize: true,
          manifestLoadingTimeOut: 16_000,
          manifestLoadingMaxRetry: 3,
          levelLoadingTimeOut: 14_000,
          levelLoadingMaxRetry: 4,
          fragLoadingTimeOut: 22_000,
          fragLoadingMaxRetry: 4,
          xhrSetup: (xhr) => applyHeadersToXHR(xhr, stream),
        });
        P.hls = hls;
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          clearTimeout(P.watchdog);
          hideSpinner();
          renderDrawerIfOpen();
          if (state.autoplay) attemptPlay();
          else {
            els.bigplay.hidden = false;
            updatePlayIcon();
          }
        });
        hls.on(Hls.Events.LEVEL_SWITCHED, () => {
          renderDrawerIfOpen();
          updateQualityLabel();
        });
        hls.on(Hls.Events.LEVEL_LOADED, () => {
          hideSpinner();
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data || !data.fatal) return;
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && P.mediaRecoveries < 2) {
            P.mediaRecoveries += 1;
            try {
              hls.recoverMediaError();
              return;
            } catch {}
          }
          failCurrent(data.details || 'فشل تحميل البث', data.details);
        });
        try {
          hls.loadSource(url);
          hls.attachMedia(video);
        } catch (error) {
          failCurrent('تعذّر بدء مشغل HLS', error.message);
        }
        attemptPlay();
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        P.tech = 'native';
        video.src = url;
        video.addEventListener('loadedmetadata', () => {
          clearTimeout(P.watchdog);
          hideSpinner();
          if (state.autoplay) attemptPlay();
        }, { once: true });
        attemptPlay();
      } else {
        showError('المشغل غير مدعوم', 'هذا الجهاز لا يدعم تشغيل HLS داخل المتصفح.');
      }
    } else if (kind === 'dash') {
      const dashjs = window.dashjs;
      if (dashjs) {
        const dash = dashjs.MediaPlayer().create();
        P.dash = dash;
        try {
          dash.updateSettings({
            streaming: {
              buffer: { fastSwitchEnabled: true, stableBufferTime: 12, bufferTimeAtTopQuality: 30 },
              abr: { initialBitrate: { video: -1 } },
            },
          });
          dash.extend(
            'RequestModifier',
            () => ({
              modifyRequestHeader: (xhr) => {
                applyHeadersToXHR(xhr, stream);
                return xhr;
              },
              modifyRequestURL: (requestUrl) => requestUrl,
            }),
            true,
          );
        } catch {}
        dash.on('streamInitialized', () => {
          clearTimeout(P.watchdog);
          hideSpinner();
          renderDrawerIfOpen();
        });
        dash.on('playbackMetaDataLoaded', () => {
          clearTimeout(P.watchdog);
          hideSpinner();
        });
        dash.on('qualityChangeRendered', () => {
          renderDrawerIfOpen();
          updateQualityLabel();
        });
        dash.on('error', (event) => {
          failCurrent('تعذّر تشغيل بث DASH', event?.error?.message || '');
        });
        try {
          dash.initialize(video, url, state.autoplay);
        } catch (error) {
          failCurrent('تعذّر بدء مشغل DASH', error.message);
        }
        attemptPlay();
      } else {
        video.src = url;
        attemptPlay();
      }
    } else {
      P.tech = 'video';
      video.src = url;
      video.addEventListener('loadedmetadata', () => {
        clearTimeout(P.watchdog);
        hideSpinner();
      }, { once: true });
      attemptPlay();
    }

    updateMediaSession();
    updatePlayIcon();
    renderDrawerIfOpen();
  }

  function attemptPlay() {
    const video = P.video;
    if (!video) return;
    const promise = video.play();
    if (promise && typeof promise.catch === 'function') {
      promise.catch(() => {
        P.autoplayBlocked = true;
        els.bigplay.hidden = false;
        updatePlayIcon();
        if (P.tech !== 'embed') showSpinner('اضغط للتشغيل', 'متصفحك يمنع التشغيل التلقائي');
      });
    }
  }

  function failCurrent(message, detail = '') {
    if (!P.open) return;
    P.lastError = { message, detail };
    clearTimeout(P.watchdog);
    clearTimeout(P.stallTimer);
    const stream = P.currentStream;
    if (stream) P.failed.add(stream.url);
    P.retries += 1;

    if (P.retries <= 1 && stream) {
      showSpinner('إعادة المحاولة…', message);
      P.retryTimer = setTimeout(() => {
        if (P.currentStream?.url === stream.url) setupStream(P.index, { retry: true });
      }, 1100);
      return;
    }

    if (state.autoFailover) {
      const nextIndex = findNextUntried();
      if (nextIndex !== -1) {
        playerToast('تعذّر تشغيل السيرفر، نجرّب سيرفراً آخر…', 'warn');
        showSpinner('جارٍ تجربة سيرفر آخر…', P.streams[nextIndex]?.name || '');
        setTimeout(() => {
          if (P.open) setupStream(nextIndex, { retry: true });
        }, 650);
        return;
      }
    }

    if (!P.fresh && state.preferFresh && !P.fetching && !P.refreshAttempted) {
      P.refreshAttempted = true;
      playerToast('تعذّر التشغيل، نحدّث الروابط من المصدر…', 'warn');
      refreshLinks({ silent: true, autoplayOnSuccess: true });
      return;
    }

    showError('تعذّر تشغيل البث', 'جرّب سيرفراً آخر أو حدّث الروابط من المصدر. قد يكون البث متوقفاً مؤقتاً.', detail || message);
    renderDrawerIfOpen();
  }

  function findNextUntried() {
    for (let offset = 1; offset <= P.streams.length; offset += 1) {
      const index = (P.index + offset) % P.streams.length;
      const stream = P.streams[index];
      if (stream && !P.failed.has(stream.url) && !P.tried.has(stream.url)) {
        P.tried.add(stream.url);
        return index;
      }
    }
    return -1;
  }

  function mergeFreshStreams(fresh) {
    if (!Array.isArray(fresh) || !fresh.length) return false;
    const seen = new Set();
    const combined = [];
    for (const stream of fresh) {
      if (!stream?.url || seen.has(stream.url)) continue;
      seen.add(stream.url);
      combined.push(stream);
    }
    for (const stream of P.streams) {
      if (!stream?.url || seen.has(stream.url)) continue;
      seen.add(stream.url);
      combined.push(stream);
    }
    P.streams = combined;
    P.fresh = true;
    updateHeader();
    renderDrawerIfOpen();
    return true;
  }

  async function refreshLinks(options = {}) {
    if (!P.channel || P.fetching) return;
    const { silent = false, autoplayOnSuccess = false } = options;
    P.fetching = true;
    if (!silent) showSpinner('جارٍ تحديث روابط البث…', 'نطلب أحدث السيرفرات من المصدر');
    try {
      const fresh = await F.data.resolveStreams(P.channel, { force: true, timeout: 15_000 });
      const had = mergeFreshStreams(fresh);
      if (!had) throw new Error('لم تُرجع القناة أي روابط');
      P.failed.clear();
      P.tried.clear();
      if (autoplayOnSuccess || !P.video || P.video.readyState < 2) {
        setupStream(0);
      } else {
        playerToast('تم تحديث روابط البث', 'success');
        hideSpinner();
      }
    } catch (error) {
      if (!silent) {
        showError('تعذّر تحديث الروابط', 'لم يتمكن التطبيق من الحصول على روابط جديدة من المصدر. تحقق من الاتصال أو جرّب لاحقاً.', error.message);
      } else if (!P.streams.length) {
        showError('تعذّر تشغيل البث', 'تعذّر الوصول إلى المصدر ولا توجد روابط محفوظة لهذه القناة.', error.message);
      } else {
        showError('تعذّر تشغيل البث', 'جرّب سيرفراً آخر أو حدّث الروابط لاحقاً. قد يكون البث متوقفاً مؤقتاً.', error.message);
      }
    } finally {
      P.fetching = false;
      renderDrawerIfOpen();
    }
  }

  async function open(channelId) {
    const channel = F.data.findById(channelId);
    if (!channel) {
      toast('لم نجد هذه القناة في الدليل', { tone: 'warn' });
      return;
    }
    if (!els.root) mount();
    if (P.open) {
      P.channel = channel;
      beginChannel();
      return;
    }
    P.open = true;
    P.channel = channel;
    P.failed.clear();
    P.tried.clear();
    P.fresh = false;
    P.source = 'local';
    P.sleepAt = 0;
    P.refreshAttempted = false;
    els.root.hidden = false;
    els.root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('player-open');
    Native.setPlayerActive(true);
    F.data.markRecent(channel.id);
    beginChannel();
    showControls(true);
    const closeButton = els.root.querySelector('[data-p="close"]');
    closeButton?.focus({ preventScroll: true });
  }

  function beginChannel() {
    const channel = P.channel;
    P.streams = Array.isArray(channel.streams) ? channel.streams.slice() : [];
    P.index = 0;
    P.fresh = channel.streamsSource === 'api' && channel._streamsAt && Date.now() - channel._streamsAt < 5 * 60 * 1000;
    P.source = P.fresh ? 'api' : 'local';
    P.failed.clear();
    P.tried.clear();
    P.refreshAttempted = false;
    P.retries = 0;
    if (P.streams.length) P.tried.add(P.streams[0].url);
    updateHeader();
    updateVolumeUI();
    hideError();
    els.media.innerHTML = '';
    if (P.streams.length) {
      setupStream(0);
    } else {
      showSpinner('جارٍ جلب روابط البث…', 'نطلب السيرفرات من المصدر');
      refreshLinks({ silent: true, autoplayOnSuccess: true });
    }

    if (state.preferFresh && navigator.onLine !== false) {
      const age = channel._streamsAt ? Date.now() - channel._streamsAt : Infinity;
      if (!P.fresh && age > 4 * 60 * 1000) {
        setTimeout(() => {
          if (!P.open || P.channel?.id !== channel.id || P.fresh) return;
          refreshLinks({ silent: true, autoplayOnSuccess: false });
        }, P.streams.length ? 1400 : 0);
      }
    }
    updateMediaSession();
    startTicker();
  }

  function updatePlayIcon() {
    const paused = !P.video || P.video.paused;
    const big = els.bigplay;
    if (big) big.innerHTML = icon(paused ? 'play' : 'pause');
    const main = els.root.querySelector('.p-main');
    if (main) main.innerHTML = icon(paused ? 'play' : 'pause');
    if (P.tech === 'embed') {
      if (big) big.hidden = true;
      if (main) main.innerHTML = icon('external');
    }
    els.bigplay.hidden = !paused || P.tech === 'embed' || !els.error.hidden;
  }

  function togglePlay() {
    if (P.tech === 'embed') {
      toggleFullscreen();
      return;
    }
    const video = P.video;
    if (!video) {
      if (P.currentStream) setupStream(P.index);
      return;
    }
    if (video.paused) {
      attemptPlay();
      showControls();
    } else {
      video.pause();
    }
  }

  function setVolume(value) {
    state.volume = F.core.clamp(Number(value) || 0, 0, 1);
    state.muted = state.volume === 0;
    if (P.video) {
      P.video.volume = state.volume;
      P.video.muted = state.muted;
    }
    F.core.saveState();
    updateVolumeUI();
  }

  function toggleMute() {
    state.muted = !state.muted;
    if (P.video) P.video.muted = state.muted;
    F.core.saveState();
    updateVolumeUI();
  }

  function updateVolumeUI() {
    if (!els.volume) return;
    const effective = state.muted ? 0 : state.volume;
    els.volume.value = String(effective);
    els.volume.style.setProperty('--vol', `${effective * 100}%`);
    const button = els.root.querySelector('[data-p="mute"]');
    if (button) button.innerHTML = icon(state.muted || state.volume === 0 ? 'mute' : 'volume');
  }

  function updateProgress() {
    const video = P.video;
    if (!video || P.tech === 'embed') return;
    const current = video.currentTime || 0;
    let duration = video.duration;
    const seekable = video.seekable;
    let isLive = !Number.isFinite(duration) || duration === 0;
    let start = 0;
    let end = duration;
    if (seekable && seekable.length) {
      start = seekable.start(seekable.length - 1);
      end = seekable.end(seekable.length - 1);
      if (!Number.isFinite(duration) || duration === Infinity) {
        isLive = true;
        duration = end - start;
      }
    }
    if (isLive && end > start) {
      P.liveWindow = { start, end };
      els.live.hidden = false;
      els.dur.textContent = 'مباشر';
      els.cur.textContent = `-${Math.max(0, Math.round(end - current))}ث`;
      const ratio = F.core.clamp((current - start) / Math.max(1, end - start), 0, 1);
      const bufferEnd = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : current;
      const bufferRatio = F.core.clamp((bufferEnd - start) / Math.max(1, end - start), 0, 1);
      if (!P.scrubbing) els.seek.value = String(Math.round(ratio * 1000));
      els.played.style.width = `${ratio * 100}%`;
      els.buffer.style.width = `${bufferRatio * 100}%`;
    } else if (Number.isFinite(duration) && duration > 0) {
      P.liveWindow = null;
      els.live.hidden = true;
      els.dur.textContent = formatTime(duration);
      els.cur.textContent = formatTime(current);
      const ratio = F.core.clamp(current / duration, 0, 1);
      const bufferEnd = video.buffered.length ? video.buffered.end(video.buffered.length - 1) : current;
      const bufferRatio = F.core.clamp(bufferEnd / duration, 0, 1);
      if (!P.scrubbing) els.seek.value = String(Math.round(ratio * 1000));
      els.played.style.width = `${ratio * 100}%`;
      els.buffer.style.width = `${bufferRatio * 100}%`;
    }
    if (isLive) els.root.classList.add('is-live');
    else els.root.classList.remove('is-live');
  }

  function seekToRatio(ratio) {
    const video = P.video;
    if (!video) return;
    if (P.liveWindow) {
      const { start, end } = P.liveWindow;
      const target = start + (end - start) * ratio;
      try {
        video.currentTime = Math.min(end - 0.4, Math.max(start, target));
      } catch {}
    } else if (Number.isFinite(video.duration) && video.duration > 0) {
      try {
        video.currentTime = video.duration * ratio;
      } catch {}
    }
  }

  function goLive() {
    const video = P.video;
    if (!video || !P.liveWindow) return;
    try {
      video.currentTime = Math.max(P.liveWindow.start, P.liveWindow.end - 0.8);
      if (video.paused) attemptPlay();
      playerToast('عدنا إلى البث المباشر', 'success');
    } catch {}
  }

  function openDrawer(tab = 'servers') {
    if (!P.open) return;
    P.drawerOpen = true;
    P.drawer = tab;
    els.root.classList.add('drawer-open');
    els.drawer.setAttribute('aria-hidden', 'false');
    els.root.querySelectorAll('.p-tabs [data-tab]').forEach((button) => {
      button.classList.toggle('active', button.dataset.tab === tab);
    });
    renderDrawer();
    showControls(true);
    clearTimeout(P.controlsTimer);
  }

  function closeDrawer() {
    P.drawerOpen = false;
    P.drawer = '';
    els.root.classList.remove('drawer-open');
    els.drawer.setAttribute('aria-hidden', 'true');
    showControls();
  }

  function renderDrawerIfOpen() {
    if (P.drawerOpen) renderDrawer();
  }

  function switchDrawerTab(tab) {
    P.drawer = tab;
    els.root.querySelectorAll('.p-tabs [data-tab]').forEach((button) => {
      button.classList.toggle('active', button.dataset.tab === tab);
    });
    renderDrawer();
  }

  function qualityOptions() {
    if (P.tech === 'hls' && P.hls) {
      const levels = (P.hls.levels || []).map((level, index) => ({
        index,
        label: level.height ? `${level.height}p` : level.name || `جودة ${index + 1}`,
        bitrate: level.bitrate,
        height: level.height,
      }));
      levels.sort((a, b) => (b.height || 0) - (a.height || 0));
      return { kind: 'hls', levels, current: P.hls.autoLevelEnabled ? 'auto' : P.hls.currentLevel };
    }
    if (P.tech === 'dash' && P.dash) {
      const list = P.dash.getBitrateInfoListFor('video') || [];
      return {
        kind: 'dash',
        levels: list.map((level, index) => ({
          index: level.qualityIndex ?? index,
          label: level.height ? `${level.height}p` : `${Math.round((level.bitrate || 0) / 1000)}k`,
          bitrate: level.bitrate,
          height: level.height,
        })),
        current: 'auto',
      };
    }
    return { kind: 'none', levels: [], current: 'auto' };
  }

  function setQuality(value) {
    if (P.tech === 'hls' && P.hls) {
      if (value === 'auto') {
        P.hls.currentLevel = -1;
        playerToast('الجودة التلقائية', 'success');
      } else {
        const index = Number(value);
        P.hls.currentLevel = index;
        const level = P.hls.levels?.[index];
        playerToast(level?.height ? `الجودة: ${level.height}p` : 'تم تغيير الجودة', 'success');
      }
    } else if (P.tech === 'dash' && P.dash) {
      if (value === 'auto') {
        P.dash.setAutoSwitchQualityFor?.('video', true);
        P.dash.setAutoSwitchQuality?.(true);
        playerToast('الجودة التلقائية', 'success');
      } else {
        P.dash.setAutoSwitchQualityFor?.('video', false);
        P.dash.setAutoSwitchQuality?.(false);
        P.dash.setQualityFor?.('video', Number(value));
        playerToast('تم تغيير الجودة', 'success');
      }
    }
    updateQualityLabel();
    renderDrawerIfOpen();
  }

  function updateQualityLabel() {
    if (!els.qualityLabel) return;
    if (P.tech === 'hls' && P.hls) {
      if (P.hls.autoLevelEnabled) els.qualityLabel.textContent = 'تلقائي';
      else {
        const level = P.hls.levels?.[P.hls.currentLevel];
        els.qualityLabel.textContent = level?.height ? `${level.height}p` : 'يدوي';
      }
    } else if (P.tech === 'dash') {
      els.qualityLabel.textContent = 'تلقائي';
    } else {
      els.qualityLabel.textContent = '—';
    }
  }

  function sleepLabel() {
    if (!P.sleepAt) return '';
    const left = Math.max(0, Math.round((P.sleepAt - Date.now()) / 1000));
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  }

  function setSleep(minutes) {
    clearTimeout(P.sleepTimer);
    if (!minutes) {
      P.sleepAt = 0;
      playerToast('أُلغي مؤقت النوم', 'info');
    } else {
      P.sleepAt = Date.now() + minutes * 60_000;
      P.sleepTimer = setTimeout(() => {
        P.sleepAt = 0;
        if (P.video) P.video.pause();
        playerToast('تم إيقاف التشغيل حسب مؤقت النوم', 'success');
        renderDrawerIfOpen();
      }, minutes * 60_000);
      playerToast(`سيتوقف التشغيل بعد ${minutes} دقيقة`, 'info');
    }
    renderDrawerIfOpen();
  }

  function renderDrawer() {
    if (!els.drawerBody) return;
    const tab = P.drawer || 'servers';
    if (tab === 'servers') {
      const servers = P.streams.map((stream, index) => {
        const failed = P.failed.has(stream.url);
        const active = index === P.index;
        const host = hostOf(stream.url);
        return `<button class="p-server ${active ? 'active' : ''} ${failed ? 'failed' : ''}" data-p="server" data-index="${index}">
          <span class="p-server-icon">${icon('server')}</span>
          <span class="p-server-copy"><b>${esc(stream.name || `سيرفر ${index + 1}`)}</b><small>${esc(host)}${stream.mediatype ? ` • ${esc(stream.mediatype.toUpperCase())}` : ''}</small></span>
          <span class="p-server-state">${active ? (failed ? 'تعذّر' : 'يعمل') : failed ? 'فشل' : ''}</span>
        </button>`;
      }).join('');
      const sleep = P.sleepAt ? `متبقي ${sleepLabel()}` : '';
      els.drawerBody.innerHTML = `
        <div class="p-section-title"><span>سيرفرات القناة</span><small>${P.streams.length} متاح</small></div>
        <div class="p-server-list">${servers || '<div class="p-empty">لا توجد سيرفرات بعد. حدّث الروابط من المصدر.</div>'}</div>
        <div class="p-drawer-actions">
          <button class="p-btn primary" data-p="refresh-links">${icon('sparkles')} تحديث الروابط</button>
          <button class="p-btn" data-p="copy-url">${icon('copy')} نسخ الرابط</button>
        </div>
        <div class="p-section-title"><span>مؤقت النوم</span><small>${sleep}</small></div>
        <div class="p-chips">
          ${[0, 15, 30, 60, 90].map((minutes) => `<button class="p-chip ${minutes === 0 ? (!P.sleepAt ? 'active' : '') : ''}" data-p="sleep" data-minutes="${minutes}">${minutes ? `${minutes} د` : 'إيقاف'}</button>`).join('')}
        </div>
        <p class="p-hint">إن فشل سيرفر، جرّب سيرفراً آخر. تُحدّث الروابط تلقائياً عند توفر المصدر.</p>`;
      return;
    }

    if (tab === 'quality') {
      const { levels, current } = qualityOptions();
      const rows = levels.map((level) => {
        const bitrate = level.bitrate ? `${Math.round(level.bitrate / 1000)} kbps` : '';
        return `<button class="p-quality ${current === level.index ? 'active' : ''}" data-p="quality" data-level="${level.index}">
          <span>${esc(level.label)}</span><small>${bitrate}</small>${current === level.index ? icon('check') : ''}
        </button>`;
      }).join('');
      els.drawerBody.innerHTML = `
        <div class="p-section-title"><span>جودة الصورة</span><small>${levels.length || 0} خيار</small></div>
        <div class="p-quality-list">
          <button class="p-quality ${current === 'auto' ? 'active' : ''}" data-p="quality" data-level="auto"><span>تلقائي</span><small>يتكيّف مع سرعة الإنترنت</small>${current === 'auto' ? icon('check') : ''}</button>
          ${rows || '<div class="p-empty">ستظهر الجودات بعد بدء البث.</div>'}
        </div>
        <p class="p-hint">الجودة التلقائية هي الأفضل عادةً. اختر جودة ثابتة إذا كان الاتصال مستقراً.</p>`;
      return;
    }

    if (tab === 'stats') {
      const video = P.video;
      const levels = P.hls?.levels || [];
      const currentLevel = P.hls && P.hls.currentLevel >= 0 ? levels[P.hls.currentLevel] : null;
      const autoLevel = P.hls?.autoLevelEnabled ? levels[P.hls.currentLevel] : null;
      const activeLevel = currentLevel || autoLevel;
      const buffer = video && video.buffered.length ? Math.max(0, video.buffered.end(video.buffered.length - 1) - video.currentTime) : 0;
      const quality = video?.getVideoPlaybackQuality?.();
      const latency = P.liveWindow ? Math.max(0, P.liveWindow.end - (video?.currentTime || 0)) : null;
      const rows = [
        ['الدقة', video?.videoWidth ? `${video.videoWidth}×${video.videoHeight}` : '—'],
        ['الجودة', activeLevel?.height ? `${activeLevel.height}p` : P.hls?.autoLevelEnabled ? 'تلقائي' : '—'],
        ['معدل البت', activeLevel?.bitrate ? `${Math.round(activeLevel.bitrate / 1000)} kbps` : P.hls?.bandwidthEstimate ? `${Math.round(P.hls.bandwidthEstimate / 1000)} kbps` : '—'],
        ['المخزن المؤقت', `${buffer.toFixed(1)} ثانية`],
        ['التأخير المباشر', latency != null ? `${latency.toFixed(1)} ثانية` : '—'],
        ['الإطارات المفقودة', quality ? `${quality.droppedVideoFrames} / ${quality.totalVideoFrames}` : '—'],
        ['السيرفر', P.currentStream?.name || '—'],
        ['المصدر', P.fresh ? 'المصدر المباشر' : 'نسخة محفوظة'],
        ['البروكسي', P.proxyUsed ? 'مُفعّل (Native)' : 'مباشر'],
        ['المضيف', hostOf(P.currentStream?.url || '') || '—'],
        ['نوع البث', (P.tech || '—').toUpperCase()],
        ['حالة القناة', P.channel?._playable ? 'متاحة' : 'غير متاحة'],
      ];
      els.drawerBody.innerHTML = `
        <div class="p-section-title"><span>إحصائيات التشغيل</span><small>${P.liveWindow ? 'بث مباشر' : 'عند الطلب'}</small></div>
        <div class="p-stats">${rows.map(([label, value]) => `<div><span>${label}</span><b>${esc(value)}</b></div>`).join('')}</div>
        <p class="p-hint">تتحدث الإحصائيات كل ثانية أثناء التشغيل.</p>`;
      return;
    }

    const channel = P.channel;
    const stream = P.currentStream;
    els.drawerBody.innerHTML = `
      <div class="p-section-title"><span>معلومات القناة</span><small>${esc(channelCategory(channel))}</small></div>
      <div class="p-info-card">
        <div class="p-info-logo">${logoHTML(channel)}</div>
        <div><b>${esc(channel?.name || '')}</b><small>${esc(channel?.id || '')}</small></div>
      </div>
      <div class="p-info-list">
        <div><span>رابط البث الحالي</span><code>${esc(stream?.url || '—')}</code></div>
        <div><span>عدد السيرفرات</span><b>${P.streams.length}</b></div>
        <div><span>روابط محدّثة</span><b>${P.fresh ? 'نعم' : 'لا'}</b></div>
        <div><span>اختصار القناة</span><b>${esc((channel?.name || '').slice(0, 40))}</b></div>
      </div>
      <div class="p-drawer-actions">
        <button class="p-btn" data-p="copy-url">${icon('copy')} نسخ رابط البث</button>
        <button class="p-btn" data-p="open-external">${icon('external')} فتح في المتصفح</button>
      </div>
      <p class="p-hint">فضائي واجهة عرض فقط ولا يستضيف أي محتوى. الحقوق محفوظة لأصحاب القنوات.</p>`;
  }

  async function copyCurrentURL() {
    const url = P.currentStream?.url;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      playerToast('تم نسخ رابط البث', 'success');
    } catch {
      const area = document.createElement('textarea');
      area.value = url;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand('copy');
        playerToast('تم نسخ رابط البث', 'success');
      } catch {
        playerToast('تعذّر النسخ', 'warn');
      }
      area.remove();
    }
  }

  function openCurrentExternal() {
    const url = P.currentStream?.url || P.channel?.img;
    if (!url) return;
    if (Native.openExternal(url)) return;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function toggleFavorite() {
    if (!P.channel) return;
    const added = F.data.toggleFavorite(P.channel.id);
    updateHeader();
    playerToast(added ? 'أُضيفت إلى المفضلة' : 'أُزيلت من المفضلة', added ? 'success' : 'info');
    F.ui?.onFavoritesChanged?.();
  }

  async function toggleFullscreen() {
    const target = els.root;
    if (Native.present) {
      P.fullscreen = !P.fullscreen;
      Native.setFullscreen(P.fullscreen);
      target.classList.toggle('is-faux-fullscreen', P.fullscreen);
      updateFullscreenIcon();
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        P.fullscreen = false;
      } else {
        await target.requestFullscreen({ navigationUI: 'hide' });
        P.fullscreen = true;
        try {
          await screen.orientation?.lock?.('landscape');
        } catch {}
      }
    } catch {
      P.fullscreen = !P.fullscreen;
      target.classList.toggle('is-faux-fullscreen', P.fullscreen);
    }
    updateFullscreenIcon();
  }

  function updateFullscreenIcon() {
    const button = els.root.querySelector('[data-p="fullscreen"]');
    if (button) button.innerHTML = icon(P.fullscreen ? 'fullscreen-exit' : 'fullscreen');
  }

  async function togglePip() {
    const video = P.video;
    if (!video || !document.pictureInPictureEnabled) {
      playerToast('الصورة داخل صورة غير مدعومة على هذا الجهاز', 'warn');
      return;
    }
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      playerToast('تعذّر تشغيل الصورة داخل صورة', 'warn');
    }
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator) || P.wakeLock) return;
    try {
      P.wakeLock = await navigator.wakeLock.request('screen');
      P.wakeLock.addEventListener('release', () => {
        P.wakeLock = null;
      });
    } catch {}
  }

  function releaseWakeLock() {
    try {
      P.wakeLock?.release?.();
    } catch {}
    P.wakeLock = null;
  }

  function updateMediaSession() {
    if (!('mediaSession' in navigator) || !P.channel) return;
    try {
      const artwork = P.channel.img ? [{ src: P.channel.img, sizes: '512x512', type: 'image/png' }] : [];
      navigator.mediaSession.metadata = new MediaMetadata({
        title: P.channel.name,
        artist: channelCategory(P.channel),
        album: 'فضائي — البث المباشر',
        artwork,
      });
      navigator.mediaSession.setActionHandler('play', () => attemptPlay());
      navigator.mediaSession.setActionHandler('pause', () => P.video?.pause());
      navigator.mediaSession.setActionHandler('nexttrack', () => zap(1));
      navigator.mediaSession.setActionHandler('previoustrack', () => zap(-1));
    } catch {}
  }

  function startTicker() {
    clearInterval(P.ticker);
    P.ticker = setInterval(() => {
      if (!P.open) return;
      updateProgress();
      updateClock();
      if (P.drawerOpen && P.drawer === 'stats') renderDrawer();
      if (P.sleepAt) {
        const note = els.drawerBody?.querySelector('.p-section-title small');
        if (note && P.drawerOpen && P.drawer === 'servers') note.textContent = `متبقي ${sleepLabel()}`;
      }
    }, 700);
  }

  function updateClock() {
    if (!els.clock) return;
    els.clock.textContent = new Date().toLocaleTimeString('ar', { hour: '2-digit', minute: '2-digit' });
  }

  function zap(direction) {
    if (!P.channel) return;
    const near = F.data.neighbors(P.channel.id);
    const target = direction > 0 ? near.next : near.previous;
    if (!target) return;
    playerToast(direction > 0 ? `التالية: ${target.name}` : `السابقة: ${target.name}`, 'info');
    P.channel = target;
    F.data.markRecent(target.id);
    F.ui?.onPlayerChannelChanged?.(target.id);
    beginChannel();
  }

  function close(fromHistory = false) {
    if (!P.open) return;
    P.open = false;
    destroyTech();
    clearInterval(P.ticker);
    clearTimeout(P.controlsTimer);
    clearTimeout(P.toastTimer);
    clearTimeout(P.sleepTimer);
    P.sleepAt = 0;
    P.drawerOpen = false;
    els.root.classList.remove('drawer-open', 'controls-on', 'is-playing', 'is-faux-fullscreen', 'is-pip', 'is-embed');
    els.root.hidden = true;
    els.root.setAttribute('aria-hidden', 'true');
    els.media.innerHTML = '';
    document.body.classList.remove('player-open');
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    try {
      screen.orientation?.unlock?.();
    } catch {}
    Native.setFullscreen(false);
    Native.setPlayerActive(false);
    Native.setKeepScreenOn(false);
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = null;
      } catch {}
    }
    F.ui?.onPlayerClosed?.();
    if (!fromHistory) {
      /* handled by the UI when it restores the page */
    }
  }

  function back() {
    if (!P.open) return false;
    if (P.drawerOpen) {
      closeDrawer();
      return true;
    }
    close();
    return true;
  }

  function bindEvents() {
    els.root.addEventListener('click', (event) => {
      const action = event.target.closest('[data-p]')?.dataset.p;
      if (!action) {
        if (event.target === els.stage || event.target.classList.contains('p-vignette') || event.target.classList.contains('p-media')) toggleControls();
        return;
      }
      switch (action) {
        case 'close':
          close();
          break;
        case 'toggle':
          togglePlay();
          break;
        case 'prev':
          zap(-1);
          break;
        case 'next':
          zap(1);
          break;
        case 'mute':
          toggleMute();
          break;
        case 'favorite':
          toggleFavorite();
          break;
        case 'drawer':
          openDrawer(event.target.closest('[data-tab]')?.dataset.tab || 'servers');
          break;
        case 'drawer-close':
          closeDrawer();
          break;
        case 'tab':
          switchDrawerTab(event.target.closest('[data-tab]')?.dataset.tab || 'servers');
          break;
        case 'server': {
          const index = Number(event.target.closest('[data-index]')?.dataset.index);
          if (Number.isInteger(index) && index !== P.index) {
            P.failed.delete(P.streams[index]?.url);
            P.retries = 0;
            setupStream(index);
            playerToast(`تبديل إلى ${P.streams[index]?.name || 'سيرفر'}`, 'info');
          }
          break;
        }
        case 'quality': {
          const level = event.target.closest('[data-level]')?.dataset.level;
          if (level) setQuality(level);
          break;
        }
        case 'live':
          goLive();
          break;
        case 'retry':
          P.failed.clear();
          P.tried.clear();
          P.retries = 0;
          if (P.streams.length) setupStream(P.index);
          else refreshLinks({ autoplayOnSuccess: true });
          break;
        case 'refresh-links':
          refreshLinks({ autoplayOnSuccess: !P.video || P.video.readyState < 2 });
          break;
        case 'copy-url':
          copyCurrentURL();
          break;
        case 'open-external':
          openCurrentExternal();
          break;
        case 'sleep':
          setSleep(Number(event.target.closest('[data-minutes]')?.dataset.minutes) || 0);
          break;
        case 'pip':
          togglePip();
          break;
        case 'fullscreen':
          toggleFullscreen();
          break;
        default:
          break;
      }
    });

    els.root.addEventListener('pointerdown', (event) => {
      if (!event.target.closest('.p-controls, .p-drawer, .p-head, .p-error, .p-bigplay')) {
        if (!els.root.classList.contains('controls-on')) {
          event.preventDefault();
          showControls();
        }
      }
    });

    let moveTimer = 0;
    els.root.addEventListener('pointermove', () => {
      if (moveTimer) return;
      moveTimer = requestAnimationFrame(() => {
        moveTimer = 0;
        if (P.open) {
          els.root.classList.remove('cursor-hidden');
          showControls();
        }
      });
    });

    els.root.addEventListener('pointerleave', () => {
      if (P.video && !P.video.paused) els.root.classList.add('cursor-hidden');
    });

    els.volume?.addEventListener('input', (event) => setVolume(event.target.value));

    els.seek?.addEventListener('pointerdown', () => {
      P.scrubbing = true;
    });
    els.seek?.addEventListener('input', (event) => {
      const ratio = Number(event.target.value) / 1000;
      if (P.liveWindow) {
        const { start, end } = P.liveWindow;
        els.cur.textContent = `-${Math.max(0, Math.round(end - (start + (end - start) * ratio)))}ث`;
      } else if (P.video && Number.isFinite(P.video.duration)) {
        els.cur.textContent = formatTime(P.video.duration * ratio);
      }
      els.played.style.width = `${ratio * 100}%`;
    });
    els.seek?.addEventListener('change', (event) => {
      P.scrubbing = false;
      seekToRatio(Number(event.target.value) / 1000);
    });
    els.seek?.addEventListener('pointerup', () => {
      P.scrubbing = false;
    });

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && P.open && P.video && !P.video.paused) requestWakeLock();
    });
    document.addEventListener('fullscreenchange', () => {
      P.fullscreen = Boolean(document.fullscreenElement);
      updateFullscreenIcon();
    });
    window.addEventListener('resize', () => {
      if (P.open) updateProgress();
    });
  }

  function onKeyDown(event) {
    if (!P.open) return;
    const tag = (event.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || event.target?.isContentEditable) {
      if (event.key === 'Escape') event.target.blur();
      return;
    }
    const key = event.key;
    switch (key) {
      case 'Escape':
        if (P.drawerOpen) closeDrawer();
        else close();
        event.preventDefault();
        break;
      case ' ':
      case 'k':
      case 'K':
        togglePlay();
        event.preventDefault();
        break;
      case 'm':
      case 'M':
        toggleMute();
        event.preventDefault();
        break;
      case 'f':
      case 'F':
        toggleFullscreen();
        event.preventDefault();
        break;
      case 'i':
      case 'I':
        openDrawer('stats');
        event.preventDefault();
        break;
      case 'n':
      case 'N':
        zap(1);
        event.preventDefault();
        break;
      case 'p':
      case 'P':
        zap(-1);
        event.preventDefault();
        break;
      case 'ArrowUp':
        setVolume(Math.min(1, state.volume + 0.05));
        event.preventDefault();
        break;
      case 'ArrowDown':
        setVolume(Math.max(0, state.volume - 0.05));
        event.preventDefault();
        break;
      case 'ArrowLeft':
        if (P.video && !P.liveWindow) P.video.currentTime = Math.max(0, P.video.currentTime - 10);
        event.preventDefault();
        break;
      case 'ArrowRight':
        if (P.video && !P.liveWindow) P.video.currentTime = Math.min(P.video.duration || 0, P.video.currentTime + 10);
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  F.Player = {
    mount,
    open,
    close,
    back,
    isOpen: () => P.open,
    channel: () => P.channel,
    openDrawer,
    refreshLinks,
    zap,
    updateFavorite() {
      if (P.open) updateHeader();
    },
  };
})();
