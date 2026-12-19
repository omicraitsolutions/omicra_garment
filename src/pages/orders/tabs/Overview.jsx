import { LuCircleCheck, LuCircleDot } from 'react-icons/lu';
import WhatsAppMenu from '../../../components/WhatsAppMenu';
import { Alert, Card, DataTable, KeyValue, ProgressBar } from '../../../components/ui';
import { useAuth } from '../../../lib/auth';
import { customerMessages } from '../../../lib/whatsapp';
import { date, dateTime, qty } from '../../../lib/format';
import { allLots, LotTitle } from './common';

const sum = (rows, key) => rows.reduce((s, l) => s + (Number(l[key]) || 0), 0);
const sizeSum = (lots, key) => lots.reduce((s, l) => s + l.sizes.reduce((t, x) => t + (Number(x[key]) || 0), 0), 0);

/** One row per production phase: what is in it now, and what has moved past it. */
function phaseRows(lots) {
  const cutPending = lots.reduce((s, l) => s + Math.max(0, l.ordered - l.cut_qty), 0);
  return [
    { phase: 'Waiting to be cut', now: cutPending, note: 'Ordered but not yet cut' },
    { phase: 'Cut, not yet given out', now: sum(lots, 'available_to_assign'), note: 'Ready for distribution or in-house allocation' },
    { phase: 'Stitching · with contractors', now: sum(lots, 'contractor_pending'), note: 'Issued on a challan, not yet received' },
    { phase: 'Stitching · in-house', now: sum(lots, 'inhouse_pending'), note: 'Allocated to employees, not yet completed' },
    { phase: 'QC · awaiting check', now: sum(lots, 'pending_qc'), note: 'Stitched, waiting for quality check' },
    { phase: 'QC · rework', now: sum(lots, 'in_rework') + sum(lots, 'rework_awaiting_qc'), note: 'Sent back for rework' },
    { phase: 'Accepted · ready to deliver', now: sum(lots, 'ready_to_deliver'), note: 'Passed QC, not yet on a delivery challan' },
    { phase: 'On delivery challan · not confirmed', now: sizeSum(lots, 'delivered') - sizeSum(lots, 'confirmed_delivered'), note: 'Challan created; delivery not yet marked successful' },
    { phase: 'Delivered (confirmed)', now: sizeSum(lots, 'confirmed_delivered'), note: 'Marked as delivered to the customer' },
  ];
}

export default function Overview({ detail }) {
  const { settings } = useAuth();
  const lots = allLots(detail);
  const o = detail.order;
  const customer = detail.customer;
  const active = ['open', 'in_production'].includes(o.status);
  const cutWriteoff = sizeSum(lots, 'cut_writeoff');
  const contractorShort = sizeSum(lots, 'contractor_shortfall');
  const rejected = sizeSum(lots, 'rejected');
  const business = settings?.business_name;
  const phone = customer?.phone;
  const ph = customer?.name;
  const customerOptions = [
    { label: 'Order created', text: customerMessages.orderCreated({ customer: ph, orderNo: o.order_no, quantity: o.total_qty, targetDate: o.target_date, business }) },
    sum(lots, 'ready_to_deliver') > 0 && { label: 'Ready for delivery', text: customerMessages.readyForDelivery({ customer: ph, orderNo: o.order_no, quantity: sum(lots, 'ready_to_deliver'), business }) },
    o.status === 'completed' && { label: 'Order completed', text: customerMessages.completed({ customer: ph, orderNo: o.order_no, business }) },
    { label: 'Thank you', text: customerMessages.thanks({ customer: ph, orderNo: o.order_no, business }) },
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Status" className="lg:col-span-2"
          actions={customer && <WhatsAppMenu phone={phone} options={customerOptions} label="WhatsApp customer" />}>
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="text-slate-600">Overall progress</span>
                <b className="num text-slate-900">{Math.round(o.progress_pct || 0)}%</b>
              </div>
              <ProgressBar value={o.progress_pct} tone={o.status === 'completed' ? 'green' : 'navy'} />
            </div>
            <KeyValue cols={3} items={[
              ['Customer', customer?.name],
              ['Phone', phone],
              ['Order date', date(o.order_date)],
              ['Deadline', o.target_date ? date(o.target_date) : 'Not set'],
              ['Production started', o.production_started_at ? dateTime(o.production_started_at) : 'Not yet'],
              ['Completed', o.completed_at ? dateTime(o.completed_at) : null],
              ['Created by', detail.order_meta?.created_by_name],
              o.remarks && ['Remarks', o.remarks],
            ]} />
          </div>
        </Card>
        <Card title="To complete this order">
          {active ? (
            detail.completion_blockers.length === 0 ? (
              <p className="flex items-center gap-2 text-sm text-emerald-700"><LuCircleCheck className="size-4" /> Ready to complete</p>
            ) : (
              <ul className="space-y-1.5 text-[13px] text-slate-600">
                {detail.completion_blockers.slice(0, 10).map((b) => <li key={b} className="flex gap-2"><LuCircleDot className="mt-0.5 size-3.5 shrink-0 text-amber-600" />{b}</li>)}
                {detail.completion_blockers.length > 10 && <li className="text-xs text-slate-400">+ {detail.completion_blockers.length - 10} more</li>}
              </ul>
            )
          ) : <p className="text-sm text-slate-500">Order is {o.status.replace('_', ' ')}.</p>}
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Ordered', qty(o.total_qty)],
          ['Cut', qty(sum(lots, 'cut_qty'))],
          ['Stitched', qty(sum(lots, 'stitched'))],
          ['Accepted', qty(o.accepted_qty)],
          ['Delivered (confirmed)', qty(sizeSum(lots, 'confirmed_delivered'))],
          ['Short / rejected', qty(cutWriteoff + contractorShort + rejected)],
        ].map(([k, v]) => (
          <div key={k} className="bg-white px-4 py-3">
            <p className="text-xs text-slate-500">{k}</p>
            <p className="text-lg font-semibold num text-slate-900">{v}</p>
          </div>
        ))}
      </div>

      {(cutWriteoff + contractorShort) > 0 && (
        <Alert tone="warning" title="Quantity is lower than ordered because of shortages">
          {cutWriteoff > 0 && <span>{qty(cutWriteoff)} cut pieces written off in Cutting. </span>}
          {contractorShort > 0 && <span>{qty(contractorShort)} pieces short or lost at contractors. </span>}
          Details are in the Shortages section of QC / Rework.
        </Alert>
      )}

      <div data-tour="order-where"><Card title="Where the pieces are now" subtitle="Each phase shows the pieces sitting in it right now" padded={false}>
        <DataTable rowKey="phase" rows={phaseRows(lots)} columns={[
          { key: 'phase', header: 'Phase', render: (r) => <span className="font-medium">{r.phase}</span> },
          { key: 'now', header: 'Pieces now', align: 'right', render: (r) => <b className="num">{qty(r.now)}</b> },
          { key: 'note', header: 'What it means', render: (r) => <span className="text-[13px] text-slate-500">{r.note}</span> },
        ]} />
        <div className="border-t border-line px-4 py-2.5 text-[13px] text-slate-600">
          Finishing &amp; packaging: {lots.every((l) => l.finishing_completed_at) ? <b className="text-emerald-700">closed for all garments</b> : <b className="text-amber-700">open</b>}
        </div>
      </Card></div>

      {lots.map((l) => (
        <Card key={l.lot_id} title={<LotTitle lot={l} />} padded={false}>
          <DataTable dense rowKey="lot_size_id" rows={l.sizes} columns={[
            { key: 'size_label', header: 'Size', render: (s) => <b>{s.size_label}</b> },
            { key: 'ordered', header: 'Ordered', align: 'right' },
            { key: 'cut_qty', header: 'Cut', align: 'right' },
            { key: 'available_to_assign', header: 'To assign', align: 'right' },
            { key: 'contractor_pending', header: 'With contractors', align: 'right' },
            { key: 'inhouse_pending', header: 'In-house', align: 'right' },
            { key: 'pending_qc', header: 'Awaiting QC', align: 'right' },
            { key: 'accepted', header: 'Accepted', align: 'right' },
            { key: 'rejected', header: 'Rejected / lost', align: 'right', render: (s) => s.rejected + s.cut_writeoff + s.contractor_shortfall },
            { key: 'ready_to_deliver', header: 'Ready', align: 'right' },
            { key: 'confirmed_delivered', header: 'Delivered', align: 'right', render: (s) => <b>{s.confirmed_delivered}</b> },
          ]} />
        </Card>
      ))}

      {detail.quantity_changes.length > 0 && (
        <Card title="Quantity modification history" padded={false}>
          <DataTable rows={detail.quantity_changes} columns={[
            { key: 'created_at', header: 'When', render: (c) => dateTime(c.created_at) },
            { key: 'change_type', header: 'Change', render: (c) => (c.change_type === 'additional_quantity' ? 'Additional quantity' : 'Edited before production') },
            { key: 'detail', header: 'Details', render: (c) => {
              if (c.change_type === 'additional_quantity') {
                const lot = lots.find((x) => x.lot_id === c.lot_id);
                return `${lot ? `Lot ${lot.lot_no}` : ''}: +${c.after?.total} (${(c.after?.sizes || []).filter((s) => Number(s.quantity) > 0).map((s) => `${s.label} ${s.quantity}`).join(', ')})`;
              }
              const f = (arr) => (arr || []).map((x) => `${x.garment} ${x.qty}`).join(', ');
              return `${f(c.before)} → ${f(c.after)}`;
            } },
            { key: 'reason', header: 'Reason', render: (c) => c.reason || '—' },
          ]} />
        </Card>
      )}
    </div>
  );
}
