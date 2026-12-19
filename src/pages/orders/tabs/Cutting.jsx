import { useEffect, useState } from 'react';
import { LuCheck, LuRotateCcw, LuScissors, LuUndo2 } from 'react-icons/lu';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Field, Input, Menu, Modal, NumberInput, Select, useToast,
} from '../../../components/ui';
import { one, rpc } from '../../../lib/api';
import { generateCuttingChallan } from '../../../lib/documents';
import { useAuth } from '../../../lib/auth';
import { dateTime, lotLabel, newClientRef, qty, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { allLots, GarmentTypeSplit, isWorkable, LotTitle, PdfButtons, SizeChips } from './common';

function FabricMoveModal({ open, onClose, lot, task, mode, onDone }) {
  const toast = useToast();
  const [quantity, setQuantity] = useState('');
  const [txnDate, setTxnDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [stock, setStock] = useState(null);
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  const fs = lot?.fabric_status.find((f) => f.order_garment_fabric_id === task?.order_garment_fabric_id);
  const isCustomer = fs?.ownership === 'customer';

  useEffect(() => {
    if (!open || !fs) return;
    setRef(newClientRef());
    setNotes('');
    setTxnDate(today());
    const remainingNeed = Math.max(0, Number(fs.estimated) - Number(isCustomer ? fs.customer_received : fs.issued));
    setQuantity(mode === 'issue' ? String(Math.round(remainingNeed * 1000) / 1000 || '') : '');
    if (!isCustomer) one('v_fabric_stock', (q) => q.eq('fabric_id', fs.fabric_id)).then(setStock).catch(() => setStock(null));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!fs) return null;
  const title = mode === 'return' ? `Return ${fs.fabric_name} to stock` : isCustomer ? `Record customer fabric received — ${fs.fabric_name}` : `Issue ${fs.fabric_name}`;
  const over = mode === 'issue' && !isCustomer && stock && toNumber(quantity) > Number(stock.available);

  const submit = () => run(async () => {
    try {
      const p = { lot_id: lot.lot_id, order_garment_fabric_id: fs.order_garment_fabric_id, quantity: toNumber(quantity), notes, txn_date: txnDate };
      if (mode === 'return') await rpc('return_fabric', { p });
      else await rpc('issue_fabric', { p: { ...p, client_ref: ref } });
      toast.success(mode === 'return' ? 'Fabric returned to stock' : isCustomer ? 'Customer fabric recorded' : 'Fabric issued and reserved');
      onDone();
      onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={!toNumber(quantity) || over}>{mode === 'return' ? 'Return' : isCustomer ? 'Record' : 'Issue fabric'}</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3 rounded-lg bg-surface p-3 text-sm">
          <div><p className="text-xs text-slate-500">Estimated need</p><p className="font-semibold num">{qty(fs.estimated, fs.unit)}</p></div>
          <div><p className="text-xs text-slate-500">{isCustomer ? 'Received so far' : 'Issued so far'}</p><p className="font-semibold num">{qty(isCustomer ? fs.customer_received : fs.issued, fs.unit)}</p></div>
          {!isCustomer && <div><p className="text-xs text-slate-500">Available in stock</p><p className="font-semibold num">{stock ? qty(stock.available, fs.unit) : '…'}</p></div>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`Quantity (${fs.unit})`} required><NumberInput value={quantity} onChange={setQuantity} autoFocus /></Field>
          <Field label="Date"><Input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} /></Field>
          <Field label="Note" className="sm:col-span-2"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
        {over && <Alert tone="error">Only {qty(stock.available, fs.unit)} is available. Record a purchase or ask for a stock adjustment first.</Alert>}
        {isCustomer && <p className="text-xs text-slate-500">Customer-provided fabric is tracked for this order only and does not change your business stock.</p>}
      </div>
    </Modal>
  );
}

function WriteoffModal({ open, onClose, lot, onDone }) {
  const toast = useToast();
  const [sizeId, setSizeId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setSizeId(''); setQuantity(''); setReason(''); } }, [open]);
  const size = lot?.sizes.find((s) => s.lot_size_id === sizeId);
  const submit = () => run(async () => {
    try {
      await rpc('record_cut_writeoff', { p: { lot_size_id: sizeId, quantity: toNumber(quantity), reason, client_ref: newClientRef() } });
      toast.success('Write-off recorded');
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });
  return (
    <Modal open={open} onClose={onClose} title="Write off damaged cut pieces"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="dangerSolid" loading={busy} onClick={submit} disabled={!sizeId || !toNumber(quantity) || !reason.trim()}>Write off</Button></>}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">Use this for cut pieces that were damaged before being given for stitching. They are counted as wasted for this order.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Size" required>
            <Select value={sizeId} onChange={(e) => setSizeId(e.target.value)} placeholder="Select…">
              {lot?.sizes.map((s) => <option key={s.lot_size_id} value={s.lot_size_id} disabled={s.available_to_assign <= 0}>{s.size_label} · {s.available_to_assign} unassigned</option>)}
            </Select>
          </Field>
          <Field label="Pieces" required hint={size ? `Max ${size.available_to_assign}` : undefined}><NumberInput integer value={quantity} onChange={setQuantity} /></Field>
          <Field label="Reason" required className="sm:col-span-2"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </div>
      </div>
    </Modal>
  );
}

export default function Cutting({ detail, refresh }) {
  const { can, settings } = useAuth();
  const toast = useToast();
  const lots = allLots(detail);
  const workable = isWorkable(detail) && can('production.record');
  const [move, setMove] = useState(null);
  const [reopen, setReopen] = useState(null);
  const [writeoff, setWriteoff] = useState(null);
  const [busyTask, setBusyTask] = useState(null);

  // Cutting needs all of the fabric the garment requires. The server checks this too.
  const fabricShort = (t) => Boolean(t.order_garment_fabric_id) && (
    t.ownership === 'customer' ? Number(t.customer_received) < Number(t.estimated) : Number(t.issued) < Number(t.estimated));
  const shortBy = (t) => Math.max(0, Number(t.estimated) - Number(t.ownership === 'customer' ? t.customer_received : t.issued));

  // The server refuses completion while issued fabric is below the requirement; its message is shown as the toast.
  const complete = async (lot, t) => {
    setBusyTask(t.id);
    try {
      const r = await rpc('complete_cutting_task', { p_task_id: t.id });
      toast.success(r?.lot_cut ? `${lot.garment_name}: all cutting complete — ready for distribution` : 'Cutting task completed');
      refresh();
    } catch (e) { toast.error(e); } finally { setBusyTask(null); }
  };

  return (
    <div className="space-y-4">
      <Alert tone="info">A garment becomes available for distribution only when <b>all</b> its fabric cutting tasks are complete. Other garments continue independently.</Alert>
      <GarmentTypeSplit lots={lots}>{(shownLots) => shownLots.map((l) => (
        <Card key={l.lot_id} padded={false}
          title={<LotTitle lot={l} right={l.cutting_completed_at ? <Badge tone="green"><LuCheck className="size-3" /> Cut {dateTime(l.cutting_completed_at)}</Badge> : <Badge tone="amber">{l.tasks_done}/{l.tasks_total} tasks done</Badge>} />}
          actions={(
            <>
              <PdfButtons label="Cutting challan" filename={`Cutting-${lotLabel(l)}.pdf`} build={() => generateCuttingChallan(settings, detail, l.lot_id)} />
              {workable && l.cutting_completed_at && <Button size="sm" variant="ghost" onClick={() => setWriteoff(l)}>Write off pieces</Button>}
            </>
          )}>
          <div className="border-b border-line px-4 py-3 text-sm">
            <span className="mr-2 text-slate-500">Sizes to cut ({qty(l.ordered)} pcs):</span>
            <SizeChips items={l.sizes} valueKey="ordered" />
          </div>
          {l.cutting_tasks.some(fabricShort) && (
            <div className="border-b border-line px-4 py-3">
              <Alert tone="warning">
                Fabric short for this garment: {l.cutting_tasks.filter(fabricShort).map((t) => `${t.fabric_name} needs ${qty(shortBy(t), t.unit)} more`).join('; ')}.
                Cutting can only be marked complete after the full fabric is issued.
              </Alert>
            </div>
          )}
          <DataTable rows={l.cutting_tasks} columns={[
            { key: 'task', header: 'Cutting task', render: (t) => (
              <div className="flex items-center gap-2">
                <LuScissors className="size-4 text-slate-400" />
                <span className="font-medium">{t.fabric_name || 'Cutting (no fabric specified)'}</span>
                {t.fabric_color && <span className="text-slate-500">{t.fabric_color}</span>}
              </div>
            ) },
            { key: 'ownership', header: 'Fabric from', render: (t) => (!t.order_garment_fabric_id ? '—' : t.ownership === 'customer' ? <Badge tone="violet">Customer</Badge> : <Badge>Business</Badge>) },
            { key: 'estimated', header: 'Required', align: 'right', render: (t) => (t.order_garment_fabric_id ? qty(t.estimated, t.unit) : '—') },
            { key: 'issued', header: 'Issued / received', align: 'right', render: (t) => (t.order_garment_fabric_id ? qty(t.ownership === 'customer' ? t.customer_received : t.issued, t.unit) : '—') },
            { key: 'status', header: 'Status', render: (t) => (t.status === 'completed'
              ? <span className="text-[13px]"><Badge tone="green">Complete</Badge> <span className="text-xs text-slate-500">{t.completed_by_name}</span></span>
              : <Badge tone="amber">Pending</Badge>) },
            { key: 'actions', header: '', align: 'right', render: (t) => workable && (
              <div className="flex justify-end gap-1.5">
                {t.order_garment_fabric_id && t.status !== 'completed' && (
                  <Button size="sm" onClick={() => setMove({ lot: l, task: t, mode: 'issue' })}>{t.ownership === 'customer' ? 'Record received' : 'Issue fabric'}</Button>
                )}
                {t.status !== 'completed' && <Button size="sm" variant="primary" icon={LuCheck} loading={busyTask === t.id} onClick={() => complete(l, t)}>Mark complete</Button>}
                <Menu items={[
                  { label: t.ownership === 'customer' ? 'Record more received' : 'Issue more fabric', icon: LuScissors, onClick: () => setMove({ lot: l, task: t, mode: 'issue' }), hidden: !t.order_garment_fabric_id || t.status !== 'completed' },
                  { label: 'Return fabric to stock', icon: LuUndo2, onClick: () => setMove({ lot: l, task: t, mode: 'return' }), hidden: !t.order_garment_fabric_id || t.ownership === 'customer' || Number(t.issued) <= 0 },
                  { label: 'Reopen cutting task', icon: LuRotateCcw, onClick: () => setReopen(t), hidden: t.status !== 'completed' },
                ]} />
              </div>
            ) },
          ]} />
        </Card>
      ))}</GarmentTypeSplit>

      <FabricMoveModal open={Boolean(move)} onClose={() => setMove(null)} lot={move?.lot} task={move?.task} mode={move?.mode} onDone={refresh} />
      <WriteoffModal open={Boolean(writeoff)} onClose={() => setWriteoff(null)} lot={writeoff} onDone={refresh} />
      <ConfirmDialog open={Boolean(reopen)} onClose={() => setReopen(null)} title="Reopen cutting task" reason
        confirmLabel="Reopen" onConfirm={async (reason) => { await rpc('reopen_cutting_task', { p_task_id: reopen.id, p_reason: reason }); toast.success('Cutting task reopened'); refresh(); }}>
        <p>Only possible while no work has been assigned from this cut. The garment will not be available for distribution until cutting is completed again.</p>
      </ConfirmDialog>
    </div>
  );
}
