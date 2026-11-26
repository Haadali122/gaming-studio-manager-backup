/**
 * Gaming Studio Manager — Pricing Module
 */
const Pricing = (() => {

  async function render() {
    const page = document.getElementById('page-pricing');
    if (!page) return;

    const [consoles, settings] = await Promise.all([DB.getAll('consoles'), DB.getAllSettings()]);
    const currSym = settings.currencySymbol || 'PKR';

    page.innerHTML = `
      <div class="page-header">
        <div>
          <div class="page-title">Hourly Pricing</div>
          <div class="page-subtitle">Set and manage rates for each console</div>
        </div>
      </div>

      <div class="settings-section">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="1" x2="12" y2="23"/>
            <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
          </svg>
          Console Rates (${currSym}/hour)
        </div>
        ${consoles.length ? consoles.map(c => buildRateRow(c, currSym)).join('') :
          `<div style="padding:24px;text-align:center;color:var(--text-muted)">No consoles yet. Add consoles first.</div>`}
      </div>

      ${consoles.length ? `
        <div class="card mt-16">
          <div class="card-header">
            <div class="card-title">Bulk Update Rates</div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Select Console Type</label>
              <select class="form-control" id="bulkType">
                <option value="">All Consoles</option>
                <option value="ps5">PS5</option>
                <option value="ps4">PS4</option>
                <option value="pc">Gaming PC</option>
                <option value="xbox">Xbox</option>
                <option value="nintendo">Nintendo</option>
                <option value="vr">VR</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">New Hourly Rate (${currSym})</label>
              <input type="number" class="form-control" id="bulkRate" placeholder="Enter rate" min="0">
            </div>
          </div>
          <button class="btn btn-primary" id="applyBulkRate">Apply Bulk Rate</button>
        </div>` : ''}
    `;

    bindPricingEvents(page, consoles, currSym);
  }

  function buildRateRow(c, currSym) {
    return `
      <div class="settings-row">
        <div class="settings-row-left">
          <div class="settings-row-label">${Utils.consoleIcon(c.type)} ${Utils.escapeHtml(c.name)}</div>
          <div class="settings-row-desc">${Utils.consoleTypeLabel(c.type)}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:0.82rem;color:var(--text-muted)">${currSym}</span>
          <input type="number" class="form-control" style="width:100px;text-align:right;"
            data-console-id="${c.id}"
            value="${c.ratePerHour || 0}" min="0" step="0.01" aria-label="Rate for ${Utils.escapeHtml(c.name)}">
          <button class="btn btn-sm btn-primary save-rate-btn" data-console-id="${c.id}">Save</button>
        </div>
      </div>`;
  }

  function bindPricingEvents(page, consoles, currSym) {
    page.querySelectorAll('.save-rate-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const consoleId = parseInt(btn.dataset.consoleId);
        const input     = page.querySelector(`input[data-console-id="${consoleId}"]`);
        const rate      = parseFloat(input?.value);
        if (isNaN(rate) || rate < 0) { Utils.toast('Enter a valid rate', 'warning'); return; }
        const console_  = consoles.find(c => c.id === consoleId);
        if (!console_) return;
        await DB.put('consoles', { ...console_, ratePerHour: rate, updatedAt: Date.now() });
        await DB.logActivity('console', `Rate updated: ${console_.name}`, `${currSym} ${rate}/hr`);
        Utils.toast(`Rate updated for ${console_.name}!`, 'success');
      });
    });

    page.querySelector('#applyBulkRate')?.addEventListener('click', async () => {
      const type    = page.querySelector('#bulkType')?.value;
      const rate    = parseFloat(page.querySelector('#bulkRate')?.value);
      if (isNaN(rate) || rate < 0) { Utils.toast('Enter a valid rate', 'warning'); return; }
      const targets = type ? consoles.filter(c => c.type === type) : consoles;
      if (!targets.length) { Utils.toast('No consoles match', 'info'); return; }
      for (const c of targets) {
        await DB.put('consoles', { ...c, ratePerHour: rate, updatedAt: Date.now() });
      }
      Utils.toast(`Updated ${targets.length} console(s) to ${currSym} ${rate}/hr`, 'success');
      render();
    });
  }

  return { render };
})();
