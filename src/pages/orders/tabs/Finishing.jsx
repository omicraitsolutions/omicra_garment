import { useEffect, useState } from 'react';
import { LuCheck, LuPackage, LuPencil, LuRotateCcw } from 'react-icons/lu';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Field, Input, Modal, NumberInput, useToast,
} from '../../../components/ui';
import { rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { dateTime, lotLabel, qty, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { allLots, GarmentTypeSplit, LotTitle } from './common';

const round3 = (x) => Math.round(x * 1000) / 1000;

function ReconcileModal({ open, onClose, lot, fabric, onDone }) {
  const toast = useToast();
  const [used, setUsed] = useState('');
  const [waste, setWaste] = useState('');
  const [rem, setRem] = useState('');
  const [remTouched, setRemTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, run] = useAction();
  const business = fabric?.ownership === 'business';
  const base = business ? Number(fabric?.issued || 0) : Number(fabric?.customer_received || 0);
  useEffect(() => {
    if (!open || !fabric) return;
    setUsed(fabric.actual_used ?? '');
    setWaste(fabric.wastage ?? '');
    setRem(fabric.remaining ?? '');
    setRemTouched(fabric.reconciliation_id !== null && fabric.reconciliation_id !== undefined);
    setNotes('');
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!fabric) return null;
  const autoRem = business ? round3(base - toNumber(used) - toNumber(waste)) : Math.max(0, round3(base - toNumber(used) - toNumber(waste)));
  const remaining = remTouched ? toNumber(rem) : Math.max(0, autoRem);
  const variance = round3(toNumber(used) - Number(fabric.estimated));
  const mismatch = business && Math.abs(toNumber(used) + toNumber(waste) + remaining - base) > 0.0005;

  const submit = () => run(async () => {
    try {
      const r = await rpc('save_fabric_reconciliation', {
        p: { lot_id: lot.lot_id, order_garment_fabric_id: fabric.order_garment_fabric_id, actual_used: toNumber(used), wastage: toNumber(waste), remaining, notes },
      });
      toast.success(`Fabric usage saved · variance ${qty(r.variance, fabric.unit)}`);
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Modal open={open} onClose={onClose} title={`Fabric usage — ${fabric.fabric_name}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={used === '' || mismatch || (business && autoRem < 0 && !remTouched)}>Save</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3 rounded-lg bg-surface p-3 text-sm">
          <div><p className="text-xs text-slate-500">Estimated</p><p className="font-semibold num">{qty(fabric.estimated, fabric.unit)}</p></div>
          <div><p className="text-xs text-slate-500">{business ? 'Issued' : 'Received from customer'}</p><p className="font-semibold num">{qty(base, fabric.unit)}</p></div>
          <div><p className="text-xs text-slate-500">Variance (used − estimated)</p>
            <p className={`font-semibold num ${variance > 0 ? 'text-rose-700' : variance < 0 ? 'text-emerald-700' : ''}`}>{variance > 0 ? '+' : ''}{qty(variance, fabric.unit)}</p></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={`Actual used (${fabric.unit})`} required><NumberInput value={used} onChange={setUsed} autoFocus /></Field>
          <Field label="Wastage"><NumberInput value={waste} onChange={setWaste} /></Field>
          <Field label="Remaining" hint={business ? (remTouched ? 'Returned to stock' : 'Auto: issued − used − wastage') : 'Left over'}>
            <NumberInput value={remTouched ? rem : Math.max(0, autoRem)} onChange={(v) => { setRemTouched(true); setRem(v); }} />
          </Field>
        </div>
        {business && autoRem < 0 && <Alert tone="error">Used + wastage is more than issued. Issue the extra fabric from the Cutting tab first.</Alert>}
        {mismatch && autoRem >= 0 && <Alert tone="error">Used + wastage + remaining must equal the issued {qty(base, fabric.unit)}.</Alert>}
        {business && <p className="text-xs text-slate-500">Remaining fabric goes back to available stock. Wastage and remaining are not part of the variance.</p>}
        {!business && <p className="text-xs text-slate-500">Customer-provided fabric never affects business stock.{base === 0 ? ' No customer fabric receipt was recorded for this order, so the quantities are recorded as reported.' : ''}</p>}
        <Field label="Note"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export default function Finishing({ detail, refresh }) {
  const { can } = useAuth();
  const toast = useToast();
  const lots = allLots(detail);
  const canRecord = detail.order.status !== 'cancelled' && can('production.record');
  const workable = ['open', 'in_production'].includes(detail.order.status) && can('production.record');
  const [edit, setEdit] = useState(null);
  const [closeLot, setCloseLot] = useState(null);

  return (
    <div className="space-y-4">
      <Alert tone="info">Finishing &amp; packaging is one step. Record the actual fabric used for each garment; remaining business fabric returns to stock. Variance = actual used − estimated.</Alert>
      <GarmentTypeSplit lots={lots}>{(shownLots) => shownLots.map((l) => {
        const pendingRec = l.fabric_status.filter((f) => !f.reconciliation_id).length;
        return (
          <Card key={l.lot_id} padded={false}
            title={<LotTitle lot={l} right={l.finishing_completed_at ? <Badge tone="green"><LuCheck className="size-3" /> Closed {dateTime(l.finishing_completed_at)}</Badge> : null} />}
            actions={workable && (l.finishing_completed_at
              ? <Button size="sm" variant="ghost" icon={LuRotateCcw} onClick={async () => { try { await rpc('set_lot_finishing', { p_lot_id: l.lot_id, p_completed: false }); toast.success('Finishing reopened'); refresh(); } catch (e) { toast.error(e); } }}>Reopen</Button>
              : <Button size="sm" variant="primary" icon={LuPackage} disabled={!l.cutting_completed_at || pendingRec > 0} onClick={() => setCloseLot(l)}
                title={pendingRec ? 'Record fabric usage first' : undefined}>Close finishing &amp; packaging</Button>)}>
            {l.fabric_status.length === 0 ? (
              <p className="px-4 py-4 text-sm text-slate-500">No fabric recorded for this garment — nothing to reconcile.</p>
            ) : (
              <DataTable rowKey="order_garment_fabric_id" rows={l.fabric_status} columns={[
                { key: 'fabric_name', header: 'Fabric', render: (f) => <span className="font-medium">{f.fabric_name}</span> },
                { key: 'ownership', header: 'From', render: (f) => (f.ownership === 'customer' ? <Badge tone="violet">Customer</Badge> : <Badge>Business</Badge>) },
                { key: 'estimated', header: 'Estimated', align: 'right', render: (f) => qty(f.estimated, f.unit) },
                { key: 'issued', header: 'Issued / received', align: 'right', render: (f) => qty(f.ownership === 'business' ? f.issued : f.customer_received, f.unit) },
                { key: 'actual_used', header: 'Actual used', align: 'right', render: (f) => (f.reconciliation_id ? qty(f.actual_used, f.unit) : '—') },
                { key: 'wastage', header: 'Wastage', align: 'right', render: (f) => (f.reconciliation_id ? qty(f.wastage, f.unit) : '—') },
                { key: 'remaining', header: 'Remaining', align: 'right', render: (f) => (f.reconciliation_id ? qty(f.remaining, f.unit) : '—') },
                { key: 'variance', header: 'Variance', align: 'right', render: (f) => (f.reconciliation_id
                  ? <b className={Number(f.variance) > 0 ? 'text-rose-700' : Number(f.variance) < 0 ? 'text-emerald-700' : ''}>{Number(f.variance) > 0 ? '+' : ''}{qty(f.variance, f.unit)}</b> : '—') },
                { key: 'x', header: '', align: 'right', render: (f) => canRecord && f.cutting_status === 'completed' && (
                  <Button size="sm" icon={f.reconciliation_id ? LuPencil : undefined} variant={f.reconciliation_id ? 'ghost' : 'secondary'} onClick={() => setEdit({ lot: l, fabric: f })}>
                    {f.reconciliation_id ? 'Edit' : 'Record usage'}
                  </Button>
                ) },
              ]} />
            )}
          </Card>
        );
      })}</GarmentTypeSplit>
      <ReconcileModal open={Boolean(edit)} onClose={() => setEdit(null)} lot={edit?.lot} fabric={edit?.fabric} onDone={refresh} />
      <ConfirmDialog open={Boolean(closeLot)} onClose={() => setCloseLot(null)} title={`Close finishing — ${closeLot ? lotLabel(closeLot) : ''}`} confirmLabel="Close"
        onConfirm={async () => { await rpc('set_lot_finishing', { p_lot_id: closeLot.lot_id, p_completed: true }); toast.success('Finishing & packaging closed'); refresh(); }}>
        <p>Marks finishing and packaging complete for this garment. You can reopen it if needed.</p>
      </ConfirmDialog>
    </div>
  );
}
