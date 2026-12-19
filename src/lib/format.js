const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qtyFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

let currencySymbol = '₹';
export function setCurrencySymbol(sym) {
  currencySymbol = sym || '₹';
}

/** Money for screens: ₹1,23,456.00 (negative shown with a minus sign). */
export function money(value, { symbol = currencySymbol } = {}) {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return `${n < 0 ? '−' : ''}${symbol}${inr.format(Math.abs(n))}`;
}

/** Quantity (pieces or fabric). */
export function qty(value, unit) {
  if (value === null || value === undefined || value === '') return '—';
  const s = qtyFmt.format(Number(value));
  return unit ? `${s} ${unit}` : s;
}

export function toNumber(v) {
  if (v === '' || v === null || v === undefined) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function parseDate(d) {
  if (!d) return null;
  if (d instanceof Date) return d;
  // plain dates (YYYY-MM-DD) are local calendar dates
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day);
  }
  return new Date(d);
}

export function date(d) {
  const x = parseDate(d);
  return x ? dateFmt.format(x) : '—';
}

export function dateTime(d) {
  const x = parseDate(d);
  return x ? dateTimeFmt.format(x) : '—';
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(isoDate, n) {
  const d = parseDate(isoDate);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Whole days from today to the given date (negative = past). */
export function daysUntil(d) {
  const x = parseDate(d);
  if (!x) return null;
  const t = parseDate(today());
  return Math.round((x - t) / 86400000);
}

export function relativeTime(d) {
  const x = parseDate(d);
  if (!x) return '';
  const s = Math.round((Date.now() - x.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d ago`;
  return date(x);
}

export function lotLabel(lot) {
  if (!lot) return '';
  const name = lot.garment_name || '';
  if (lot.lot_kind === 'custom') return `${name} · Custom measurements`;
  return lot.lot_kind === 'additional' ? `${name} · Additional #${lot.lot_no - 1}` : name;
}

export function pluralize(n, word, plural) {
  return `${qty(n)} ${Number(n) === 1 ? word : plural || `${word}s`}`;
}

/** Amount in words, Indian numbering (used on receipts). */
export function amountInWords(amount) {
  const n = Math.round(Math.abs(Number(amount)) * 100);
  const rupees = Math.floor(n / 100);
  const paise = n % 100;
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
    'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x) => (x < 20 ? ones[x] : `${tens[Math.floor(x / 10)]}${x % 10 ? ` ${ones[x % 10]}` : ''}`);
  const three = (x) => {
    const h = Math.floor(x / 100);
    const r = x % 100;
    return [h ? `${ones[h]} Hundred` : '', r ? two(r) : ''].filter(Boolean).join(' ');
  };
  const words = (x) => {
    if (x === 0) return 'Zero';
    const parts = [];
    const crore = Math.floor(x / 10000000);
    const lakh = Math.floor((x % 10000000) / 100000);
    const thousand = Math.floor((x % 100000) / 1000);
    const rest = x % 1000;
    if (crore) parts.push(`${words(crore)} Crore`);
    if (lakh) parts.push(`${two(lakh)} Lakh`);
    if (thousand) parts.push(`${two(thousand)} Thousand`);
    if (rest) parts.push(three(rest));
    return parts.join(' ');
  };
  return `Rupees ${words(rupees)}${paise ? ` and ${two(paise)} Paise` : ''} Only`;
}

export function newClientRef() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
