/** Snacks catalogue, optional inventory, and session snack entries. */
const Snacks = (() => {
  const money = (n, sym) => `${sym} ${Number(n || 0).toLocaleString('en-US',{maximumFractionDigits:0})}`;

  async function render() {
    const page = document.getElementById('page-snacks');
    if (!page) return;
    page.innerHTML = '<div class="loading-state"><div class="spinner"></div></div>';
    try {
      const [items, settings] = await Promise.all([DB.getAll('snacks'), DB.getAllSettings()]);
      const sym = settings.currencySymbol || 'PKR';
      items.sort((a,b) => a.name.localeCompare(b.name));
      page.innerHTML = `
        <div class="page-header"><div><div class="page-title">Snacks</div><div class="page-subtitle">Manage your snack list and optional stock</div></div><button class="btn btn-primary" id="addSnackBtn">+ Add Snack</button></div>
        <div class="card" style="padding:16px;margin-bottom:16px"><div style="font-weight:700;margin-bottom:6px">Inventory is optional</div><div class="text-muted fs-sm">Leave Stock Quantity blank if you buy snacks from another shop when needed. Enter an opening quantity whenever you want to start tracking stock.</div></div>
        <div class="snack-list">${items.length ? items.map(x => `<div class="invoice-card"><div class="invoice-body"><div class="flex-between" style="gap:12px;flex-wrap:wrap"><div><div style="font-weight:700">${Utils.escapeHtml(x.name)}</div><div class="text-muted fs-sm">Selling price: ${money(x.sellingPrice,sym)}${x.purchasePrice != null ? ` · Purchase: ${money(x.purchasePrice,sym)}` : ''}</div><div class="text-muted fs-sm">${x.stockQty == null ? 'Stock not tracked' : `In stock: ${x.stockQty}`}</div></div><div class="flex gap-8"><button class="btn btn-secondary btn-sm" data-edit-snack="${x.id}">Edit</button><button class="btn btn-danger btn-sm" data-delete-snack="${x.id}">Delete</button></div></div></div></div>`).join('') : '<div class="empty-state"><h3>No snacks added yet</h3><p>Add your first snack using the button above.</p></div>'}</div>`;
      page.querySelector('#addSnackBtn').addEventListener('click', () => openProductForm());
      page.querySelectorAll('[data-edit-snack]').forEach(b => b.addEventListener('click', () => openProductForm(Number(b.dataset.editSnack))));
      page.querySelectorAll('[data-delete-snack]').forEach(b => b.addEventListener('click', async () => {
        const id = Number(b.dataset.deleteSnack); const item = await DB.get('snacks', id);
        if (!item || !await Utils.confirm(`Delete ${item.name} from your snack list? Past invoices will remain unchanged.`, 'Delete Snack')) return;
        await DB.del('snacks', id); await DB.logActivity('snack', `Snack deleted: ${item.name}`); Utils.toast('Snack deleted', 'success'); render();
      }));
    } catch (e) { console.error(e); page.innerHTML = `<div class="empty-state"><h3>Could not load snacks</h3><p>${Utils.escapeHtml(e.message)}</p></div>`; }
  }

  async function openProductForm(id = null) {
    const item = id ? await DB.get('snacks', id) : null;
    const body = `<form id="snackForm"><div class="form-group"><label class="form-label">Snack name *</label><input class="form-control" id="snackName" maxlength="80" required value="${Utils.escapeHtml(item?.name || '')}" placeholder="e.g. Cold Drink"></div><div class="form-row"><div class="form-group"><label class="form-label">Purchase price (optional)</label><input class="form-control" id="snackPurchase" type="number" min="0" step="0.01" value="${item?.purchasePrice ?? ''}" placeholder="Leave blank"></div><div class="form-group"><label class="form-label">Selling price *</label><input class="form-control" id="snackSelling" type="number" min="0" step="0.01" required value="${item?.sellingPrice ?? ''}" placeholder="0"></div></div><div class="form-group"><label class="form-label">Stock quantity (optional)</label><input class="form-control" id="snackStock" type="number" min="0" step="1" value="${item?.stockQty ?? ''}" placeholder="Blank = don't track stock"><div class="text-muted fs-xs mt-8">When enabling stock tracking later, enter your current opening stock here.</div></div></form>`;
    Utils.openModal(item ? 'Edit Snack' : 'Add Snack', body, `<button class="btn btn-ghost" id="cancelSnack">Cancel</button><button class="btn btn-primary" id="saveSnack">Save Snack</button>`);
    document.getElementById('cancelSnack').onclick = Utils.closeModal;
    document.getElementById('saveSnack').onclick = async () => {
      const name = document.getElementById('snackName').value.trim();
      const sellingRaw = document.getElementById('snackSelling').value;
      const purchaseRaw = document.getElementById('snackPurchase').value;
      const stockRaw = document.getElementById('snackStock').value;
      if (!name || sellingRaw === '' || !Number.isFinite(Number(sellingRaw)) || Number(sellingRaw) < 0) { Utils.toast('Enter a snack name and valid selling price.', 'warning'); return; }
      if (stockRaw !== '' && (!Number.isInteger(Number(stockRaw)) || Number(stockRaw) < 0)) { Utils.toast('Stock must be a whole number or left blank.', 'warning'); return; }
      const record = { ...(item || {}), name, sellingPrice:Number(sellingRaw), purchasePrice:purchaseRaw === '' ? null : Number(purchaseRaw), stockQty:stockRaw === '' ? null : Number(stockRaw), updatedAt:Date.now() };
      if (item) await DB.put('snacks', record); else await DB.add('snacks', {...record, createdAt:Date.now()});
      await DB.logActivity('snack', `${item ? 'Snack updated' : 'Snack added'}: ${name}`);
      Utils.closeModal(); Utils.toast('Snack saved', 'success'); render();
    };
  }

  async function openAddToBooking(bookingId) {
    const [booking, items, settings] = await Promise.all([DB.get('bookings', bookingId), DB.getAll('snacks'), DB.getAllSettings()]);
    if (!booking || booking.status !== 'active') { Utils.toast('This session is no longer active.', 'warning'); return; }
    if (!items.length) { Utils.toast('First add snacks in the Snacks section.', 'info'); return; }
    const sym = settings.currencySymbol || 'PKR';
    const options = items.map(x => `<option value="${x.id}" ${x.stockQty != null && x.stockQty <= 0 ? 'disabled' : ''}>${Utils.escapeHtml(x.name)} — ${money(x.sellingPrice,sym)}${x.stockQty == null ? '' : ` (Stock: ${x.stockQty})`}</option>`).join('');
    const existing = booking.snacks || [];
    const lines = existing.length ? `<div style="margin-top:16px"><div style="font-weight:700;margin-bottom:8px">Added to this session</div>${existing.map((x,i)=>`<div class="invoice-row"><span class="label">${Utils.escapeHtml(x.name)} × ${x.quantity}</span><span class="value">${money(x.lineTotal,sym)} <button type="button" class="btn btn-secondary btn-sm" data-edit-session-snack="${i}" style="margin-left:8px">Edit Qty</button> <button type="button" class="btn btn-danger btn-sm" data-remove-session-snack="${i}">Remove</button></span></div>`).join('')}</div>` : '';
    Utils.openModal('Add Snack to Session', `<form id="addSessionSnackForm"><div class="form-group"><label class="form-label">Snack</label><select class="form-control" id="sessionSnackId">${options}</select></div><div class="form-group"><label class="form-label">Quantity</label><input class="form-control" type="number" id="sessionSnackQty" min="1" step="1" value="1" required></div></form>${lines}<div class="invoice-row total"><span class="label">Snack subtotal</span><span class="value">${money(existing.reduce((s,x)=>s+Number(x.lineTotal||0),0),sym)}</span></div>`, `<button class="btn btn-ghost" id="closeSessionSnack">Close</button><button class="btn btn-primary" id="saveSessionSnack">Add to Bill</button>`);
    document.getElementById('closeSessionSnack').onclick = Utils.closeModal;
    document.getElementById('saveSessionSnack').onclick = async () => {
      const snackId = Number(document.getElementById('sessionSnackId').value);
      const qty = Number(document.getElementById('sessionSnackQty').value);
      const product = await DB.get('snacks', snackId);
      const freshBooking = await DB.get('bookings', bookingId);
      if (!product || !freshBooking || freshBooking.status !== 'active' || !Number.isInteger(qty) || qty < 1) { Utils.toast('Please select a valid snack and quantity.', 'warning'); return; }
      if (product.stockQty != null && qty > product.stockQty) { Utils.toast(`Only ${product.stockQty} available in stock.`, 'warning'); return; }
      if (product.stockQty != null) await DB.put('snacks', {...product, stockQty:product.stockQty-qty, updatedAt:Date.now()});
      const entry = { snackId:product.id, name:product.name, quantity:qty, unitPrice:Number(product.sellingPrice), lineTotal:qty*Number(product.sellingPrice), inventoryTracked:product.stockQty != null };
      freshBooking.snacks = [...(freshBooking.snacks || []), entry];
      await DB.put('bookings', freshBooking);
      Utils.toast(`${product.name} added to session bill`, 'success');
      Utils.closeModal();
      if (Router.getCurrentPage() === 'bookings') renderBookingsPage();
    };
    document.querySelectorAll('[data-edit-session-snack]').forEach(btn => btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.editSessionSnack);
      const current = await DB.get('bookings', bookingId);
      const entry = current?.snacks?.[idx];
      if (!entry) return;
      const body = `<div class="form-group"><label class="form-label">New quantity for ${Utils.escapeHtml(entry.name)}</label><input class="form-control" type="number" id="editSessionSnackQty" min="1" step="1" value="${entry.quantity}"></div>`;
      Utils.openModal('Edit Snack Quantity', body, '<button class="btn btn-ghost" id="cancelEditSessionSnack">Cancel</button><button class="btn btn-primary" id="saveEditSessionSnack">Update</button>');
      document.getElementById('cancelEditSessionSnack').onclick = () => { Utils.closeModal(); openAddToBooking(bookingId); };
      document.getElementById('saveEditSessionSnack').onclick = async () => {
        const newQty = Number(document.getElementById('editSessionSnackQty').value);
        if (!Number.isInteger(newQty) || newQty < 1) { Utils.toast('Quantity must be at least 1.', 'warning'); return; }
        const fresh = await DB.get('bookings', bookingId);
        const freshEntry = fresh?.snacks?.[idx];
        if (!freshEntry) return;
        const delta = newQty - Number(freshEntry.quantity);
        if (freshEntry.inventoryTracked && freshEntry.snackId != null && delta !== 0) {
          const product = await DB.get('snacks', freshEntry.snackId);
          if (product && product.stockQty != null) {
            if (delta > product.stockQty) { Utils.toast(`Only ${product.stockQty} additional units available.`, 'warning'); return; }
            await DB.put('snacks', {...product, stockQty:product.stockQty-delta, updatedAt:Date.now()});
          }
        }
        freshEntry.quantity = newQty;
        freshEntry.lineTotal = newQty * Number(freshEntry.unitPrice);
        await DB.put('bookings', fresh);
        Utils.closeModal(); Utils.toast('Snack quantity updated', 'success'); openAddToBooking(bookingId);
      };
    }));

    document.querySelectorAll('[data-remove-session-snack]').forEach(btn => btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.removeSessionSnack); const current = await DB.get('bookings', bookingId); const entry = current?.snacks?.[idx];
      if (!entry) return;
      if (entry.inventoryTracked && entry.snackId != null) { const p = await DB.get('snacks', entry.snackId); if (p && p.stockQty != null) await DB.put('snacks', {...p, stockQty:p.stockQty+entry.quantity, updatedAt:Date.now()}); }
      current.snacks.splice(idx,1); await DB.put('bookings',current); Utils.toast('Snack removed and stock restored', 'success'); Utils.closeModal(); openAddToBooking(bookingId);
    }));
  }

  async function renderBookingsPage() { if (typeof Bookings !== 'undefined') await Bookings.render(); }
  return { render, openProductForm, openAddToBooking };
})();
