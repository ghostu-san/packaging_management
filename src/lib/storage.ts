import { SEED_ITEMS, SEED_CATEGORIES } from './seedData';
import { uid, nowISO } from './helpers';

const KEYS = {
  customers: 'vb_customers',
  items: 'vb_items',
  categories: 'vb_categories',
  orders: 'vb_orders',
  order_items: 'vb_order_items',
  stock_movements: 'vb_stock_movements',
  dispatch_log: 'vb_dispatch_log',
  item_audit_log: 'vb_item_audit_log',
  users: 'vb_users',
  session: 'vb_session',
  settings: 'vb_settings',
  dc_counter: 'vb_dc_counter',
};

function read(key: string, fallback: any) {
  try {
    const v = localStorage.getItem(key);
    if (v == null) return fallback;
    return JSON.parse(v);
  } catch {
    return fallback;
  }
}
function write(key: string, val: any) {
  localStorage.setItem(key, JSON.stringify(val));
}

export const storage = {
  // customers
  getCustomers: () => read(KEYS.customers, []),
  saveCustomers: (arr: any[]) => write(KEYS.customers, arr),

  // items
  getItems: () => {
    const data = read(KEYS.items, null);
    if (data === null || data.length === 0) {
      const items = SEED_ITEMS.map((si: any) => ({
        id: uid(), name: si.name, category: si.category, gst_rate: si.gst_rate, unit: si.unit,
        current_stock: Math.floor(Math.random() * 900) + 100, low_stock_threshold: 50, is_active: true, notes: '', created_at: nowISO()
      }));
      write(KEYS.items, items);
      return items;
    }
    return data;
  },
  saveItems: (arr: any[]) => write(KEYS.items, arr),

  // categories
  getCategories: () => {
    const data = read(KEYS.categories, null);
    if (data === null || data.length === 0) {
      write(KEYS.categories, SEED_CATEGORIES);
      return SEED_CATEGORIES;
    }
    return data;
  },
  saveCategories: (arr: any[]) => write(KEYS.categories, arr),

  // orders
  getOrders: () => read(KEYS.orders, []),
  saveOrders: (arr: any[]) => write(KEYS.orders, arr),

  // order items
  getOrderItems: () => read(KEYS.order_items, []),
  saveOrderItems: (arr: any[]) => write(KEYS.order_items, arr),

  // stock movements
  getStockMovements: () => read(KEYS.stock_movements, []),
  saveStockMovements: (arr: any[]) => write(KEYS.stock_movements, arr),

  // dispatch log
  getDispatchLog: () => read(KEYS.dispatch_log, []),
  saveDispatchLog: (arr: any[]) => write(KEYS.dispatch_log, arr),

  // audit log
  getItemAuditLog: () => read(KEYS.item_audit_log, []),
  saveItemAuditLog: (arr: any[]) => write(KEYS.item_audit_log, arr),

  // users
  getUsers: () => read(KEYS.users, []),
  saveUsers: (arr: any[]) => write(KEYS.users, arr),

  // session
  getSession: () => read(KEYS.session, null),
  saveSession: (s: any) => write(KEYS.session, s),
  clearSession: () => localStorage.removeItem(KEYS.session),

  // settings
  getSettings: () => read(KEYS.settings, {
    company_name: "Vishal Brothers Pvt. Ltd.",
    gst_number: "27AAAFCV8902L1ZU",
    address: "LASALGAON - 422 306, Tal : Niphad, Dist : Nashik",
    mobile_1: "9371534373",
    mobile_2: "9822549112",
    dc_prefix: "DC-",
    dc_start_number: 1101
  }),
  saveSettings: (s: any) => write(KEYS.settings, s),

  // dc counter
  getDCCounter: () => {
    const v = localStorage.getItem(KEYS.dc_counter);
    if (!v) {
      const settings = storage.getSettings();
      return (settings?.dc_start_number ?? 1101) - 1;
    }
    return parseInt(v, 10);
  },
  saveDCCounter: (n: number) => localStorage.setItem(KEYS.dc_counter, String(n)),

  // raw export / import
  exportAll: () => {
    const out: any = {};
    Object.entries(KEYS).forEach(([, key]) => {
      const raw = localStorage.getItem(key);
      out[key] = raw ? JSON.parse(raw) : null;
    });
    return out;
  },
  importAll: (data: any) => {
    Object.values(KEYS).forEach((key) => {
      if (data[key] !== undefined) {
        localStorage.setItem(key, JSON.stringify(data[key]));
      }
    });
  },
  nuke: () => {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k));
  }
};
