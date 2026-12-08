import { useEffect, useState } from 'react';
import { LuBan, LuTruck } from 'react-icons/lu';
import { gridItems, QtyGrid } from '../../../components/forms';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Drawer, EmptyState, Field, Input, Textarea, useToast,
} from '../../../components/ui';
import { deliveryChallanPdf, outputPdf } from '../../../lib/documents';
import { rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { date, lotLabel, newClientRef, qty, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { allLots, isWorkable, PdfButtons } from './common';

function DeliveryDrawer({ open, onClose, detail, onDone }) {
  const { settings } = useAuth();
  const toast = useToast();
  const lots = allLots(detail).filter((l) => l.ready_to_deliver > 0);
  const [values, setValues] = useState({});
  const [deliveryDate, setDeliveryDate] = useState(today());
  const [receiver, setReceiver] = useState('');
  const [vehicle, setVehicle] = useState('');
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();

  useEffect(() => {
    if (!open) return;
    // default: everything that is ready, for review
    const v = {};
    lots.forEach((l) => l.sizes.forEach((s) => { if (s.ready_to_deliver > 0) v[s.lot_size_id] = { quantity: String(s.ready_to_deliver) }; }));
    setValues(v); setReceiver(''); setVehicle(''); setNotes(''); setDeliveryDate(today()); setRef(newClientRef());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = Object.values(values).reduce((s, v) => s + toNumber(v.quantity), 0);
  const invalid = lots.some((l) => l.sizes.some((s) => toNumber(values[s.lot_size_id]?.quantity) > s.ready_to_deliver));

  const submit = () => run(async () => {
    try {
      const items = gridItems(values);
      if (!items.length) throw new Error('Enter quantities to deliver.');
      const res = await rpc('record_delivery', { p: { client_ref: ref, order_id: detail.order.id, delivery_date: deliveryDate, receiver_name: receiver, vehicle_no: vehicle, notes, items } });
      toast.success(`Delivery ${res.delivery_no} recorded`, {
        label: 'Download challan',
        onClick: async () => {
          const d = await rpc('get_order_detail', { p_order_id: detail.order.id });
          const dl = d.deliveries.find((x) => x.id === res.id);
          await outputPdf(() => deliveryChallanPdf(settings, d, dl), `${res.delivery_no}.pdf`);
        },
      });
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Drawer open={open} onClose={onClose} width="max-w-3xl" title="New delivery" subtitle="All ready garments are filled in — change any size to deliver partially."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!total || invalid} onClick={submit}>Confirm delivery ({qty(total)} pcs)</Button></>}>
      {lots.length === 0 ? <EmptyState title="Nothing is ready to deliver">Garments become ready after they pass QC.</EmptyState> : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Delivery date"><Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} /></Field>
            <Field label="Receiver name"><Input value={receiver} onChange={(e) => setReceiver(e.target.value)} /></Field>
            <Field label="Vehicle no."><Input value={vehicle} onChange={(e) => setVehicle(e.target.value)} /></Field>
          </div>
          {lots.map((l) => (
            <div key={l.lot_id}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[13px] font-semibold text-slate-800">{lotLabel(l)}</p>
                <button type="button" className="text-xs text-slate-500 hover:text-slate-800"
                  onClick={() => setValues((v) => { const n = { ...v }; l.sizes.forEach((s) => { delete n[s.lot_size_id]; }); return n; })}>Clear</button>
              </div>
              <QtyGrid rows={l.sizes.filter((s) => s.ready_to_deliver > 0 || s.delivered > 0).map((s) => ({ ...s, id: s.lot_size_id, size: s.size_label }))}
                values={values} onChange={setValues}
                info={[{ key: 'ordered', header: 'Ordered' }, { key: 'delivered', header: 'Delivered' }, { key: 'ready_to_deliver', header: 'Ready' }]}
                inputs={[{ key: 'quantity', header: 'Deliver now', max: (r) => r.ready_to_deliver, disabled: (r) => r.ready_to_deliver === 0 }]}
                remaining={(r, v) => r.ready_to_deliver - toNumber(v.quantity)} remainingHeader="Ready after" />
            </div>
          ))}
          {invalid && <Alert tone="error">You can only deliver accepted, ready garments.</Alert>}
          <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
      )}
    </Drawer>
  );
}

export default function Delivery({ detail, refresh }) {
  const { can, settings } = useAuth();
  const toast = useToast();
  const lots = allLots(detail);
  const workable = isWorkable(detail) && can('production.record');
  const [open, setOpen] = useState(false);
  const [voidD, setVoidD] = useState(null);
  const ready = lots.reduce((s, l) => s + l.ready_to_deliver, 0);

  return (
    <div className="space-y-4">
      <Card title="Ready for delivery" padded={false}
        actions={workable && <Button variant="primary" size="sm" icon={LuTruck} disabled={!ready} onClick={() => setOpen(true)}>New delivery</Button>}>
        <DataTable rowKey="lot_id" rows={lots} columns={[
          { key: 'g', header: 'Garment', render: (l) => <span className="font-medium">{lotLabel(l)}</span> },
          { key: 'ordered', header: 'Ordered', align: 'right' },
          { key: 'accepted', header: 'Accepted', align: 'right' },
          { key: 'delivered', header: 'Delivered', align: 'right' },
          { key: 'ready_to_deliver', header: 'Ready now', align: 'right', render: (l) => <b className={l.ready_to_deliver ? 'text-navy-800' : ''}>{l.ready_to_deliver}</b> },
          { key: 'rejected', header: 'Rejected / lost', align: 'right', render: (l) => l.rejected + l.cut_writeoff + l.contractor_shortfall },
          { key: 'sizes', header: 'Ready by size', render: (l) => <span className="text-xs text-slate-600">{l.sizes.filter((s) => s.ready_to_deliver).map((s) => `${s.size_label} ${s.ready_to_deliver}`).join(' · ') || '—'}</span> },
        ]} />
      </Card>

      <Card title="Delivery history" padded={false}>
        <DataTable rows={[...detail.deliveries].reverse()} empty="No deliveries yet" columns={[
          { key: 'delivery_no', header: 'Challan', render: (d) => <span className="font-medium">{d.delivery_no}{d.status === 'void' && <Badge tone="red" className="ml-2">Void</Badge>}</span> },
          { key: 'delivery_date', header: 'Date', render: (d) => date(d.delivery_date) },
          { key: 'items', header: 'Garments', render: (d) => (
            <span className="text-xs text-slate-600">{Object.values((d.items || []).reduce((acc, i) => {
              const key = lotLabel(i); acc[key] = acc[key] || { key, q: 0 }; acc[key].q += i.quantity; return acc;
            }, {})).map((x) => `${x.key} ${x.q}`).join(' · ')}</span>
          ) },
          { key: 'total_qty', header: 'Pieces', align: 'right' },
          { key: 'receiver_name', header: 'Receiver', render: (d) => d.receiver_name || '—' },
          { key: 'x', header: '', align: 'right', render: (d) => (
            <div className="flex justify-end gap-1.5">
              {d.status === 'active' && <PdfButtons label="Challan" filename={`${d.delivery_no}.pdf`} build={() => deliveryChallanPdf(settings, detail, d)} />}
              {workable && d.status === 'active' && <Button size="sm" variant="ghost" icon={LuBan} onClick={() => setVoidD(d)}>Void</Button>}
            </div>
          ) },
        ]} />
      </Card>

      <DeliveryDrawer open={open} onClose={() => setOpen(false)} detail={detail} onDone={refresh} />
      <ConfirmDialog open={Boolean(voidD)} onClose={() => setVoidD(null)} title={`Void delivery ${voidD?.delivery_no}?`} danger reason confirmLabel="Void delivery"
        onConfirm={async (r) => { await rpc('void_delivery', { p_delivery_id: voidD.id, p_reason: r }); toast.success('Delivery voided'); refresh(); }}>
        <p>Use only for a delivery recorded by mistake. The garments become ready again. The record stays in history.</p>
      </ConfirmDialog>
    </div>
  );
}
