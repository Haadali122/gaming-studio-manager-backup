/**
 * Gaming Studio Manager — Bookings Module
 */
const Bookings = (() => {
  let activeTimerInterval = null;

  /* ============================================================
     RENDER
  ============================================================ */
  async function render() {
    const page = document.getElementById('page-bookings');
    if (!page) return;
    page.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

    try {
      const [bookings, consoles, customers, settings] = await Promise.all([
        DB.getAll('bookings'),
        DB.getAll('consoles'),
        DB.getAll('customers'),
        DB.getAllSettings()
      ]);

      const currSym = settings.currencySymbol || 'PKR';
      Utils.setCurrency(currSym, currSym);

      const activeBookings = bookings.filter(b => b.status === 'active');
      const consoleMap = {};
      consoles.forEach(c => { consoleMap[c.id] = c; });
      const customerMap = {};
      customers.forEach(c => { customerMap[c.id] = c; });

      page.innerHTML = buildPageHTML(activeBookings, consoleMap, currSym);
      bindEvents(page, consoles, customers, consoleMap, settings);
      startTimers(page, activeBookings, consoleMap, currSym);

      // Update badge
      Dashboard.refreshBookingBadge(activeBookings.length);

    } catch (err) {
      console.error(err);
      page.innerHTML = `<div class="empty-state"><h3>Error loading bookings</h3><p>${err.message}</p></div>`;
    }
  }

  /* ---- Build HTML ---- */
  function buildPageHTML(activeBookings, consoleMap, currSym) {
    const cards = activeBookings.length
      ? activeBookings.map(b => buildBookingCard(b, consoleMap[b.consoleId], currSym)).join('')
      : `<div class="empty-state">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
             <rect x="3" y="4" width="18" height="18" rx="2"/>
             <line x1="3" y1="10" x2="21" y2="10"/>
           </svg>
           <h3>No active bookings</h3>
           <p>Click "New Booking" to start a session on any available console.</p>
         </div>`;

    return `
      <div class="page-header">
        <div>
          <div class="page-title">Bookings</div>
          <div class="page-subtitle">${activeBookings.length} active session${activeBookings.length !== 1 ? 's' : ''}</div>
        </div>
        <button class="btn btn-primary" id="newBookingBtn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          New Booking
        </button>
      </div>
      <div class="booking-list" id="bookingList">${cards}</div>`;
  }

  function buildBookingCard(b, console_, currSym) {
    const initials  = Utils.initials(b.customerName || 'WI');
    const now       = Date.now();
    const isExpired = Boolean(b.isExpired || (b.endTime && now >= b.endTime));
    const rate      = console_ ? console_.ratePerHour : (b.ratePerHour || 0);
    const charges   = Utils.computeSessionCharges(b, now, rate);
    const snackSubtotal = (b.snacks || []).reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);
    const currentTotal = charges.totalAmount + snackSubtotal;

    let timerSection = '';
    if (b.endTime) {
      if (isExpired) {
        timerSection = `
          <div class="booking-timer-bar expired" data-timer-bar="${b.id}">
            <span class="booking-timer-label">⏰ TIME EXPIRED · Overtime</span>
            <span class="booking-timer-value" data-end="${b.endTime}" data-booking-id="${b.id}">+${Utils.formatTimeHHMMSS(charges.overtimeMs)}</span>
          </div>`;
      } else {
        const remaining = b.endTime - now;
        timerSection = `
          <div class="booking-timer-bar" data-timer-bar="${b.id}">
            <span class="booking-timer-label">⏳ Time Remaining</span>
            <span class="booking-timer-value" data-end="${b.endTime}" data-booking-id="${b.id}">${Utils.formatTimeHHMMSS(Math.max(0, remaining))}</span>
          </div>`;
      }
    } else {
      timerSection = `
        <div class="booking-timer-bar" data-timer-bar="${b.id}">
          <span class="booking-timer-label">⏱ Session Time</span>
          <span class="booking-timer-value" data-start="${b.startTime}" data-booking-id="${b.id}">${Utils.formatTimeHHMMSS(charges.totalMs)}</span>
        </div>`;
    }

    const statusBadge = isExpired
      ? `<span class="badge badge-expired" data-status-badge="${b.id}">TIME EXPIRED</span>`
      : `<span class="badge badge-occupied" data-status-badge="${b.id}">Active</span>`;

    const ackButton = isExpired && !b.alarmAcknowledged
      ? `<button class="btn btn-secondary btn-sm" data-action="ack" data-booking-id="${b.id}">Silence</button>`
      : '';

    return `
      <div class="booking-card${isExpired ? ' expired' : ''}" data-booking-id="${b.id}">
        <div class="booking-card-header">
          <div class="booking-card-left">
            <div class="booking-avatar">${initials}</div>
            <div>
              <div class="booking-customer-name">${Utils.escapeHtml(b.customerName || 'Walk-in')}</div>
              <div class="booking-console-name">📺 ${Utils.escapeHtml(console_?.name || 'Unknown Console')}</div>
            </div>
          </div>
          ${statusBadge}
        </div>
        <div class="booking-card-body">
          <div class="booking-info-item">
            <span class="booking-info-label">Started</span>
            <span class="booking-info-value">${Utils.formatTimeOfDay(b.startTime)}</span>
          </div>
          <div class="booking-info-item">
            <span class="booking-info-label">Rate</span>
            <span class="booking-info-value">${currSym} ${Number(rate).toLocaleString()}/hr</span>
          </div>
          <div class="booking-info-item">
            <span class="booking-info-label">${isExpired ? 'Overtime Charge' : 'Current Bill'}</span>
            <span class="booking-info-value ${isExpired ? 'text-red' : 'text-green'}" data-earned="${b.id}">${isExpired ? '+' : ''}${currSym} ${(isExpired ? charges.overtimeAmount : charges.totalAmount).toLocaleString('en-US',{maximumFractionDigits:0})}</span>
          </div>
          <div class="booking-info-item">
            <span class="booking-info-label">Date</span>
            <span class="booking-info-value">${Utils.formatDate(b.startTime)}</span>
          </div>
        </div>
        ${timerSection}
        <div class="booking-card-footer">
          <div><div class="booking-amount" data-amount-id="${b.id}">${currSym} ${currentTotal.toLocaleString('en-US',{maximumFractionDigits:0})}</div><div class="text-muted fs-xs">Snacks: ${currSym} ${snackSubtotal.toLocaleString('en-US',{maximumFractionDigits:0})}</div></div>
          <div class="booking-actions">
            ${ackButton}
            <button class="btn btn-secondary btn-sm" data-action="snack" data-booking-id="${b.id}">+ Snack</button>
            <button class="btn btn-secondary btn-sm" data-action="extend" data-booking-id="${b.id}">+Time</button>
            <button class="btn btn-danger btn-sm" data-action="end" data-booking-id="${b.id}" data-console-id="${b.consoleId}">End Session</button>
          </div>
        </div>
      </div>`;
  }

  /* ============================================================
     TIMERS
  ============================================================ */
  function startTimers(page, bookings, consoleMap, currSym) {
    if (activeTimerInterval) clearInterval(activeTimerInterval);
    if (!bookings.length) return;

    activeTimerInterval = setInterval(() => {
      const now = Date.now();
      bookings.forEach(b => {
        const c       = consoleMap[b.consoleId];
        const rate    = c ? c.ratePerHour : (b.ratePerHour || 0);
        const charges = Utils.computeSessionCharges(b, now, rate);

        // Countdown or countup
        const timerEl = page.querySelector(`[data-end][data-booking-id="${b.id}"], [data-start][data-booking-id="${b.id}"]`);
        const barEl   = page.querySelector(`[data-timer-bar="${b.id}"]`);
        const badgeEl = page.querySelector(`[data-status-badge="${b.id}"]`);
        const cardEl  = page.querySelector(`.booking-card[data-booking-id="${b.id}"]`);

        if (timerEl) {
          if (timerEl.dataset.end) {
            const r = parseInt(timerEl.dataset.end, 10) - now;
            if (r <= 0) {
              timerEl.textContent = `+${Utils.formatTimeHHMMSS(Math.abs(r))}`;
              timerEl.style.color = '#ff5252';
              if (cardEl) cardEl.classList.add('expired');
              if (barEl) {
                barEl.classList.add('expired');
                const lbl = barEl.querySelector('.booking-timer-label');
                if (lbl) lbl.textContent = '⏰ TIME EXPIRED · Overtime';
              }
              if (badgeEl) {
                badgeEl.className = 'badge badge-expired';
                badgeEl.textContent = 'TIME EXPIRED';
              }
            } else {
              timerEl.textContent = Utils.formatTimeHHMMSS(r);
            }
          } else {
            timerEl.textContent = Utils.formatTimeHHMMSS(now - parseInt(timerEl.dataset.start, 10));
          }
        }

        // Live bill + overtime charge
        const earnedEl = page.querySelector(`[data-earned="${b.id}"]`);
        const amountEl = page.querySelector(`[data-amount-id="${b.id}"]`);
        const liveSnackSubtotal = (b.snacks || []).reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);
        const totalFmt = `${currSym} ${(charges.totalAmount + liveSnackSubtotal).toLocaleString('en-US',{maximumFractionDigits:0})}`;
        if (earnedEl) {
          if (charges.isExpired) {
            earnedEl.className = 'booking-info-value text-red';
            earnedEl.textContent = `+${currSym} ${charges.overtimeAmount.toLocaleString('en-US',{maximumFractionDigits:0})}`;
          } else {
            earnedEl.textContent = totalFmt;
          }
        }
        if (amountEl) amountEl.textContent = totalFmt;
      });
    }, 1000);
  }

  /* ============================================================
     EVENTS
  ============================================================ */
  function bindEvents(page, consoles, customers, consoleMap, settings) {
    const currSym = settings.currencySymbol || 'PKR';

    page.querySelector('#newBookingBtn').addEventListener('click', () => openNewBookingModal(null, consoles, customers, settings));

    page.querySelector('#bookingList')?.addEventListener('click', async e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action    = btn.dataset.action;
      const bookingId = parseInt(btn.dataset.bookingId);
      const consoleId = parseInt(btn.dataset.consoleId);

      if (action === 'end') {
        await endSession(bookingId, consoleId);
      } else if (action === 'snack') {
        await Snacks.openAddToBooking(bookingId);
      } else if (action === 'extend') {
        await extendBooking(bookingId);
      } else if (action === 'ack' && typeof AlarmManager !== 'undefined') {
        await AlarmManager.acknowledge(bookingId);
      }
    });
  }

  /* ============================================================
     NEW BOOKING MODAL
  ============================================================ */
  async function openNewBookingModal(preselectedConsoleId = null, consoles, customers, settings) {
    if (!consoles || !customers || !settings) {
      [consoles, customers, settings] = await Promise.all([
        DB.getAll('consoles'),
        DB.getAll('customers'),
        DB.getAllSettings()
      ]);
    }

    const availableConsoles = consoles.filter(c => c.status === 'available');
    const currSym = settings.currencySymbol || 'PKR';

    if (!availableConsoles.length) {
      Utils.toast('No available consoles right now!', 'warning');
      return;
    }

    const consoleOptions = availableConsoles.map(c =>
      `<option value="${c.id}" data-rate="${c.ratePerHour}" ${preselectedConsoleId == c.id ? 'selected' : ''}>
        ${Utils.escapeHtml(c.name)} — ${currSym} ${Number(c.ratePerHour).toLocaleString()}/hr
       </option>`
    ).join('');

    const customerOptions = `<option value="">Walk-in (no customer)</option>` +
      customers.map(c => `<option value="${c.id}">${Utils.escapeHtml(c.name)}${c.phone ? ` · ${c.phone}` : ''}</option>`).join('');

    const bodyHTML = `
      <form id="bookingForm">
        <div class="form-group">
          <label class="form-label">Console *</label>
          <select class="form-control" id="bConsoleId">${consoleOptions}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Customer</label>
          <select class="form-control" id="bCustomerId">${customerOptions}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Customer Name (if walk-in)</label>
          <input type="text" class="form-control" id="bCustomerName" placeholder="Enter name or leave blank">
        </div>
        <div class="form-group">
          <label class="form-label">Session Type</label>
          <div class="tabs" style="margin-bottom:0">
            <button type="button" class="tab-btn active" id="tabTimed">⏱ Timed Session</button>
            <button type="button" class="tab-btn" id="tabOpen">🕐 Open Session</button>
          </div>
        </div>
        <div id="timedSection">
          <div class="form-group">
            <label class="form-label">Duration</label>
            <div class="duration-presets">
              <button type="button" class="duration-preset-btn" data-minutes="30">30 min</button>
              <button type="button" class="duration-preset-btn" data-minutes="60">1 hr</button>
              <button type="button" class="duration-preset-btn selected" data-minutes="90">1.5 hr</button>
              <button type="button" class="duration-preset-btn" data-minutes="120">2 hr</button>
              <button type="button" class="duration-preset-btn" data-minutes="180">3 hr</button>
              <button type="button" class="duration-preset-btn" data-minutes="240">4 hr</button>
            </div>
            <div class="form-row mt-8">
              <div class="form-group" style="margin:0">
                <label class="form-label">Hours</label>
                <input type="number" class="form-control" id="bHours" value="1" min="0" max="24">
              </div>
              <div class="form-group" style="margin:0">
                <label class="form-label">Minutes</label>
                <input type="number" class="form-control" id="bMinutes" value="30" min="0" max="59">
              </div>
            </div>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Notes (optional)</label>
          <input type="text" class="form-control" id="bNotes" placeholder="Any extra info…" maxlength="100">
        </div>
        <div class="cost-preview">
          <div>
            <div class="cost-preview-label">Estimated Cost</div>
            <div style="font-size:0.72rem;color:var(--text-muted)" id="costDuration">1 hr 30 min</div>
          </div>
          <div class="cost-preview-amount" id="costPreview">${currSym} 0</div>
        </div>
      </form>`;

    const footerHTML = `
      <button class="btn btn-ghost" id="cancelBooking">Cancel</button>
      <button class="btn btn-primary" id="saveBookingBtn">🎮 Start Session</button>`;

    Utils.openModal('New Booking', bodyHTML, footerHTML);
    bindNewBookingFormEvents(availableConsoles, customers, currSym);
  }

  function bindNewBookingFormEvents(consoles, customers, currSym) {
    const consoleEl  = document.getElementById('bConsoleId');
    const hoursEl    = document.getElementById('bHours');
    const minutesEl  = document.getElementById('bMinutes');
    const previewEl  = document.getElementById('costPreview');
    const durationEl = document.getElementById('costDuration');
    let isTimed = true;

    function getRatePerHour() {
      const opt = consoleEl?.selectedOptions?.[0];
      return opt ? parseFloat(opt.dataset.rate) || 0 : 0;
    }

    function updateCostPreview() {
      const h   = parseInt(hoursEl?.value||0) || 0;
      const m   = parseInt(minutesEl?.value||0) || 0;
      const dur = h * 60 + m;
      const rate= getRatePerHour();
      const cost= (dur / 60) * rate;
      if (previewEl) previewEl.textContent = `${currSym} ${cost.toLocaleString('en-US',{maximumFractionDigits:0})}`;
      if (durationEl) durationEl.textContent = isTimed
        ? `${h}h ${m}min · ${currSym} ${rate.toLocaleString()}/hr`
        : 'Open session (billed on close)';
    }

    // Tabs
    document.getElementById('tabTimed')?.addEventListener('click', () => {
      isTimed = true;
      document.getElementById('tabTimed')?.classList.add('active');
      document.getElementById('tabOpen')?.classList.remove('active');
      document.getElementById('timedSection').style.display = '';
      updateCostPreview();
    });
    document.getElementById('tabOpen')?.addEventListener('click', () => {
      isTimed = false;
      document.getElementById('tabOpen')?.classList.add('active');
      document.getElementById('tabTimed')?.classList.remove('active');
      document.getElementById('timedSection').style.display = 'none';
      if (previewEl) previewEl.textContent = `${currSym} TBD`;
      if (durationEl) durationEl.textContent = 'Billed when session ends';
    });

    // Duration presets
    document.querySelectorAll('.duration-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.duration-preset-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        const minutes = parseInt(btn.dataset.minutes);
        if (hoursEl)   hoursEl.value   = Math.floor(minutes / 60);
        if (minutesEl) minutesEl.value = minutes % 60;
        updateCostPreview();
      });
    });

    consoleEl?.addEventListener('change', updateCostPreview);
    hoursEl?.addEventListener('input', updateCostPreview);
    minutesEl?.addEventListener('input', updateCostPreview);

    document.getElementById('bCustomerId')?.addEventListener('change', e => {
      const nameField = document.getElementById('bCustomerName');
      const group = nameField?.closest('.form-group');
      if (group) group.style.display = e.target.value ? 'none' : '';
    });

    updateCostPreview();

    document.getElementById('bookingForm')?.addEventListener('submit', e => {
      e.preventDefault();
      saveNewBooking(consoles, customers, isTimed, currSym);
    });
    document.getElementById('cancelBooking')?.addEventListener('click', Utils.closeModal);
    document.getElementById('saveBookingBtn')?.addEventListener('click', () => saveNewBooking(consoles, customers, isTimed, currSym));
  }

  async function saveNewBooking(consoles, customers, isTimed, currSym) {
    const consoleId    = parseInt(document.getElementById('bConsoleId').value);
    const customerId   = document.getElementById('bCustomerId').value;
    const selectedCust = customerId ? customers.find(c => String(c.id) === String(customerId)) : null;
    const customerName = selectedCust
      ? selectedCust.name
      : (document.getElementById('bCustomerName').value.trim() || 'Walk-in');
    const hours        = parseInt(document.getElementById('bHours')?.value || 0) || 0;
    const minutes      = parseInt(document.getElementById('bMinutes')?.value || 0) || 0;
    const notes        = document.getElementById('bNotes').value.trim();

    if (!consoleId) { Utils.toast('Please select a console', 'warning'); return; }
    if (isTimed && (hours * 60 + minutes) <= 0) {
      Utils.toast('Please enter a duration greater than 0', 'warning');
      return;
    }

    const console_    = consoles.find(c => c.id === consoleId);
    const startTime   = Date.now();
    const durationMs  = isTimed ? (hours * 3600000 + minutes * 60000) : null;
    const endTime     = isTimed && durationMs ? startTime + durationMs : null;

    const saveBtn = document.getElementById('saveBookingBtn');
    if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Starting…'; }

    try {
      // Create booking
      await DB.add('bookings', {
        consoleId, customerId: customerId ? parseInt(customerId) : null,
        customerName, startTime, endTime, durationMs,
        ratePerHour: console_?.ratePerHour || 0,
        notes, status: 'active',
        isExpired: false, alarmTriggered: false, alarmAcknowledged: false,
        createdAt: Date.now()
      });

      // Update console status
      await DB.put('consoles', { ...console_, status: 'occupied', updatedAt: Date.now() });

      // Update customer booking count
      if (customerId) {
        const cust = await DB.get('customers', parseInt(customerId));
        if (cust) {
          await DB.put('customers', {
            ...cust,
            bookingCount: (cust.bookingCount || 0) + 1,
            lastVisit: Date.now()
          });
        }
      }

      await DB.logActivity('booking', `Session started: ${customerName} on ${console_?.name}`,
        isTimed ? `${hours}h ${minutes}m` : 'Open session');

      if (typeof AlarmManager !== 'undefined') {
        await AlarmManager.onBookingChanged();
      }

      Utils.closeModal();
      Utils.toast(`Session started for ${customerName}!`, 'success');
      render();

    } catch (err) {
      console.error(err);
      Utils.toast('Error starting session. Please try again.', 'error');
    } finally {
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = '🎮 Start Session'; }
    }
  }

  /* ---- End Session (shared across Bookings, Consoles, & TIME IS UP banner) ---- */
  async function endSession(bookingId, consoleId = null, onDone = null) {
    const booking = await DB.get('bookings', bookingId);
    if (!booking) { Utils.toast('Booking not found.', 'error'); return; }

    const cId      = consoleId || booking.consoleId;
    const [console_, settings] = await Promise.all([
      DB.get('consoles', cId),
      DB.getAllSettings()
    ]);

    const currSym = settings.currencySymbol || 'PKR';
    const rate    = console_?.ratePerHour ?? booking.ratePerHour ?? 0;
    const now     = Date.now();
    const charges = Utils.computeSessionCharges(booking, now, rate);
    const snacks = booking.snacks || [];
    const snackSubtotal = snacks.reduce((sum, item) => sum + Number(item.lineTotal || 0), 0);
    const finalTotal = charges.totalAmount + snackSubtotal;

    const fmtAmt = n => `${currSym} ${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    const msgLines = [
      `End session for ${booking.customerName || 'Walk-in'} on ${console_?.name || 'Console'}?`,
      ``,
      `Total Duration: ${Utils.formatTimeHHMMSS(charges.totalMs)}`
    ];
    if (charges.overtimeMs > 0) {
      msgLines.push(`Booked Charge: ${fmtAmt(charges.bookedAmount)}`);
      msgLines.push(`Overtime: +${Utils.formatTimeHHMMSS(charges.overtimeMs)} (+${fmtAmt(charges.overtimeAmount)})`);
    }
    msgLines.push(`Gaming: ${fmtAmt(charges.totalAmount)}`);
    if (snackSubtotal > 0) {
      msgLines.push(`Snacks: ${fmtAmt(snackSubtotal)}`);
      snacks.forEach(item => msgLines.push(`  ${item.name} × ${item.quantity} = ${fmtAmt(item.lineTotal)}`));
    }
    msgLines.push(`Total Bill: ${fmtAmt(finalTotal)}`);

    const confirmed = await Utils.confirm(msgLines.join('\n'), 'End Session & Bill');
    if (!confirmed) return;

    await DB.put('bookings', {
      ...booking,
      status: 'completed',
      bookedEndTime: booking.endTime || null,
      endTime: now,
      overtimeMs: charges.overtimeMs,
      overtimeAmount: charges.overtimeAmount,
      finalAmount: finalTotal,
      isExpired: false,
      alarmAcknowledged: true,
      updatedAt: now
    });

    if (console_) {
      await DB.put('consoles', { ...console_, status: 'available', updatedAt: now });
    }

    await DB.add('invoices', {
      bookingId,
      consoleId: cId,
      consoleName: console_?.name || 'Console',
      customerId: booking.customerId,
      customerName: booking.customerName,
      startTime: booking.startTime,
      endTime: now,
      durationMs: charges.totalMs,
      overtimeMs: charges.overtimeMs,
      overtimeAmount: charges.overtimeAmount,
      gamingAmount: charges.totalAmount,
      snackSubtotal,
      snacks: snacks.map(item => ({...item})),
      amount: finalTotal,
      ratePerHour: rate,
      paidAt: now,
      invoiceNo: Utils.invoiceNumber(),
      date: new Date(now).toISOString().slice(0, 10)
    });

    await DB.logActivity(
      'payment',
      `Session ended: ${booking.customerName || 'Walk-in'}${console_ ? ' · ' + console_.name : ''}`,
      `${fmtAmt(finalTotal)}${snackSubtotal > 0 ? ' (incl. snacks)' : ''}${charges.overtimeMs > 0 ? ' (incl. overtime)' : ''}`
    );

    if (typeof AlarmManager !== 'undefined') {
      await AlarmManager.onBookingChanged();
    }

    const allBookings = await DB.getAll('bookings');
    Dashboard.refreshBookingBadge(allBookings.filter(b => b.status === 'active').length);

    Utils.toast(`Session ended! Bill: ${fmtAmt(finalTotal)}`, 'success', 5000);
    if (typeof onDone === 'function') await onDone();
    else await render();
  }

  /* ---- Extend Session (+Time) ---- */
  async function extendBooking(bookingId, onDone = null) {
    const booking = await DB.get('bookings', bookingId);
    if (!booking) { Utils.toast('Booking not found.', 'error'); return; }

    const bodyHTML = `
      <form id="extendForm">
        <div class="form-group">
          <label class="form-label">Add extra time</label>
          <div class="duration-presets" style="margin-bottom:12px">
            <button type="button" class="duration-preset-btn selected" data-minutes="30">+30 min</button>
            <button type="button" class="duration-preset-btn" data-minutes="60">+1 hr</button>
            <button type="button" class="duration-preset-btn" data-minutes="90">+1.5 hr</button>
            <button type="button" class="duration-preset-btn" data-minutes="120">+2 hr</button>
          </div>
          <div class="form-row">
            <div class="form-group" style="margin:0">
              <label class="form-label">Hours</label>
              <input type="number" class="form-control" id="extHours" value="0" min="0" max="12">
            </div>
            <div class="form-group" style="margin:0">
              <label class="form-label">Minutes</label>
              <input type="number" class="form-control" id="extMinutes" value="30" min="0" max="59">
            </div>
          </div>
        </div>
      </form>`;

    Utils.openModal('Extend Session', bodyHTML, `
      <button class="btn btn-ghost" id="cancelExtend">Cancel</button>
      <button class="btn btn-primary" id="saveExtend">Add Time</button>`);

    document.querySelectorAll('.duration-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.duration-preset-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        const m = parseInt(btn.dataset.minutes, 10);
        document.getElementById('extHours').value   = Math.floor(m / 60);
        document.getElementById('extMinutes').value = m % 60;
      });
    });

    async function applyExtend() {
      const h = parseInt(document.getElementById('extHours').value || 0, 10) || 0;
      const m = parseInt(document.getElementById('extMinutes').value || 0, 10) || 0;
      const addMs = h * 3600000 + m * 60000;
      if (addMs <= 0) { Utils.toast('Please enter time to add', 'warning'); return; }

      const now      = Date.now();
      const baseTime = booking.endTime && booking.endTime > now ? booking.endTime : now;
      const newEnd   = baseTime + addMs;

      await DB.put('bookings', {
        ...booking,
        endTime: newEnd,
        durationMs: newEnd - booking.startTime,
        isExpired: false,
        expiredAt: null,
        alarmTriggered: false,
        alarmAcknowledged: false,
        updatedAt: now
      });

      const console_ = await DB.get('consoles', booking.consoleId);
      if (console_ && console_.status === 'expired') {
        await DB.put('consoles', { ...console_, status: 'occupied', updatedAt: now });
      }

      await DB.logActivity(
        'booking',
        `Session extended: ${booking.customerName || 'Walk-in'}`,
        `Added ${h ? h + 'h ' : ''}${m ? m + 'min' : ''}`.trim()
      );

      if (typeof AlarmManager !== 'undefined') {
        await AlarmManager.onBookingChanged();
      }

      Utils.closeModal();
      Utils.toast(`Added ${h ? h + 'h ' : ''}${m ? m + 'min' : ''} to session`, 'success');
      if (typeof onDone === 'function') await onDone();
      else await render();
    }

    document.getElementById('extendForm')?.addEventListener('submit', e => {
      e.preventDefault();
      applyExtend();
    });
    document.getElementById('cancelExtend').addEventListener('click', Utils.closeModal);
    document.getElementById('saveExtend').addEventListener('click', applyExtend);
  }

  return { render, openNewBookingModal, extendBooking, endSession };
})();
