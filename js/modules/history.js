/**
 * Gaming Studio Manager — History Module
 */
const History = (() => {

  async function render() {
    const page = document.getElementById('page-history');
    if (!page) return;
    page.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

    try {
      const [bookings, consoles, settings] = await Promise.all([
        DB.getAll('bookings'),
        DB.getAll('consoles'),
        DB.getAllSettings()
      ]);

      const currSym = settings.currencySymbol || 'PKR';
      const consoleMap = {};
      consoles.forEach(c => { consoleMap[c.id] = c; });

      const completed = bookings.filter(b => b.status === 'completed' || b.status === 'cancelled')
        .sort((a, b) => (b.endTime || 0) - (a.endTime || 0));

      page.innerHTML = buildHistoryHTML(completed, consoleMap, currSym);
      bindEvents(page, completed, consoleMap, currSym);

    } catch (err) {
      page.innerHTML = `<div class="empty-state"><h3>Error loading history</h3></div>`;
    }
  }

  function buildHistoryHTML(bookings, consoleMap, currSym) {
    const totalEarned = bookings.reduce((s, b) => s + (b.finalAmount || 0), 0);

    const filterHTML = `
      <div class="search-bar" style="margin-bottom:16px;">
        <div class="search-input-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input type="search" class="form-control" id="historySearch" placeholder="Search customer or console…">
        </div>
        <select class="form-control" id="historyDateFilter" style="width:auto;min-width:140px;">
          <option value="">All Time</option>
          <option value="today">Today</option>
          <option value="week">This Week</option>
          <option value="month">This Month</option>
        </select>
      </div>`;

    const listHTML = bookings.length
      ? `<div id="historyList">${bookings.map(b => buildHistoryRow(b, consoleMap[b.consoleId], currSym)).join('')}</div>`
      : `<div class="empty-state" id="historyList">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
             <polyline points="12 8 12 12 14 14"/>
             <path d="M3.05 11a9 9 0 1 0 .5-4.5"/>
             <polyline points="3 3 3 7 7 7"/>
           </svg>
           <h3>No booking history</h3>
           <p>Completed sessions will appear here.</p>
         </div>`;

    return `
      <div class="page-header">
        <div>
          <div class="page-title">Booking History</div>
          <div class="page-subtitle">${bookings.length} sessions · ${currSym} ${totalEarned.toLocaleString('en-US',{maximumFractionDigits:0})} total earned</div>
        </div>
      </div>
      ${filterHTML}
      ${listHTML}`;
  }

  function buildHistoryRow(b, console_, currSym) {
    const ms  = b.endTime && b.startTime ? b.endTime - b.startTime : 0;
    const amt = b.finalAmount || 0;
    const ts  = b.endTime || b.startTime || 0;
    const badgeHTML = b.status === 'cancelled'
      ? '<span class="badge badge-maintenance">Cancelled</span>'
      : '<span class="badge badge-available">Done</span>';
    return `
      <div class="booking-card" data-booking-id="${b.id}" data-customer="${(b.customerName||'').toLowerCase()}" data-console="${(console_?.name||'').toLowerCase()}" data-ts="${ts}">
        <div class="booking-card-header">
          <div class="booking-card-left">
            <div class="booking-avatar">${Utils.initials(b.customerName || 'WI')}</div>
            <div>
              <div class="booking-customer-name">${Utils.escapeHtml(b.customerName || 'Walk-in')}</div>
              <div class="booking-console-name">${Utils.consoleIcon(console_?.type)} ${Utils.escapeHtml(console_?.name || 'Unknown Console')}</div>
            </div>
          </div>
          ${badgeHTML}
        </div>
        <div class="booking-card-body">
          <div class="booking-info-item">
            <span class="booking-info-label">Date</span>
            <span class="booking-info-value">${Utils.formatDate(b.endTime || b.startTime)}</span>
          </div>
          <div class="booking-info-item">
            <span class="booking-info-label">Duration</span>
            <span class="booking-info-value">${ms ? Utils.formatTimeHHMMSS(ms) : '—'}</span>
          </div>
          <div class="booking-info-item">
            <span class="booking-info-label">Start</span>
            <span class="booking-info-value">${Utils.formatTimeOfDay(b.startTime)}</span>
          </div>
          <div class="booking-info-item">
            <span class="booking-info-label">End</span>
            <span class="booking-info-value">${Utils.formatTimeOfDay(b.endTime)}</span>
          </div>
        </div>
        ${(b.snacks || []).length ? `<div class="booking-card-body"><div style="font-weight:700;margin-bottom:6px">Snacks</div>${b.snacks.map(item => `<div class="invoice-row"><span class="label">${Utils.escapeHtml(item.name)} × ${Number(item.quantity || 0)}</span><span class="value">${currSym} ${Number(item.lineTotal || 0).toLocaleString('en-US',{maximumFractionDigits:0})}</span></div>`).join('')}<div class="invoice-row"><span class="label">Snack subtotal</span><span class="value">${currSym} ${Number(b.snacks.reduce((sum,item)=>sum+Number(item.lineTotal||0),0)).toLocaleString('en-US',{maximumFractionDigits:0})}</span></div></div>` : ''}
        <div class="booking-card-footer">
          <div class="booking-amount">${currSym} ${amt.toLocaleString('en-US',{maximumFractionDigits:0})}</div>
        </div>
      </div>`;
  }

  function bindEvents(page, bookings, consoleMap, currSym) {
    const searchEl = page.querySelector('#historySearch');
    const dateEl   = page.querySelector('#historyDateFilter');

    function applyFilters() {
      const q    = (searchEl?.value || '').toLowerCase();
      const when = dateEl?.value || '';
      const now  = Date.now();
      const today= new Date(); today.setHours(0,0,0,0); const todayMs = today.getTime();
      const weekMs  = todayMs - 7  * 86400000;
      const monthMs = todayMs - 30 * 86400000;

      page.querySelectorAll('.booking-card[data-booking-id]').forEach(card => {
        const custMatch = !q || (card.dataset.customer||'').includes(q) || (card.dataset.console||'').includes(q);
        const dateMs    = parseInt(card.dataset.ts || '0', 10);
        let dateMatch   = true;
        if (when === 'today') dateMatch = dateMs >= todayMs;
        else if (when === 'week')  dateMatch = dateMs >= weekMs;
        else if (when === 'month') dateMatch = dateMs >= monthMs;
        card.style.display = (custMatch && dateMatch) ? '' : 'none';
      });
    }

    searchEl?.addEventListener('input', applyFilters);
    dateEl?.addEventListener('change', applyFilters);
  }

  return { render };
})();
