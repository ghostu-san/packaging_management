import { storage } from './storage';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
dayjs.extend(relativeTime);

export const formatDate = (iso?: string) => iso ? dayjs(iso).format('DD/MM/YYYY') : '';
export const formatDateTime = (iso?: string) => iso ? dayjs(iso).format('DD/MM/YYYY hh:mm A') : '';
export const timeAgo = (iso?: string) => iso ? dayjs(iso).fromNow() : '';

const ones = ['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
const tens = ['','', 'Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];

function convertHundreds(n: number): string {
  let s = '';
  if (n > 99) {
    s += ones[Math.floor(n/100)] + ' Hundred ';
    n %= 100;
  }
  if (n > 19) {
    s += tens[Math.floor(n/10)] + ' ';
    n %= 10;
  }
  if (n > 0) s += ones[n] + ' ';
  return s;
}

export function numberToWords(amount: number): string {
  if (!amount) return 'Zero Only';
  if (amount === 0) return 'Zero Only';
  let n = Math.floor(amount);
  if (n >= 10000000) return 'Amount too large';
  let result = '';
  const crore = Math.floor(n / 10000000); n %= 10000000;
  const lakh = Math.floor(n / 100000); n %= 100000;
  const thousand = Math.floor(n / 1000); n %= 1000;
  const hundreds = n;
  if (crore) result += convertHundreds(crore) + 'Crore ';
  if (lakh) result += convertHundreds(lakh) + 'Lakh ';
  if (thousand) result += convertHundreds(thousand) + 'Thousand ';
  if (hundreds) result += convertHundreds(hundreds);
  return result.trim().replace(/\s+/g,' ') + ' Only';
}

export function generateDCNumber(): string {
  const settings = storage.getSettings();
  const prefix = settings.dc_prefix || 'DC-';
  let counter = storage.getDCCounter();
  counter += 1;
  storage.saveDCCounter(counter);
  return `${prefix}${counter}`;
}

export function validateGST(gst: string): boolean {
  if (!gst) return true;
  return /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(gst.trim().toUpperCase());
}

export function computeOrderStatus(orderItems: any[]): 'pending'|'packing'|'packed' {
  if (!orderItems.length) return 'pending';
  const done = orderItems.filter(i=>i.packing_status==='done').length;
  const inProg = orderItems.filter(i=>i.packing_status==='in_progress').length;
  if (done === orderItems.length) return 'packed';
  if (done > 0 || inProg > 0) return 'packing';
  return 'pending';
}

export function exportToCSV(data: any[], filename: string) {
  if (!data.length) return;
  const keys = Object.keys(data[0]);
  const csv = [
    keys.join(','),
    ...data.map(row => keys.map(k => {
      let v = row[k] ?? '';
      v = String(v).replace(/"/g, '""');
      if (String(v).includes(',') || String(v).includes('\n') || String(v).includes('"')) {
        v = `"${v}"`;
      }
      return v;
    }).join(','))
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export function parseCSV(text: string): { headers: string[]; rows: Record<string,string>[] } {
  const lines = text.trim().split(/\r?\n/);
  if (!lines.length) return { headers: [], rows: [] };
  const parseLine = (line: string) => {
    const out: string[] = [];
    let cur = '', inQ = false;
    for (let i=0;i<line.length;i++){
      const ch = line[i];
      if (ch === '"'){
        if (inQ && line[i+1] === '"'){ cur+='"'; i++; }
        else inQ = !inQ;
      } else if (ch === ',' && !inQ){ out.push(cur); cur=''; }
      else cur+=ch;
    }
    out.push(cur);
    return out.map(s=>s.trim());
  };
  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map(l=>{
    const vals = parseLine(l);
    const obj: Record<string,string> = {};
    headers.forEach((h,i)=>obj[h]=vals[i]||'');
    return obj;
  });
  return { headers, rows };
}

export const uid = () => crypto.randomUUID();
export const nowISO = () => new Date().toISOString();
