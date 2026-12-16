import { useEffect, useState } from 'react';
import { LuPencil, LuPlus, LuUndo2, LuWallet } from 'react-icons/lu';
import { EMPLOYEE_FIELDS, RecordFormModal, withActive } from '../../components/EntityForms';
import { PaymentMethodSelect } from '../../components/forms';
import { PaymentModal } from '../../components/payments';
import RatesEditor from '../../components/RatesEditor';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Drawer, ErrorState, Field, Input, KeyValue, NumberInput, PageHeader, PageLoader,
  Segmented, Stat, Tabs, Textarea, useToast,
} from '../../components/ui';
import { list, one, rpc } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { employeeAdvancePdf, employeeSettlementPdf, outputPdf } from '../../lib/documents';
import { date, money, newClientRef, qty, today, toNumber } from '../../lib/format';
import { useAction, useLoad } from '../../lib/hooks';
import { Link, useSearchParam } from '../../lib/router';
import { PdfButtons } from '../orders/tabs/common';

function SettleDrawer({ open, onClose, employee, entries, balance, onDone }) {
  const { settings } = useAuth();
  const toast = useToast();
  const total = entries.reduce((s, e) => s + Number(e.total_amount), 0);
  const advBal = Number(balance?.advance_balance || 0);
  const [adv, setAdv] = useState('');
  const [method, setMethod] = useState('');
  const [sdate, setSdate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setAdv(String(Math.min(advBal, total) || '')); setReference(''); setNotes(''); setSdate(today()); setRef(newClientRef()); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const cash = Math.max(0, total - toNumber(adv));
  const invalid = toNumber(adv) > advBal || toNumber(adv) > total;

  const submit = () => run(async () => {
    try {
      const res = await rpc('settle_employee_entries', {
        p: { client_ref: ref, employee_id: employee.id, entry_ids: entries.map((e) => e.id), advance_adjusted: toNumber(adv), method_id: cash > 0 ? method : null, settlement_date: sdate, reference, notes },
      });
      toast.success(`Paid ${entries.length} entries · ${res.voucher_no}`, {
        label: 'Download voucher',
        onClick: async () => {
          const s = await one('employee_settlements', (q) => q.eq('id', res.id));
          await outputPdf(() => employeeSettlementPdf(settings, s), `${res.voucher_no}.pdf`);
        },
      });
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Drawer open={open} onClose={onClose} title={`Pay ${employee.name}`} subtitle="Each selected entry is paid in full. Unselected entries stay unpaid."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={invalid || !entries.length} onClick={submit}>Pay {money(cash)}</Button></>}>
      <div className="space-y-5">
        <div className="rounded-lg border border-line">
          <DataTable dense rows={entries} columns={[
            { key: 'entry_no', header: 'Entry', render: (e) => <b>{e.entry_no}</b> },
            { key: 'work_date', header: 'Date', render: (e) => date(e.work_date) },
            { key: 'order_no', header: 'Order' },
            { key: 'garment_summary', header: 'Work', render: (e) => <span className="text-xs">{e.garment_summary}</span> },
            { key: 'total_amount', header: 'Amount', align: 'right', render: (e) => money(e.total_amount) },
          ]} footer={<tr className="bg-surface font-semibold"><td className="px-3 py-2" colSpan={4}>Total ({entries.length} entries)</td><td className="px-3 py-2 text-right num">{money(total)}</td></tr>} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Adjust from advance (₹)" hint={`Advance balance ${money(advBal)}`}><NumberInput value={adv} onChange={setAdv} disabled={advBal <= 0} /></Field>
          <Field label="Pay now"><Input value={money(cash)} disabled /></Field>
          {cash > 0 && <Field label="Method" required><PaymentMethodSelect value={method} onChange={setMethod} /></Field>}
          <Field label="Date"><Input type="date" value={sdate} onChange={(e) => setSdate(e.target.value)} /></Field>
          <Field label="Reference"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
        {invalid && <Alert tone="error">The advance adjustment cannot exceed the advance balance or the total.</Alert>}
        {toNumber(adv) > 0 && !invalid && <Alert tone="info">{money(toNumber(adv))} of the advance will be recorded as used for these entries.</Alert>}
      </div>
    </Drawer>
  );
}

export default function EmployeeProfile({ employeeId }) {
  const { can, settings } = useAuth();
  const toast = useToast();
  const fin = can('finance.view');
  const [tab, setTab] = useSearchParam('tab', 'work');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(new Set());
  const [modal, setModal] = useState(null);
  const [reverse, setReverse] = useState(null);
  const { data, error, loading, reload } = useLoad(async () => {
    const [e, entries, bal, payments, allocations] = await Promise.all([
      one('employees', (q) => q.eq('id', employeeId)),
      list(fin ? 'v_work_entry_payments' : 'v_work_entries', (q) => q.eq('employee_id', employeeId).order('work_date', { ascending: false }).order('created_at', { ascending: false })),
      fin ? one('v_employee_balances', (q) => q.eq('employee_id', employeeId)) : null,
      fin ? list('v_employee_payments', (q) => q.eq('employee_id', employeeId).order('created_at', { ascending: false })) : [],
      list('stitching_allocations', (q) => q.eq('employee_id', employeeId).eq('status', 'active').order('allocation_date', { ascending: false })),
    ]);
    return { e, entries, bal, payments, allocations };
  }, [employeeId, fin]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { e, entries, bal, payments } = data;
  if (!e) return <ErrorState error={{ message: 'Employee not found' }} />;
  const refresh = () => { setSelected(new Set()); reload({ silent: true }); };
  const shown = entries.filter((w) => filter === 'all' || (filter === 'unpaid' ? w.status === 'active' && !w.is_paid : filter === 'paid' ? w.is_paid : w.status === 'void'));
  const unpaid = entries.filter((w) => w.status === 'active' && !w.is_paid);
  const selEntries = unpaid.filter((w) => selected.has(w.id));
  const toggle = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pieces = entries.filter((w) => w.status === 'active').reduce((s, w) => s + w.total_pieces, 0);

  return (
    <>
      <PageHeader back="/employees" title={e.name} meta={!e.is_active && <Badge>Inactive</Badge>} subtitle={[e.phone, e.joining_date && `Joined ${date(e.joining_date)}`].filter(Boolean).join(' · ')}
        actions={(
          <>
            {can('people.manage') && <Button icon={LuPencil} onClick={() => setModal('edit')}>Edit</Button>}
            {can('finance.record') && <Button icon={LuPlus} onClick={() => setModal('advance')}>Give advance</Button>}
          </>
        )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pieces completed" value={qty(pieces)} hint={`${entries.filter((w) => w.status === 'active').length} work entries`} />
        {fin && <Stat label="Total earnings" value={money(bal?.total_earned || 0)} hint={`Paid ${money(bal?.total_paid_entries || 0)}`} />}
        {fin && <Stat label="Outstanding" value={money(bal?.outstanding || 0)} tone={Number(bal?.outstanding) > 0 ? 'amber' : undefined} hint={`${bal?.unpaid_entries || 0} unpaid entries`} />}
        {fin && <Stat label="Advance balance" value={money(bal?.advance_balance || 0)} hint={`Given ${money(bal?.advances_given || 0)} · used ${money(bal?.advances_adjusted || 0)}`} />}
      </div>
      <Card title="Details" className="mt-4">
        <KeyValue cols={4} items={[['Phone', e.phone], ['Alternate phone', e.alt_phone], ['Address', e.address], ['ID proof', e.id_proof], ['Emergency contact', e.emergency_contact], ['UPI', e.upi_id], ['Bank', e.bank_details], ['Notes', e.notes]]} />
      </Card>
      <Tabs className="mt-6 mb-4" value={tab} onChange={setTab} tabs={[
        { value: 'work', label: 'Work entries', count: entries.length },
        { value: 'assigned', label: 'Assigned work', count: data.allocations.length },
        fin && { value: 'payments', label: 'Payments', count: payments.length },
        (fin || can('rates.manage')) && { value: 'rates', label: 'Rates' },
      ]} />

      {tab === 'work' && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'paid', label: 'Paid' }, { value: 'void', label: 'Cancelled' }]} />
            {can('finance.record') && (
              <Button variant="primary" icon={LuWallet} disabled={!selEntries.length} onClick={() => setModal('settle')}>
                Pay selected ({selEntries.length}){selEntries.length ? ` · ${money(selEntries.reduce((s, w) => s + Number(w.total_amount), 0))}` : ''}
              </Button>
            )}
          </div>
          <div className="rounded-lg border border-line">
            <DataTable rows={shown} empty="No work entries" columns={[
              can('finance.record') && { key: 'sel', header: '', render: (w) => (w.status === 'active' && !w.is_paid
                ? <input type="checkbox" className="size-4 accent-navy-900" checked={selected.has(w.id)} onChange={() => toggle(w.id)} aria-label={`Select ${w.entry_no}`} /> : null) },
              { key: 'entry_no', header: 'Entry', render: (w) => <span className="font-medium">{w.entry_no}</span> },
              { key: 'work_date', header: 'Date', render: (w) => date(w.work_date) },
              { key: 'order_no', header: 'Order', render: (w) => <Link to={`/orders/${w.order_id}?tab=stitching`} className="hover:underline">{w.order_no}</Link> },
              { key: 'garment_summary', header: 'Garments', render: (w) => <span className="text-[13px]">{w.garment_summary}</span> },
              { key: 'combination_summary', header: 'Combinations', render: (w) => <span className="text-[13px] text-slate-600">{w.combination_summary || '—'}</span> },
              fin && { key: 'breakdown', header: 'Calculation', render: (w) => (
                <span className="text-xs text-slate-500">
                  {[...(w.breakdown?.combinations || []).map((c) => `${c.count}×${c.name} @${c.rate}`), ...(w.breakdown?.garments || []).filter((g) => g.individual > 0).map((g) => `${g.individual}×${g.name} @${g.rate}`)].join(' + ')}
                </span>
              ) },
              fin && { key: 'total_amount', header: 'Amount', align: 'right', render: (w) => <b>{money(w.total_amount)}</b> },
              { key: 'status', header: 'Status', render: (w) => (w.status === 'void' ? <Badge tone="red">Cancelled</Badge> : !fin ? <Badge tone="blue">Verified</Badge> : w.is_paid ? <Badge tone="green">Paid · {w.settlement_voucher_no}</Badge> : <Badge tone="amber">Unpaid</Badge>) },
            ].filter(Boolean)} />
          </div>
        </>
      )}

      {tab === 'assigned' && <AssignedWork allocations={data.allocations} employeeId={e.id} />}

      {tab === 'payments' && fin && (
        <div className="rounded-lg border border-line">
          <DataTable rows={payments} empty="No payments yet" columns={[
            { key: 'voucher_no', header: 'Voucher', render: (p) => <span className="font-medium">{p.voucher_no}</span> },
            { key: 'txn_date', header: 'Date', render: (p) => date(p.txn_date) },
            { key: 'record_type', header: 'Type', render: (p) => (
              <span className="flex gap-1">
                <Badge tone={p.record_type === 'advance' ? 'navy' : 'green'}>{p.record_type === 'advance' ? 'Advance' : 'Settlement'}</Badge>
                {p.kind === 'reversal' && <Badge tone="red">Reversal</Badge>}{p.reversed_by && <Badge>Reversed</Badge>}
              </span>
            ) },
            { key: 'entry_count', header: 'Entries', align: 'right', render: (p) => (p.record_type === 'settlement' ? p.entry_count : '—') },
            { key: 'entries_total', header: 'Entries total', align: 'right', render: (p) => (p.entries_total === null ? '—' : money(p.entries_total)) },
            { key: 'advance_adjusted', header: 'Advance used', align: 'right', render: (p) => (p.advance_adjusted === null ? '—' : money(p.advance_adjusted)) },
            { key: 'amount', header: 'Paid', align: 'right', render: (p) => <b>{money(p.amount)}</b> },
            { key: 'method_name', header: 'Method', render: (p) => p.method_name || '—' },
            { key: 'x', header: '', align: 'right', render: (p) => (
              <div className="flex justify-end gap-1.5">
                <PdfButtons label="Voucher" filename={`${p.voucher_no}.pdf`} build={async () => {
                  if (p.record_type === 'advance') return employeeAdvancePdf(settings, p);
                  const s = await one('employee_settlements', (q) => q.eq('id', p.id));
                  return employeeSettlementPdf(settings, s);
                }} />
                {can('finance.correct') && p.kind !== 'reversal' && !p.reversed_by && <Button size="sm" variant="ghost" icon={LuUndo2} onClick={() => setReverse(p)}>Reverse</Button>}
              </div>
            ) },
          ]} />
        </div>
      )}
      {tab === 'rates' && <RatesEditor kind="employee" ownerId={e.id} canEdit={can('rates.manage')} />}

      <RecordFormModal open={modal === 'edit'} onClose={() => setModal(null)} table="employees" entityLabel="Employee" fields={withActive(EMPLOYEE_FIELDS)} initial={e} onSaved={refresh} />
      <PaymentModal open={modal === 'advance'} onClose={() => setModal(null)} target="employee_advance" context={{ employee_id: e.id }} onDone={refresh} />
      <SettleDrawer open={modal === 'settle'} onClose={() => setModal(null)} employee={e} entries={selEntries} balance={bal} onDone={refresh} />
      <ConfirmDialog open={Boolean(reverse)} onClose={() => setReverse(null)} title={`Reverse ${reverse?.voucher_no}?`} danger reason confirmLabel="Create reversal"
        onConfirm={async (r) => {
          const res = reverse.record_type === 'advance'
            ? await rpc('reverse_employee_advance', { p_advance_id: reverse.id, p_reason: r })
            : await rpc('reverse_employee_settlement', { p_settlement_id: reverse.id, p_reason: r });
          toast.success(`Reversal ${res.voucher_no} created`); refresh();
        }}>
        <p>{reverse?.record_type === 'settlement' ? 'The settled work entries become unpaid again and any advance used is restored.' : 'The advance is cancelled with a reversal entry.'} The original record is kept.</p>
      </ConfirmDialog>
    </>
  );
}

function AssignedWork({ allocations }) {
  const { data } = useLoad(async () => {
    if (!allocations.length) return [];
    const [items, orders] = await Promise.all([
      list('allocation_items', (q) => q.in('allocation_id', allocations.map((a) => a.id))),
      list('v_orders', (q) => q.in('id', [...new Set(allocations.map((a) => a.order_id))])),
    ]);
    const om = Object.fromEntries(orders.map((o) => [o.id, o]));
    return allocations.map((a) => ({ ...a, order: om[a.order_id], qty: items.filter((i) => i.allocation_id === a.id).reduce((s, i) => s + i.quantity, 0) }));
  }, [allocations.map((a) => a.id).join()]);
  return (
    <div className="rounded-lg border border-line">
      <DataTable rows={data || []} empty="No active allocations. Work can also be recorded without allocation." columns={[
        { key: 'allocation_date', header: 'Allocated', render: (a) => date(a.allocation_date) },
        { key: 'order', header: 'Order', render: (a) => <Link to={`/orders/${a.order_id}?tab=stitching`} className="hover:underline">{a.order?.order_no}</Link> },
        { key: 'customer', header: 'Customer', render: (a) => a.order?.customer_name },
        { key: 'qty', header: 'Pieces allocated', align: 'right' },
        { key: 'notes', header: 'Notes', render: (a) => a.notes || '—' },
      ]} />
    </div>
  );
}
