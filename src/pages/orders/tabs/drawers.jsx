import { useEffect, useState } from 'react';
import { gridItems, QtyGrid, RecordSelect } from '../../../components/forms';
import {
  Alert, Button, Drawer, EmptyState, Field, Input, Select, Textarea, useToast,
} from '../../../components/ui';
import { rpc } from '../../../lib/api';
import { lotLabel, newClientRef, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { allLots } from './common';

/** Shared drawers used from both Distribution and Stitching. */

export function AllocateDrawer({ open, onClose, detail, onDone }) {
  const toast = useToast();
  const lots = allLots(detail).filter((l) => l.cutting_completed_at && l.available_to_assign > 0);
  const [employeeId, setEmployeeId] = useState('');
  const [lotId, setLotId] = useState('');
  const [values, setValues] = useState({});
  const [allocDate, setAllocDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setEmployeeId(''); setLotId(lots[0]?.lot_id || ''); setValues({}); setNotes(''); setRef(newClientRef()); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const lot = lots.find((l) => l.lot_id === lotId);
  const rows = (lot?.sizes || []).map((s) => ({ ...s, id: s.lot_size_id, size: s.size_label }));
  const invalid = rows.some((r) => toNumber(values[r.id]?.quantity) > r.available_to_assign);
  const submit = () => run(async () => {
    try {
      const items = gridItems(values);
      if (!employeeId || !items.length) throw new Error('Select an employee and enter quantities.');
      await rpc('create_allocation', { p: { client_ref: ref, employee_id: employeeId, lot_id: lotId, allocation_date: allocDate, notes, items } });
      toast.success('Work allocated');
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });
  return (
    <Drawer open={open} onClose={onClose} title="Allocate stitching to an employee" subtitle="Optional — completed work can also be recorded directly without an allocation."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={invalid} onClick={submit}>Allocate</Button></>}>
      {lots.length === 0 ? <EmptyState title="Nothing available to allocate">Cut pieces appear here after cutting is complete.</EmptyState> : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Employee" required><RecordSelect table="employees" build={(q) => q.eq('is_active', true).order('name')} value={employeeId} onChange={setEmployeeId} /></Field>
            <Field label="Garment" required>
              <Select value={lotId} onChange={(e) => { setLotId(e.target.value); setValues({}); }}>
                {lots.map((l) => <option key={l.lot_id} value={l.lot_id}>{lotLabel(l)}</option>)}
              </Select>
            </Field>
            <Field label="Date"><Input type="date" value={allocDate} onChange={(e) => setAllocDate(e.target.value)} /></Field>
          </div>
          <QtyGrid rows={rows} values={values} onChange={setValues} info={[{ key: 'available_to_assign', header: 'Available' }]}
            inputs={[{ key: 'quantity', header: 'Allocate', max: (r) => r.available_to_assign }]} remaining={(r, v) => r.available_to_assign - toNumber(v.quantity)} />
          <Field label="Note"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
      )}
    </Drawer>
  );
}

export function ReceiveDrawer({ open, onClose, dist, detail, onDone }) {
  const toast = useToast();
  const [values, setValues] = useState({});
  const [receiptDate, setReceiptDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setValues({}); setNotes(''); setReceiptDate(today()); setRef(newClientRef()); } }, [open]);
  if (!dist) return null;
  const rows = dist.items.map((i) => ({ ...i, id: i.lot_size_id, size: i.size_label, pending: i.quantity - i.received - i.shortfall }));
  const anyShort = rows.some((r) => toNumber(values[r.id]?.shortfall) > 0);
  const invalid = rows.some((r) => toNumber(values[r.id]?.quantity) + toNumber(values[r.id]?.shortfall) > r.pending);
  const total = rows.reduce((s, r) => s + toNumber(values[r.id]?.quantity), 0);

  const submit = () => run(async () => {
    try {
      const items = gridItems(values, ['quantity', 'shortfall']);
      if (!items.length) throw new Error('Enter received quantities.');
      const res = await rpc('record_contractor_receipt', { p: { client_ref: ref, distribution_id: dist.distribution_id, receipt_date: receiptDate, notes, items } });
      toast.success(`Receipt ${res.receipt_no} recorded`);
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Drawer open={open} onClose={onClose} title={`Receive stitched work — ${dist.challan_no}`} subtitle={`${dist.contractor_name} · ${dist.garment_name} · Order ${detail.order.order_no}`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={invalid || (!total && !anyShort) || (anyShort && !notes.trim())}>Record receipt</Button></>}>
      <div className="space-y-5">
        <Field label="Receipt date" className="max-w-48"><Input type="date" value={receiptDate} onChange={(e) => setReceiptDate(e.target.value)} /></Field>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[13px] font-medium text-slate-700">Quantities received</p>
            <Button size="sm" variant="ghost" onClick={() => setValues(Object.fromEntries(rows.filter((r) => r.pending > 0).map((r) => [r.id, { quantity: String(r.pending) }])))}>Receive all pending</Button>
          </div>
          <QtyGrid rows={rows} values={values} onChange={setValues}
            info={[{ key: 'quantity', header: 'Issued' }, { key: 'received', header: 'Received' }, { key: 'pending', header: 'Pending' }]}
            inputs={[{ key: 'quantity', header: 'Received now', max: (r) => r.pending }, { key: 'shortfall', header: 'Short / lost' }]}
            remaining={(r, v) => r.pending - toNumber(v.quantity) - toNumber(v.shortfall)} remainingHeader="Still pending" />
        </div>
        {invalid && <Alert tone="error">Received + short cannot be more than the pending quantity.</Alert>}
        <Field label={anyShort ? 'Note (required for shortfall)' : 'Note'} required={anyShort}>
          <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={anyShort ? 'Explain the missing or damaged pieces' : ''} />
        </Field>
        <p className="text-xs text-slate-500">"Short / lost" closes pieces the contractor cannot return. They are not payable and count as wasted.</p>
      </div>
    </Drawer>
  );
}

