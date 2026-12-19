import { useEffect, useState } from 'react';
import { LuClipboardList, LuRotateCcw, LuTriangleAlert } from 'react-icons/lu';
import { QtyGrid } from '../../../components/forms';
import {
  Alert, Badge, Button, Card, Checkbox, DataTable, Drawer, EmptyState, Field, Input, Textarea, useToast,
} from '../../../components/ui';
import { rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { date, lotLabel, newClientRef, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { allLots, GarmentTypeSplit, garmentLabel, isWorkable, LotTitle, LotWithThumb } from './common';

const n = toNumber;

function qcRowErrors(rows, values, maxKey, checkedKey = 'checked') {
  const errs = {};
  rows.forEach((r) => {
    const v = values[r.id] || {};
    const c = v[checkedKey] === undefined || v[checkedKey] === '' ? n(v.accepted) + n(v.rework) + n(v.rejected) : n(v[checkedKey]);
    if (c > r[maxKey] || n(v.accepted) + n(v.rework) + n(v.rejected) !== c) errs[r.id] = true;
  });
  return errs;
}

function QcDrawer({ open, onClose, lot, stage, onDone }) {
  const toast = useToast();
  const [values, setValues] = useState({});
  const [checkDate, setCheckDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setValues({}); setNotes(''); setCheckDate(today()); setRef(newClientRef()); } }, [open]);
  if (!lot) return null;
  const maxKey = stage === 'rework' ? 'rework_awaiting_qc' : 'pending_qc';
  const rows = lot.sizes.map((s) => ({ ...s, id: s.lot_size_id, size: s.size_label }));
  const errors = qcRowErrors(rows, values, maxKey);
  const total = rows.reduce((s, r) => s + n(values[r.id]?.checked), 0);

  const submit = () => run(async () => {
    try {
      const items = rows.map((r) => {
        const v = values[r.id] || {};
        return { lot_size_id: r.id, checked: n(v.checked), accepted: n(v.accepted), rework: n(v.rework), rejected: n(v.rejected) };
      }).filter((i) => i.checked > 0);
      if (!items.length) throw new Error('Enter checked quantities.');
      await rpc('record_qc', { p: { client_ref: ref, lot_id: lot.lot_id, stage, check_date: checkDate, notes, items } });
      toast.success('QC recorded');
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  const setChecked = (vals) => {
    // when only "checked" was typed, default accepted to checked for convenience
    const next = { ...vals };
    Object.entries(next).forEach(([id, v]) => {
      if (v.checked !== values[id]?.checked && (v.accepted === undefined || v.accepted === '' || v.accepted === values[id]?.checked)) {
        next[id] = { ...v, accepted: String(Math.max(0, n(v.checked) - n(v.rework) - n(v.rejected))) };
      }
    });
    setValues(next);
  };

  return (
    <Drawer open={open} onClose={onClose} width="max-w-3xl" title={stage === 'rework' ? `Re-inspect returned rework — ${lotLabel(lot)}` : `Record QC — ${lotLabel(lot)}`}
      subtitle="Accepted + rework + rejected must equal the checked quantity for every size."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={!total || Object.keys(errors).length > 0}>Save QC</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label="Check date" className="w-48"><Input type="date" value={checkDate} onChange={(e) => setCheckDate(e.target.value)} /></Field>
          <Button size="sm" variant="ghost" onClick={() => setValues(Object.fromEntries(rows.filter((r) => r[maxKey] > 0).map((r) => [r.id, { checked: String(r[maxKey]), accepted: String(r[maxKey]), rework: '', rejected: '' }])))}>
            Check all, accept all
          </Button>
        </div>
        <QtyGrid rows={rows} values={values} onChange={setChecked} errors={errors}
          info={[{ key: maxKey, header: stage === 'rework' ? 'Returned, to check' : 'Awaiting QC' }]}
          inputs={[{ key: 'checked', header: 'Checked', max: (r) => r[maxKey] }, { key: 'accepted', header: 'Accepted' }, { key: 'rework', header: 'Rework' }, { key: 'rejected', header: 'Rejected' }]}
          remaining={(r, v) => r[maxKey] - n(v.checked)} remainingHeader="Left to check" />
        {Object.keys(errors).length > 0 && <Alert tone="error">Check the highlighted sizes: the three results must add up to the checked quantity, which cannot exceed what is waiting.</Alert>}
        <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Defects found, checker name…" /></Field>
      </div>
    </Drawer>
  );
}

function ReworkReturnDrawer({ open, onClose, lot, onDone }) {
  const toast = useToast();
  const [values, setValues] = useState({});
  const [inspect, setInspect] = useState(true);
  const [returnDate, setReturnDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setValues({}); setNotes(''); setInspect(true); setReturnDate(today()); setRef(newClientRef()); } }, [open]);
  if (!lot) return null;
  const rows = lot.sizes.map((s) => ({ ...s, id: s.lot_size_id, size: s.size_label }));
  const errors = inspect ? qcRowErrors(rows, values, 'in_rework', 'returned') : {};
  rows.forEach((r) => { if (n(values[r.id]?.returned) > r.in_rework) errors[r.id] = true; });
  const total = rows.reduce((s, r) => s + n(values[r.id]?.returned), 0);

  const submit = () => run(async () => {
    try {
      const items = rows.map((r) => ({ lot_size_id: r.id, quantity: n(values[r.id]?.returned) })).filter((i) => i.quantity > 0);
      const qcItems = inspect ? rows.map((r) => {
        const v = values[r.id] || {};
        return { lot_size_id: r.id, checked: n(v.returned), accepted: n(v.accepted), rework: n(v.rework), rejected: n(v.rejected) };
      }).filter((i) => i.checked > 0) : [];
      await rpc('record_rework_return', { p: { client_ref: ref, lot_id: lot.lot_id, return_date: returnDate, notes, items, qc_items: qcItems } });
      toast.success(inspect ? 'Rework returned and inspected' : 'Rework returned — awaiting QC');
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Drawer open={open} onClose={onClose} width="max-w-3xl" title={`Rework returned — ${lotLabel(lot)}`}
      subtitle="Returned garments are never accepted automatically; they must pass QC again."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={!total || Object.keys(errors).length > 0}>Save</Button></>}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Field label="Return date" className="w-48"><Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} /></Field>
          <Checkbox label="Inspect now" description="Record the QC result of the returned garments in the same step" checked={inspect} onChange={setInspect} />
        </div>
        <QtyGrid rows={rows} values={values} onChange={setValues} errors={errors}
          info={[{ key: 'in_rework', header: 'In rework' }]}
          inputs={[{ key: 'returned', header: 'Returned', max: (r) => r.in_rework },
            ...(inspect ? [{ key: 'accepted', header: 'Accepted' }, { key: 'rework', header: 'Rework again' }, { key: 'rejected', header: 'Rejected' }] : [])]}
          remaining={(r, v) => r.in_rework - n(v.returned)} remainingHeader="Still in rework" />
        {Object.keys(errors).length > 0 && <Alert tone="error">For each size the QC results must add up to the returned quantity.</Alert>}
        <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Drawer>
  );
}

export default function Quality({ detail, refresh }) {
  const { can } = useAuth();
  const lots = allLots(detail);
  const workable = isWorkable(detail) && can('production.record');
  const [qc, setQc] = useState(null);
  const [rework, setRework] = useState(null);
  const lotById = Object.fromEntries(lots.map((l) => [l.lot_id, l]));
  const reworkLots = lots.filter((l) => l.in_rework + l.rework_awaiting_qc > 0);
  // One row per lot size that lost pieces. Cut write-offs come from Cutting, short/lost from contractor receipts.
  const shortages = lots.flatMap((l) => l.sizes
    .filter((s) => Number(s.cut_writeoff) > 0 || Number(s.contractor_shortfall) > 0)
    .map((s) => ({ ...s, id: s.lot_size_id, lot: l, cut_writeoff: Number(s.cut_writeoff) || 0, contractor_shortfall: Number(s.contractor_shortfall) || 0 })));

  return (
    <div className="space-y-4">
      <Card title="Rework list" subtitle="Garments sent for rework and returned rework waiting for QC" padded={false}>
        {reworkLots.length === 0 ? <EmptyState compact icon={LuRotateCcw} title="Nothing in rework" /> : (
          <DataTable rowKey="lot_id" rows={reworkLots} columns={[
            { key: 'g', header: 'Garment', render: (l) => <LotWithThumb lot={l}><span className="font-medium">{lotLabel(l)}</span></LotWithThumb> },
            { key: 'in_rework', header: 'In rework', align: 'right', render: (l) => <b>{l.in_rework}</b> },
            { key: 'sizes', header: 'Sizes in rework', render: (l) => <span className="text-xs text-slate-600">{l.sizes.filter((s) => s.in_rework).map((s) => `${s.size_label} ${s.in_rework}`).join(' · ') || '—'}</span> },
            { key: 'rework_awaiting_qc', header: 'Returned, awaiting QC', align: 'right' },
            { key: 'x', header: '', align: 'right', render: (l) => workable && (
              <div className="flex justify-end gap-1.5">
                {l.in_rework > 0 && <Button size="sm" onClick={() => setRework(l)}>Record return</Button>}
                {l.rework_awaiting_qc > 0 && <Button size="sm" variant="primary" onClick={() => setQc({ lot: l, stage: 'rework' })}>Inspect</Button>}
              </div>
            ) },
          ]} />
        )}
      </Card>

      <GarmentTypeSplit lots={lots}>{(shownLots) => shownLots.map((l) => (
        <Card key={l.lot_id} padded={false} title={<LotTitle lot={l} />}
          actions={workable && <Button size="sm" variant="primary" icon={LuClipboardList} disabled={l.pending_qc <= 0} onClick={() => setQc({ lot: l, stage: 'fresh' })}>Record QC</Button>}>
          <DataTable dense rowKey="lot_size_id" rows={l.sizes} columns={[
            { key: 'size_label', header: 'Size', render: (s) => <b>{s.size_label}</b> },
            { key: 'stitched', header: 'Stitched', align: 'right' },
            { key: 'qc_fresh_checked', header: 'Checked', align: 'right' },
            { key: 'pending_qc', header: 'Awaiting QC', align: 'right', render: (s) => <b className={s.pending_qc ? 'text-amber-700' : ''}>{s.pending_qc}</b> },
            { key: 'accepted', header: 'Accepted', align: 'right' },
            { key: 'in_rework', header: 'In rework', align: 'right' },
            { key: 'rework_awaiting_qc', header: 'Re-QC pending', align: 'right' },
            { key: 'rejected', header: 'Rejected', align: 'right' },
          ]} />
        </Card>
      ))}</GarmentTypeSplit>

      <Card title="QC history" padded={false}>
        <DataTable rows={[...detail.qc_checks].reverse()} empty="No QC recorded yet" columns={[
          { key: 'check_date', header: 'Date', render: (q) => date(q.check_date) },
          { key: 'lot', header: 'Garment', render: (q) => <LotWithThumb lot={lotById[q.lot_id]}>{lotLabel(lotById[q.lot_id])}</LotWithThumb> },
          { key: 'stage', header: 'Type', render: (q) => (q.stage === 'rework' ? <Badge tone="violet">Re-inspection</Badge> : <Badge>First check</Badge>) },
          { key: 'items', header: 'Size: checked → accepted / rework / rejected', render: (q) => (
            <span className="text-xs text-slate-600">{q.items.map((i) => `${i.size_label}: ${i.checked} → ${i.accepted}/${i.rework}/${i.rejected}`).join(' · ')}</span>
          ) },
          { key: 'created_by_name', header: 'By' },
          { key: 'notes', header: 'Notes', render: (q) => q.notes || '—' },
        ]} />
      </Card>

      {detail.rework_returns.length > 0 && (
        <Card title="Rework returns" padded={false}>
          <DataTable rows={[...detail.rework_returns].reverse()} columns={[
            { key: 'return_date', header: 'Date', render: (r) => date(r.return_date) },
            { key: 'lot', header: 'Garment', render: (r) => <LotWithThumb lot={lotById[r.lot_id]}>{lotLabel(lotById[r.lot_id])}</LotWithThumb> },
            { key: 'items', header: 'Returned', render: (r) => r.items.map((i) => `${i.size_label} ${i.quantity}`).join(' · ') },
            { key: 'notes', header: 'Notes', render: (r) => r.notes || '—' },
          ]} />
        </Card>
      )}

      <Card title="Shortages" subtitle="Pieces lost before QC: cut write-offs in Cutting, and pieces short or lost at contractors. These reduce what can be delivered." padded={false}>
        {shortages.length === 0 ? <EmptyState compact icon={LuTriangleAlert} title="No shortages recorded" /> : (
          <DataTable rows={shortages} columns={[
            { key: 'garment', header: 'Garment', render: (r) => <LotWithThumb lot={r.lot}><span className="font-medium">{lotLabel(r.lot)}</span> <span className="text-xs text-slate-500">{garmentLabel(r.lot)}</span></LotWithThumb> },
            { key: 'size_label', header: 'Size', render: (r) => <b>{r.size_label}</b> },
            { key: 'cut_writeoff', header: 'Cut write-off', align: 'right' },
            { key: 'contractor_shortfall', header: 'Short / lost at contractors', align: 'right' },
            { key: 'total', header: 'Total lost', align: 'right', render: (r) => <b className="text-rose-700">{r.cut_writeoff + r.contractor_shortfall}</b> },
          ]} />
        )}
      </Card>

      <QcDrawer open={Boolean(qc)} onClose={() => setQc(null)} lot={qc?.lot} stage={qc?.stage} onDone={refresh} />
      <ReworkReturnDrawer open={Boolean(rework)} onClose={() => setRework(null)} lot={rework} onDone={refresh} />
    </div>
  );
}
