/**
 * Gaming Studio Manager — Expiration Monitor & Local Alarm Engine (alarm.js)
 * Monitors active timed bookings across all pages, triggers TIME EXPIRED once
 * per booking, plays a repeating Web Audio API alarm until acknowledged or ended,
 * renders the prominent red TIME IS UP notification, and persists state in IndexedDB.
 */
const AlarmManager = (() => {
  let audioCtx       = null;
  let audioUnlocked  = false;
  let alarmInterval  = null;
  let monitorInterval= null;
  let isChecking     = false;
  let alarmEnabled   = true;
  let alarmVolume    = 80; // 0-100
  let currentExpired = []; // unacknowledged expired bookings currently ringing
  let consoleCache   = {};
  let currSymCache   = 'PKR';

  /* ============================================================
     LOCAL WEB AUDIO ENGINE (100% Offline, No External Audio)
  ============================================================ */
  function getAudioContext() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new Ctx();
    }
    return audioCtx;
  }

  function unlockAudio() {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        audioUnlocked = true;
        refreshAudioHint();
      }).catch(() => {});
    } else {
      audioUnlocked = true;
    }

    // Play silent 1-sample buffer to satisfy iOS Safari / mobile Chrome unlock
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src    = ctx.createBufferSource();
      src.buffer   = buffer;
      src.connect(ctx.destination);
      src.start(0);
      audioUnlocked = ctx.state === 'running';
    } catch (_) {}

    refreshAudioHint();
    return audioUnlocked;
  }

  function isAudioBlocked() {
    if (!alarmEnabled || alarmVolume <= 0) return false;
    const ctx = getAudioContext();
    if (!ctx) return false;
    return ctx.state !== 'running';
  }

  function playChime(volumeOverride = null) {
    const volPct = volumeOverride !== null ? Number(volumeOverride) : Number(alarmVolume);
    if (isNaN(volPct) || volPct <= 0) return;

    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
      if (ctx.state !== 'running') {
        refreshAudioHint();
        return;
      }
    }

    const masterGain = Math.min(1, Math.max(0.01, volPct / 100)) * 0.45;
    const now        = ctx.currentTime;

    // Clear 4-beep attention pattern: A5 -> D6 -> A5 -> E6
    const notes = [
      { freq: 880.00,  start: 0.00, dur: 0.16 },
      { freq: 1174.66, start: 0.19, dur: 0.16 },
      { freq: 880.00,  start: 0.42, dur: 0.16 },
      { freq: 1318.51, start: 0.61, dur: 0.28 }
    ];

    notes.forEach(n => {
      const osc  = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);

      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(masterGain, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    });
  }

  function startAlarmLoop() {
    if (!alarmEnabled || alarmVolume <= 0) {
      stopAlarmLoop();
      return;
    }
    if (alarmInterval) return; // Already ringing — never stack loops

    playChime();
    tryVibrate();

    alarmInterval = setInterval(() => {
      if (!alarmEnabled || alarmVolume <= 0 || !currentExpired.length) {
        stopAlarmLoop();
        return;
      }
      playChime();
      tryVibrate();
    }, 2400);
  }

  function stopAlarmLoop() {
    if (alarmInterval) {
      clearInterval(alarmInterval);
      alarmInterval = null;
    }
  }

  function tryVibrate() {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([250, 120, 250]);
      }
    } catch (_) {}
  }

  /* ============================================================
     EXPIRATION MONITOR
  ============================================================ */
  async function loadAlarmSettings(settingsObj = null) {
    const s = settingsObj || await DB.getAllSettings();
    if (s.alarmEnabled !== undefined) {
      alarmEnabled = Boolean(s.alarmEnabled);
    } else if (s.soundEnabled !== undefined) {
      alarmEnabled = Boolean(s.soundEnabled);
    } else {
      alarmEnabled = true;
    }

    const vol = Number(s.alarmVolume);
    alarmVolume = !isNaN(vol) ? Math.min(100, Math.max(0, vol)) : 80;
    currSymCache = s.currencySymbol || 'PKR';
  }

  async function checkExpirations({ isStartup = false } = {}) {
    if (isChecking) return;
    isChecking = true;

    try {
      const [bookings, consoles, settings] = await Promise.all([
        DB.getAll('bookings'),
        DB.getAll('consoles'),
        DB.getAllSettings()
      ]);

      await loadAlarmSettings(settings);

      const consoleMap = {};
      consoles.forEach(c => { consoleMap[c.id] = c; });
      consoleCache = consoleMap;

      const now = Date.now();
      const activeBookings = bookings.filter(b => b.status === 'active');
      let anyStatusChanged = false;
      const newlyExpired   = [];

      for (const b of activeBookings) {
        if (!b.endTime) continue;

        const c = consoleMap[b.consoleId];
        const hasReachedZero = now >= b.endTime;

        if (hasReachedZero) {
          const needsTrigger = !b.alarmTriggered;
          const needsFlag    = !b.isExpired || !b.expiredAt;
          const needsConsole = c && c.status !== 'expired';

          if (needsTrigger || needsFlag) {
            const updatedBooking = {
              ...b,
              isExpired: true,
              expiredAt: b.expiredAt || b.endTime,
              alarmTriggered: true,
              alarmAcknowledged: b.alarmTriggered ? Boolean(b.alarmAcknowledged) : false,
              updatedAt: now
            };
            await DB.put('bookings', updatedBooking);
            Object.assign(b, updatedBooking);
            anyStatusChanged = true;
          }

          if (needsConsole) {
            const updatedConsole = {
              ...c,
              status: 'expired',
              updatedAt: now
            };
            await DB.put('consoles', updatedConsole);
            consoleMap[c.id] = updatedConsole;
            anyStatusChanged = true;
          }

          if (needsTrigger) {
            await DB.logActivity(
              'booking',
              `TIME EXPIRED: ${b.customerName || 'Walk-in'} · ${c?.name || 'Console'}`,
              `Booked time ended at ${Utils.formatTimeOfDay(b.endTime)}`
            );
            newlyExpired.push({ booking: { ...b }, console: c ? { ...c } : null });
          }
        } else if (b.isExpired || b.alarmTriggered || (c && c.status === 'expired')) {
          // Recover cleanly if endTime was extended into the future
          const updatedBooking = {
            ...b,
            isExpired: false,
            expiredAt: null,
            alarmTriggered: false,
            alarmAcknowledged: false,
            updatedAt: now
          };
          await DB.put('bookings', updatedBooking);
          Object.assign(b, updatedBooking);
          if (c && c.status === 'expired') {
            const updatedConsole = { ...c, status: 'occupied', updatedAt: now };
            await DB.put('consoles', updatedConsole);
            consoleMap[c.id] = updatedConsole;
          }
          anyStatusChanged = true;
        }
      }

      // Track currently unacknowledged expired active bookings
      currentExpired = activeBookings.filter(
        b => b.endTime && now >= b.endTime && !b.alarmAcknowledged
      );

      if (newlyExpired.length) {
        newlyExpired.forEach(item => {
          window.dispatchEvent(new CustomEvent('gsm:time-expired', { detail: item }));
          showSystemNotification(item.booking, item.console);
        });
      }

      renderBanner(currentExpired, consoleMap, currSymCache);

      if (currentExpired.length > 0 && alarmEnabled && alarmVolume > 0) {
        startAlarmLoop();
      } else {
        stopAlarmLoop();
      }

      if (anyStatusChanged && !isStartup) {
        refreshCurrentView();
      }

    } catch (err) {
      console.error('Expiration monitor error:', err);
    } finally {
      isChecking = false;
    }
  }

  function refreshCurrentView() {
    const page = Router.getCurrentPage();
    if (page === 'dashboard') Dashboard.render();
    else if (page === 'consoles') Consoles.render();
    else if (page === 'bookings') Bookings.render();
  }

  function showSystemNotification(booking, console_) {
    try {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification('TIME IS UP!', {
          body: `${console_?.name || 'Console'} (${booking.customerName || 'Walk-in'}) has expired. Overtime charges are running.`,
          icon: './icons/icon-192.png',
          tag: `gsm-expired-${booking.id}`,
          requireInteraction: true
        });
      }
    } catch (_) {}
  }

  /* ============================================================
     PROMINENT RED "TIME IS UP" BANNER
  ============================================================ */
  function renderBanner(expiredList, consoleMap, currSym) {
    const container = document.getElementById('expirationBannerContainer');
    if (!container) return;

    if (!expiredList.length) {
      if (container.innerHTML !== '') container.innerHTML = '';
      document.body.classList.remove('has-expiration-banner');
      return;
    }

    document.body.classList.add('has-expiration-banner');
    const now = Date.now();

    const rowsHTML = expiredList.map(b => {
      const c       = consoleMap[b.consoleId];
      const charges = Utils.computeSessionCharges(b, now, c?.ratePerHour || b.ratePerHour || 0);
      return `
        <div class="exp-banner-item" data-exp-booking-id="${b.id}">
          <div class="exp-banner-item-info">
            <div class="exp-banner-item-title">
              ${Utils.consoleIcon(c?.type)} <strong>${Utils.escapeHtml(c?.name || 'Console')}</strong>
              <span class="exp-sep">·</span>
              <span>${Utils.escapeHtml(b.customerName || 'Walk-in')}</span>
            </div>
            <div class="exp-banner-item-meta">
              Overtime: <span class="exp-overtime-val" data-exp-overtime="${b.id}">+${Utils.formatTimeHHMMSS(charges.overtimeMs)}</span>
              <span class="exp-sep">·</span>
              Total Bill: <strong data-exp-bill="${b.id}">${currSym} ${charges.totalAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong>
            </div>
          </div>
          <div class="exp-banner-item-actions">
            <button type="button" class="btn btn-sm exp-btn-ack" data-exp-action="ack" data-booking-id="${b.id}">Acknowledge</button>
            <button type="button" class="btn btn-sm exp-btn-extend" data-exp-action="extend" data-booking-id="${b.id}">+Time</button>
            <button type="button" class="btn btn-sm exp-btn-end" data-exp-action="end" data-booking-id="${b.id}" data-console-id="${b.consoleId}">End Session</button>
          </div>
        </div>`;
    }).join('');

    const blockedHint = isAudioBlocked()
      ? `<button type="button" class="exp-audio-unlock-btn" id="expAudioUnlockBtn">🔇 Tap to enable alarm sound</button>`
      : '';

    const ackAllBtn = expiredList.length > 1
      ? `<button type="button" class="btn btn-sm exp-btn-ack" id="expAckAllBtn">Acknowledge All</button>`
      : '';

    // Avoid rebuilding DOM every second if the exact same booking IDs and audio hint state are already rendered
    const signature = `${expiredList.map(b => b.id).join(',')}|${isAudioBlocked() ? '1' : '0'}`;
    if (container.dataset.sig === signature && container.querySelector('.exp-banner')) {
      updateBannerLiveValues(container, expiredList, consoleMap, currSym, now);
      return;
    }

    container.dataset.sig = signature;
    container.innerHTML = `
      <div class="exp-banner" role="alert">
        <div class="exp-banner-header">
          <div class="exp-banner-title-wrap">
            <span class="exp-bell" aria-hidden="true">🔔</span>
            <div>
              <div class="exp-banner-title">TIME IS UP! (${expiredList.length} ${expiredList.length === 1 ? 'Session' : 'Sessions'} Expired)</div>
              <div class="exp-banner-sub">Overtime charges continue until you click End Session.</div>
            </div>
          </div>
          <div class="exp-banner-top-actions">
            ${blockedHint}
            ${ackAllBtn}
          </div>
        </div>
        <div class="exp-banner-list">${rowsHTML}</div>
      </div>`;
  }

  function updateBannerLiveValues(container, expiredList, consoleMap, currSym, now) {
    expiredList.forEach(b => {
      const c = consoleMap[b.consoleId];
      const charges = Utils.computeSessionCharges(b, now, c?.ratePerHour || b.ratePerHour || 0);
      const otEl   = container.querySelector(`[data-exp-overtime="${b.id}"]`);
      const billEl = container.querySelector(`[data-exp-bill="${b.id}"]`);
      if (otEl)   otEl.textContent   = `+${Utils.formatTimeHHMMSS(charges.overtimeMs)}`;
      if (billEl) billEl.textContent = `${currSym} ${charges.totalAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    });
  }

  function refreshAudioHint() {
    const btn = document.getElementById('expAudioUnlockBtn');
    if (btn && !isAudioBlocked()) {
      btn.remove();
      if (currentExpired.length && alarmEnabled && alarmVolume > 0) {
        playChime();
      }
    }
  }

  /* ============================================================
     USER ACTIONS
  ============================================================ */
  async function acknowledge(bookingId) {
    const b = await DB.get('bookings', bookingId);
    if (!b) return;
    await DB.put('bookings', {
      ...b,
      alarmAcknowledged: true,
      acknowledgedAt: Date.now(),
      updatedAt: Date.now()
    });
    await checkExpirations();
    refreshCurrentView();
    Utils.toast('Alarm silenced. Overtime billing continues until End Session.', 'info');
  }

  async function acknowledgeAll() {
    const bookings = await DB.getAll('bookings');
    const now = Date.now();
    for (const b of bookings) {
      if (b.status === 'active' && b.endTime && now >= b.endTime && !b.alarmAcknowledged) {
        await DB.put('bookings', {
          ...b,
          alarmAcknowledged: true,
          acknowledgedAt: now,
          updatedAt: now
        });
      }
    }
    await checkExpirations();
    refreshCurrentView();
    Utils.toast('All alarms silenced. Overtime billing continues until End Session.', 'info');
  }

  async function onBookingChanged() {
    await checkExpirations();
  }

  async function updateSettings({ alarmEnabled: en, alarmVolume: vol } = {}) {
    if (en !== undefined)  alarmEnabled = Boolean(en);
    if (vol !== undefined) alarmVolume  = Math.min(100, Math.max(0, Number(vol) || 0));

    if (!alarmEnabled || alarmVolume <= 0) {
      stopAlarmLoop();
    } else if (currentExpired.length > 0) {
      startAlarmLoop();
    }
    renderBanner(currentExpired, consoleCache, currSymCache);
  }

  function testAlarm(volumeOverride = null) {
    unlockAudio();
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().then(() => playChime(volumeOverride)).catch(() => {});
    } else {
      playChime(volumeOverride);
    }
    tryVibrate();
  }

  /* ============================================================
     INIT & EVENT BINDING
  ============================================================ */
  function bindBannerEvents() {
    const container = document.getElementById('expirationBannerContainer');
    if (!container) return;

    container.addEventListener('click', async e => {
      unlockAudio();

      if (e.target.closest('#expAudioUnlockBtn')) {
        testAlarm();
        return;
      }

      if (e.target.closest('#expAckAllBtn')) {
        await acknowledgeAll();
        return;
      }

      const btn = e.target.closest('[data-exp-action]');
      if (!btn) return;
      const action    = btn.dataset.expAction;
      const bookingId = parseInt(btn.dataset.bookingId, 10);
      const consoleId = parseInt(btn.dataset.consoleId, 10);

      if (action === 'ack') {
        await acknowledge(bookingId);
      } else if (action === 'extend') {
        await Bookings.extendBooking(bookingId, () => {
          refreshCurrentView();
        });
      } else if (action === 'end') {
        await Bookings.endSession(bookingId, consoleId, () => {
          refreshCurrentView();
        });
      }
    });
  }

  async function init() {
    await loadAlarmSettings();
    bindBannerEvents();

    // Unlock Web Audio on first user interaction (mobile Chrome / Safari policy)
    const gestureHandler = () => {
      unlockAudio();
      if (currentExpired.length && alarmEnabled && alarmVolume > 0 && !alarmInterval) {
        startAlarmLoop();
      }
    };
    ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(evt => {
      document.addEventListener(evt, gestureHandler, { passive: true });
    });

    // Re-check immediately when mobile browser / tab wakes up from background
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkExpirations();
      }
    });

    // Initial startup check (restores persisted expiration state after refresh/restart)
    await checkExpirations({ isStartup: true });

    if (monitorInterval) clearInterval(monitorInterval);
    monitorInterval = setInterval(() => {
      checkExpirations();
    }, 1000);
  }

  return {
    init,
    checkExpirations,
    acknowledge,
    acknowledgeAll,
    onBookingChanged,
    updateSettings,
    testAlarm,
    unlockAudio,
    isAudioBlocked
  };
})();
