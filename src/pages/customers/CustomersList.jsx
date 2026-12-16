import { useState } from 'react';
import { LuContact, LuPlus } from 'react-icons/lu';
import { CUSTOMER_FIELDS, RecordFormModal } from '../../components/EntityForms';
import {
  Badge, Button, DataTable, EmptyState, ErrorState, PageHeader, PageLoader, SearchInput, Select, Toolbar,
} from '../../components/ui';
import { likeTerm, list } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { money } from '../../lib/format';
import { useDebounced, useLoad } from '../../lib/hooks';
import { useNavigate, useSearchParam } from '../../lib/router';

export default function CustomersList() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useSearchParam('q', '');
  const [status, setStatus] = useSearchParam('status', 'active');
  const [open, setOpen] = useState(false);
  const term = useDebounced(search).trim();
  const fin = can('finance.view');
  const { data, error, loading, reload } = useLoad(async () => {
    const rows = await list('customers', (q) => {
      let x = q.order('name');
      if (status === 'active') x = x.eq('is_active', true);
      if (status === 'inactive') x = x.eq('is_active', false);
      if (term) x = x.or(`name.ilike.${likeTerm(term)},phone.ilike.${likeTerm(term)},city.ilike.${likeTerm(term)},contact_person.ilike.${likeTerm(term)}`);
      return x.limit(500);
    });
    if (!fin) return rows;
    const bal = await list('v_customer_balances');
    const map = Object.fromEntries(bal.map((b) => [b.customer_id, b]));
    return rows.map((r) => ({ ...r, ...map[r.id] }));
  }, [term, status, fin]);

  return (
    <>
      <PageHeader title="Customers" helpSection="customers" subtitle="Customer details, orders and balances"
        actions={can('orders.create') && <Button variant="primary" icon={LuPlus} onClick={() => setOpen(true)}>New customer</Button>} />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, phone, city…" className="sm:w-80" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-40" aria-label="Status">
          <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option>
        </Select>
      </Toolbar>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !data.length ? (
        <EmptyState icon={LuContact} title="No customers found" action={can('orders.create') && <Button icon={LuPlus} onClick={() => setOpen(true)}>Add a customer</Button>} />
      ) : (
        <div className="rounded-lg border border-line">
          <DataTable rows={data} onRowClick={(c) => navigate(`/customers/${c.id}`)} columns={[
            { key: 'name', header: 'Customer', render: (c) => <span className="font-medium text-slate-900">{c.name}{!c.is_active && <Badge className="ml-2">Inactive</Badge>}</span> },
            { key: 'contact_person', header: 'Contact', render: (c) => c.contact_person || '—' },
            { key: 'phone', header: 'Phone', render: (c) => c.phone || '—' },
            { key: 'city', header: 'City', render: (c) => c.city || '—' },
            fin && { key: 'order_count', header: 'Orders', align: 'right', render: (c) => c.order_count ?? 0 },
            fin && { key: 'total_order_value', header: 'Order value', align: 'right', render: (c) => money(c.total_order_value || 0) },
            fin && { key: 'outstanding', header: 'Outstanding', align: 'right', render: (c) => <b className={Number(c.outstanding) > 0 ? 'text-amber-700' : ''}>{money(c.outstanding || 0)}</b> },
          ].filter(Boolean)} />
        </div>
      )}
      <RecordFormModal open={open} onClose={() => setOpen(false)} table="customers" entityLabel="Customer" fields={CUSTOMER_FIELDS} onSaved={(c) => navigate(`/customers/${c.id}`)} />
    </>
  );
}
