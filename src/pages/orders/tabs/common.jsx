import { useMemo, useState } from 'react';
import { LuDownload, LuPrinter } from 'react-icons/lu';
import GarmentImage from '../../../components/GarmentImage';
import { Badge, Button, StageBadge, useToast } from '../../../components/ui';
import { list } from '../../../lib/api';
import { useLoad } from '../../../lib/hooks';
import { outputPdf } from '../../../lib/documents';
import { lotLabel } from '../../../lib/format';

/** Contractor / branch contact details by id (for WhatsApp messages). */
export function useContractorContacts() {
  const { data } = useLoad(() => list('contractors', (q) => q, 'id, name, phone, contact_person'), []);
  return useMemo(() => Object.fromEntries((data || []).map((c) => [c.id, c])), [data]);
}

/** Phone of a contractor from the loaded contacts (undefined while loading). */
export function contactPhone(contacts, id) {
  return contacts?.[id]?.phone;
}

/** "Shirt · Polo · White" — garment name with its style and colour, when set. */
export function garmentLabel(lot) {
  return [lot?.garment_name, lot?.garment?.style, lot?.garment?.colour].filter(Boolean).join(' · ');
}

/** Whole days until the order deadline, or null when there is none. */
export function daysToDeadline(detail) {
  const t = detail.order.target_date;
  if (!t) return null;
  const [y, m, d] = t.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((target - now) / 86400000);
}

export function allLots(detail) {
  return detail.garments.flatMap((g) => g.lots.map((l) => ({ ...l, garment: g })));
}

export function isWorkable(detail) {
  return ['open', 'in_production'].includes(detail.order.status);
}

/** Small clickable garment image for a lot (style image, else garment type image, else a placeholder). */
export function LotThumb({ lot, className = 'size-8' }) {
  return <GarmentImage path={lot?.garment?.image_path} title={garmentLabel(lot)} className={className} />;
}

/** Lot label with its thumbnail in front, for table cells and list rows. */
export function LotWithThumb({ lot, children, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LotThumb lot={lot} />
      <span>{children}</span>
    </span>
  );
}

export function LotTitle({ lot, right }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <LotThumb lot={lot} className="size-9" />
        <h3 className="text-[15px] font-semibold text-slate-900">{lotLabel(lot)}</h3>
        {lot.garment_description && <span className="text-sm text-slate-500">{lot.garment_description}</span>}
        {lot.lot_kind === 'additional' && <Badge tone="violet">Additional quantity</Badge>}
        <StageBadge stage={lot.stage} />
      </div>
      {right}
    </div>
  );
}

/** Download + print buttons for a PDF builder. */
export function PdfButtons({ build, filename, size = 'sm', label = 'Download' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const go = async (mode) => {
    setBusy(mode);
    try {
      await outputPdf(build, filename, mode);
    } catch (e) {
      toast.error(`Could not create the document: ${e.message}`);
    } finally {
      setBusy(null);
    }
  };
  return (
    <span className="inline-flex gap-1.5">
      <Button size={size} icon={LuDownload} loading={busy === 'download'} onClick={() => go('download')}>{label}</Button>
      <Button size={size} variant="ghost" icon={LuPrinter} loading={busy === 'print'} onClick={() => go('print')} aria-label={`Print ${label.toLowerCase()}`} title="Print" />
    </span>
  );
}

export function SizeChips({ items, valueKey = 'quantity' }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {(items || []).map((i) => (
        <span key={i.size_label} className="rounded bg-surface px-1.5 py-0.5 text-xs text-slate-700">
          <b>{i.size_label}</b> <span className="num">{i[valueKey]}</span>
        </span>
      ))}
    </span>
  );
}

/* Garment type selection, shared by the Cutting, Distribution, QC and Finishing tabs. */
let rememberedTypeId = null;

/** One row per garment type (styles of the same type are not repeated), in order of first appearance. */
export function garmentTypesOf(lots) {
  const seen = new Map();
  lots.forEach((l) => {
    const key = l.garment_type_id ?? l.garment_name;
    if (!seen.has(key)) seen.set(key, { key, name: l.garment_name, lots: 0, pieces: 0 });
    seen.get(key).lots += 1;
  });
  return [...seen.values()];
}

/**
 * Left-hand garment type list with the lots of the chosen type on the right.
 * `children(shownLots)` renders the usual per-style cards for just that type.
 * The choice is remembered while you move between tabs of the same order.
 */
export function GarmentTypeSplit({ lots, children }) {
  const types = useMemo(() => garmentTypesOf(lots), [lots]);
  const [chosen, setChosen] = useState(rememberedTypeId);
  const active = types.find((t) => String(t.key) === String(chosen)) || types[0];
  if (!active) return null;
  const pick = (key) => { rememberedTypeId = key; setChosen(key); };
  const shown = lots.filter((l) => String(l.garment_type_id ?? l.garment_name) === String(active.key));
  return (
    <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Garment types" className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:self-start lg:overflow-y-auto">
        <p className="mb-1.5 hidden px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 lg:block">Garment types</p>
        <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
          {types.map((t) => {
            const on = t.key === active.key;
            return (
              <li key={t.key} className="shrink-0">
                <button type="button" onClick={() => pick(t.key)} aria-current={on ? 'true' : undefined}
                  className={`flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-lg border px-3 py-2 text-left text-sm lg:whitespace-normal ${on ? 'border-navy-900 bg-navy-900 font-semibold text-white' : 'border-line bg-white text-slate-700 hover:bg-surface'}`}>
                  <span className="min-w-0 truncate">{t.name}</span>
                  <span className={`shrink-0 rounded-full px-1.5 text-xs ${on ? 'bg-white/20 text-white' : 'bg-surface text-slate-500'}`}>{t.lots}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0 space-y-4">{children(shown)}</div>
    </div>
  );
}
