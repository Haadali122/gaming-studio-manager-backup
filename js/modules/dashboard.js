/**
 * Gaming Studio Manager — Dashboard Module
 */
const Dashboard = (() => {
  let miniTimerInterval = null;

  async function render() {
    const page = document.getElementById('page-dashboard');
    if (!page) return;

    page.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

    try {
      const [consoles, bookings, customers, settings, earnings, activity] = await Promise.all([
        DB.getAll('consoles'),
        DB.getAll('bookings'),
        DB.getAll('customers'),
        DB.getAllSettings(),
        DB.getEarnings(),
        DB.getRecentActivity(10)
      ]);

      const studioName    = settings.studioName    || 'My Gaming Studio';
      const currencySymbol= settings.currencySymbol || 'PKR';
      Utils.setCurrency(currencySymbol, currencySymbol);

      const activeBookings   = bookings.filter(b => b.status === 'active');
      const availableConsoles= consoles.filter(c => c.status === 'available').length;
      const occupiedConsoles = consoles.filter(c => c.status === 'occupied').length;
      const totalCustomers   = customers.length;

      page.innerHTML = buildDashboardHTML(
        studioName, settings, consoles, activeBookings,
        availableConsoles, occupiedConsoles, totalCustomers,
        earnings, activity
      );

      bindEvents(page, consoles, activeBookings);
      startClockRefresh();
      refreshBookingBadge(activeBookings.length);
      refreshConsoleBadge(consoles.length);

    } catch (err) {
      console.error(err);
      page.innerHTML = `<div class="empty-state"><h3>Error loading dashboard</h3><p>${err.message}</p></div>`;
    }
  }

  function buildDashboardHTML(studioName, settings, consoles, activeBookings, available, occupied, totalCustomers, earnings, activity) {
    const currSym = settings.currencySymbol || 'PKR';

    const statsHTML = `
      <div class="stats-grid">
        <div class="stat-card purple" data-nav="consoles">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="6" width="20" height="12" rx="2"/>
              <circle cx="8" cy="12" r="2"/>
              <line x1="12" y1="10" x2="12" y2="14"/><line x1="10" y1="12" x2="14" y2="12"/>
            </svg>
          </div>
          <div class="stat-value">${consoles.length}</div>
          <div class="stat-label">Total Consoles</div>
        </div>
        <div class="stat-card green" data-nav="consoles">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
          </div>
          <div class="stat-value">${activeBookings.length}</div>
          <div class="stat-label">Active Sessions</div>
        </div>
        <div class="stat-card orange" data-nav="consoles">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </div>
          <div class="stat-value">${available}</div>
          <div class="stat-label">Available</div>
        </div>
        <div class="stat-card pink" data-nav="customers">
          <div class="stat-card-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
            </svg>
          </div>
          <div class="stat-value">${totalCustomers}</div>
          <div class="stat-label">Customers</div>
        </div>
      </div>
    `;

    const earningsHTML = `
      <div class="section-title">Earnings Overview</div>
      <div class="earnings-row">
        <div class="earning-item" data-nav="billing">
          <div class="earning-period">Today</div>
          <div class="earning-amount">${currSym} ${formatNum(earnings.daily)}</div>
        </div>
        <div class="earning-item" data-nav="history">
          <div class="earning-period">This Week</div>
          <div class="earning-amount">${currSym} ${formatNum(earnings.weekly)}</div>
        </div>
        <div class="earning-item" data-nav="history">
          <div class="earning-period">This Month</div>
          <div class="earning-amount">${currSym} ${formatNum(earnings.monthly)}</div>
        </div>
      </div>
    `;

    const quickActionsHTML = `
      <div class="section-title">Quick Actions</div>
      <div class="quick-actions">
        <button class="quick-action-btn primary-action" id="qaNewBooking">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="4" width="18" height="18" rx="2"/>
            <line x1="12" y1="8" x2="12" y2="16"/>
            <line x1="8" y1="12" x2="16" y2="12"/>
          </svg>
          New Booking
        </button>
        <button class="quick-action-btn" id="qaAddConsole">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="2" y="6" width="20" height="12" rx="2"/>
            <line x1="12" y1="10" x2="12" y2="14"/>
            <line x1="10" y1="12" x2="14" y2="12"/>
          </svg>
          Add Console
        </button>
        <button class="quick-action-btn" id="qaAddCustomer">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
            <circle cx="8.5" cy="7" r="4"/>
            <line x1="20" y1="8" x2="20" y2="14"/>
            <line x1="23" y1="11" x2="17" y2="11"/>
          </svg>
          Add Customer
        </button>
        <button class="quick-action-btn" id="qaViewHistory">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="12 8 12 12 14 14"/>
            <path d="M3.05 11a9 9 0 1 0 .5-4.5"/>
            <polyline points="3 3 3 7 7 7"/>
          </svg>
          History
        </button>
      </div>
    `;

    const consolesStatusHTML = buildConsolesStatusHTML(consoles, activeBookings);

    const activityHTML = buildActivityHTML(activity);

    return `
      <div class="dashboard-welcome">
        <div class="welcome-greeting">${Utils.greeting()}</div>
        <div class="welcome-title">Welcome to <span>${Utils.escapeHtml(studioName)}</span></div>
        <div class="welcome-date" id="dashDate">${Utils.todayString()}</div>
      </div>
      ${statsHTML}
      ${earningsHTML}
      ${quickActionsHTML}
      ${consolesStatusHTML}
      ${activityHTML}
    `;
  }

  function buildConsolesStatusHTML(consoles, activeBookings) {
    if (!consoles.length) {
      return `
        <div class="section-title">Console Status</div>
        <div class="empty-state" style="padding:30px;">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <rect x="2" y="6" width="20" height="12" rx="2"/>
            <circle cx="8" cy="12" r="2"/>
            <line x1="12" y1="10" x2="12" y2="14"/>
            <line x1="10" y1="12" x2="14" y2="12"/>
          </svg>
          <h3>No consoles added yet</h3>
          <p>Go to Consoles to add your first gaming console.</p>
        </div>`;
    }

    const bookingMap = {};
    activeBookings.forEach(b => { bookingMap[b.consoleId] = b; });

    const cards = consoles.map(c => {
      const booking    = bookingMap[c.id];
      const isExpired  = Boolean(c.status === 'expired' || (booking && booking.endTime && Date.now() >= booking.endTime));
      const statusClass= isExpired ? 'expired' : (c.status || 'available');
      const icon       = Utils.consoleIcon(c.type);
      let timerHTML    = '';
      if (booking && booking.endTime) {
        const remaining = booking.endTime - Date.now();
        if (remaining <= 0) {
          timerHTML = `
            <span class="badge badge-expired" style="margin-bottom:4px;">TIME EXPIRED</span>
            <div class="console-timer-mini" data-booking-id="${booking.id}" data-end="${booking.endTime}">+${Utils.formatTime(Math.abs(remaining))}</div>`;
        } else {
          timerHTML = `<div class="console-timer-mini" data-booking-id="${booking.id}" data-end="${booking.endTime}">${Utils.formatTime(remaining)}</div>`;
        }
      } else if (c.status === 'occupied') {
        timerHTML = `<span class="badge badge-occupied">In Use</span>`;
      } else if (c.status === 'expired') {
        timerHTML = `<span class="badge badge-expired">TIME EXPIRED</span>`;
      }

      return `
        <div class="console-status-card ${statusClass}" data-nav="consoles">
          <span class="console-status-icon">${icon}</span>
          <div class="console-status-name">${Utils.escapeHtml(c.name)}</div>
          <div class="console-status-type">${Utils.consoleTypeLabel(c.type)}</div>
          ${timerHTML || `<span class="badge badge-${statusClass}">${Utils.capitalize(statusClass)}</span>`}
        </div>`;
    }).join('');

    return `
      <div class="section-title">Console Status</div>
      <div class="console-status-grid" id="dashConsoleGrid">${cards}</div>`;
  }

  function buildActivityHTML(activity) {
    if (!activity.length) {
      return `
        <div class="section-title">Recent Activity</div>
        <div class="empty-state" style="padding:20px;">
          <p>No activity yet. Start by adding a console or booking.</p>
        </div>`;
    }

    const typeConfig = {
      booking:  { cls: 'booking',  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>` },
      payment:  { cls: 'payment',  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>` },
      console:  { cls: 'console',  icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/></svg>` },
      customer: { cls: 'customer', icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>` }
    };

    const items = activity.map(a => {
      const cfg = typeConfig[a.type] || typeConfig.booking;
      return `
        <div class="activity-item">
          <div class="activity-dot ${cfg.cls}">${cfg.icon}</div>
          <div class="activity-info">
            <div class="activity-title">${Utils.escapeHtml(a.title)}</div>
            ${a.subtitle ? `<div class="activity-sub">${Utils.escapeHtml(a.subtitle)}</div>` : ''}
          </div>
          <div class="activity-time">${Utils.timeAgo(a.createdAt)}</div>
        </div>`;
    }).join('');

    return `
      <div class="section-title">Recent Activity</div>
      <div class="activity-list">${items}</div>`;
  }

  function formatNum(n) {
    return Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  }

  function bindEvents(page, consoles, activeBookings) {
    // Quick action buttons
    page.querySelector('#qaNewBooking')?.addEventListener('click', () => Router.navigate('bookings'));
    page.querySelector('#qaAddConsole')?.addEventListener('click', () => {
      Router.navigate('consoles');
      setTimeout(() => Consoles.openAddModal(), 300);
    });
    page.querySelector('#qaAddCustomer')?.addEventListener('click', () => {
      Router.navigate('customers');
      setTimeout(() => Customers.openAddModal(), 300);
    });
    page.querySelector('#qaViewHistory')?.addEventListener('click', () => Router.navigate('history'));

    // Stat cards & console status cards → navigate
    page.querySelectorAll('[data-nav]').forEach(el => {
      el.addEventListener('click', () => Router.navigate(el.dataset.nav));
    });

    // Mini timers on status grid
    startMiniTimers(page);
  }

  function startMiniTimers(page) {
    if (miniTimerInterval) {
      clearInterval(miniTimerInterval);
      miniTimerInterval = null;
    }
    const timerEls = page.querySelectorAll('.console-timer-mini[data-end]');
    if (!timerEls.length) return;

    miniTimerInterval = setInterval(() => {
      timerEls.forEach(el => {
        const end       = parseInt(el.dataset.end);
        const remaining = end - Date.now();
        if (remaining > 0) {
          el.textContent = Utils.formatTime(remaining);
        } else {
          el.textContent = `+${Utils.formatTime(Math.abs(remaining))}`;
          el.style.color = '#ffffff';
          el.style.background = '#d32f2f';
        }
      });
    }, 1000);
  }

  function startClockRefresh() {
    const clockEl = document.getElementById('headerClock');
    if (!clockEl) return;
    const tick = () => { clockEl.textContent = Utils.clockString(); };
    tick();
    if (window._clockInterval) clearInterval(window._clockInterval);
    window._clockInterval = setInterval(tick, 1000);
  }

  function refreshBookingBadge(count) {
    const badge = document.getElementById('bookingBadge');
    if (badge) {
      badge.textContent = count;
      badge.classList.toggle('active-badge', count > 0);
    }
  }

  function refreshConsoleBadge(count) {
    const badge = document.getElementById('consoleBadge');
    if (badge) badge.textContent = count;
  }

  return { render, refreshBookingBadge, refreshConsoleBadge };
})();
