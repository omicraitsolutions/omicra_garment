import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { BRANDING_BUCKET, supabase } from './supabase';

/*
 * Small document layout engine on top of pdf-lib: business header, meta
 * grid, party blocks, auto-paginating tables, notes and signatures.
 * Standard PDF fonts cannot draw "₹", so amounts print as "Rs.".
 */
const NAVY = rgb(0.06, 0.137, 0.25);
const GREY = rgb(0.42, 0.45, 0.5);
const LINE = rgb(0.86, 0.88, 0.91);
const LIGHT = rgb(0.965, 0.97, 0.976);
const BLACK = rgb(0.12, 0.13, 0.16);

const SIZES = { A4: [595.28, 841.89], A5: [419.53, 595.28], Letter: [612, 792] };

export function pdfText(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/₹/g, 'Rs.')
    .replace(/[−–—]/g, '-')
    .replace(/×/g, 'x')
    .replace(/·/g, '-')
    .replace(/→/g, '->')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, '?');
}

export function pdfMoney(v) {
  if (v === null || v === undefined || v === '') return '-';
  const n = Number(v);
  return `${n < 0 ? '-' : ''}Rs. ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(n))}`;
}

async function loadLogo(pdf, settings) {
  if (!settings?.logo_path) return null;
  try {
    const { data } = await supabase.storage.from(BRANDING_BUCKET).createSignedUrl(settings.logo_path, 60);
    if (!data?.signedUrl) return null;
    const bytes = new Uint8Array(await (await fetch(data.signedUrl)).arrayBuffer());
    const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
    return isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
  } catch {
    return null;
  }
}

export async function createDocument({ settings, title, landscape = false }) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await loadLogo(pdf, settings);
  let [W, H] = SIZES[settings?.paper_size] || SIZES.A4;
  if (landscape) [W, H] = [H, W];
  const M = W < 450 ? 28 : 40;
  const width = W - 2 * M;
  let page;
  let y;
  pdf.setTitle(pdfText(title));
  pdf.setCreator('Omicra Garment');

  const text = (s, x, yy, { size = 9, f = font, color = BLACK } = {}) => page.drawText(pdfText(s), { x, y: yy, size, font: f, color });
  const tw = (s, size = 9, f = font) => f.widthOfTextAtSize(pdfText(s), size);
  const wrap = (s, maxW, size = 9, f = font) => {
    const out = [];
    pdfText(s).split('\n').forEach((para) => {
      let line = '';
      para.split(/\s+/).forEach((w) => {
        const t = line ? `${line} ${w}` : w;
        if (tw(t, size, f) <= maxW) line = t;
        else {
          if (line) out.push(line);
          let word = w;
          while (tw(word, size, f) > maxW && word.length > 1) {
            let i = word.length;
            while (i > 1 && tw(word.slice(0, i), size, f) > maxW) i -= 1;
            out.push(word.slice(0, i));
            word = word.slice(i);
          }
          line = word;
        }
      });
      out.push(line);
    });
    return out;
  };

  function newPage() {
    page = pdf.addPage([W, H]);
    y = H - M;
  }
  function ensure(h) {
    if (y - h < M + 30) { newPage(); return true; }
    return false;
  }

  function header({ docTitle, docNo, docDate, extra = [] }) {
    newPage();
    let left = M;
    if (logo) {
      const s = Math.min(46 / logo.height, 90 / logo.width);
      page.drawImage(logo, { x: M, y: y - logo.height * s, width: logo.width * s, height: logo.height * s });
      left = M + logo.width * s + 10;
    }
    text(settings?.business_name || 'Business', left, y - 14, { size: 15, f: bold, color: NAVY });
    const lines = [
      settings?.tagline,
      [settings?.address, settings?.city, settings?.state, settings?.pincode].filter(Boolean).join(', '),
      [settings?.phone && `Ph: ${settings.phone}`, settings?.alt_phone, settings?.email].filter(Boolean).join('  |  '),
      settings?.gstin && `GSTIN: ${settings.gstin}`,
    ].filter(Boolean);
    let ly = y - 27;
    lines.forEach((l) => wrap(l, width * 0.55, 8).forEach((w) => { text(w, left, ly, { size: 8, color: GREY }); ly -= 10; }));
    // right side: document title & number
    const rt = pdfText(docTitle).toUpperCase();
    text(rt, W - M - tw(rt, 12, bold), y - 14, { size: 12, f: bold, color: NAVY });
    let ry = y - 30;
    [[docNo ? 'No.' : null, docNo], ['Date', docDate], ...extra].filter(([k, v]) => k && v).forEach(([k, v]) => {
      const s = `${k}: ${v}`;
      text(s, W - M - tw(s, 9), ry, { size: 9 });
      ry -= 12;
    });
    y = Math.min(ly, ry, y - 52) - 6;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.2, color: NAVY });
    y -= 16;
  }

  /** Side-by-side boxes: [{ title, lines: [] }] */
  function blocks(items) {
    const gap = 12;
    const bw = (width - gap * (items.length - 1)) / items.length;
    const wrapped = items.map((b) => b.lines.filter(Boolean).flatMap((l, i) => wrap(l, bw - 16, i === 0 ? 10 : 8.5, i === 0 ? bold : font).map((t) => ({ t, first: i === 0 }))));
    const h = Math.max(...wrapped.map((w) => w.length)) * 12 + 26;
    ensure(h);
    items.forEach((b, i) => {
      const x = M + i * (bw + gap);
      page.drawRectangle({ x, y: y - h, width: bw, height: h, borderColor: LINE, borderWidth: 0.8, color: rgb(1, 1, 1) });
      text(pdfText(b.title).toUpperCase(), x + 8, y - 13, { size: 7.5, f: bold, color: GREY });
      let ty = y - 27;
      wrapped[i].forEach(({ t, first }) => { text(t, x + 8, ty, { size: first ? 10 : 8.5, f: first ? bold : font }); ty -= 12; });
    });
    y -= h + 14;
  }

  /** Key/value grid: [[label, value], ...] */
  function meta(pairs, cols = 3) {
    const cw = width / cols;
    const rows = Math.ceil(pairs.length / cols);
    ensure(rows * 26 + 6);
    pairs.forEach(([k, v], i) => {
      const cx = M + (i % cols) * cw;
      const cy = y - Math.floor(i / cols) * 26;
      text(pdfText(k).toUpperCase(), cx, cy - 8, { size: 7, f: bold, color: GREY });
      text(wrap(v ?? '-', cw - 8, 9.5)[0] || '-', cx, cy - 20, { size: 9.5 });
    });
    y -= rows * 26 + 8;
  }

  function heading(s) {
    ensure(26);
    text(s, M, y - 10, { size: 10.5, f: bold, color: NAVY });
    y -= 18;
  }

  /**
   * columns: [{ header, w (relative), align: 'left'|'right'|'center', bold? }]
   * rows: arrays of strings; totals: optional array
   */
  function table({ columns, rows, totals, fontSize = 8.5 }) {
    const sum = columns.reduce((s, c) => s + (c.w || 1), 0);
    const ws = columns.map((c) => ((c.w || 1) / sum) * width);
    const pad = 5;
    const drawHead = () => {
      page.drawRectangle({ x: M, y: y - 18, width, height: 18, color: NAVY });
      let x = M;
      columns.forEach((c, i) => {
        const s = pdfText(c.header);
        const tx = c.align === 'right' ? x + ws[i] - pad - tw(s, 8, bold) : c.align === 'center' ? x + (ws[i] - tw(s, 8, bold)) / 2 : x + pad;
        text(s, tx, y - 12.5, { size: 8, f: bold, color: rgb(1, 1, 1) });
        x += ws[i];
      });
      y -= 18;
    };
    ensure(40);
    drawHead();
    const drawRow = (cells, { isTotal = false, zebra = false } = {}) => {
      const lines = cells.map((c, i) => wrap(c ?? '', ws[i] - 2 * pad, fontSize, isTotal || columns[i].bold ? bold : font));
      const h = Math.max(...lines.map((l) => l.length)) * (fontSize + 3) + 8;
      if (ensure(h + 4)) drawHead();
      if (isTotal) page.drawRectangle({ x: M, y: y - h, width, height: h, color: LIGHT });
      else if (zebra) page.drawRectangle({ x: M, y: y - h, width, height: h, color: rgb(0.985, 0.987, 0.99) });
      let x = M;
      lines.forEach((ls, i) => {
        ls.forEach((l, j) => {
          const f = isTotal || columns[i].bold ? bold : font;
          const tx = columns[i].align === 'right' ? x + ws[i] - pad - tw(l, fontSize, f) : columns[i].align === 'center' ? x + (ws[i] - tw(l, fontSize, f)) / 2 : x + pad;
          text(l, tx, y - 4 - fontSize - j * (fontSize + 3) + 1, { size: fontSize, f });
        });
        x += ws[i];
      });
      y -= h;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: LINE });
    };
    rows.forEach((r, i) => drawRow(r, { zebra: i % 2 === 1 }));
    if (totals) drawRow(totals, { isTotal: true });
    y -= 12;
  }

  /** Right-aligned summary lines: [[label, value, bold?]] */
  function summary(lines) {
    const w = Math.min(260, width);
    ensure(lines.length * 15 + 10);
    lines.forEach(([k, v, b]) => {
      const f = b ? bold : font;
      if (b && lines.length > 1) {
        y -= 5;
        page.drawLine({ start: { x: W - M - w, y: y + 2 }, end: { x: W - M, y: y + 2 }, thickness: 0.6, color: LINE });
      }
      text(k, W - M - w, y - 10, { size: 9.5, f, color: b ? BLACK : GREY });
      const s = pdfText(v);
      text(s, W - M - tw(s, 9.5, f), y - 10, { size: 9.5, f });
      y -= 15;
    });
    y -= 8;
  }

  function paragraph(s, { label, size = 8.5 } = {}) {
    if (!s) return;
    const ls = wrap(s, width, size);
    ensure(ls.length * (size + 3) + (label ? 14 : 4));
    if (label) { text(pdfText(label).toUpperCase(), M, y - 8, { size: 7, f: bold, color: GREY }); y -= 13; }
    ls.forEach((l) => { text(l, M, y - size, { size }); y -= size + 3; });
    y -= 8;
  }

  function signatures(labels) {
    ensure(70);
    y = Math.min(y, M + 90);
    const sw = width / labels.length;
    labels.forEach((l, i) => {
      const x = M + i * sw + (i === labels.length - 1 ? sw - 150 : 0);
      page.drawLine({ start: { x, y: y - 40 }, end: { x: x + 150, y: y - 40 }, thickness: 0.6, color: GREY });
      text(l, x, y - 52, { size: 8.5, color: GREY });
    });
    y -= 60;
  }

  async function finish() {
    const pages = pdf.getPages();
    pages.forEach((p, i) => {
      const footer = pdfText(settings?.doc_footer || '');
      if (footer) p.drawText(footer, { x: M, y: M - 14, size: 7.5, font, color: GREY });
      const pn = `Page ${i + 1} of ${pages.length}`;
      p.drawText(pn, { x: W - M - font.widthOfTextAtSize(pn, 7.5), y: M - 14, size: 7.5, font, color: GREY });
    });
    return pdf.save();
  }

  return { header, blocks, meta, heading, table, summary, paragraph, signatures, finish, get y() { return y; } };
}

export function downloadPdf(bytes, filename) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/[^\w.-]+/g, '_');
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function printPdf(bytes) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) downloadPdf(bytes, 'document.pdf');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
