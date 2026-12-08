import { useState } from 'react';
import { PaymentModal } from '../../components/payments';
import {
  Badge, Button, DataTable, ErrorState, Field, Input, PageHeader, PageLoader, SearchInput, Segmented, Select, Stat, Tabs, Toolbar,
} from '../../components/ui';
import { list } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { addDays, date, money, today } from '../../lib/format';
import { useDebounced, useLoad } from '../../lib/hooks';
import { Link, useNavigate, useSearchParam } from '../../lib/router';

function Receivables() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('orders');
  const [q, setQ] = useState('');
  const [pay, setPay] = useState(null);
  const term = useDebounced(q).toLowerCase();
  const { data, error, loading, reload } = useLoad(async () => {
    const [orders, customers] = await Promise.all([
      list('v_order_financials', (x) => x.neq('outstanding', 0).order('order_date', { ascending: true })),
      list('v_customer_balances', (x) => x.neq('outstanding', 0).order('outstanding', { ascending: false })),
    ]);
    return { orders, customers };
  }, []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const orders = data.orders.filter((o) => !term || `${o.order_no} ${o.customer_name}`.toLowerCase().includes(term));
  const customers = data.customers.filter((c) => !term || c.name.toLowerCase().includes(term));
  const total = data.orders.filter((o) => o.outstanding > 0).reduce((s, o) => s + Number(o.outstanding), 0);
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total receivable" value={money(total)} tone="amber" />
        <Stat label="Orders with balance" value={data.orders.filter((o) => o.outstanding > 0).length} />
        <Stat label="Credits / refunds due" value={money(-data.orders.filter((o) => o.outstanding < 0).reduce((s, o) => s + Number(o.outstanding), 0))} />
      </div>
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search order or customer" className="sm:w-72" />
        <Segmented value={mode} onChange={setMode} options={[{ value: 'orders', label: 'By order' }, { value: 'customers', label: 'By customer' }]} />
      </Toolbar>
      <div className="rounded-lg border border-line">
        {mode === 'orders' ? (
          <DataTable rowKey="order_id" rows={orders} empty="No outstanding balances" columns={[
            { key: 'order_no', header: 'Order', render: (o) => <Link to={`/orders/${o.order_id}?tab=financials`} className="font-medium hover:underline">{o.order_no}</Link> },
            { key: 'customer_name', header: 'Customer' },
            { key: 'order_date', header: 'Date', render: (o) => date(o.order_date) },
            { key: 'status', header: 'Status', render: (o) => <Badge>{o.status.replace('_', ' ')}</Badge> },
            { key: 'total_amount', header: 'Amount', align: 'right', render: (o) => money(o.total_amount) },
            { key: 'amount_received', header: 'Received', align: 'right', render: (o) => money(o.amount_received) },
            { key: 'outstanding', header: 'Outstanding', align: 'right', render: (o) => <b className={o.outstanding < 0 ? 'text-violet-700' : ''}>{money(o.outstanding)}</b> },
            { key: 'x', header: '', align: 'right', render: (o) => can('finance.record') && <Button size="sm" onClick={() => setPay(o)}>{o.outstanding < 0 ? 'Refund' : 'Receive'}</Button> },
          ]} />
        ) : (
          <DataTable rowKey="customer_id" rows={customers} empty="No outstanding balances" onRowClick={(c) => navigate(`/customers/${c.customer_id}?tab=payments`)} columns={[
            { key: 'name', header: 'Customer', render: (c) => <span className="font-medium">{c.name}</span> },
            { key: 'order_count', header: 'Orders', align: 'right' },
            { key: 'total_order_value', header: 'Order value', align: 'right', render: (c) => money(c.total_order_value) },
            { key: 'total_received', header: 'Received', align: 'right', render: (c) => money(c.total_received) },
            { key: 'outstanding', header: 'Outstanding', align: 'right', render: (c) => <b>{money(c.outstanding)}</b> },
          ]} />
        )}
      </div>
      <PaymentModal open={Boolean(pay)} onClose={() => setPay(null)} target="customer" context={{ order_id: pay?.order_id }} outstanding={pay ? Number(pay.outstanding) : 0}
        kinds={pay?.outstanding < 0 || pay?.status === 'cancelled' ? [['refund', 'Refund to customer']] : [['payment', 'Payment'], ['advance', 'Advance'], ['refund', 'Refund']]}
        onDone={() => reload({ silent: true })} />
    </>
  );
}

function ContractorPayables() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const [pay, setPay] = useState(null);
  const { data, error, loading, reload } = useLoad(() => list('v_contractor_balances', (q) => q.order('outstanding', { ascending: false })), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total payable" value={money(data.filter((c) => c.outstanding > 0).reduce((s, c) => s + Number(c.outstanding), 0))} tone="amber" />
        <Stat label="Advances outstanding" value={money(-data.filter((c) => c.outstanding < 0).reduce((s, c) => s + Number(c.outstanding), 0))} hint="Paid ahead of received work" />
        <Stat label="Challans without rate" value={data.reduce((s, c) => s + c.distributions_rate_pending, 0)} />
      </div>
      <div className="rounded-lg border border-line">
        <DataTable rowKey="contractor_id" rows={data} onRowClick={(c) => navigate(`/contractors/${c.contractor_id}?tab=payments`)} columns={[
          { key: 'name', header: 'Contractor', render: (c) => <span className="font-medium">{c.name}{c.kind === 'branch' && <Badge tone="navy" className="ml-2">Branch</Badge>}</span> },
          { key: 'total_payable', header: 'Payable (received work)', align: 'right', render: (c) => money(c.total_payable) },
          { key: 'total_paid', header: 'Paid', align: 'right', render: (c) => money(c.total_paid) },
          { key: 'outstanding', header: 'Outstanding', align: 'right', render: (c) => <b className={c.outstanding < 0 ? 'text-violet-700' : ''}>{money(c.outstanding)}</b> },
          { key: 'distributions_rate_pending', header: 'Rate pending', align: 'right', render: (c) => (c.distributions_rate_pending ? <Badge tone="amber">{c.distributions_rate_pending}</Badge> : '—') },
          { key: 'x', header: '', align: 'right', render: (c) => can('finance.record') && <Button size="sm" onClick={(e) => { e.stopPropagation(); setPay(c); }}>Pay</Button> },
        ]} />
      </div>
      <PaymentModal open={Boolean(pay)} onClose={() => setPay(null)} target="contractor" context={{ contractor_id: pay?.contractor_id }} outstanding={pay ? Number(pay.outstanding) : 0}
        kinds={[['payment', 'Payment for work'], ['advance', 'Advance']]} onDone={() => reload({ silent: true })} />
    </>
  );
}

function EmployeePayables() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => list('v_employee_balances', (q) => q.order('outstanding', { ascending: false })), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Unpaid work entries" value={money(data.reduce((s, e) => s + Number(e.outstanding), 0))} tone="amber" hint={`${data.reduce((s, e) => s + e.unpaid_entries, 0)} entries`} />
        <Stat label="Advance balances" value={money(data.reduce((s, e) => s + Number(e.advance_balance), 0))} hint="Given, not yet adjusted" />
        <Stat label="Total earned" value={money(data.reduce((s, e) => s + Number(e.total_earned), 0))} />
      </div>
      <div className="rounded-lg border border-line">
        <DataTable rowKey="employee_id" rows={data} onRowClick={(e) => navigate(`/employees/${e.employee_id}?tab=work`)} columns={[
          { key: 'name', header: 'Employee', render: (e) => <span className="font-medium">{e.name}{!e.is_active && <Badge className="ml-2">Inactive</Badge>}</span> },
          { key: 'total_earned', header: 'Earned', align: 'right', render: (e) => money(e.total_earned) },
          { key: 'total_paid_entries', header: 'Paid', align: 'right', render: (e) => money(e.total_paid_entries) },
          { key: 'unpaid_entries', header: 'Unpaid entries', align: 'right' },
          { key: 'outstanding', header: 'Outstanding', align: 'right', render: (e) => <b>{money(e.outstanding)}</b> },
          { key: 'advance_balance', header: 'Advance balance', align: 'right', render: (e) => money(e.advance_balance) },
          { key: 'x', header: '', align: 'right', render: () => <span className="text-xs text-navy-700">Pay entries →</span> },
        ]} />
      </div>
    </>
  );
}

function Transactions() {
  const [type, setType] = useState('customer');
  const [from, setFrom] = useState(addDays(today(), -30));
  const [to, setTo] = useState(today());
  const cfg = {
    customer: { view: 'v_customer_payments', date: 'payment_date', no: 'receipt_no', party: 'customer_name', link: (r) => `/orders/${r.order_id}?tab=financials`, extra: (r) => r.order_no },
    contractor: { view: 'v_contractor_payments', date: 'payment_date', no: 'payment_no', party: 'contractor_name', link: (r) => `/contractors/${r.contractor_id}?tab=payments`, extra: (r) => r.challan_no },
    employee: { view: 'v_employee_payments', date: 'txn_date', no: 'voucher_no', party: 'employee_name', link: (r) => `/employees/${r.employee_id}?tab=payments`, extra: (r) => r.record_type },
  }[type];
  const navigate = useNavigate();
  const { data, error, loading, reload } = useLoad(() => list(cfg.view, (q) => q.gte(cfg.date, from).lte(cfg.date, to).order(cfg.date, { ascending: false }).limit(1000)), [type, from, to]);
  return (
    <>
      <Toolbar>
        <Select value={type} onChange={(e) => setType(e.target.value)} className="sm:w-56" aria-label="Type">
          <option value="customer">Customer payments</option><option value="contractor">Contractor payments</option><option value="employee">Employee payments & advances</option>
        </Select>
        <Field><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" /></Field>
        <Field><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" /></Field>
        {data && <span className="text-sm text-slate-600 sm:ml-auto">Net total <b className="num">{money(data.reduce((s, r) => s + Number(r.amount), 0))}</b></span>}
      </Toolbar>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : (
        <div className="rounded-lg border border-line">
          <DataTable rows={data} empty="No transactions in this period" onRowClick={(r) => navigate(cfg.link(r))} columns={[
            { key: 'no', header: 'No.', render: (r) => <span className="font-medium">{r[cfg.no]}</span> },
            { key: 'd', header: 'Date', render: (r) => date(r[cfg.date]) },
            { key: 'party', header: 'Paid by / to', render: (r) => r[cfg.party] },
            { key: 'extra', header: type === 'customer' ? 'Order' : type === 'contractor' ? 'Challan' : 'Record', render: (r) => cfg.extra(r) || '—' },
            { key: 'kind', header: 'Type', render: (r) => <span className="flex gap-1"><Badge>{r.kind}</Badge>{r.reversed_by && <Badge tone="gray">Reversed</Badge>}</span> },
            { key: 'method_name', header: 'Method', render: (r) => r.method_name || '—' },
            { key: 'amount', header: 'Amount', align: 'right', render: (r) => <b>{money(r.amount)}</b> },
          ]} />
        </div>
      )}
    </>
  );
}

export default function FinanceHome() {
  const [tab, setTab] = useSearchParam('tab', 'receivables');
  return (
    <>
      <PageHeader title="Finance" subtitle="Customer receivables, contractor payables and employee payables are kept separate" />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={[
        { value: 'receivables', label: 'Customer receivables' },
        { value: 'contractors', label: 'Contractor payables' },
        { value: 'employees', label: 'Employee payables' },
        { value: 'transactions', label: 'Transactions' },
      ]} />
      {tab === 'receivables' && <Receivables />}
      {tab === 'contractors' && <ContractorPayables />}
      {tab === 'employees' && <EmployeePayables />}
      {tab === 'transactions' && <Transactions />}
    </>
  );
}
