import React, { createContext, useContext, useState, useCallback } from 'react';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';

type Toast = { id: string; message: string; type: 'success'|'error'|'info' };
const Ctx = createContext<{ add: (msg:string, type?:Toast['type'])=>void }|null>(null);

export function ToasterProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const add = useCallback((message: string, type: Toast['type'] = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts(t => [...t, { id, message, type }]);
    setTimeout(()=> setToasts(t=>t.filter(x=>x.id!==id)), 3200);
  }, []);
  const remove = (id:string)=> setToasts(t=>t.filter(x=>x.id!==id));
  return <Ctx.Provider value={{ add }}>
    {children}
    <div className="fixed top-4 right-4 z-[100] space-y-2">
      {toasts.map(t=>(
        <div key={t.id} className={`flex items-center gap-3 min-w-[310px] max-w-[420px] rounded-xl shadow-lg px-4 py-3 backdrop-blur bg-white ring-1 ${t.type==='success'?'ring-emerald-200 text-emerald-800': t.type==='error'?'ring-red-200 text-red-800':'ring-sky-200 text-sky-800'}`}>
          {t.type==='success'?<CheckCircle2 size={18}/>: t.type==='error'?<AlertCircle size={18}/>:<Info size={18}/>}
          <div className="text-[13px] flex-1">{t.message}</div>
          <button onClick={()=>remove(t.id)} className="opacity-55 hover:opacity-100"><X size={15}/></button>
        </div>
      ))}
    </div>
  </Ctx.Provider>;
}

export const useToast = ()=>{
  const ctx = useContext(Ctx);
  if(!ctx) throw new Error('missing toaster');
  return ctx.add;
};
