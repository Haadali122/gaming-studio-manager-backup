/**
 * Gaming Studio Manager — Consoles Module
 */
const Consoles = (() => {
  let activeTimers = {};

  /* ============================================================
     RENDER
  ============================================================ */
  async function render() {
    const page = document.getElementById('page-consoles');
    if (!page) return;
    page.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

    try {
      const [consoles, bookings, settings] = await Promise.all([
        DB.getAll('consoles'),
        DB.getAll('bookings'),
        DB.getAllSettings()
      ]);

      const currSym = settings.currencySymbol || 'PKR';
      Utils.setCurrency(currSym, currSym);

      const activeBookings = bookings.filter(b => b.status === 'active');
      const bookingMap     = {};
      activeBookings.forEach(b => { bookingMap[b.consoleId] = b; });

      page.innerHTML = buildPageHTML(consoles, bookingMap, currSym);
      bindEvents(page, consoles, bookingMap, settings);
      startTimers(page, consoles, bookingMap, currSym);
      Dashboard.refreshConsoleBadge(consoles.length);
      Dashboard.refreshBookingBadge(activeBookings.length);

    } catch (err) {
      console.error(err);
      page.innerHTML = `<div class="empty-state"><h3>Error loading consoles</h3><p>${err.message}</p></div>`;
    }
  }

  /* ---- Build page HTML ---- */
  function buildPageHTML(consoles, bookingMap, currSym) {
    return `
      <div class="page-header">
        <div>
          <div class="page-title">Consoles</div>
          <div class="page-subtitle">${consoles.length} console${consoles.length !== 1 ? 's' : ''} registered</div>
        </div>
        <button class="btn btn-primary" id="addConsoleBtn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Add Console
        </button>
      </div>

      <div class="search-bar">
        <div class="search-input-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input type="search" class="form-control" id="consoleSearch" placeholder="Search consoles…">
        </div>
        <select class="form-control" id="consoleFilter" style="width:auto;min-width:120px;">
          <option value="">All Status</option>
          <option value="available">Available</option>
          <option value="occupied">Occupied</option>
          <option value="expired">Time Expired</option>
          <option value="reserved">Reserved</option>
          <option value="maintenance">Maintenance</option>
        </select>
      </div>

      <div class="consoles-grid" id="consolesGrid">
        ${consoles.length ? consoles.map(c => buildConsoleCard(c, bookingMap[c.id], currSym)).join('') : buildEmptyState()}
      </div>
    `;
  }

  /* ---- Console Card ---- */
  function buildConsoleCard(c, booking, currSym) {
    const now       = Date.now();
    const isExpired = Boolean(c.status === 'expired' || (booking && (booking.isExpired || (booking.endTime && now >= booking.endTime))));
    const status    = isExpired ? 'expired' : (c.status || 'available');
    const icon      = Utils.consoleIcon(c.type);
    const typeLbl   = Utils.consoleTypeLabel(c.type);
    const rateText  = `${currSym} ${Number(c.ratePerHour || 0).toLocaleString()}/hr`;

    let timerHTML = '';
    let bookingInfoHTML = '';
    let footerBtns = '';

    if ((status === 'occupied' || status === 'expired') && booking) {
      const rate    = c.ratePerHour || booking.ratePerHour || 0;
      const charges = Utils.computeSessionCharges(booking, now, rate);

      if (booking.endTime) {
        if (isExpired) {
          timerHTML = `
            <div class="console-timer">
              <div class="timer-display expired" data-end="${booking.endTime}" data-console-id="${c.id}">+${Utils.formatTimeHHMMSS(charges.overtimeMs)}</div>
              <div class="timer-label" data-timer-label="${c.id}">Time Expired · Overtime</div>
            </div>`;
        } else {
          const remaining = booking.endTime - now;
          timerHTML = `
            <div class="console-timer">
              <div class="timer-display running" data-end="${booking.endTime}" data-console-id="${c.id}">${Utils.formatTimeHHMMSS(Math.max(0, remaining))}</div>
              <div class="timer-label" data-timer-label="${c.id}">Time Remaining</div>
            </div>`;
        }
      } else {
        timerHTML = `
          <div class="console-timer">
            <div class="timer-display running" data-start="${booking.startTime}" data-console-id="${c.id}">${Utils.formatTimeHHMMSS(charges.totalMs)}</div>
            <div class="timer-label" data-timer-label="${c.id}">Session Duration</div>
          </div>`;
      }

      bookingInfoHTML = `
        <div class="booking-info-bar">
          <strong>${Utils.escapeHtml(booking.customerName || 'Walk-in')}</strong>
          &nbsp;·&nbsp;Bill: <span class="text-green fw-700 amount" data-earning-console="${c.id}">${currSym} ${charges.totalAmount.toLocaleString('en-US',{maximumFractionDigits:0})}</span>
          ${isExpired ? `<div class="fs-xs text-red mt-8" style="margin-top:4px;" data-overtime-console="${c.id}">Overtime: +${currSym} ${charges.overtimeAmount.toLocaleString('en-US',{maximumFractionDigits:0})}</div>` : `<div class="fs-xs text-red" style="display:none;margin-top:4px;" data-overtime-console="${c.id}"></div>`}
        </div>`;

      const ackBtn = isExpired && !booking.alarmAcknowledged
        ? `<button class="btn btn-secondary btn-sm" data-action="ack-booking" data-booking-id="${booking.id}">Silence</button>`
        : '';

      footerBtns = `
        ${ackBtn}
        <button class="btn btn-secondary btn-sm" data-action="extend-booking" data-booking-id="${booking.id}">+Time</button>
        <button class="btn btn-danger btn-sm" data-action="end-booking" data-console-id="${c.id}" data-booking-id="${booking.id}">End Session</button>
        <button class="btn btn-icon" data-action="edit" data-console-id="${c.id}" title="Edit">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
        </button>
      `;
    } else {
      timerHTML = `
        <div class="console-timer">
          <div class="timer-display">--:--:--</div>
          <div class="timer-label">${status === 'available' ? 'Ready to Play' : Utils.capitalize(status)}</div>
        </div>`;

      footerBtns = status === 'available'
        ? `<button class="btn btn-primary btn-sm" data-action="new-booking" data-console-id="${c.id}">Book Now</button>
           <button class="btn btn-secondary btn-sm" data-action="edit" data-console-id="${c.id}">Edit</button>
           <button class="btn btn-icon" data-action="delete" data-console-id="${c.id}" title="Delete">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
           </button>`
        : `<button class="btn btn-secondary btn-sm" data-action="set-available" data-console-id="${c.id}">Set Available</button>
           <button class="btn btn-secondary btn-sm" data-action="edit" data-console-id="${c.id}">Edit</button>
           <button class="btn btn-icon" data-action="delete" data-console-id="${c.id}" title="Delete">
             <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
           </button>`;
    }

    const statusBadgeText = status === 'expired' ? 'TIME EXPIRED' : Utils.capitalize(status);

    return `
      <div class="console-card ${status}" data-console-id="${c.id}">
        <div class="console-card-top"></div>
        <div class="console-card-body">
          <div class="console-card-header">
            <div class="console-emoji">${icon}</div>
            <div class="console-info">
              <div class="console-name">${Utils.escapeHtml(c.name)}</div>
              <div class="console-type">${typeLbl}</div>
            </div>
            <span class="badge badge-${status}" data-console-badge="${c.id}">${statusBadgeText}</span>
          </div>
          ${timerHTML}
          ${bookingInfoHTML}
          <div class="console-meta">
            <span class="console-rate">${rateText}</span>
            ${c.description ? `<span class="text-muted fs-xs">${Utils.escapeHtml(c.description)}</span>` : ''}
          </div>
        </div>
        <div class="console-card-footer">${footerBtns}</div>
      </div>`;
  }

  function buildEmptyState() {
    return `
      <div class="empty-state" style="grid-column:1/-1; padding:60px 20px;">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
          <rect x="2" y="6" width="20" height="12" rx="2"/>
          <circle cx="8" cy="12" r="2"/>
          <line x1="12" y1="10" x2="12" y2="14"/>
          <line x1="10" y1="12" x2="14" y2="12"/>
        </svg>
        <h3>No consoles yet</h3>
        <p>Click "Add Console" to register your first gaming console.</p>
      </div>`;
  }

  /* ============================================================
     EVENTS
  ============================================================ */
  function bindEvents(page, consoles, bookingMap, settings) {
    // Add button
    page.querySelector('#addConsoleBtn').addEventListener('click', openAddModal);

    // Search & filter
    const searchInput = page.querySelector('#consoleSearch');
    const filterSelect= page.querySelector('#consoleFilter');
    const grid        = page.querySelector('#consolesGrid');

    function filterCards() {
      const q  = searchInput.value.toLowerCase();
      const st = filterSelect.value;
      grid.querySelectorAll('.console-card').forEach(card => {
        const id = parseInt(card.dataset.consoleId);
        const c  = consoles.find(x => x.id === id);
        if (!c) return;
        const matchQ  = !q || c.name.toLowerCase().includes(q) || c.type.toLowerCase().includes(q);
        const matchSt = !st || c.status === st;
        card.style.display = (matchQ && matchSt) ? '' : 'none';
      });
    }
    searchInput.addEventListener('input', filterCards);
    filterSelect.addEventListener('change', filterCards);

    // Action buttons via delegation
    grid.addEventListener('click', async e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;

      const action    = btn.dataset.action;
      const consoleId = parseInt(btn.dataset.consoleId);
      const bookingId = parseInt(btn.dataset.bookingId);
      const console_  = consoles.find(c => c.id === consoleId);

      if (action === 'edit') {
        openEditModal(console_);
      } else if (action === 'delete') {
        await handleDelete(console_);
      } else if (action === 'new-booking') {
        Router.navigate('bookings');
        setTimeout(() => Bookings.openNewBookingModal(consoleId), 400);
      } else if (action === 'extend-booking') {
        await Bookings.extendBooking(bookingId, () => render());
      } else if (action === 'ack-booking' && typeof AlarmManager !== 'undefined') {
        await AlarmManager.acknowledge(bookingId);
      } else if (action === 'end-booking') {
        await Bookings.endSession(bookingId, consoleId, () => render());
      } else if (action === 'set-available') {
        await setStatus(console_, 'available');
      }
    });
  }

  /* ============================================================
     TIMERS
  ============================================================ */
  function startTimers(page, consoles, bookingMap, currSym) {
    clearAllTimers();
    const countdowns = page.querySelectorAll('.timer-display[data-end]');
    const countups   = page.querySelectorAll('.timer-display[data-start]');

    if (countdowns.length || countups.length) {
      const interval = setInterval(() => {
        const now = Date.now();
        countdowns.forEach(el => {
          const end = parseInt(el.dataset.end, 10);
          const cId = el.dataset.consoleId;
          const r   = end - now;
          if (r <= 0) {
            el.textContent = `+${Utils.formatTimeHHMMSS(Math.abs(r))}`;
            el.classList.remove('running', 'warning');
            el.classList.add('expired');
            const card  = page.querySelector(`.console-card[data-console-id="${cId}"]`);
            const badge = page.querySelector(`[data-console-badge="${cId}"]`);
            const lbl   = page.querySelector(`[data-timer-label="${cId}"]`);
            if (card) { card.classList.remove('occupied'); card.classList.add('expired'); }
            if (badge) { badge.className = 'badge badge-expired'; badge.textContent = 'TIME EXPIRED'; }
            if (lbl) lbl.textContent = 'Time Expired · Overtime';
          } else {
            el.textContent = Utils.formatTimeHHMMSS(r);
            if (r < 300000) el.classList.add('warning'); // < 5 min
          }
        });
        countups.forEach(el => {
          const start = parseInt(el.dataset.start, 10);
          el.textContent = Utils.formatTimeHHMMSS(now - start);
        });
        Object.entries(bookingMap).forEach(([cId, booking]) => {
          const earningEl  = page.querySelector(`[data-earning-console="${cId}"]`);
          const overtimeEl = page.querySelector(`[data-overtime-console="${cId}"]`);
          const c = consoles.find(x => x.id === Number(cId));
          if (c) {
            const charges = Utils.computeSessionCharges(booking, now, c.ratePerHour || 0);
            if (earningEl) {
              earningEl.textContent = `${currSym} ${charges.totalAmount.toLocaleString('en-US',{maximumFractionDigits:0})}`;
            }
            if (overtimeEl) {
              if (charges.overtimeMs > 0) {
                overtimeEl.style.display = '';
                overtimeEl.textContent = `Overtime: +${currSym} ${charges.overtimeAmount.toLocaleString('en-US',{maximumFractionDigits:0})}`;
              } else {
                overtimeEl.style.display = 'none';
              }
            }
          }
        });
      }, 1000);

      activeTimers._consolePage = interval;
    }
  }

  function clearAllTimers() {
    Object.values(activeTimers).forEach(clearInterval);
    activeTimers = {};
  }

  /* ============================================================
     ADD MODAL
  ============================================================ */
  function openAddModal() {
    Utils.openModal('Add Console', buildConsoleForm(), buildFormFooter('Save Console', 'cancelConsoleForm'));
    bindFormEvents(null);
  }

  /* ============================================================
     EDIT MODAL
  ============================================================ */
  function openEditModal(c) {
    Utils.openModal('Edit Console', buildConsoleForm(c), buildFormFooter('Save Changes', 'cancelConsoleForm'));
    bindFormEvents(c);
  }

  function buildConsoleForm(c = null) {
    const types = [
      { value: 'ps5',       label: 'PS5',      icon: '🎮' },
      { value: 'ps4',       label: 'PS4',      icon: '🕹️' },
      { value: 'ps3',       label: 'PS3',      icon: '🎲' },
      { value: 'xbox',      label: 'Xbox S/X', icon: '🎯' },
      { value: 'xbox-360',  label: 'Xbox 360', icon: '🎳' },
      { value: 'pc',        label: 'Gaming PC', icon: '💻' },
      { value: 'nintendo',  label: 'Nintendo', icon: '🃏' },
      { value: 'vr',        label: 'VR',       icon: '🥽' },
      { value: 'arcade',    label: 'Arcade',   icon: '🕹️' },
      { value: 'other',     label: 'Other',    icon: '🎰' },
    ];

    const typeButtons = types.map(t => `
      <div class="console-type-option${c && c.type === t.value ? ' selected' : ''}" data-type="${t.value}">
        <span class="type-icon">${t.icon}</span>
        <span class="type-name">${t.label}</span>
      </div>`).join('');

    return `
      <form id="consoleForm">
        <div class="form-group">
          <label class="form-label">Console Type</label>
          <div class="console-type-grid" id="consoleTypeGrid">${typeButtons}</div>
          <input type="hidden" id="consoleType" name="type" value="${c ? c.type : 'ps5'}">
          <div class="form-error" id="typeError" style="display:none;">Please select a type</div>
        </div>
        <div class="form-group">
          <label class="form-label">Console Name *</label>
          <input type="text" class="form-control" id="consoleName" placeholder="e.g. PS5 Station 1" value="${c ? Utils.escapeHtml(c.name) : ''}" maxlength="50">
          <div class="form-error" id="nameError" style="display:none;">Name is required</div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Hourly Rate *</label>
            <input type="number" class="form-control" id="consoleRate" placeholder="e.g. 300" value="${c ? c.ratePerHour : ''}" min="0" step="0.01">
            <div class="form-error" id="rateError" style="display:none;">Enter a valid rate</div>
          </div>
          <div class="form-group">
            <label class="form-label">Status</label>
            <select class="form-control" id="consoleStatus" ${c && (c.status==='occupied' || c.status==='expired') ? 'disabled' : ''}>
              ${c && c.status==='occupied' ? '<option value="occupied" selected>Occupied (Active Session)</option>' : ''}
              ${c && c.status==='expired'  ? '<option value="expired" selected>Time Expired (Active Session)</option>' : ''}
              <option value="available"   ${!c || c.status==='available'   ? 'selected':''}>Available</option>
              <option value="maintenance" ${c && c.status==='maintenance'  ? 'selected':''}>Maintenance</option>
              <option value="reserved"    ${c && c.status==='reserved'     ? 'selected':''}>Reserved</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Description (optional)</label>
          <input type="text" class="form-control" id="consoleDesc" placeholder="e.g. 2 controllers, 4K TV" value="${c ? Utils.escapeHtml(c.description || '') : ''}" maxlength="100">
        </div>
      </form>`;
  }

  function buildFormFooter(saveLabel, cancelId) {
    return `
      <button class="btn btn-ghost" id="${cancelId}">Cancel</button>
      <button class="btn btn-primary" id="saveConsoleBtn">${saveLabel}</button>`;
  }

  function bindFormEvents(existingConsole) {
    // Type picker
    const typeGrid = document.getElementById('consoleTypeGrid');
    const typeInput= document.getElementById('consoleType');

    if (typeGrid) {
      typeGrid.querySelectorAll('.console-type-option').forEach(opt => {
        opt.addEventListener('click', () => {
          typeGrid.querySelectorAll('.console-type-option').forEach(o => o.classList.remove('selected'));
          opt.classList.add('selected');
          typeInput.value = opt.dataset.type;
        });
      });
    }

    // Prevent native form submission reload
    document.getElementById('consoleForm')?.addEventListener('submit', e => {
      e.preventDefault();
      saveConsole(existingConsole);
    });

    // Cancel
    document.getElementById('cancelConsoleForm')?.addEventListener('click', Utils.closeModal);

    // Save
    document.getElementById('saveConsoleBtn')?.addEventListener('click', () => saveConsole(existingConsole));
  }

  async function saveConsole(existingConsole) {
    const name    = document.getElementById('consoleName').value.trim();
    const type    = document.getElementById('consoleType').value;
    const rawRate = document.getElementById('consoleRate').value.trim();
    const rate    = parseFloat(rawRate);
    const status  = existingConsole && (existingConsole.status === 'occupied' || existingConsole.status === 'expired')
      ? existingConsole.status
      : document.getElementById('consoleStatus').value;
    const desc    = document.getElementById('consoleDesc').value.trim();

    // Validate
    let valid = true;
    if (!name) { showFieldError('nameError', true); valid = false; } else showFieldError('nameError', false);
    if (!type) { showFieldError('typeError', true); valid = false; } else showFieldError('typeError', false);
    if (rawRate === '' || isNaN(rate) || rate < 0) { showFieldError('rateError', true); valid = false; } else showFieldError('rateError', false);
    if (!valid) return;

    const saveBtn = document.getElementById('saveConsoleBtn');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving…';

    try {
      if (existingConsole) {
        await DB.put('consoles', {
          ...existingConsole, name, type, ratePerHour: rate, status, description: desc,
          updatedAt: Date.now()
        });
        await DB.logActivity('console', `Console updated: ${name}`, type);
        Utils.toast(`"${name}" updated successfully!`, 'success');
      } else {
        const newConsole = await DB.add('consoles', {
          name, type, ratePerHour: rate, status, description: desc,
          createdAt: Date.now(), updatedAt: Date.now()
        });
        await DB.logActivity('console', `Console added: ${name}`, type);
        Utils.toast(`"${name}" added successfully!`, 'success');
      }

      Utils.closeModal();
      await render();
    } catch (err) {
      console.error(err);
      Utils.toast('Error saving console. Please try again.', 'error');
    } finally {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save'; }
    }
  }

  function showFieldError(id, show) {
    const el = document.getElementById(id);
    if (el) el.style.display = show ? '' : 'none';
  }

  /* ---- Delete ---- */
  async function handleDelete(c) {
    const yes = await Utils.confirm(
      `Are you sure you want to delete "${c.name}"? This cannot be undone.`,
      'Delete Console'
    );
    if (!yes) return;
    await DB.del('consoles', c.id);
    await DB.logActivity('console', `Console deleted: ${c.name}`);
    Utils.toast(`"${c.name}" deleted.`, 'info');
    render();
  }

  /* ---- Set Status ---- */
  async function setStatus(c, newStatus) {
    await DB.put('consoles', { ...c, status: newStatus, updatedAt: Date.now() });
    Utils.toast(`${c.name} set to ${newStatus}.`, 'success');
    render();
  }

  return { render, openAddModal, openEditModal };
})();
