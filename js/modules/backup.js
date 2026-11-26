/**
 * Gaming Studio Manager — Backup & Restore Module
 */
const Backup = (() => {

  async function render() {
    const page = document.getElementById('page-backup');
    if (!page) return;

    const [consoles, bookings, customers, invoices, settings] = await Promise.all([
      DB.getAll('consoles'),
      DB.getAll('bookings'),
      DB.getAll('customers'),
      DB.getAll('invoices'),
      DB.getAllSettings()
    ]);

    const currSym = settings.currencySymbol || 'PKR';

    page.innerHTML = `
      <div class="page-header">
        <div class="page-title">Backup & Restore</div>
      </div>

      <!-- Summary -->
      <div class="settings-section" style="margin-bottom:16px;">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
          </svg>
          Current Data Summary
        </div>
        <div class="settings-row">
          <span class="settings-row-label">🎮 Consoles</span>
          <span class="text-accent fw-700">${consoles.length}</span>
        </div>
        <div class="settings-row">
          <span class="settings-row-label">📅 Total Bookings</span>
          <span class="text-accent fw-700">${bookings.length}</span>
        </div>
        <div class="settings-row">
          <span class="settings-row-label">👤 Customers</span>
          <span class="text-accent fw-700">${customers.length}</span>
        </div>
        <div class="settings-row">
          <span class="settings-row-label">🧾 Invoices</span>
          <span class="text-accent fw-700">${invoices.length}</span>
        </div>
        <div class="settings-row">
          <span class="settings-row-label">💰 Total Revenue</span>
          <span class="text-green fw-700">${currSym} ${invoices.reduce((s,i)=>s+(i.amount||0),0).toLocaleString('en-US',{maximumFractionDigits:0})}</span>
        </div>
      </div>

      <!-- Export -->
      <div class="settings-section" style="margin-bottom:16px;">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="7 10 12 15 17 10"/>
            <line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Export Backup
        </div>
        <div class="settings-row" style="flex-direction:column;align-items:flex-start;gap:8px;">
          <div class="settings-row-label">Download Full Backup</div>
          <div class="settings-row-desc">Downloads a JSON file containing all your data. Store it safely.</div>
          <button class="btn btn-primary" id="exportBackupBtn" style="margin-top:4px;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Download Backup (.json)
          </button>
        </div>
      </div>

      <!-- Import -->
      <div class="settings-section">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
          Restore from Backup
        </div>
        <div class="settings-row" style="flex-direction:column;align-items:flex-start;gap:8px;">
          <div class="settings-row-label">Import Backup File</div>
          <div class="settings-row-desc" style="color:var(--orange);">
            ⚠️ Restoring will replace ALL current data. Make sure to export a backup first.
          </div>
          <div style="display:flex;gap:12px;align-items:center;margin-top:4px;flex-wrap:wrap;">
            <label class="btn btn-secondary" style="cursor:pointer;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="17 8 12 3 7 8"/>
                <line x1="12" y1="3" x2="12" y2="15"/>
              </svg>
              Choose Backup File
              <input type="file" id="importFileInput" accept=".json" style="display:none;">
            </label>
            <span id="importFileName" style="font-size:0.82rem;color:var(--text-secondary);">No file selected</span>
          </div>
          <button class="btn btn-danger" id="importBackupBtn" disabled style="margin-top:4px;">Restore from Backup</button>
        </div>
      </div>

      <!-- Auto-backup info -->
      <div class="card mt-16">
        <div class="card-header">
          <div class="card-title">💡 Backup Tips</div>
        </div>
        <ul style="color:var(--text-secondary);font-size:0.85rem;line-height:1.9;padding-left:20px;">
          <li>Export backup regularly (daily or weekly recommended).</li>
          <li>Store backup files in Google Drive, OneDrive or email them to yourself.</li>
          <li>Backup file is a plain JSON file — human-readable.</li>
          <li>Restore replaces all data; it does NOT merge.</li>
          <li>Your data never leaves this device — no cloud, no servers.</li>
        </ul>
      </div>`;

    bindEvents(page);
  }

  function bindEvents(page) {
    // Export
    page.querySelector('#exportBackupBtn')?.addEventListener('click', exportBackup);

    // File selection
    const fileInput    = page.querySelector('#importFileInput');
    const fileNameEl   = page.querySelector('#importFileName');
    const importBtn    = page.querySelector('#importBackupBtn');

    fileInput?.addEventListener('change', e => {
      const file = e.target.files?.[0];
      if (file) {
        fileNameEl.textContent = file.name;
        importBtn.disabled = false;
      } else {
        fileNameEl.textContent = 'No file selected';
        importBtn.disabled = true;
      }
    });

    importBtn?.addEventListener('click', () => importBackup(fileInput));
  }

  async function exportBackup() {
    try {
      const data = await DB.exportAll();
      const json = JSON.stringify(data, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `gsm_backup_${new Date().toISOString().slice(0,10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      await DB.logActivity('console', 'Backup exported', new Date().toLocaleDateString());
      Utils.toast('Backup exported successfully!', 'success');
    } catch (err) {
      Utils.toast('Export failed: ' + err.message, 'error');
    }
  }

  async function importBackup(fileInput) {
    const file = fileInput?.files?.[0];
    if (!file) { Utils.toast('Please select a backup file first', 'warning'); return; }

    const yes = await Utils.confirm(
      'This will replace ALL your current data with the backup. This cannot be undone. Continue?',
      'Restore from Backup'
    );
    if (!yes) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      // Basic validation
      if (!data.consoles && !data.bookings && !data.customers) {
        Utils.toast('Invalid backup file. Expected GSManager backup JSON.', 'error');
        return;
      }

      await DB.importAll(data);
      await DB.logActivity('console', 'Backup restored', file.name);
      Utils.toast('Backup restored successfully! Reloading…', 'success', 3000);
      setTimeout(() => location.reload(), 2000);

    } catch (err) {
      Utils.toast('Restore failed: ' + err.message, 'error');
    }
  }

  return { render };
})();
