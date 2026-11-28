/**
 * Gaming Studio Manager — IndexedDB Layer (db.js)
 * Stores: consoles, bookings, customers, invoices, activity, settings
 */
const DB = (() => {
  const DB_NAME    = 'GamingStudioDB';
  const DB_VERSION = 2;
  let   db         = null;

  const STORES = {
    consoles:  { keyPath: 'id', autoIncrement: true },
    bookings:  { keyPath: 'id', autoIncrement: true },
    customers: { keyPath: 'id', autoIncrement: true },
    invoices:  { keyPath: 'id', autoIncrement: true },
    activity:  { keyPath: 'id', autoIncrement: true },
    settings:  { keyPath: 'key' },
    snacks:    { keyPath: 'id', autoIncrement: true }
  };

  /* ---- Open / Init ---- */
  function open() {
    return new Promise((resolve, reject) => {
      if (db) { resolve(db); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = e => {
        const idb = e.target.result;
        Object.entries(STORES).forEach(([name, opts]) => {
          if (!idb.objectStoreNames.contains(name)) {
            const store = idb.createObjectStore(name, { keyPath: opts.keyPath, autoIncrement: opts.autoIncrement });
            // Extra indexes
            if (name === 'bookings') {
              store.createIndex('consoleId',  'consoleId',  { unique: false });
              store.createIndex('customerId', 'customerId', { unique: false });
              store.createIndex('status',     'status',     { unique: false });
              store.createIndex('startTime',  'startTime',  { unique: false });
            }
            if (name === 'customers') {
              store.createIndex('phone', 'phone', { unique: false });
              store.createIndex('name',  'name',  { unique: false });
            }
            if (name === 'invoices') {
              store.createIndex('bookingId', 'bookingId', { unique: false });
              store.createIndex('date',      'date',      { unique: false });
            }
            if (name === 'activity') {
              store.createIndex('createdAt', 'createdAt', { unique: false });
            }
            if (name === 'consoles') {
              store.createIndex('status', 'status', { unique: false });
            }
          }
        });
      };

      req.onsuccess  = e => { db = e.target.result; resolve(db); };
      req.onerror    = e => reject(e.target.error);
    });
  }

  /* ---- Generic CRUD ---- */
  async function getStore(storeName, mode = 'readonly') {
    const idb = await open();
    return idb.transaction(storeName, mode).objectStore(storeName);
  }

  function promisify(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = e => resolve(e.target.result);
      req.onerror   = e => reject(e.target.error);
    });
  }

  async function add(storeName, item) {
    const store = await getStore(storeName, 'readwrite');
    const id = await promisify(store.add(item));
    return { ...item, id };
  }

  async function put(storeName, item) {
    const store = await getStore(storeName, 'readwrite');
    await promisify(store.put(item));
    return item;
  }

  async function get(storeName, id) {
    const store = await getStore(storeName);
    return promisify(store.get(id));
  }

  async function getAll(storeName) {
    const store = await getStore(storeName);
    return promisify(store.getAll());
  }

  async function del(storeName, id) {
    const store = await getStore(storeName, 'readwrite');
    return promisify(store.delete(id));
  }

  async function clear(storeName) {
    const store = await getStore(storeName, 'readwrite');
    return promisify(store.clear());
  }

  async function getAllByIndex(storeName, indexName, value) {
    const store = await getStore(storeName);
    const index = store.index(indexName);
    return promisify(index.getAll(value));
  }

  /* ---- Settings helpers ---- */
  async function getSetting(key, defaultVal = null) {
    const record = await get('settings', key);
    return record ? record.value : defaultVal;
  }

  async function setSetting(key, value) {
    return put('settings', { key, value });
  }

  async function getAllSettings() {
    const rows = await getAll('settings');
    const obj = {};
    rows.forEach(r => { obj[r.key] = r.value; });
    return obj;
  }

  /* ---- Activity helpers ---- */
  async function logActivity(type, title, subtitle = '') {
    const item = {
      type,
      title,
      subtitle,
      createdAt: Date.now()
    };
    const rows = await getAll('activity');
    // Keep last 100 activities
    if (rows.length >= 100) {
      rows.sort((a, b) => a.createdAt - b.createdAt);
      await del('activity', rows[0].id);
    }
    return add('activity', item);
  }

  async function getRecentActivity(limit = 20) {
    const all = await getAll('activity');
    return all.sort((a, b) => b.createdAt - a.createdAt).slice(0, limit);
  }

  /* ---- Earnings helpers ---- */
  async function getEarnings() {
    const invoices = await getAll('invoices');
    const now   = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekAgo  = today - 7  * 86400000;
    const monthAgo = today - 30 * 86400000;

    let daily = 0, weekly = 0, monthly = 0, total = 0;
    invoices.forEach(inv => {
      const amt = Number(inv.amount) || 0;
      total += amt;
      if (inv.paidAt && inv.paidAt >= today)   daily  += amt;
      if (inv.paidAt && inv.paidAt >= weekAgo)  weekly += amt;
      if (inv.paidAt && inv.paidAt >= monthAgo) monthly += amt;
    });
    return { daily, weekly, monthly, total };
  }

  /* ---- Full Backup / Restore ---- */
  async function exportAll() {
    const data = {};
    for (const store of Object.keys(STORES)) {
      data[store] = await getAll(store);
    }
    data._exportedAt = new Date().toISOString();
    data._version    = DB_VERSION;
    return data;
  }

  async function importAll(data) {
    for (const storeName of Object.keys(STORES)) {
      if (!data[storeName]) continue;
      await clear(storeName);
      for (const item of data[storeName]) {
        await put(storeName, item);
      }
    }
  }

  /* ---- Public API ---- */
  return {
    open,
    add, put, get, getAll, del, clear,
    getAllByIndex,
    getSetting, setSetting, getAllSettings,
    logActivity, getRecentActivity,
    getEarnings,
    exportAll, importAll
  };
})();
