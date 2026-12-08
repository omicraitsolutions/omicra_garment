import { useState } from 'react';
import { LuBoxes, LuPlus } from 'react-icons/lu';
import { FABRIC_FIELDS, RecordFormModal } from '../../components/EntityForms';
import {
  Badge, Button, DataTable, EmptyState, ErrorState, PageHeader, PageLoader, SearchInput, Select, Stat, Toolbar,
} from '../../components/ui';
import { likeTerm, list } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { qty } from '../../lib/format';
import { useDebounced, useLoad } from '../../lib/hooks';
import { useNavigate, useSearchParam } from '../../lib/router';
import StockModal from './StockModal';

export default function FabricList() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParam('q', '');
  const [status, setStatus] = useSearchParam('status', 'active');
  const [modal, setModal] = useState(null);
  const term = useDebounced(search).trim();
  const { data, error, loading, reload } = useLoad(() => list('v_fabric_stock', (q) => {
    let x = q.order('name');
    if (status === 'active') x = x.eq('is_active', true);
    if (status === 'low') x = x.eq('is_low', true);
    if (status === 'inactive') x = x.eq('is_active', false);
    if (term) x = x.or(`name.ilike.${likeTerm(term)},color.ilike.${likeTerm(term)},fabric_type.ilike.${likeTerm(term)}`);
    return x;
  }), [term, status]);
  const canStock = can('inventory.manage') || can('inventory.adjust');

  return (
    <>
      <PageHeader title="Fabric inventory" subtitle="Business-owned stock, fabric issued to orders and customer-provided fabric"
        actions={(
          <>
            {canStock && <Button onClick={() => setModal({ type: 'stock' })}>Record stock</Button>}
            {(can('inventory.manage') || can('orders.create')) && <Button variant="primary" icon={LuPlus} onClick={() => setModal({ type: 'new' })}>New fabric</Button>}
          </>
        )} />
      {data && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Fabrics" value={data.length} />
          <Stat label="Low stock" value={data.filter((f) => f.is_low).length} tone={data.some((f) => f.is_low) ? 'amber' : undefined} />
          <Stat label="Issued to open orders" value={data.filter((f) => Number(f.issued_open) > 0).length} hint="Fabrics reserved, not yet reconciled" />
          <Stat label="Customer fabric held" value={data.filter((f) => Number(f.customer_fabric_held) > 0).length} hint="Fabrics, tracked separately" />
        </div>
      )}
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search fabric, colour, type…" className="sm:w-80" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-44" aria-label="Filter">
          <option value="active">Active</option><option value="low">Low stock</option><option value="inactive">Inactive</option><option value="all">All</option>
        </Select>
      </Toolbar>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !data.length ? (
        <EmptyState icon={LuBoxes} title="No fabrics found">Add fabrics here, or while creating an order.</EmptyState>
      ) : (
        <div className="rounded-lg border border-line">
          <DataTable rowKey="fabric_id" rows={data} onRowClick={(f) => navigate(`/inventory/${f.fabric_id}`)} columns={[
            { key: 'name', header: 'Fabric', render: (f) => (
              <span><span className="font-medium text-slate-900">{f.name}</span>{f.color ? <span className="text-slate-500"> · {f.color}</span> : null}
                {f.is_low && <Badge tone="amber" className="ml-2">Low</Badge>}{!f.is_active && <Badge className="ml-2">Inactive</Badge>}</span>
            ) },
            { key: 'fabric_type', header: 'Type', render: (f) => f.fabric_type || '—' },
            { key: 'available', header: 'Available', align: 'right', render: (f) => <b>{qty(f.available, f.unit)}</b> },
            { key: 'issued_open', header: 'Issued (open)', align: 'right', render: (f) => qty(f.issued_open, f.unit) },
            { key: 'total_added', header: 'Purchased', align: 'right', render: (f) => qty(f.total_added, f.unit) },
            { key: 'total_consumed', header: 'Consumed', align: 'right', render: (f) => qty(f.total_consumed, f.unit) },
            { key: 'wastage', header: 'Wastage / damage', align: 'right', render: (f) => qty(Number(f.order_wastage) + Number(f.damaged), f.unit) },
            { key: 'customer_fabric_held', header: 'Customer fabric', align: 'right', render: (f) => (Number(f.customer_fabric_held) ? qty(f.customer_fabric_held, f.unit) : '—') },
          ]} />
        </div>
      )}
      <RecordFormModal open={modal?.type === 'new'} onClose={() => setModal(null)} table="fabrics" entityLabel="Fabric" fields={FABRIC_FIELDS} onSaved={(f) => navigate(`/inventory/${f.id}`)} />
      <StockModal open={modal?.type === 'stock'} onClose={() => setModal(null)} onDone={() => reload({ silent: true })} />
    </>
  );
}
