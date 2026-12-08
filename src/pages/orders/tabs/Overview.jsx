import { LuCircleCheck, LuCircleDot } from 'react-icons/lu';
import { Card, DataTable, KeyValue } from '../../../components/ui';
import { date, dateTime, lotLabel, qty } from '../../../lib/format';
import { allLots, LotTitle } from './common';

const STEPS = [
  ['ordered', 'Ordered'], ['cut_qty', 'Cut'], ['assigned', 'Assigned'], ['stitched', 'Stitched'],
  ['accepted', 'Accepted'], ['delivered', 'Delivered'],
];

export default function Overview({ detail }) {
  const lots = allLots(detail);
  const o = detail.order;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Order details" className="lg:col-span-2">
          <KeyValue cols={3} items={[
            ['Customer', detail.customer?.name],
            ['Phone', detail.customer?.phone],
            ['Order date', date(o.order_date)],
            ['Production start (planned)', date(o.production_start_date)],
            ['Deadline', date(o.target_date)],
            ['Production started', o.production_started_at ? dateTime(o.production_started_at) : 'Not yet'],
            ['Created by', detail.order_meta?.created_by_name],
            ['Completed', o.completed_at ? dateTime(o.completed_at) : null],
            o.remarks && ['Remarks', o.remarks],
          ]} />
        </Card>
        <Card title="Completion checklist">
          {['open', 'in_production'].includes(o.status) ? (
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

      {lots.map((l) => {
        const assigned = l.cut_qty - l.cut_writeoff - l.available_to_assign;
        return (
          <Card key={l.lot_id} title={<LotTitle lot={l} />} padded={false}>
            <div className="grid grid-cols-3 gap-px border-b border-line bg-line sm:grid-cols-6">
              {STEPS.map(([k, label]) => (
                <div key={k} className="bg-white px-4 py-2.5">
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
                  <p className="text-base font-semibold num">{qty(k === 'assigned' ? assigned : l[k])}</p>
                </div>
              ))}
            </div>
            <DataTable dense rowKey="lot_size_id" rows={l.sizes} columns={[
              { key: 'size_label', header: 'Size', render: (s) => <b>{s.size_label}</b> },
              { key: 'ordered', header: 'Ordered', align: 'right' },
              { key: 'cut_qty', header: 'Cut', align: 'right' },
              { key: 'available_to_assign', header: 'To assign', align: 'right' },
              { key: 'contractor_pending', header: 'With contractors', align: 'right' },
              { key: 'inhouse_pending', header: 'In-house pending', align: 'right' },
              { key: 'stitched', header: 'Stitched', align: 'right' },
              { key: 'pending_qc', header: 'Awaiting QC', align: 'right' },
              { key: 'rework', header: 'Rework', align: 'right', render: (s) => s.in_rework + s.rework_awaiting_qc },
              { key: 'accepted', header: 'Accepted', align: 'right' },
              { key: 'rejected', header: 'Rejected / lost', align: 'right', render: (s) => s.rejected + s.cut_writeoff + s.contractor_shortfall },
              { key: 'delivered', header: 'Delivered', align: 'right' },
              { key: 'ready_to_deliver', header: 'Ready', align: 'right', render: (s) => <b>{s.ready_to_deliver}</b> },
            ]} />
            {l.fabric_status.length > 0 && (
              <div className="border-t border-line px-4 py-3">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Fabric</p>
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] text-slate-600">
                  {l.fabric_status.map((f) => (
                    <span key={f.order_garment_fabric_id}>
                      <b className="text-slate-800">{f.fabric_name}</b> ({f.ownership === 'customer' ? 'customer' : 'business'}) — estimated {qty(f.estimated, f.unit)},
                      {f.ownership === 'business' ? ` issued ${qty(f.issued, f.unit)}` : ` received ${qty(f.customer_received, f.unit)}`}
                      {f.reconciliation_id ? `, used ${qty(f.actual_used, f.unit)}` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Card>
        );
      })}

      {detail.quantity_changes.length > 0 && (
        <Card title="Quantity modification history" padded={false}>
          <DataTable rows={detail.quantity_changes} columns={[
            { key: 'created_at', header: 'When', render: (c) => dateTime(c.created_at) },
            { key: 'change_type', header: 'Change', render: (c) => (c.change_type === 'additional_quantity' ? 'Additional quantity' : 'Edited before production') },
            { key: 'detail', header: 'Details', render: (c) => {
              if (c.change_type === 'additional_quantity') {
                const lot = lots.find((x) => x.lot_id === c.lot_id);
                return `${lot ? lotLabel(lot) : ''}: +${c.after?.total} (${(c.after?.sizes || []).filter((s) => Number(s.quantity) > 0).map((s) => `${s.label} ${s.quantity}`).join(', ')})`;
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
