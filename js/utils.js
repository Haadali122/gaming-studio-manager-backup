/**
 * Gaming Studio Manager — Utilities (utils.js)
 */
const Utils = (() => {

  /* ---- Date & Time ---- */
  function formatTime(ms) {
    if (!ms || ms < 0) ms = 0;
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
    return `${pad(m)}:${pad(s)}`;
  }

  function formatTimeHHMMSS(ms) {
    if (!ms || ms < 0) ms = 0;
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function formatDate(ts, opts = {}) {
    if (!ts) return '—';
    const d = new Date(ts);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric', ...opts
    });
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function formatTimeOfDay(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }

  function timeAgo(ts) {
    const diff = Date.now() - ts;
    const m = Math.floor(diff / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return `${d}d ago`;
  }

  function todayString() {
    return new Date().toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good Morning';
    if (h < 17) return 'Good Afternoon';
    return 'Good Evening';
  }

  function clockString() {
    return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  /* ---- Currency ---- */
  let currencySymbol = 'PKR';
  let currencyCode   = 'PKR';

  function setCurrency(symbol, code) {
    currencySymbol = symbol || 'PKR';
    currencyCode   = code   || 'PKR';
  }

  function formatCurrency(amount) {
    const n = Number(amount) || 0;
    return `${currencySymbol} ${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }

  /* ---- Generate IDs ---- */
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
  }

  function invoiceNumber() {
    const d = new Date();
    return `INV-${d.getFullYear()}${pad(d.getMonth()+1)}${pad(d.getDate())}-${Math.floor(Math.random()*9000+1000)}`;
  }

  /* ---- DOM Helpers ---- */
  function el(selector, ctx = document) {
    return ctx.querySelector(selector);
  }

  function els(selector, ctx = document) {
    return Array.from(ctx.querySelectorAll(selector));
  }

  function ce(tag, classes = '', attrs = {}, children = []) {
    const e = document.createElement(tag);
    if (classes) e.className = classes;
    Object.entries(attrs).forEach(([k, v]) => {
      if (k === 'textContent') e.textContent = v;
      else if (k === 'innerHTML') e.innerHTML = v;
      else if (k === 'onClick') e.addEventListener('click', v);
      else e.setAttribute(k, v);
    });
    children.forEach(c => typeof c === 'string' ? e.insertAdjacentHTML('beforeend', c) : e.appendChild(c));
    return e;
  }

  function emptyElement(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  /* ---- Toast ---- */
  function toast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const icons = {
      success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><polyline points="20 6 9 17 4 12"/></svg>`,
      error:   `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
      warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
      info:    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`
    };
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `${icons[type] || icons.info}<span>${message}</span>`;
    container.appendChild(t);
    setTimeout(() => {
      t.classList.add('removing');
      setTimeout(() => t.remove(), 300);
    }, duration);
  }

  /* ---- Confirm Dialog ---- */
  function confirm(message, title = 'Confirm') {
    return new Promise(resolve => {
      const backdrop  = document.getElementById('confirmBackdrop');
      const msgEl     = document.getElementById('confirmMessage');
      const titleEl   = document.getElementById('confirmTitle');
      const okBtn     = document.getElementById('confirmOk');
      const cancelBtn = document.getElementById('confirmCancel');

      titleEl.textContent   = title;
      msgEl.textContent     = message;
      backdrop.classList.add('open');

      function cleanup(result) {
        backdrop.classList.remove('open');
        okBtn.onclick     = null;
        cancelBtn.onclick = null;
        resolve(result);
      }

      okBtn.onclick     = () => cleanup(true);
      cancelBtn.onclick = () => cleanup(false);

      backdrop.onclick = e => { if (e.target === backdrop) cleanup(false); };
    });
  }

  /* ---- Modal ---- */
  function openModal(title, bodyHTML, footerHTML = '') {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML    = bodyHTML;
    document.getElementById('modalFooter').innerHTML  = footerHTML;
    document.getElementById('modalBackdrop').classList.add('open');
  }

  function closeModal() {
    document.getElementById('modalBackdrop').classList.remove('open');
    document.getElementById('modalBody').innerHTML   = '';
    document.getElementById('modalFooter').innerHTML = '';
  }

  /* ---- Validation ---- */
  function required(val) { return val !== null && val !== undefined && String(val).trim() !== ''; }
  function positiveNum(val) { return !isNaN(val) && Number(val) > 0; }

  /* ---- String helpers ---- */
  function initials(name = '') {
    return name.split(' ').filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
  }

  function capitalize(str = '') {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function escapeHtml(str = '') {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  /* ---- Console type emojis ---- */
  const CONSOLE_ICONS = {
    ps5:         '🎮',
    ps4:         '🕹️',
    ps3:         '🎲',
    xbox:        '🎯',
    'xbox-360':  '🎳',
    pc:          '💻',
    nintendo:    '🃏',
    vr:          '🥽',
    arcade:      '🕹️',
    other:       '🎰',
  };

  function consoleIcon(type = '') {
    return CONSOLE_ICONS[type.toLowerCase()] || '🎮';
  }

  const CONSOLE_TYPE_LABELS = {
    ps5:        'PlayStation 5',
    ps4:        'PlayStation 4',
    ps3:        'PlayStation 3',
    xbox:       'Xbox Series X',
    'xbox-360': 'Xbox 360',
    pc:         'Gaming PC',
    nintendo:   'Nintendo Switch',
    vr:         'VR Headset',
    arcade:     'Arcade',
    other:      'Other'
  };

  function consoleTypeLabel(type = '') {
    return CONSOLE_TYPE_LABELS[type] || capitalize(type) || 'Console';
  }

  /* ---- Compute bill ---- */
  function computeBill(startTime, endTime, ratePerHour) {
    const ms      = Math.max(0, (endTime || Date.now()) - startTime);
    const hours   = ms / 3600000;
    const amount  = hours * ratePerHour;
    return { ms, hours: Math.round(hours * 100) / 100, amount: Math.round(amount * 100) / 100 };
  }

  function computeSessionCharges(booking, now = Date.now(), ratePerHour = 0) {
    const rate       = Number(ratePerHour) || 0;
    const total      = computeBill(booking.startTime, now, rate);
    const isTimed    = Boolean(booking.endTime);
    const bookedMs   = isTimed ? Math.max(0, booking.endTime - booking.startTime) : total.ms;
    const bookedAmt  = isTimed ? Math.round((bookedMs / 3600000) * rate * 100) / 100 : total.amount;
    const overtimeMs = isTimed && now > booking.endTime ? now - booking.endTime : 0;
    const overtimeAmt= overtimeMs > 0 ? Math.round((overtimeMs / 3600000) * rate * 100) / 100 : 0;
    return {
      totalMs: total.ms,
      totalHours: total.hours,
      totalAmount: total.amount,
      bookedMs,
      bookedAmount: bookedAmt,
      overtimeMs,
      overtimeAmount: overtimeAmt,
      isExpired: isTimed && now >= booking.endTime
    };
  }

  /* ---- Public ---- */
  return {
    formatTime, formatTimeHHMMSS, pad,
    formatDate, formatDateTime, formatTimeOfDay, timeAgo, todayString, greeting, clockString,
    setCurrency, formatCurrency,
    generateId, invoiceNumber,
    el, els, ce, emptyElement,
    toast, confirm, openModal, closeModal,
    required, positiveNum,
    initials, capitalize, escapeHtml,
    consoleIcon, consoleTypeLabel,
    computeBill, computeSessionCharges
  };
})();
