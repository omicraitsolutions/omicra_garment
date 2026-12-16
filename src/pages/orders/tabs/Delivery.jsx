import { useEffect, useState } from 'react';
import { LuBan, LuCircleCheck, LuTruck } from 'react-icons/lu';
import { gridItems, QtyGrid } from '../../../components/forms';
import WhatsAppMenu from '../../../components/WhatsAppMenu';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Drawer, EmptyState, Field, Input, KeyValue, Menu, Textarea, useToast,
} from '../../../components/ui';
import { customerMessages } from '../../../lib/whatsapp';
import { deliveryChallanPdf, outputPdf } from '../../../lib/documents';
import { rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { date, dateTime, lotLabel, newClientRef, qty, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { allLots, garmentLabel, isWorkable, LotThumb, LotWithThumb, PdfButtons } from './common';

/** Challan status. Creating a challan only issues it; "Delivered" needs the separate confirmation. */
function challanStatus(d) {
  if (d.status === 'void') return <Badge tone="red">Cancelled</Badge>;
  if (d.delivery_status === 'delivered') return <Badge tone="green">Delivered</Badge>;
  return <Badge tone="amber">Challan issued</Badge>;
}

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
      toast.success(`Challan ${res.delivery_no} issued. It is not marked delivered until you confirm.`, {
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
    <Drawer open={open} onClose={onClose} width="max-w-3xl" title="New delivery challan"
      subtitle="Creating a challan does not mark the garments as delivered. Confirm delivery from the challan row once the customer has received them."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={!total || invalid} onClick={submit}>Issue challan ({qty(total)} pcs)</Button></>}>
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
                <p className="flex items-center gap-2 text-[13px] font-semibold text-slate-800"><LotThumb lot={l} />{lotLabel(l)}</p>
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
  const allLotsById = Object.fromEntries(lots.map((l) => [l.lot_id, l]));
  const workable = isWorkable(detail) && can('production.record');
  const [open, setOpen] = useState(false);
  const [voidD, setVoidD] = useState(null);
  const [confirmD, setConfirmD] = useState(null);
  const ready = lots.reduce((s, l) => s + l.ready_to_deliver, 0);
  const customer = detail.customer;
  const customerPhone = customer?.phone;
  const address = [customer?.address, customer?.city].filter(Boolean).join(', ');
  const business = settings?.business_name;
  const orderNo = detail.order.order_no;

  // WhatsApp options for one challan, built from that challan's own details.
  const challanOptions = (d) => {
    const opts = [{
      label: 'Challan generated',
      text: customerMessages.challanGenerated({ customer: customer?.name, challanNo: d.delivery_no, orderNo, quantity: d.total_qty, business }),
    }];
    if (d.delivery_status === 'delivered') {
      opts.push({ label: 'Delivered', text: customerMessages.delivered({ customer: customer?.name, orderNo, challanNo: d.delivery_no, business }) });
    }
    return opts;
  };

  return (
    <div className="space-y-4">
      <Card title="Customer" actions={customer && <WhatsAppMenu phone={customerPhone} label="WhatsApp customer" options={[
        { label: 'Ready for delivery', text: customerMessages.readyForDelivery({ customer: customer.name, orderNo, quantity: ready, business }) },
      ]} />}>
        <KeyValue cols={3} items={[
          ['Name', customer?.name],
          ['Phone', customerPhone || 'Not set'],
          ['Address', address || 'Not set'],
        ]} />
      </Card>

      <Card title="Ready for delivery" padded={false}
        actions={workable && <Button variant="primary" size="sm" icon={LuTruck} disabled={!ready} onClick={() => setOpen(true)}>New delivery challan</Button>}>
        <DataTable rowKey="lot_id" rows={lots} columns={[
          { key: 'g', header: 'Garment', render: (l) => <LotWithThumb lot={l}><span className="font-medium">{lotLabel(l)}</span> <span className="text-xs text-slate-500">{garmentLabel(l)}</span></LotWithThumb> },
          { key: 'ordered', header: 'Ordered', align: 'right' },
          { key: 'accepted', header: 'Accepted', align: 'right' },
          { key: 'delivered', header: 'Delivered', align: 'right' },
          { key: 'ready_to_deliver', header: 'Ready now', align: 'right', render: (l) => <b className={l.ready_to_deliver ? 'text-navy-800' : ''}>{l.ready_to_deliver}</b> },
          { key: 'rejected', header: 'Rejected / lost', align: 'right', render: (l) => l.rejected + l.cut_writeoff + l.contractor_shortfall },
          { key: 'sizes', header: 'Ready by size', render: (l) => <span className="text-xs text-slate-600">{l.sizes.filter((s) => s.ready_to_deliver).map((s) => `${s.size_label} ${s.ready_to_deliver}`).join(' · ') || '—'}</span> },
        ]} />
      </Card>

      <Card title="Delivery challans" subtitle="A challan is issued when goods leave. Mark it delivered once the customer confirms receipt." padded={false}>
        <DataTable rows={[...detail.deliveries].reverse()} empty="No delivery challans yet" columns={[
          { key: 'delivery_no', header: 'Challan', render: (d) => (
            <div className="space-y-1">
              <span className="font-medium">{d.delivery_no}</span>
              <div>{challanStatus(d)}</div>
            </div>
          ) },
          { key: 'delivery_date', header: 'Date', render: (d) => (
            <div className="text-[13px]">
              <div>{date(d.delivery_date)}</div>
              {d.delivery_status === 'delivered' && d.delivered_confirmed_at && <div className="text-xs text-emerald-700">Delivered {dateTime(d.delivered_confirmed_at)}</div>}
            </div>
          ) },
          { key: 'items', header: 'Garments', render: (d) => (
            <span className="flex flex-col gap-1 text-xs text-slate-600">{Object.values((d.items || []).reduce((acc, i) => {
              const key = i.lot_id || lotLabel(i); acc[key] = acc[key] || { key, label: lotLabel(i), lot: allLotsById[i.lot_id], q: 0 }; acc[key].q += i.quantity; return acc;
            }, {})).map((x) => <LotWithThumb key={x.key} lot={x.lot}>{x.label} {x.q}</LotWithThumb>)}</span>
          ) },
          { key: 'total_qty', header: 'Pieces', align: 'right' },
          { key: 'receiver_name', header: 'Receiver', render: (d) => d.receiver_name || '—' },
          { key: 'x', header: '', align: 'right', render: (d) => {
            const live = d.status === 'active';
            const pending = live && d.delivery_status !== 'delivered';
            return (
              <div className="flex justify-end gap-1.5">
                {live && workable && pending && <Button size="sm" variant="primary" icon={LuCircleCheck} onClick={() => setConfirmD(d)}>Mark as delivered</Button>}
                {live && <WhatsAppMenu phone={customerPhone} label="WhatsApp" options={challanOptions(d)} />}
                {live && <PdfButtons label="Challan" filename={`${d.delivery_no}.pdf`} build={() => deliveryChallanPdf(settings, detail, d)} />}
                {workable && live && (
                  <Menu items={[
                    { label: 'Cancel challan', icon: LuBan, danger: true, onClick: () => setVoidD(d) },
                  ]} />
                )}
              </div>
            );
          } },
        ]} />
      </Card>

      <DeliveryDrawer open={open} onClose={() => setOpen(false)} detail={detail} onDone={refresh} />
      <ConfirmDialog open={Boolean(confirmD)} onClose={() => setConfirmD(null)} title={`Mark ${confirmD?.delivery_no} as delivered?`}
        confirmLabel="Mark as delivered" onConfirm={async () => {
          await rpc('mark_delivery_successful', { p_delivery_id: confirmD.id });
          toast.success(`${confirmD.delivery_no} marked as delivered`);
          refresh();
        }}>
        <p>Confirm only after the customer has received these garments. Until then the challan stays as "Challan issued" and the pieces do not count as delivered.</p>
      </ConfirmDialog>
      <ConfirmDialog open={Boolean(voidD)} onClose={() => setVoidD(null)} title={`Cancel challan ${voidD?.delivery_no}?`} danger reason confirmLabel="Cancel challan"
        onConfirm={async (r) => { await rpc('void_delivery', { p_delivery_id: voidD.id, p_reason: r }); toast.success('Challan cancelled'); refresh(); }}>
        <p>Use only for a challan created by mistake. The garments become ready again. The record stays in history.</p>
      </ConfirmDialog>
    </div>
  );
}
