import { LuFactory } from 'react-icons/lu';
import {
  DataTable, EmptyState, ErrorState, PageHeader, PageLoader, SearchInput, Select, StageBadge, Tabs, Toolbar,
} from '../../components/ui';
import { likeTerm, list } from '../../lib/api';
import { date, daysUntil, lotLabel, qty } from '../../lib/format';
import { useDebounced, useLoad } from '../../lib/hooks';
import { Link, useNavigate, useSearchParam } from '../../lib/router';

const STAGES = ['Awaiting cutting', 'Cutting', 'Stitching', 'QC / Rework', 'Ready for delivery', 'Finishing'];

function Deadline({ d }) {
  if (!d) return '—';
  const n = daysUntil(d);
  return <span className={n < 0 ? 'font-medium text-rose-700' : n <= 3 ? 'text-amber-700' : ''}>{date(d)}</span>;
}

function LotsView({ stage, term, mode }) {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => list('v_lot_progress', (q) => {
    let x = q.in('order_status', ['open', 'in_production']);
    if (stage) x = x.eq('stage', stage);
    if (term) x = x.or(`order_no.ilike.${likeTerm(term)},customer_name.ilike.${likeTerm(term)},garment_name.ilike.${likeTerm(term)}`);
    return x.order('target_date', { ascending: true }).order('order_no').limit(500);
  }), [stage, term]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader />;
  const rows = mode === 'rework' ? data.filter((l) => l.in_rework + l.rework_awaiting_qc > 0) : data;
  if (!rows.length) return <EmptyState icon={LuFactory} title={mode === 'rework' ? 'Nothing in rework' : 'No garments in this stage'} />;
  const tabFor = (l) => ({ 'Awaiting cutting': 'cutting', Cutting: 'cutting', Stitching: 'distribution', 'QC / Rework': 'qc', 'Ready for delivery': 'delivery', Finishing: 'finishing' }[l.stage] || 'overview');
  return (
    <div className="rounded-lg border border-line">
      <DataTable rowKey="lot_id" rows={rows} onRowClick={(l) => navigate(`/orders/${l.order_id}?tab=${mode === 'rework' ? 'qc' : tabFor(l)}`)} columns={[
        { key: 'order_no', header: 'Order', render: (l) => <span className="font-medium">{l.order_no}</span> },
        { key: 'customer_name', header: 'Customer', className: 'max-w-44 truncate' },
        { key: 'garment', header: 'Garment', render: (l) => lotLabel(l) },
        { key: 'stage', header: 'Stage', render: (l) => <StageBadge stage={l.stage} /> },
        { key: 'ordered', header: 'Ordered', align: 'right' },
        { key: 'cut_qty', header: 'Cut', align: 'right', render: (l) => (l.cutting_completed_at ? l.cut_qty : <span className="text-slate-400">{l.tasks_done}/{l.tasks_total} tasks</span>) },
        { key: 'available_to_assign', header: 'To assign', align: 'right' },
        { key: 'contractor_pending', header: 'Contractors', align: 'right' },
        { key: 'inhouse_pending', header: 'In-house', align: 'right' },
        { key: 'pending_qc', header: 'QC', align: 'right' },
        { key: 'rework', header: 'Rework', align: 'right', render: (l) => l.in_rework + l.rework_awaiting_qc },
        { key: 'ready_to_deliver', header: 'Ready', align: 'right', render: (l) => <b>{l.ready_to_deliver}</b> },
        { key: 'delivered', header: 'Delivered', align: 'right' },
        { key: 'target_date', header: 'Deadline', render: (l) => <Deadline d={l.target_date} /> },
      ]} />
    </div>
  );
}

function ContractorsView({ term }) {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => list('v_distribution_summary', (q) => {
    let x = q.eq('status', 'active').gt('pending_qty', 0);
    if (term) x = x.or(`contractor_name.ilike.${likeTerm(term)},order_no.ilike.${likeTerm(term)},challan_no.ilike.${likeTerm(term)}`);
    return x.order('issue_date', { ascending: true }).limit(500);
  }), [term]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading && !data) return <PageLoader />;
  if (!data.length) return <EmptyState title="Nothing pending with contractors" />;
  return (
    <div className="rounded-lg border border-line">
      <DataTable rowKey="distribution_id" rows={data} onRowClick={(d) => navigate(`/orders/${d.order_id}?tab=distribution`)} columns={[
        { key: 'challan_no', header: 'Challan', render: (d) => <span className="font-medium">{d.challan_no}</span> },
        { key: 'contractor_name', header: 'Contractor', render: (d) => <Link to={`/contractors/${d.contractor_id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{d.contractor_name}</Link> },
        { key: 'order_no', header: 'Order' },
        { key: 'garment_name', header: 'Garment', render: (d) => lotLabel(d) },
        { key: 'issue_date', header: 'Issued on', render: (d) => date(d.issue_date) },
        { key: 'days', header: 'Days out', align: 'right', render: (d) => -daysUntil(d.issue_date) },
        { key: 'issued_qty', header: 'Issued', align: 'right' },
        { key: 'received_qty', header: 'Received', align: 'right' },
        { key: 'pending_qty', header: 'Pending', align: 'right', render: (d) => <b>{qty(d.pending_qty)}</b> },
      ]} />
    </div>
  );
}

export default function ProductionBoard() {
  const [view, setView] = useSearchParam('view', 'garments');
  const [stage, setStage] = useSearchParam('stage', '');
  const [search, setSearch] = useSearchParam('q', '');
  const term = useDebounced(search).trim();
  return (
    <>
      <PageHeader title="Production" helpSection="production" subtitle="Garment-wise progress across all active orders. Open a row to do the work in the order." />
      <Tabs className="mb-4" value={view} onChange={setView} tabs={[
        { value: 'garments', label: 'Garment progress' },
        { value: 'contractors', label: 'With contractors' },
        { value: 'rework', label: 'Rework list' },
      ]} />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search order, customer, garment…" className="sm:w-80" />
        {view === 'garments' && (
          <Select value={stage} onChange={(e) => setStage(e.target.value)} className="sm:w-56" aria-label="Stage">
            <option value="">All stages</option>
            {STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        )}
      </Toolbar>
      {view === 'contractors' ? <ContractorsView term={term} /> : <LotsView stage={view === 'rework' ? '' : stage} term={term} mode={view} />}
    </>
  );
}
