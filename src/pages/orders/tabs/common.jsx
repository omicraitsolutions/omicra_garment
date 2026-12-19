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
        {lot.lot_kind === 'custom' && <Badge tone="violet">Custom measurements</Badge>}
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

/** One row per garment type (styles of the same type are not repeated), in order of first appearance. */
export function garmentTypesOf(lots) {
  const seen = new Map();
  lots.forEach((l) => {
    const key = l.garment_type_id ?? l.garment_name;
    if (!seen.has(key)) seen.set(key, { key, name: l.garment_name, lots: 0 });
    seen.get(key).lots += 1;
  });
  return [...seen.values()];
}

/** Every custom measurement entry of one garment type, one after another. */
function CustomEntries({ group }) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-slate-900">{group.name} · custom measurements</h3>
        <span className="text-sm text-slate-500">{group.entries.length} pcs</span>
      </div>
      <p className="text-xs text-slate-500">Each piece is its own row in cutting, distribution, stitching, QC and delivery.</p>
      {group.entries.map((e, i) => (
        <div key={e.id} className="rounded-lg border border-line bg-white p-4">
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="grid size-6 place-items-center rounded-full bg-navy-900 text-xs font-semibold text-white">{i + 1}</span>
            <b className="text-sm text-slate-900">{e.person_name}</b>
            {(e.style || e.colour) && <span className="text-xs text-slate-500">{[e.style, e.colour].filter(Boolean).join(' · ')}</span>}
          </div>
          {(e.measurements || []).length === 0 ? <p className="text-xs text-slate-400">No measurements entered.</p> : (
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
              {e.measurements.map((m) => (
                <div key={m.label}><dt className="text-xs text-slate-500">{m.label}</dt><dd className="num text-sm font-medium text-slate-900">{m.value || '—'}</dd></div>
              ))}
            </dl>
          )}
          {e.notes && <p className="mt-2 text-xs text-slate-600">Note: {e.notes}</p>}
        </div>
      ))}
    </div>
  );
}


/* ------------------------------------------------------------------ */
/* Left panel: Garment types (standard sizes) and Custom measurements, each with an "All" row.   */
/* The chosen row narrows the WHOLE tab: cards, tables, drawers, challans and totals shown there. */
/* ------------------------------------------------------------------ */
let remembered = null; // { kind: 'type' | 'custom', key: 'all' | garment type id }

const isCustomLot = (l) => l.lot_kind === 'custom';

/** The detail with only the lots, and the records that belong to them, of one scope. */
export function scopeDetail(detail, scope) {
  const wantCustom = scope.kind === 'custom';
  const garments = detail.garments
    .map((g) => ({
      ...g,
      lots: g.lots.filter((l) => isCustomLot(l) === wantCustom && (scope.key === 'all' || String(g.garment_type_id) === String(scope.key))),
    }))
    .filter((g) => g.lots.length);
  const lotIds = new Set(garments.flatMap((g) => g.lots.map((l) => l.lot_id)));
  const sizeIds = new Set(garments.flatMap((g) => g.lots.flatMap((l) => (l.sizes || []).map((s) => s.lot_size_id))));
  const bySize = (items) => (items || []).filter((i) => sizeIds.has(i.lot_size_id));
  const byLot = (items) => (items || []).filter((i) => lotIds.has(i.lot_id));
  return {
    ...detail,
    garments,
    distributions: (detail.distributions || [])
      .map((d) => ({ ...d, items: bySize(d.items), receipts: (d.receipts || []).map((r) => ({ ...r, items: bySize(r.items) })) }))
      .filter((d) => d.items.length),
    allocations: (detail.allocations || []).filter((a) => lotIds.has(a.lot_id)),
    work_entries: (detail.work_entries || []).map((w) => ({ ...w, items: byLot(w.items) })).filter((w) => w.items.length),
    qc_checks: (detail.qc_checks || []).filter((q) => lotIds.has(q.lot_id)),
    rework_returns: (detail.rework_returns || []).filter((r) => lotIds.has(r.lot_id)),
    deliveries: (detail.deliveries || []).map((d) => ({ ...d, items: byLot(d.items) })).filter((d) => d.items.length),
    quantity_changes: (detail.quantity_changes || []).filter((x) => !x.lot_id || lotIds.has(x.lot_id)),
  };
}

function groupCustom(detail) {
  const seen = new Map();
  (detail.customMeasurements || []).forEach((c) => {
    if (!seen.has(c.garment_type_id)) seen.set(c.garment_type_id, { key: c.garment_type_id, name: c.garment_name, entries: [] });
    seen.get(c.garment_type_id).entries.push(c);
  });
  return [...seen.values()];
}

/** Panel plus the scoped content. `children(scopedDetail)` renders the usual tab for the chosen scope. */
export function ScopeLayout({ detail, children }) {
  const lots = useMemo(() => allLots(detail), [detail]);
  const types = useMemo(() => garmentTypesOf(lots.filter((l) => !isCustomLot(l))), [lots]);
  const customGroups = useMemo(() => groupCustom(detail), [detail]);
  const customTypes = useMemo(() => {
    const seen = new Map();
    lots.filter(isCustomLot).forEach((l) => {
      const key = l.garment_type_id ?? l.garment?.garment_type_id;
      if (!seen.has(key)) seen.set(key, { key, name: l.garment_name, pieces: 0 });
      seen.get(key).pieces += (l.sizes || []).reduce((s, x) => s + (x.ordered || 0), 0);
    });
    return [...seen.values()];
  }, [lots]);
  const [chosen, setChosen] = useState(remembered);

  const has = (list, key) => (key === 'all' ? list.length > 0 : list.some((t) => String(t.key) === String(key)));
  const valid = chosen && has(chosen.kind === 'type' ? types : customTypes, chosen.key);
  const scope = valid ? chosen : types.length ? { kind: 'type', key: types[0].key } : { kind: 'custom', key: 'all' };
  const pick = (kind, key) => { remembered = { kind, key }; setChosen(remembered); };
  const on = (kind, key) => scope.kind === kind && String(scope.key) === String(key);
  const scoped = useMemo(() => scopeDetail(detail, scope), [detail, scope.kind, scope.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lots.length) return children(detail);

  const Row = ({ active, onClick, label, count }) => (
    <li className="shrink-0">
      <button type="button" onClick={onClick} aria-current={active ? 'true' : undefined}
        className={`flex w-full items-center justify-between gap-3 whitespace-nowrap rounded-lg border px-3 py-2 text-left text-sm lg:whitespace-normal ${active ? 'border-navy-900 bg-navy-900 font-semibold text-white' : 'border-line bg-white text-slate-700 hover:bg-surface'}`}>
        <span className="min-w-0 truncate">{label}</span>
        {count !== undefined && <span className={`shrink-0 rounded-full px-1.5 text-xs ${active ? 'bg-white/20 text-white' : 'bg-surface text-slate-500'}`}>{count}</span>}
      </button>
    </li>
  );
  const heading = (t, first) => <li className={`hidden px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400 lg:block ${first ? '' : 'pt-3'}`}>{t}</li>;
  const tag = <span className="lg:hidden"> · custom</span>;
  const shownGroups = scope.kind === 'custom' ? customGroups.filter((g) => scope.key === 'all' || String(g.key) === String(scope.key)) : [];
  return (
    <div className="grid gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
      <nav aria-label="Garment types" className="lg:sticky lg:top-14 lg:max-h-[calc(100vh-5rem)] lg:self-start lg:overflow-y-auto">
        <ul className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0">
          {types.length > 0 && heading('Garment types', true)}
          {types.length > 0 && <Row active={on('type', 'all')} onClick={() => pick('type', 'all')} label="All" count={types.reduce((s, t) => s + t.lots, 0)} />}
          {types.map((t) => <Row key={t.key} active={on('type', t.key)} onClick={() => pick('type', t.key)} label={t.name} count={t.lots} />)}
          {customTypes.length > 0 && heading('Custom measurements', types.length === 0)}
          {customTypes.length > 0 && <Row active={on('custom', 'all')} onClick={() => pick('custom', 'all')} label={<>All{tag}</>} count={customTypes.reduce((s, t) => s + t.pieces, 0)} />}
          {customTypes.map((t) => <Row key={`c${t.key}`} active={on('custom', t.key)} onClick={() => pick('custom', t.key)} label={<>{t.name}{tag}</>} count={t.pieces} />)}
        </ul>
      </nav>
      <div className="min-w-0 space-y-4">
        {shownGroups.length > 0 && (
          <details className="rounded-lg border border-line bg-white">
            <summary className="cursor-pointer select-none px-4 py-2.5 text-sm">
              <b className="text-slate-900">Measurements</b> <span className="text-slate-500">· {shownGroups.reduce((s, g) => s + g.entries.length, 0)} pieces. Open to read every person&apos;s measurements.</span>
            </summary>
            <div className="space-y-6 border-t border-line p-4">{shownGroups.map((g) => <CustomEntries key={g.key} group={g} />)}</div>
          </details>
        )}
        {children(scoped)}
      </div>
    </div>
  );
}
