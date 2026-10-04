import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { storage } from '../lib/storage';

type CtxType = {
  customers: any[];
  items: any[];
  orders: any[];
  orderItems: any[];
  categories: string[];
  stockMovements: any[];
  dispatchLog: any[];
  settings: any;
  users: any[];
  refreshAll: () => void;
  saveCustomers: (arr:any[])=>void;
  saveItems: (arr:any[])=>void;
  saveOrders: (arr:any[])=>void;
  saveOrderItems: (arr:any[])=>void;
  saveCategories: (arr:any[])=>void;
  saveStockMovements: (arr:any[])=>void;
  saveDispatchLog: (arr:any[])=>void;
  saveSettings: (s:any)=>void;
};

const Ctx = createContext<CtxType | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [customers, setCustomers] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [orderItems, setOrderItems] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [stockMovements, setStockMovements] = useState<any[]>([]);
  const [dispatchLog, setDispatchLog] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>({});
  const [users, setUsers] = useState<any[]>([]);

  const refreshAll = useCallback(()=>{
    setCustomers(storage.getCustomers());
    setItems(storage.getItems());
    setOrders(storage.getOrders());
    setOrderItems(storage.getOrderItems());
    setCategories(storage.getCategories());
    setStockMovements(storage.getStockMovements());
    setDispatchLog(storage.getDispatchLog());
    setSettings(storage.getSettings());
    setUsers(storage.getUsers());
  },[]);

  useEffect(()=>{ refreshAll(); }, [refreshAll]);

  const wrapSave = (_setter: any, saver: any, stateSetter: any) => (arr:any[])=>{
    saver(arr);
    stateSetter(arr);
  };

  return <Ctx.Provider value={{
    customers, items, orders, orderItems, categories, stockMovements, dispatchLog, settings, users,
    refreshAll,
    saveCustomers: wrapSave(customers, storage.saveCustomers, setCustomers),
    saveItems: wrapSave(items, storage.saveItems, setItems),
    saveOrders: wrapSave(orders, storage.saveOrders, setOrders),
    saveOrderItems: wrapSave(orderItems, storage.saveOrderItems, setOrderItems),
    saveCategories: wrapSave(categories, storage.saveCategories, setCategories),
    saveStockMovements: wrapSave(stockMovements, storage.saveStockMovements, setStockMovements),
    saveDispatchLog: wrapSave(dispatchLog, storage.saveDispatchLog, setDispatchLog),
    saveSettings: (s:any)=>{ storage.saveSettings(s); setSettings(s); },
  }}>{children}</Ctx.Provider>;
}

export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};
