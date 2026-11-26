/**
 * Gaming Studio Manager — Main App Entry (app.js)
 * Initializes the app, sets up service worker, PWA install, global events
 */
(async function initApp() {
  'use strict';

  /* ---- Open DB ---- */
  try {
    await DB.open();
    console.log('✅ IndexedDB ready');
  } catch (err) {
    console.error('❌ IndexedDB failed:', err);
    document.body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px;text-align:center;font-family:sans-serif;background:#0d0d1a;color:#fff;">
        <div>
          <h2 style="color:#f44336;margin-bottom:12px;">Database Error</h2>
          <p style="color:#a0a0c0;">Could not open local database. Please try a different browser or allow storage access.</p>
          <p style="color:#606080;margin-top:8px;font-size:0.85rem;">${err.message}</p>
        </div>
      </div>`;
    return;
  }

  /* ---- Load saved settings ---- */
  try {
    const settings = await DB.getAllSettings();

    // Apply studio name to sidebar
    const nameDisplay = document.getElementById('studioNameDisplay');
    if (nameDisplay) nameDisplay.textContent = settings.studioName || 'My Gaming Studio';

    // Apply saved accent color
    if (settings.accentColor) {
      document.documentElement.style.setProperty('--accent', settings.accentColor);
      document.documentElement.style.setProperty('--accent-dark', settings.accentColor);
    }

    // Set currency
    Utils.setCurrency(settings.currencySymbol || 'PKR', settings.currencySymbol || 'PKR');

  } catch (err) {
    console.warn('Settings load failed:', err);
  }

  /* ---- Clock ---- */
  const clockEl = document.getElementById('headerClock');
  if (clockEl) {
    const tick = () => { clockEl.textContent = Utils.clockString(); };
    tick();
    window._clockInterval = setInterval(tick, 1000);
  }

  /* ---- Sidebar Toggle ---- */
  const menuToggle   = document.getElementById('menuToggle');
  const sidebar      = document.getElementById('sidebar');
  const overlay      = document.getElementById('sidebarOverlay');

  menuToggle?.addEventListener('click', () => {
    const isOpen = sidebar?.classList.toggle('open');
    overlay?.classList.toggle('visible', isOpen);
  });
  overlay?.addEventListener('click', () => {
    sidebar?.classList.remove('open');
    overlay?.classList.remove('visible');
  });

  /* ---- Modal Close ---- */
  const modalClose    = document.getElementById('modalClose');
  const modalBackdrop = document.getElementById('modalBackdrop');
  modalClose?.addEventListener('click', Utils.closeModal);
  modalBackdrop?.addEventListener('click', e => {
    if (e.target === modalBackdrop) Utils.closeModal();
  });

  /* ---- Router ---- */
  Router.init();

  /* ---- Expiration Monitor & Local Alarm ---- */
  if (typeof AlarmManager !== 'undefined') {
    await AlarmManager.init();
  }

  /* ---- Service Worker ---- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then(reg => {
        console.log('✅ Service Worker registered:', reg.scope);
        reg.addEventListener('updatefound', () => {
          const newWorker = reg.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              Utils.toast('App updated! Refresh to apply.', 'info', 8000);
            }
          });
        });
      })
      .catch(err => console.warn('SW registration failed:', err));
  }

  /* ---- PWA Install Prompt ---- */
  let deferredPrompt = null;
  const installBtn   = document.getElementById('installBtn');

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = 'flex';
  });

  installBtn?.addEventListener('click', async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      installBtn.style.display = 'none';
      Utils.toast('App installed successfully! 🎮', 'success');
    }
    deferredPrompt = null;
  });

  window.addEventListener('appinstalled', () => {
    if (installBtn) installBtn.style.display = 'none';
    Utils.toast('Gaming Studio Manager installed!', 'success');
  });

  /* ---- Online/Offline status ---- */
  function updateOnlineStatus() {
    const statusEl = document.querySelector('.studio-status');
    if (!statusEl) return;
    if (navigator.onLine) {
      statusEl.textContent = '● Online';
      statusEl.className   = 'studio-status online';
    } else {
      statusEl.textContent = '● Offline';
      statusEl.className   = 'studio-status';
      statusEl.style.color = 'var(--orange)';
    }
  }
  window.addEventListener('online',  updateOnlineStatus);
  window.addEventListener('offline', updateOnlineStatus);
  updateOnlineStatus();

  /* ---- Auto-refresh (if enabled) ---- */
  setInterval(async () => {
    const autoRefresh = await DB.getSetting('autoRefresh', true);
    if (autoRefresh && Router.getCurrentPage() === 'dashboard') {
      Dashboard.render();
    }
  }, 60000);

  /* ---- Keyboard shortcuts ---- */
  document.addEventListener('keydown', e => {
    // ESC → close modals
    if (e.key === 'Escape') {
      Utils.closeModal();
      const confirmBackdrop = document.getElementById('confirmBackdrop');
      if (confirmBackdrop?.classList.contains('open')) {
        confirmBackdrop.classList.remove('open');
      }
    }
    // Ctrl+D → Dashboard
    if (e.ctrlKey && e.key === 'd') { e.preventDefault(); Router.navigate('dashboard'); }
    // Ctrl+B → Bookings
    if (e.ctrlKey && e.key === 'b') { e.preventDefault(); Router.navigate('bookings'); }
  });

  console.log('🎮 Gaming Studio Manager initialized!');
})();
