import { useState } from 'react';
import { LuPencil, LuPlus, LuUndo2 } from 'react-icons/lu';
import { CONTRACTOR_FIELDS, RecordFormModal, withActive } from '../../components/EntityForms';
import { PaymentModal } from '../../components/payments';
import RatesEditor from '../../components/RatesEditor';
import WhatsAppMenu from '../../components/WhatsAppMenu';
import { contractorMessages } from '../../lib/whatsapp';
import {
  Badge, Button, Card, ConfirmDialog, DataTable, ErrorState, KeyValue, PageHeader, PageLoader, Stat, Tabs, useToast,
} from '../../components/ui';
import { list, one, rpc } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { contractorVoucherPdf, jobChallanPdf } from '../../lib/documents';
import { date, lotLabel, money, qty } from '../../lib/format';
import { useLoad } from '../../lib/hooks';
import { Link, useSearchParam } from '../../lib/router';
import { PdfButtons } from '../orders/tabs/common';

export default function ContractorProfile({ contractorId }) {
  const { can, settings } = useAuth();
  const toast = useToast();
  const fin = can('finance.view');
  const [tab, setTab] = useSearchParam('tab', 'work');
  const [edit, setEdit] = useState(false);
  const [pay, setPay] = useState(false);
  const [reverse, setReverse] = useState(null);
  const { data, error, loading, reload } = useLoad(async () => {
    const [c, dists, bal, payments] = await Promise.all([
      one('contractors', (q) => q.eq('id', contractorId)),
      list(fin ? 'v_distribution_financials' : 'v_distribution_summary', (q) => q.eq('contractor_id', contractorId).order('issue_date', { ascending: false })),
      fin ? one('v_contractor_balances', (q) => q.eq('contractor_id', contractorId)) : null,
      fin ? list('v_contractor_payments', (q) => q.eq('contractor_id', contractorId).order('created_at', { ascending: false })) : [],
    ]);
    return { c, dists, bal, payments };
  }, [contractorId, fin]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { c, dists, bal, payments } = data;
  if (!c) return <ErrorState error={{ message: 'Contractor not found' }} />;
  const active = dists.filter((d) => d.status === 'active');
  const sum = (k) => active.reduce((s, d) => s + d[k], 0);
  const refresh = () => reload({ silent: true });

  return (
    <>
      <PageHeader back="/contractors" title={c.name}
        meta={<>{c.kind === 'branch' && <Badge tone="navy">Branch</Badge>}{!c.is_active && <Badge>Inactive</Badge>}</>}
        subtitle={[c.contact_person, c.phone].filter(Boolean).join(' · ')}
        actions={(
          <>
            <WhatsAppMenu phone={c.phone} options={[
              { label: 'New work assigned', text: contractorMessages.assigned({ contractor: c.contact_person || c.name, business: null }) },
              { label: 'Work received', text: contractorMessages.workReceived({ contractor: c.contact_person || c.name, business: null }) },
              { label: 'Thank you (work completed)', text: contractorMessages.completed({ contractor: c.contact_person || c.name, business: null }) },
            ]} />
            {can('people.manage') && <Button icon={LuPencil} onClick={() => setEdit(true)}>Edit</Button>}
            {can('finance.record') && <Button variant="primary" icon={LuPlus} onClick={() => setPay(true)}>Record payment</Button>}
          </>
        )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Assigned (issued)" value={qty(sum('issued_qty'))} hint={`${active.length} challans`} />
        <Stat label="Received" value={qty(sum('received_qty'))} hint={sum('shortfall_qty') ? `${sum('shortfall_qty')} short / lost` : 'Completed work'} />
        <Stat label="Pending" value={qty(sum('pending_qty'))} tone={sum('pending_qty') ? 'amber' : undefined} hint={`${active.filter((d) => d.pending_qty > 0).length} open challans`} />
        {fin ? <Stat label="Outstanding" value={money(bal?.outstanding || 0)} hint={`Payable ${money(bal?.total_payable || 0)} · Paid ${money(bal?.total_paid || 0)}`} tone={Number(bal?.outstanding) > 0 ? 'amber' : undefined} />
          : <Stat label="Completed challans" value={active.filter((d) => d.pending_qty === 0).length} />}
      </div>
      {fin && bal?.distributions_rate_pending > 0 && <p className="mt-2 text-[13px] text-amber-700">{bal.distributions_rate_pending} challan(s) have no agreed rate yet — set it from the order's Distribution tab.</p>}
      <Card title="Details" className="mt-4">
        <KeyValue cols={4} items={[['Type', c.kind === 'branch' ? 'Own branch / unit' : 'Outside contractor'], ['Phone', c.phone], ['Alternate phone', c.alt_phone], ['Address', c.address], ['Notes', c.notes]]} />
      </Card>
      <Tabs className="mt-6 mb-4" value={tab} onChange={setTab} tabs={[
        { value: 'work', label: 'Work & challans', count: dists.length },
        fin && { value: 'payments', label: 'Payments', count: payments.length },
        (fin || can('rates.manage')) && { value: 'rates', label: 'Rates' },
      ]} />
      {tab === 'work' && (
        <div className="rounded-lg border border-line">
          <DataTable rowKey="distribution_id" rows={dists} empty="No work given yet" columns={[
            { key: 'challan_no', header: 'Challan', render: (d) => <span className="font-medium">{d.challan_no}{d.status === 'void' && <Badge tone="red" className="ml-2">Cancelled</Badge>}</span> },
            { key: 'issue_date', header: 'Date', render: (d) => date(d.issue_date) },
            { key: 'order_no', header: 'Order', render: (d) => <Link to={`/orders/${d.order_id}?tab=distribution`} className="hover:underline">{d.order_no}</Link> },
            { key: 'garment', header: 'Garment', render: (d) => lotLabel(d) },
            { key: 'issued_qty', header: 'Issued', align: 'right' },
            { key: 'received_qty', header: 'Received', align: 'right' },
            { key: 'pending_qty', header: 'Pending', align: 'right', render: (d) => <b className={d.pending_qty ? 'text-amber-700' : ''}>{d.pending_qty}</b> },
            fin && { key: 'agreed_rate', header: 'Rate', align: 'right', render: (d) => (d.agreed_rate === null ? <Badge tone="amber">Pending</Badge> : money(d.agreed_rate)) },
            fin && { key: 'payable_amount', header: 'Payable', align: 'right', render: (d) => money(d.payable_amount) },
            { key: 'x', header: '', align: 'right', render: (d) => (
              <PdfButtons label="Challan" filename={`${d.challan_no}.pdf`} build={async () => {
                const detail = await rpc('get_order_detail', { p_order_id: d.order_id });
                const dist = detail.distributions.find((x) => x.distribution_id === d.distribution_id);
                return jobChallanPdf(settings, detail, dist, { showRate: settings?.challan_show_rates && fin });
              }} />
            ) },
          ].filter(Boolean)} />
        </div>
      )}
      {tab === 'payments' && fin && (
        <div className="rounded-lg border border-line">
          <DataTable rows={payments} empty="No payments yet" columns={[
            { key: 'payment_no', header: 'Voucher', render: (p) => <span className="font-medium">{p.payment_no}</span> },
            { key: 'payment_date', header: 'Date', render: (p) => date(p.payment_date) },
            { key: 'kind', header: 'Type', render: (p) => <span className="flex gap-1"><Badge tone={p.kind === 'advance' ? 'navy' : p.kind === 'reversal' ? 'red' : 'green'}>{p.kind}</Badge>{p.reversed_by && <Badge>Reversed</Badge>}</span> },
            { key: 'challan_no', header: 'Challan', render: (p) => p.challan_no || '—' },
            { key: 'method_name', header: 'Method', render: (p) => p.method_name || '—' },
            { key: 'amount', header: 'Amount', align: 'right', render: (p) => <b>{money(p.amount)}</b> },
            { key: 'x', header: '', align: 'right', render: (p) => (
              <div className="flex justify-end gap-1.5">
                <PdfButtons label="Voucher" filename={`${p.payment_no}.pdf`} build={() => contractorVoucherPdf(settings, p)} />
                {can('finance.correct') && p.kind !== 'reversal' && !p.reversed_by && <Button size="sm" variant="ghost" icon={LuUndo2} onClick={() => setReverse(p)}>Reverse</Button>}
              </div>
            ) },
          ]} />
        </div>
      )}
      {tab === 'rates' && <RatesEditor kind="contractor" ownerId={c.id} canEdit={can('rates.manage')} />}

      <RecordFormModal open={edit} onClose={() => setEdit(false)} table="contractors" entityLabel="Contractor" fields={withActive(CONTRACTOR_FIELDS)} initial={c} onSaved={refresh} />
      <PaymentModal open={pay} onClose={() => setPay(false)} target="contractor" context={{ contractor_id: c.id }} onDone={refresh}
        outstanding={bal ? Number(bal.outstanding) : undefined} kinds={[['payment', 'Payment for work'], ['advance', 'Advance']]}
        distributions={active.filter((d) => Number(d.payable_amount) > Number(d.linked_paid))} />
      <ConfirmDialog open={Boolean(reverse)} onClose={() => setReverse(null)} title={`Reverse ${reverse?.payment_no}?`} danger reason confirmLabel="Create reversal"
        onConfirm={async (r) => { const res = await rpc('reverse_contractor_payment', { p_payment_id: reverse.id, p_reason: r }); toast.success(`Reversal ${res.payment_no} created`); refresh(); }}>
        <p>The original payment is kept and a reversal entry is added.</p>
      </ConfirmDialog>
    </>
  );
}
