/**
 * Gaming Studio Manager — Router (router.js)
 */
const Router = (() => {
  let currentPage = 'dashboard';

  const pages = ['dashboard', 'consoles', 'bookings', 'customers', 'pricing', 'billing', 'history', 'settings', 'backup', 'snacks'];

  const moduleMap = {
    dashboard: () => Dashboard.render(),
    consoles:  () => Consoles.render(),
    bookings:  () => Bookings.render(),
    customers: () => Customers.render(),
    pricing:   () => Pricing.render(),
    billing:   () => Billing.render(),
    history:   () => History.render(),
    settings:  () => Settings.render(),
    backup:    () => Backup.render(),
    snacks:    () => Snacks.render()
  };

  function navigate(page, pushState = true) {
    if (!pages.includes(page)) page = 'dashboard';
    if (page === currentPage) {
      closeSidebar();
      return;
    }
    currentPage = page;

    // Update page visibility
    pages.forEach(p => {
      const el = document.getElementById(`page-${p}`);
      if (el) el.classList.toggle('active', p === page);
    });

    // Update sidebar nav
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
      item.classList.toggle('active', item.dataset.page === page);
    });

    // Update bottom nav
    document.querySelectorAll('.bottom-nav-item[data-page]').forEach(item => {
      item.classList.toggle('active', item.dataset.page === page);
    });

    // Render module
    if (moduleMap[page]) {
      try { moduleMap[page](); }
      catch(e) { console.error(`Error rendering ${page}:`, e); }
    }

    // Push history
    if (pushState && history.pushState) {
      history.pushState({ page }, '', `#${page}`);
    }

    closeSidebar();
    window.scrollTo(0, 0);
  }

  function closeSidebar() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('sidebarOverlay')?.classList.remove('visible');
  }

  function init() {
    // Nav items
    document.querySelectorAll('[data-page]').forEach(el => {
      el.addEventListener('click', () => navigate(el.dataset.page));
    });

    // Browser back/forward
    window.addEventListener('popstate', e => {
      const page = (e.state && e.state.page) || location.hash.slice(1) || 'dashboard';
      navigate(page, false);
    });

    // Initial page from hash
    const hash = location.hash.slice(1);
    const startPage = pages.includes(hash) ? hash : 'dashboard';
    navigate(startPage, false);
  }

  function getCurrentPage() { return currentPage; }

  return { init, navigate, getCurrentPage };
})();
