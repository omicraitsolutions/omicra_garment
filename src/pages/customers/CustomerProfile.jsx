import { useState } from 'react';
import { LuPencil, LuPlus } from 'react-icons/lu';
import { CUSTOMER_FIELDS, RecordFormModal, withActive } from '../../components/EntityForms';
import {
  Badge, Button, ButtonLink, Card, DataTable, ErrorState, KeyValue, OrderStatusBadge, PageHeader, PageLoader, ProgressBar, Stat, Tabs,
} from '../../components/ui';
import { list, one } from '../../lib/api';
import WhatsAppMenu from '../../components/WhatsAppMenu';
import { customerMessages } from '../../lib/whatsapp';
import { useAuth } from '../../lib/auth';
import { customerReceiptPdf } from '../../lib/documents';
import { date, money, qty } from '../../lib/format';
import { useLoad } from '../../lib/hooks';
import { useNavigate, useSearchParam } from '../../lib/router';
import { PdfButtons } from '../orders/tabs/common';

export default function CustomerProfile({ customerId }) {
  const { can, settings } = useAuth();
  const navigate = useNavigate();
  const fin = can('finance.view');
  const [tab, setTab] = useSearchParam('tab', 'orders');
  const [edit, setEdit] = useState(false);
  const { data, error, loading, reload } = useLoad(async () => {
    const [customer, orders, balance, fins, payments] = await Promise.all([
      one('customers', (q) => q.eq('id', customerId)),
      list('v_orders', (q) => q.eq('customer_id', customerId).order('order_date', { ascending: false })),
      fin ? one('v_customer_balances', (q) => q.eq('customer_id', customerId)) : null,
      fin ? list('v_order_financials', (q) => q.eq('customer_id', customerId)) : [],
      fin ? list('v_customer_payments', (q) => q.eq('customer_id', customerId).order('created_at', { ascending: false })) : [],
    ]);
    const fmap = Object.fromEntries(fins.map((f) => [f.order_id, f]));
    return { customer, orders: orders.map((o) => ({ ...o, fin: fmap[o.id] })), balance, payments };
  }, [customerId, fin]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { customer: c, orders, balance, payments } = data;
  if (!c) return <ErrorState error={{ message: 'Customer not found' }} />;

  return (
    <>
      <PageHeader back="/customers" title={c.name} meta={!c.is_active && <Badge>Inactive</Badge>} subtitle={[c.contact_person, c.phone, c.city].filter(Boolean).join(' · ')}
        actions={(
          <>
            <WhatsAppMenu phone={c.phone} options={[
              { label: 'Order received', text: customerMessages.orderCreated({ customer: c.contact_person || c.name, business: null }) },
              { label: 'Thank you', text: customerMessages.thanks({ customer: c.contact_person || c.name, business: null }) },
            ]} />
            {can('orders.create') && <Button icon={LuPencil} onClick={() => setEdit(true)}>Edit</Button>}
            {can('orders.create') && <ButtonLink to="/orders/new" variant="primary" icon={LuPlus}>New order</ButtonLink>}
          </>
        )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders" value={orders.length} hint={`${orders.filter((o) => ['open', 'in_production'].includes(o.status)).length} active`} />
        {fin && <Stat label="Total order value" value={money(balance?.total_order_value || 0)} />}
        {fin && <Stat label="Payments received" value={money(balance?.total_received || 0)} tone="green" />}
        {fin && <Stat label="Outstanding" value={money(balance?.outstanding || 0)} tone={Number(balance?.outstanding) > 0 ? 'amber' : undefined} />}
      </div>
      <Card title="Details" className="mt-4">
        <KeyValue cols={4} items={[['Phone', c.phone], ['Alternate phone', c.alt_phone], ['Email', c.email], ['GSTIN', c.gstin], ['Address', [c.address, c.city].filter(Boolean).join(', ')], ['Notes', c.notes]]} />
      </Card>
      <Tabs className="mt-6 mb-4" value={tab} onChange={setTab} tabs={[{ value: 'orders', label: 'Order history', count: orders.length }, fin && { value: 'payments', label: 'Transactions', count: payments.length }]} />
      {tab === 'orders' && (
        <div className="rounded-lg border border-line">
          <DataTable rows={orders} empty="No orders yet" onRowClick={(o) => navigate(`/orders/${o.id}`)} columns={[
            { key: 'order_no', header: 'Order', render: (o) => <span className="font-medium">{o.order_no}</span> },
            { key: 'order_date', header: 'Date', render: (o) => date(o.order_date) },
            { key: 'garment_names', header: 'Garments' },
            { key: 'total_qty', header: 'Qty', align: 'right', render: (o) => qty(o.total_qty) },
            { key: 'progress', header: 'Delivered', render: (o) => <div className="w-28"><ProgressBar value={o.progress_pct} /></div> },
            { key: 'status', header: 'Status', render: (o) => <OrderStatusBadge status={o.status} /> },
            fin && { key: 'total', header: 'Amount', align: 'right', render: (o) => money(o.fin?.total_amount) },
            fin && { key: 'out', header: 'Outstanding', align: 'right', render: (o) => <b>{money(o.fin?.outstanding)}</b> },
          ].filter(Boolean)} />
        </div>
      )}
      {tab === 'payments' && fin && (
        <div className="rounded-lg border border-line">
          <DataTable rows={payments} empty="No payments yet" columns={[
            { key: 'receipt_no', header: 'Receipt', render: (p) => <span className="font-medium">{p.receipt_no}</span> },
            { key: 'payment_date', header: 'Date', render: (p) => date(p.payment_date) },
            { key: 'order_no', header: 'Order' },
            { key: 'kind', header: 'Type', render: (p) => <span className="flex gap-1"><Badge>{p.kind}</Badge>{p.reversed_by && <Badge tone="gray">Reversed</Badge>}</span> },
            { key: 'method_name', header: 'Method', render: (p) => p.method_name || '—' },
            { key: 'amount', header: 'Amount', align: 'right', render: (p) => <b>{money(p.amount)}</b> },
            { key: 'x', header: '', align: 'right', render: (p) => <PdfButtons label="Receipt" filename={`${p.receipt_no}.pdf`} build={() => customerReceiptPdf(settings, p)} /> },
          ]} />
        </div>
      )}
      <RecordFormModal open={edit} onClose={() => setEdit(false)} table="customers" entityLabel="Customer" fields={withActive(CUSTOMER_FIELDS)} initial={c} onSaved={() => reload({ silent: true })} />
    </>
  );
}
