import {
  LuBoxes, LuCalendar, LuClipboardList, LuHistory, LuPlus, LuTriangleAlert,
} from 'react-icons/lu';
import {
  Badge, ButtonLink, Card, EmptyState, ErrorState, OrderStatusBadge, PageHeader, PageLoader, ProgressBar, Stat, Timeline,
} from '../components/ui';
import { rpc } from '../lib/api';
import { useAuth } from '../lib/auth';
import { date, daysUntil, money, qty, relativeTime } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { Link } from '../lib/router';

function Pipeline({ p }) {
  const steps = [
    { label: 'Awaiting cutting', value: p.pieces_awaiting_cutting, hint: `${p.lots_awaiting_cutting} garment lots`, to: '/production?stage=Awaiting+cutting' },
    { label: 'Cut, to assign', value: p.available_to_assign, to: '/production?stage=Stitching' },
    { label: 'With contractors', value: p.contractor_pending, to: '/production?view=contractors' },
    { label: 'In-house stitching', value: p.inhouse_pending, to: '/production?stage=Stitching' },
    { label: 'Awaiting QC', value: p.pending_qc, to: '/production?stage=QC+%2F+Rework' },
    { label: 'In rework', value: p.in_rework, to: '/production?view=rework' },
    { label: 'Ready to deliver', value: p.ready_to_deliver, to: '/production?stage=Ready+for+delivery' },
  ];
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4 xl:grid-cols-7">
      {steps.map((s) => (
        <Link key={s.label} to={s.to} className="bg-white p-4 hover:bg-surface/60 transition-colors">
          <p className="text-xs font-medium text-slate-500">{s.label}</p>
          <p className="mt-1 text-xl font-semibold num text-slate-900">{qty(s.value)}</p>
          <p className="text-[11px] text-slate-400">{s.hint || 'pieces'}</p>
        </Link>
      ))}
    </div>
  );
}

function ReceiptsChart({ rows }) {
  if (!rows?.length) return <EmptyState compact title="No receipts in the last 6 months" />;
  const max = Math.max(...rows.map((r) => Number(r.amount)), 1);
  return (
    <div className="flex h-40 items-end gap-3 pt-2">
      {rows.map((r) => {
        const [y, m] = r.month.split('-');
        const label = new Date(Number(y), Number(m) - 1, 1).toLocaleString('en-IN', { month: 'short' });
        return (
          <div key={r.month} className="flex flex-1 flex-col items-center gap-1.5">
            <span className="text-[10px] text-slate-500 num">{money(r.amount).replace(/\.00$/, '')}</span>
            <div className="w-full max-w-10 rounded-t bg-navy-700" style={{ height: `${Math.max(4, (Number(r.amount) / max) * 100)}px` }} title={money(r.amount)} />
            <span className="text-xs text-slate-500">{label}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function Dashboard() {
  const { can, profile } = useAuth();
  const { data, error, loading, reload } = useLoad(() => rpc('get_dashboard'), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { orders, production, finance, upcoming, fabric, recent_activity: activity } = data;

  return (
    <>
      <PageHeader helpSection="dashboard" tour="welcome"
        title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${(profile?.full_name || '').split(' ')[0] || 'there'}`}
        subtitle="Today's view of orders, production and balances"
        actions={can('orders.create') && <ButtonLink to="/orders/new" variant="primary" icon={LuPlus}>New order</ButtonLink>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active orders" value={orders.open + orders.in_production} hint={`${orders.in_production} in production · ${orders.open} not started`} to="/orders?status=active" icon={LuClipboardList} />
        <Stat label="Overdue" value={orders.overdue} tone={orders.overdue ? 'red' : undefined} hint="Past target date" to="/orders?status=overdue" icon={LuTriangleAlert} />
        <Stat label="Due in 7 days" value={orders.due_7_days} tone={orders.due_7_days ? 'amber' : undefined} hint="Target date this week" to="/orders?status=active" icon={LuCalendar} />
        <Stat label="Completed" value={orders.completed} hint={`${orders.cancelled} cancelled · ${orders.total} total`} to="/orders?status=completed" />
      </div>

      <h2 className="mt-7 mb-3 text-sm font-semibold text-slate-900">Production pipeline</h2>
      <Pipeline p={production} />

      {finance && (
        <>
          <h2 className="mt-7 mb-3 text-sm font-semibold text-slate-900">Balances</h2>
          <div className="grid gap-3 lg:grid-cols-3">
            <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-2">
              <Stat label="Customer outstanding" value={money(finance.customer_outstanding)} hint="To be received" to="/finance?tab=receivables" />
              <Stat label="Received (30 days)" value={money(finance.received_30_days)} hint="Customer payments" tone="green" to="/finance?tab=transactions" />
              <Stat label="Contractor payable" value={money(finance.contractor_outstanding)} hint="Owed for received work" to="/finance?tab=contractors" />
              <Stat label="Employee payable" value={money(finance.employee_outstanding)} hint="Unpaid work entries" to="/finance?tab=employees" />
            </div>
            <Card title="Customer receipts" subtitle="Last 6 months">
              <ReceiptsChart rows={finance.monthly_receipts} />
            </Card>
          </div>
        </>
      )}

      <div className="mt-7 grid gap-4 lg:grid-cols-3">
        <Card title="Upcoming deadlines" className="lg:col-span-2" padded={false}
          actions={<Link to="/orders" className="text-[13px] font-medium text-navy-700 hover:underline">All orders</Link>}>
          {upcoming.length === 0 ? <EmptyState compact icon={LuCalendar} title="No open orders with deadlines" /> : (
            <ul className="divide-y divide-line">
              {upcoming.map((o) => {
                const d = daysUntil(o.target_date);
                return (
                  <li key={o.id}>
                    <Link to={`/orders/${o.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-surface/60">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-900">{o.order_no}</span>
                          <OrderStatusBadge status={o.status} />
                        </div>
                        <p className="truncate text-[13px] text-slate-500">{o.customer_name} · {qty(o.delivered_qty)}/{qty(o.total_qty)} delivered</p>
                      </div>
                      <div className="hidden w-32 sm:block"><ProgressBar value={o.progress_pct} /></div>
                      <div className="w-24 text-right">
                        <p className="text-[13px] text-slate-700">{date(o.target_date)}</p>
                        <p className={`text-xs ${d < 0 ? 'text-rose-700 font-medium' : d <= 3 ? 'text-amber-700' : 'text-slate-500'}`}>
                          {d < 0 ? `${-d} d overdue` : d === 0 ? 'Today' : `in ${d} d`}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card title="Fabric stock" actions={<Link to="/inventory" className="text-[13px] font-medium text-navy-700 hover:underline">Inventory</Link>}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-slate-500">Active fabrics</span><span className="font-medium num">{fabric.fabrics}</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between text-sm">
              <span className="text-slate-500">Fabrics issued to open orders</span><span className="font-medium num">{fabric.fabrics_issued_open}</span>
            </div>
            {fabric.low_stock.length > 0 ? (
              <div className="mt-3 space-y-1.5 border-t border-line pt-3">
                <p className="text-xs font-medium text-amber-800">Low stock</p>
                {fabric.low_stock.map((f) => (
                  <Link key={f.fabric_id} to={`/inventory/${f.fabric_id}`} className="flex justify-between text-sm hover:underline">
                    <span>{f.name}</span><Badge tone="amber">{qty(f.available, f.unit)}</Badge>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 border-t border-line pt-3 text-xs text-slate-500"><LuBoxes className="size-3.5" /> No fabric below reorder level</p>
            )}
          </Card>
          <Card title="Recent activity">
            <Timeline items={activity.map((a) => ({ ...a, when: relativeTime(a.occurred_at) }))} />
            {activity.length === 0 && <p className="text-xs text-slate-500"><LuHistory className="inline size-3.5" /> Activity appears as work is recorded.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
