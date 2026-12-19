import { LuCalendar, LuClipboardList, LuLayoutGrid, LuList, LuPlus } from 'react-icons/lu';
import {
  Badge, ButtonLink, DataTable, EmptyState, ErrorState, OrderStatusBadge, PageHeader, PageLoader, ProgressBar,
  SearchInput, Segmented, Select, Toolbar,
} from '../../components/ui';
import { likeTerm, list } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { date, daysUntil, qty } from '../../lib/format';
import { useDebounced, useLoad, usePref } from '../../lib/hooks';
import { Link, useNavigate, useSearchParam } from '../../lib/router';

const STATUS_FILTERS = [
  ['active', 'Active (open + in production)'],
  ['', 'All orders'],
  ['open', 'Not started'],
  ['in_production', 'In production'],
  ['overdue', 'Overdue'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled'],
];

function Deadline({ o }) {
  if (!o.target_date) return <span className="text-slate-400">No deadline</span>;
  const d = daysUntil(o.target_date);
  const open = o.status === 'open' || o.status === 'in_production';
  return (
    <span className="inline-flex items-center gap-1.5">
      <LuCalendar className="size-3.5 text-slate-400" />
      {date(o.target_date)}
      {open && d < 0 && <Badge tone="red">{-d} d overdue</Badge>}
      {open && d >= 0 && d <= 3 && <Badge tone="amber">{d === 0 ? 'Today' : `${d} d left`}</Badge>}
    </span>
  );
}

function OrderCard({ o }) {
  return (
    <Link to={`/orders/${o.id}`} className="group flex flex-col rounded-lg border border-line bg-white p-4 transition-colors hover:border-navy-300">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[15px] font-semibold text-slate-900 group-hover:text-navy-800">{o.order_no}</p>
          <p className="truncate text-sm text-slate-600">{o.customer_name}</p>
        </div>
        <OrderStatusBadge status={o.status} />
      </div>
      <p className="mt-3 truncate text-[13px] text-slate-500">{o.garment_names || '—'}</p>
      <div className="mt-3 flex items-center justify-between text-[13px]">
        <span className="text-slate-600"><span className="font-medium text-slate-900 num">{qty(o.total_qty)}</span> pcs</span>
        <span className="text-slate-500 num">{qty(o.delivered_qty)} delivered · {qty(o.ready_qty)} ready</span>
      </div>
      <ProgressBar value={o.progress_pct} className="mt-2" tone={o.status === 'completed' ? 'green' : 'navy'} />
      <div className="mt-3 border-t border-line pt-3 text-[13px] text-slate-600"><Deadline o={o} /></div>
    </Link>
  );
}

export default function OrdersList() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useSearchParam('status', 'active');
  const [search, setSearch] = useSearchParam('q', '');
  const [sort, setSort] = usePref('orders.sort', 'deadline');
  const [view, setView] = usePref('orders.view', 'cards');
  const term = useDebounced(search);

  const { data, error, loading, reload } = useLoad(() => list('v_orders', (q) => {
    let x = q;
    if (status === 'active') x = x.in('status', ['open', 'in_production']);
    else if (status === 'overdue') x = x.eq('is_overdue', true);
    else if (status) x = x.eq('status', status);
    if (term.trim()) x = x.or(`order_no.ilike.${likeTerm(term)},customer_name.ilike.${likeTerm(term)},garment_names.ilike.${likeTerm(term)}`);
    if (sort === 'deadline') x = x.order('target_date', { ascending: true }).order('created_at', { ascending: false });
    else x = x.order('created_at', { ascending: false });
    return x.limit(300);
  }), [status, term, sort]);

  const columns = [
    { key: 'order_no', header: 'Order', render: (o) => <span className="font-medium text-slate-900">{o.order_no}</span> },
    { key: 'customer_name', header: 'Customer' },
    { key: 'garment_names', header: 'Garments', className: 'max-w-56 truncate text-slate-600' },
    { key: 'total_qty', header: 'Qty', align: 'right', render: (o) => qty(o.total_qty) },
    { key: 'progress', header: 'Delivered', render: (o) => (
      <div className="flex w-36 items-center gap-2"><ProgressBar value={o.progress_pct} /><span className="text-xs text-slate-500 num">{o.progress_pct}%</span></div>
    ) },
    { key: 'order_date', header: 'Ordered', render: (o) => date(o.order_date) },
    { key: 'target_date', header: 'Deadline', render: (o) => <Deadline o={o} /> },
    { key: 'status', header: 'Status', render: (o) => <OrderStatusBadge status={o.status} /> },
  ];

  return (
    <>
      <PageHeader title="Orders" helpSection="orders" tour="orders" subtitle="Customer orders and their production progress"
        actions={can('orders.create') && <span data-tour="new-order-btn"><ButtonLink to="/orders/new" variant="primary" icon={LuPlus}>New order</ButtonLink></span>} />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search order, customer or garment" className="sm:w-80" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-60" aria-label="Status filter">
          {STATUS_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} className="sm:w-44" aria-label="Sort">
          <option value="deadline">Sort by deadline</option>
          <option value="newest">Newest first</option>
        </Select>
        <div className="sm:ml-auto">
          <Segmented value={view} onChange={setView} options={[
            { value: 'cards', label: 'Cards', icon: LuLayoutGrid }, { value: 'table', label: 'Table', icon: LuList },
          ]} />
        </div>
      </Toolbar>

      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !data.length ? (
        <EmptyState icon={LuClipboardList} title={term || status ? 'No orders match these filters' : 'No orders yet'}
          action={can('orders.create') && !term && <ButtonLink to="/orders/new" variant="primary" icon={LuPlus}>Create the first order</ButtonLink>} />
      ) : view === 'cards' ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {data.map((o) => <OrderCard key={o.id} o={o} />)}
        </div>
      ) : (
        <div className="rounded-lg border border-line">
          <DataTable columns={columns} rows={data} onRowClick={(o) => navigate(`/orders/${o.id}`)} />
        </div>
      )}
    </>
  );
}
