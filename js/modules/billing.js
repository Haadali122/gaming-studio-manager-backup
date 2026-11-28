/**
 * Gaming Studio Manager — Billing Module
 */
const Billing = (() => {

  async function render() {
    const page = document.getElementById('page-billing');
    if (!page) return;
    page.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

    try {
      const [invoices, settings] = await Promise.all([DB.getAll('invoices'), DB.getAllSettings()]);
      const earnings = await DB.getEarnings();
      const currSym  = settings.currencySymbol || 'PKR';
      Utils.setCurrency(currSym, currSym);

      // Sort newest first
      const sorted = invoices.sort((a, b) => (b.paidAt || 0) - (a.paidAt || 0));

      page.innerHTML = buildBillingHTML(sorted, earnings, currSym);
      bindEvents(page, sorted, currSym);

    } catch (err) {
      page.innerHTML = `<div class="empty-state"><h3>Error loading billing</h3></div>`;
    }
  }

  function buildBillingHTML(invoices, earnings, currSym) {
    const earningsCardsHTML = `
      <div class="stats-grid" style="grid-template-columns:repeat(2,1fr);margin-bottom:20px;">
        <div class="stat-card green">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/>
            </svg>
          </div>
          <div class="stat-value" style="font-size:1.2rem">${currSym} ${formatNum(earnings.daily)}</div>
          <div class="stat-label">Today's Revenue</div>
        </div>
        <div class="stat-card orange">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
          </div>
          <div class="stat-value" style="font-size:1.2rem">${currSym} ${formatNum(earnings.weekly)}</div>
          <div class="stat-label">This Week</div>
        </div>
        <div class="stat-card purple">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
            </svg>
          </div>
          <div class="stat-value" style="font-size:1.2rem">${currSym} ${formatNum(earnings.monthly)}</div>
          <div class="stat-label">This Month</div>
        </div>
        <div class="stat-card cyan">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="12" y1="1" x2="12" y2="23"/>
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </div>
          <div class="stat-value" style="font-size:1.2rem">${currSym} ${formatNum(earnings.total)}</div>
          <div class="stat-label">All Time</div>
        </div>
      </div>`;

    // Weekly chart
    const chartHTML = buildWeeklyChart(invoices, currSym);

    const invoiceListHTML = invoices.length
      ? invoices.slice(0, 50).map(inv => buildInvoiceCard(inv, currSym)).join('')
      : `<div class="empty-state" style="padding:40px;">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
             <rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/>
           </svg>
           <h3>No invoices yet</h3>
           <p>Completed sessions will appear here.</p>
         </div>`;

    return `
      <div class="page-header">
        <div>
          <div class="page-title">Billing & Revenue</div>
          <div class="page-subtitle">${invoices.length} invoice${invoices.length !== 1 ? 's' : ''} total</div>
        </div>
        <button class="btn btn-secondary btn-sm" id="exportInvoicesBtn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Export CSV
        </button>
      </div>
      ${earningsCardsHTML}
      ${chartHTML}
      <div class="section-title" style="margin-bottom:12px;">Recent Invoices</div>
      <div id="invoiceList">${invoiceListHTML}</div>`;
  }

  function buildInvoiceCard(inv, currSym) {
    return `
      <div class="invoice-card">
        <div class="invoice-header">
          <div>
            <div class="invoice-id">${inv.invoiceNo || `INV-${inv.id}`}</div>
            <div style="font-size:0.85rem;font-weight:600;color:var(--text-primary);margin-top:2px;">
              ${Utils.escapeHtml(inv.customerName || 'Walk-in')}
            </div>
          </div>
          <div style="text-align:right;">
            <div class="invoice-date">${Utils.formatDateTime(inv.paidAt)}</div>
            <div style="font-size:1rem;font-weight:800;color:var(--green);margin-top:2px;">
              ${currSym} ${Number(inv.amount||0).toLocaleString('en-US',{maximumFractionDigits:0})}
            </div>
          </div>
        </div>
        <div class="invoice-body">
          <div class="invoice-row">
            <span class="label">Console</span>
            <span class="value">${Utils.escapeHtml(inv.consoleName || '—')}</span>
          </div>
          <div class="invoice-row">
            <span class="label">Start</span>
            <span class="value">${Utils.formatTimeOfDay(inv.startTime)}</span>
          </div>
          <div class="invoice-row">
            <span class="label">End</span>
            <span class="value">${Utils.formatTimeOfDay(inv.endTime)}</span>
          </div>
          <div class="invoice-row">
            <span class="label">Duration</span>
            <span class="value">${inv.durationMs ? Utils.formatTimeHHMMSS(inv.durationMs) : '—'}</span>
          </div>
          <div class="invoice-row">
            <span class="label">Rate</span>
            <span class="value">${currSym} ${Number(inv.ratePerHour||0).toLocaleString()}/hr</span>
          </div>
          <div class="invoice-row">
            <span class="label">Gaming charges</span>
            <span class="value">${currSym} ${Number(inv.gamingAmount ?? ((inv.amount || 0) - (inv.snackSubtotal || 0))).toLocaleString('en-US',{maximumFractionDigits:0})}</span>
          </div>
          ${(inv.snacks || []).length ? `<div style="margin:10px 0 4px;font-weight:700;font-size:0.82rem">Snacks</div>${inv.snacks.map(item => `<div class="invoice-row"><span class="label">${Utils.escapeHtml(item.name)} × ${Number(item.quantity || 0)}</span><span class="value">${currSym} ${Number(item.lineTotal || 0).toLocaleString('en-US',{maximumFractionDigits:0})}</span></div>`).join('')}<div class="invoice-row"><span class="label">Snack subtotal</span><span class="value">${currSym} ${Number(inv.snackSubtotal || 0).toLocaleString('en-US',{maximumFractionDigits:0})}</span></div>` : ''}
          <div class="invoice-row total">
            <span class="label">Total Paid</span>
            <span class="value">${currSym} ${Number(inv.amount||0).toLocaleString('en-US',{maximumFractionDigits:0})}</span>
          </div>
        </div>
      </div>`;
  }

  function buildWeeklyChart(invoices, currSym) {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      days.push({ date: d, label: d.toLocaleDateString('en-GB',{ weekday:'short' }), total: 0 });
    }

    invoices.forEach(inv => {
      if (!inv.paidAt) return;
      const invDate = new Date(inv.paidAt);
      invDate.setHours(0, 0, 0, 0);
      const day = days.find(d => d.date.getTime() === invDate.getTime());
      if (day) day.total += inv.amount || 0;
    });

    const maxVal = Math.max(...days.map(d => d.total), 1);

    const bars = days.map(d => {
      const pct = Math.round((d.total / maxVal) * 100);
      return `
        <div class="chart-bar-col">
          <div class="chart-bar" style="height:${pct}%;" title="${currSym} ${d.total.toLocaleString('en-US',{maximumFractionDigits:0})}"></div>
          <div class="chart-bar-label">${d.label}</div>
        </div>`;
    }).join('');

    return `
      <div class="earnings-chart-wrap" style="margin-bottom:20px;">
        <div class="card-header" style="margin-bottom:0;">
          <div class="card-title">Last 7 Days Revenue</div>
          <div style="font-size:0.8rem;color:var(--text-secondary)">Bar = daily earnings</div>
        </div>
        <div class="chart-bar-wrap">${bars}</div>
      </div>`;
  }

  function formatNum(n) {
    return Number(n||0).toLocaleString('en-US',{minimumFractionDigits:0,maximumFractionDigits:0});
  }

  function bindEvents(page, invoices, currSym) {
    page.querySelector('#exportInvoicesBtn')?.addEventListener('click', () => exportCSV(invoices, currSym));
  }

  function exportCSV(invoices, currSym) {
    if (!invoices.length) { Utils.toast('No invoices to export', 'info'); return; }
    const header = ['Invoice No', 'Customer', 'Console', 'Date', 'Start', 'End', 'Duration (min)', 'Gaming Amount', 'Snack Subtotal', 'Snack Items', `Total (${currSym})`];
    const rows = invoices.map(inv => [
      inv.invoiceNo || inv.id,
      inv.customerName || 'Walk-in',
      inv.consoleName || '',
      new Date(inv.paidAt || inv.endTime).toLocaleDateString('en-GB'),
      Utils.formatTimeOfDay(inv.startTime),
      Utils.formatTimeOfDay(inv.endTime),
      inv.durationMs ? Math.round(inv.durationMs / 60000) : '',
      (inv.gamingAmount ?? ((inv.amount || 0) - (inv.snackSubtotal || 0))).toFixed(2),
      (inv.snackSubtotal || 0).toFixed(2),
      (inv.snacks || []).map(x => `${x.name} x${x.quantity}`).join('; '),
      (inv.amount || 0).toFixed(2)
    ]);

    const csv = [header, ...rows].map(row => row.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url;
    a.download = `invoices_${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    Utils.toast('Invoices exported as CSV!', 'success');
  }

  return { render };
})();
