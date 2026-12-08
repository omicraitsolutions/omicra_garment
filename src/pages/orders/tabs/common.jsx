import { useState } from 'react';
import { LuDownload, LuPrinter } from 'react-icons/lu';
import { Badge, Button, StageBadge, useToast } from '../../../components/ui';
import { outputPdf } from '../../../lib/documents';
import { lotLabel } from '../../../lib/format';

export function allLots(detail) {
  return detail.garments.flatMap((g) => g.lots.map((l) => ({ ...l, garment: g })));
}

export function isWorkable(detail) {
  return ['open', 'in_production'].includes(detail.order.status);
}

export function LotTitle({ lot, right }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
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
