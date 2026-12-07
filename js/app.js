/* Fadaei Live — bootstrap */
(() => {
  'use strict';
  const F = window.Fadaei;
  function showFatal(message) {
    const boot = document.getElementById('boot');
    if (boot) {
      boot.classList.remove('is-gone');
      boot.innerHTML = `<div class="boot-mark" style="color:#f87171"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7v6M12 16h.01" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></div><div class="boot-name">فضائي</div><div class="boot-sub" style="max-width:300px;line-height:1.7">${String(message)}</div><button onclick="location.reload()" style="margin-top:18px;padding:12px 20px;border-radius:999px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;font:inherit;cursor:pointer">إعادة المحاولة</button>`;
    }
  }
  window.addEventListener('error', (event) => {
    if (!window.__fadaeiReady) showFatal('حدث خطأ أثناء تشغيل التطبيق. تأكد من أن ملفات التطبيق مكتملة ثم أعد المحاولة.');
    console.error('Fadaei boot error', event.error || event.message);
  });
  window.addEventListener('unhandledrejection', (event) => {
    console.error('Fadaei rejection', event.reason);
  });

  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    const isLocal = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (isLocal) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  }

  function ready() {
    try {
      F.core.loadState();
      F.data.loadBundled();
      F.groups.build(F.core.state.channels);
      F.Player.mount();
      F.ui.bind();
      F.ui.start();
      window.__fadaeiReady = true;

      window.FadaeiHandleBack = function () {
        try {
          if (F.Player.isOpen() && F.Player.back()) return true;
          if (document.querySelector('.sheet-layer') && F.ui) {
            F.ui.closeSheet();
            return true;
          }
        } catch (error) {
          console.error(error);
        }
        return false;
      };

      registerSW();
    } catch (error) {
      console.error(error);
      showFatal(error && error.message ? error.message : 'تعذّر تحميل بيانات القنوات.');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
