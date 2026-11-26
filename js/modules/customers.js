/**
 * Gaming Studio Manager — Customers Module
 */
const Customers = (() => {

  async function render() {
    const page = document.getElementById('page-customers');
    if (!page) return;
    page.innerHTML = `<div class="loading-state"><div class="spinner"></div></div>`;

    try {
      const [customers, invoices] = await Promise.all([DB.getAll('customers'), DB.getAll('invoices')]);

      // Add spend totals
      const spendMap = {};
      invoices.forEach(inv => {
        if (inv.customerId) spendMap[inv.customerId] = (spendMap[inv.customerId] || 0) + (inv.amount || 0);
      });

      const settings = await DB.getAllSettings();
      const currSym  = settings.currencySymbol || 'PKR';

      page.innerHTML = buildPageHTML(customers, spendMap, currSym);
      bindEvents(page, customers, settings);

    } catch (err) {
      page.innerHTML = `<div class="empty-state"><h3>Error loading customers</h3><p>${err.message}</p></div>`;
    }
  }

  function buildPageHTML(customers, spendMap, currSym) {
    const cards = customers.length
      ? customers.map(c => buildCustomerCard(c, spendMap[c.id] || 0, currSym)).join('')
      : `<div class="empty-state">
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
             <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>
             <path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>
           </svg>
           <h3>No customers yet</h3>
           <p>Add your first customer to track booking history.</p>
         </div>`;

    return `
      <div class="page-header">
        <div>
          <div class="page-title">Customers</div>
          <div class="page-subtitle">${customers.length} customer${customers.length !== 1 ? 's' : ''} registered</div>
        </div>
        <button class="btn btn-primary" id="addCustomerBtn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add Customer
        </button>
      </div>
      <div class="search-bar">
        <div class="search-input-wrap">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input type="search" class="form-control" id="customerSearch" placeholder="Search by name or phone…">
        </div>
      </div>
      <div class="customer-list" id="customerList">${cards}</div>`;
  }

  function buildCustomerCard(c, totalSpent, currSym) {
    const avatarColor = `hsl(${((c.name||'').charCodeAt(0)||65) * 137}deg, 60%, 50%)`;
    return `
      <div class="customer-card" data-customer-id="${c.id}">
        <div class="customer-avatar" style="background:${avatarColor}">${Utils.initials(c.name)}</div>
        <div class="customer-info">
          <div class="customer-name">${Utils.escapeHtml(c.name)}</div>
          <div class="customer-phone">${c.phone ? '📱 ' + Utils.escapeHtml(c.phone) : 'No phone'}</div>
          <div class="customer-stats">
            🎮 ${c.bookingCount || 0} sessions &nbsp;·&nbsp;
            💰 ${currSym} ${totalSpent.toLocaleString('en-US',{maximumFractionDigits:0})} total spent
            ${c.lastVisit ? '&nbsp;·&nbsp; Last: ' + Utils.formatDate(c.lastVisit) : ''}
          </div>
        </div>
        <div class="customer-actions">
          <button class="btn-icon" data-action="edit" data-customer-id="${c.id}" title="Edit">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn-icon" data-action="delete" data-customer-id="${c.id}" title="Delete">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6l-1 14H6L5 6"/>
            </svg>
          </button>
        </div>
      </div>`;
  }

  function bindEvents(page, customers, settings) {
    page.querySelector('#addCustomerBtn').addEventListener('click', openAddModal);

    // Search
    page.querySelector('#customerSearch').addEventListener('input', e => {
      const q = e.target.value.toLowerCase();
      page.querySelectorAll('.customer-card').forEach(card => {
        const id = parseInt(card.dataset.customerId);
        const c  = customers.find(x => x.id === id);
        const match = !q || (c?.name||'').toLowerCase().includes(q) || (c?.phone||'').includes(q);
        card.style.display = match ? '' : 'none';
      });
    });

    // Action delegation
    page.querySelector('#customerList').addEventListener('click', async e => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action     = btn.dataset.action;
      const customerId = parseInt(btn.dataset.customerId);
      const customer   = customers.find(c => c.id === customerId);
      if (action === 'edit')   openEditModal(customer);
      if (action === 'delete') await handleDelete(customer);
    });
  }

  function buildCustomerForm(c = null) {
    return `
      <form id="customerForm">
        <div class="form-group">
          <label class="form-label">Full Name *</label>
          <input type="text" class="form-control" id="custName" placeholder="e.g. Ahmed Khan" value="${c ? Utils.escapeHtml(c.name) : ''}" maxlength="60">
          <div class="form-error" id="custNameError" style="display:none;">Name is required</div>
        </div>
        <div class="form-group">
          <label class="form-label">Phone Number</label>
          <input type="tel" class="form-control" id="custPhone" placeholder="e.g. 03001234567" value="${c ? Utils.escapeHtml(c.phone || '') : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Email (optional)</label>
          <input type="email" class="form-control" id="custEmail" placeholder="e.g. ahmed@email.com" value="${c ? Utils.escapeHtml(c.email || '') : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Notes (optional)</label>
          <input type="text" class="form-control" id="custNotes" placeholder="Preferred console, etc." value="${c ? Utils.escapeHtml(c.notes || '') : ''}" maxlength="100">
        </div>
      </form>`;
  }

  function openAddModal() {
    Utils.openModal('Add Customer', buildCustomerForm(), `
      <button class="btn btn-ghost" id="cancelCust">Cancel</button>
      <button class="btn btn-primary" id="saveCustBtn">Save Customer</button>`);
    bindCustFormEvents(null);
  }

  function openEditModal(c) {
    Utils.openModal('Edit Customer', buildCustomerForm(c), `
      <button class="btn btn-ghost" id="cancelCust">Cancel</button>
      <button class="btn btn-primary" id="saveCustBtn">Save Changes</button>`);
    bindCustFormEvents(c);
  }

  function bindCustFormEvents(existing) {
    document.getElementById('customerForm')?.addEventListener('submit', e => {
      e.preventDefault();
      saveCustomer(existing);
    });
    document.getElementById('cancelCust').addEventListener('click', Utils.closeModal);
    document.getElementById('saveCustBtn').addEventListener('click', () => saveCustomer(existing));
  }

  async function saveCustomer(existing) {
    const name  = document.getElementById('custName').value.trim();
    const phone = document.getElementById('custPhone').value.trim();
    const email = document.getElementById('custEmail').value.trim();
    const notes = document.getElementById('custNotes').value.trim();

    if (!name) {
      document.getElementById('custNameError').style.display = '';
      return;
    }

    const saveBtn = document.getElementById('saveCustBtn');
    if (saveBtn) { saveBtn.disabled = true; }

    try {
      if (existing) {
        await DB.put('customers', { ...existing, name, phone, email, notes, updatedAt: Date.now() });
        await DB.logActivity('customer', `Customer updated: ${name}`);
        Utils.toast(`${name} updated!`, 'success');
      } else {
        await DB.add('customers', {
          name, phone, email, notes,
          bookingCount: 0, lastVisit: null,
          createdAt: Date.now(), updatedAt: Date.now()
        });
        await DB.logActivity('customer', `Customer added: ${name}`, phone || '');
        Utils.toast(`${name} added!`, 'success');
      }
      Utils.closeModal();
      render();
    } catch (err) {
      Utils.toast('Error saving customer', 'error');
    } finally {
      if (saveBtn) saveBtn.disabled = false;
    }
  }

  async function handleDelete(c) {
    const yes = await Utils.confirm(`Delete customer "${c.name}"? This cannot be undone.`, 'Delete Customer');
    if (!yes) return;
    await DB.del('customers', c.id);
    await DB.logActivity('customer', `Customer deleted: ${c.name}`);
    Utils.toast(`${c.name} deleted.`, 'info');
    render();
  }

  return { render, openAddModal };
})();
