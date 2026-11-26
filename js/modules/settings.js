/**
 * Gaming Studio Manager — Settings Module
 */
const Settings = (() => {

  async function render() {
    const page = document.getElementById('page-settings');
    if (!page) return;

    const settings = await DB.getAllSettings();
    page.innerHTML = buildSettingsHTML(settings);
    bindEvents(page, settings);
  }

  function buildSettingsHTML(s) {
    const studioName    = s.studioName    || 'My Gaming Studio';
    const currency      = s.currencySymbol|| 'PKR';
    const alarmEnabled  = s.alarmEnabled !== undefined ? Boolean(s.alarmEnabled) : (s.soundEnabled !== false);
    const alarmVolume   = !isNaN(Number(s.alarmVolume)) ? Math.min(100, Math.max(0, Number(s.alarmVolume))) : 80;
    const autoRefresh   = s.autoRefresh  !== false;
    const timerWarning  = s.timerWarning || 5; // minutes before end

    return `
      <div class="page-header">
        <div class="page-title">Settings</div>
      </div>

      <!-- Studio Info -->
      <div class="settings-section">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>
          </svg>
          Studio Information
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Studio Name</div>
            <div class="settings-row-desc">Shown on dashboard and reports</div>
          </div>
          <input type="text" class="form-control" id="settingStudioName" value="${Utils.escapeHtml(studioName)}" style="width:200px;text-align:right;" maxlength="50">
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Currency Symbol</div>
            <div class="settings-row-desc">Displayed on all prices and invoices</div>
          </div>
          <input type="text" class="form-control" id="settingCurrency" value="${Utils.escapeHtml(currency)}" style="width:80px;text-align:right;" maxlength="8">
        </div>
        <div style="padding:12px 16px;">
          <button class="btn btn-primary btn-sm" id="saveStudioInfo">Save Studio Info</button>
        </div>
      </div>

      <!-- Timer Settings -->
      <div class="settings-section">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
          </svg>
          Timer &amp; Expiration Alarm
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Session Expiration Alarm</div>
            <div class="settings-row-desc">Play repeating alarm sound when a timed session expires</div>
          </div>
          <div class="toggle-switch ${alarmEnabled ? 'on' : ''}" id="toggleAlarmEnabled" role="switch" aria-checked="${alarmEnabled}" tabindex="0"></div>
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Alarm Volume</div>
            <div class="settings-row-desc">Adjust volume of the local expiration alarm</div>
          </div>
          <div class="volume-control-wrap">
            <input type="range" class="range-slider" id="settingAlarmVolume" min="0" max="100" step="5" value="${alarmVolume}" aria-label="Alarm Volume">
            <span class="volume-value" id="alarmVolumeValue">${alarmVolume}%</span>
            <button type="button" class="btn btn-secondary btn-sm" id="testAlarmBtn">Test</button>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Warning Before Expiry</div>
            <div class="settings-row-desc">Show warning when session is about to end</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <input type="number" class="form-control" id="settingWarning" value="${timerWarning}" style="width:70px;text-align:center;" min="1" max="30">
            <span style="color:var(--text-secondary);font-size:0.82rem;">min</span>
          </div>
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Auto-refresh Dashboard</div>
            <div class="settings-row-desc">Refresh stats automatically every 60 seconds</div>
          </div>
          <div class="toggle-switch ${autoRefresh ? 'on' : ''}" id="toggleAutoRefresh" role="switch" tabindex="0"></div>
        </div>
        <div style="padding:12px 16px;">
          <button class="btn btn-primary btn-sm" id="saveTimerSettings">Save Timer Settings</button>
        </div>
      </div>

      <!-- Appearance -->
      <div class="settings-section">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
          </svg>
          Accent Color
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Theme Color</div>
            <div class="settings-row-desc">Choose your preferred accent color</div>
          </div>
          <div class="color-picker-row" id="colorPicker">
            ${buildColorSwatches(s.accentColor || '#6c63ff')}
          </div>
        </div>
      </div>

      <!-- App Info -->
      <div class="settings-section">
        <div class="settings-section-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="10"/>
            <line x1="12" y1="8" x2="12" y2="12"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          About
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Gaming Studio Manager</div>
            <div class="settings-row-desc">Version 1.0.0 · Offline-ready PWA</div>
          </div>
          <span class="badge badge-available">PWA</span>
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Storage</div>
            <div class="settings-row-desc">All data stored locally on your device</div>
          </div>
          <span class="text-muted fs-sm">IndexedDB</span>
        </div>
        <div class="settings-row">
          <div class="settings-row-left">
            <div class="settings-row-label">Clear All Data</div>
            <div class="settings-row-desc" style="color:var(--red)">Permanently delete all app data</div>
          </div>
          <button class="btn btn-danger btn-sm" id="clearDataBtn">Clear Data</button>
        </div>
      </div>`;
  }

  function buildColorSwatches(selected) {
    const colors = [
      '#6c63ff','#e040fb','#00bcd4','#4caf50','#ff9800','#f44336','#2196f3','#ff5722'
    ];
    return colors.map(c => `
      <div class="color-swatch ${c === selected ? 'selected' : ''}"
           style="background:${c};"
           data-color="${c}"
           title="${c}"></div>`).join('');
  }

  function bindEvents(page, settings) {
    // Save studio info
    page.querySelector('#saveStudioInfo')?.addEventListener('click', async () => {
      const name = page.querySelector('#settingStudioName').value.trim();
      const curr = page.querySelector('#settingCurrency').value.trim() || 'PKR';
      if (!name) { Utils.toast('Studio name cannot be empty', 'warning'); return; }
      await DB.setSetting('studioName', name);
      await DB.setSetting('currencySymbol', curr);
      document.getElementById('studioNameDisplay').textContent = name;
      Utils.setCurrency(curr, curr);
      Utils.toast('Studio info saved!', 'success');
    });

    // Session Expiration Alarm toggle
    let alarmEnabled = settings.alarmEnabled !== undefined ? Boolean(settings.alarmEnabled) : (settings.soundEnabled !== false);
    const toggleAlarm = page.querySelector('#toggleAlarmEnabled');
    toggleAlarm?.addEventListener('click', async () => {
      alarmEnabled = !alarmEnabled;
      toggleAlarm.classList.toggle('on', alarmEnabled);
      toggleAlarm.setAttribute('aria-checked', String(alarmEnabled));
      await DB.setSetting('alarmEnabled', alarmEnabled);
      await DB.setSetting('soundEnabled', alarmEnabled);
      if (typeof AlarmManager !== 'undefined') {
        AlarmManager.unlockAudio();
        await AlarmManager.updateSettings({ alarmEnabled });
      }
      Utils.toast(`Expiration alarm ${alarmEnabled ? 'enabled' : 'disabled'}`, 'info');
    });

    // Alarm Volume slider
    const volSlider = page.querySelector('#settingAlarmVolume');
    const volLabel  = page.querySelector('#alarmVolumeValue');
    volSlider?.addEventListener('input', () => {
      if (volLabel) volLabel.textContent = `${volSlider.value}%`;
      if (typeof AlarmManager !== 'undefined') {
        AlarmManager.updateSettings({ alarmVolume: Number(volSlider.value) });
      }
    });
    volSlider?.addEventListener('change', async () => {
      const vol = Number(volSlider.value);
      await DB.setSetting('alarmVolume', vol);
      if (typeof AlarmManager !== 'undefined') {
        await AlarmManager.updateSettings({ alarmVolume: vol });
      }
      Utils.toast(`Alarm volume set to ${vol}%`, 'success');
    });

    // Test Alarm button
    page.querySelector('#testAlarmBtn')?.addEventListener('click', () => {
      const vol = Number(volSlider?.value ?? 80);
      if (typeof AlarmManager !== 'undefined') {
        AlarmManager.testAlarm(vol);
      }
      Utils.toast(vol > 0 ? 'Playing test alarm chime…' : 'Alarm volume is 0%', vol > 0 ? 'info' : 'warning');
    });

    // Auto-refresh toggle
    let autoRefresh = settings.autoRefresh !== false;
    const toggleAutoRefresh = page.querySelector('#toggleAutoRefresh');
    toggleAutoRefresh?.addEventListener('click', async () => {
      autoRefresh = !autoRefresh;
      toggleAutoRefresh.classList.toggle('on', autoRefresh);
      await DB.setSetting('autoRefresh', autoRefresh);
      Utils.toast(`Auto-refresh ${autoRefresh ? 'enabled' : 'disabled'}`, 'info');
    });

    // Timer warning
    page.querySelector('#saveTimerSettings')?.addEventListener('click', async () => {
      const warn = parseInt(page.querySelector('#settingWarning').value) || 5;
      const vol  = Number(volSlider?.value ?? 80);
      await DB.setSetting('timerWarning', warn);
      await DB.setSetting('autoRefresh', autoRefresh);
      await DB.setSetting('alarmEnabled', alarmEnabled);
      await DB.setSetting('soundEnabled', alarmEnabled);
      await DB.setSetting('alarmVolume', vol);
      if (typeof AlarmManager !== 'undefined') {
        await AlarmManager.updateSettings({ alarmEnabled, alarmVolume: vol });
      }
      Utils.toast('Timer & alarm settings saved!', 'success');
    });

    // Color swatches
    page.querySelectorAll('.color-swatch').forEach(sw => {
      sw.addEventListener('click', async () => {
        page.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
        sw.classList.add('selected');
        const color = sw.dataset.color;
        document.documentElement.style.setProperty('--accent', color);
        document.documentElement.style.setProperty('--accent-dark', color);
        await DB.setSetting('accentColor', color);
        Utils.toast('Accent color updated!', 'success');
      });
    });

    // Clear Data
    page.querySelector('#clearDataBtn')?.addEventListener('click', async () => {
      const yes = await Utils.confirm(
        'This will permanently delete ALL data including consoles, bookings, customers and invoices. Are you absolutely sure?',
        '⚠️ Clear All Data'
      );
      if (!yes) return;
      const yes2 = await Utils.confirm('Last warning: This cannot be undone!', 'Confirm Clear All Data');
      if (!yes2) return;
      for (const store of ['consoles','bookings','customers','invoices','activity']) {
        await DB.clear(store);
      }
      Utils.toast('All data cleared.', 'info', 4000);
      setTimeout(() => Router.navigate('dashboard'), 500);
    });
  }

  return { render };
})();
