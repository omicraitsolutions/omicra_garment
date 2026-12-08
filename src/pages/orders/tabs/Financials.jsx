import { useEffect, useState } from 'react';
import { LuPencil, LuPlus, LuUndo2 } from 'react-icons/lu';
import { PaymentModal } from '../../../components/payments';
import {
  Badge, Button, Card, ConfirmDialog, DataTable, Field, Input, Modal, NumberInput, Stat, useToast,
} from '../../../components/ui';
import { rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { customerReceiptPdf } from '../../../lib/documents';
import { date, lotLabel, money, qty, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { allLots, PdfButtons } from './common';

function TermsModal({ open, onClose, detail, onDone }) {
  const toast = useToast();
  const f = detail.financials;
  const [discount, setDiscount] = useState('');
  const [charges, setCharges] = useState('');
  const [note, setNote] = useState('');
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setDiscount(f.discount_amount); setCharges(f.charges_amount); setNote(f.charges_note || ''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => run(async () => {
    try {
      await rpc('update_order', { p: { order_id: detail.order.id, discount_amount: toNumber(discount), charges_amount: toNumber(charges), charges_note: note } });
      toast.success('Order amount updated'); onDone(); onClose();
    } catch (e) { toast.error(e); }
  });
  return (
    <Modal open={open} onClose={onClose} title="Discount & additional charges" footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Discount (₹)"><NumberInput value={discount} onChange={setDiscount} /></Field>
        <Field label="Additional charges (₹)"><NumberInput value={charges} onChange={setCharges} /></Field>
        <Field label="Charges description" className="sm:col-span-2"><Input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <p className="text-xs text-slate-500 sm:col-span-2">The change is recorded in the order's activity history.</p>
      </div>
    </Modal>
  );
}

export default function Financials({ detail, refresh }) {
  const { can, settings } = useAuth();
  const toast = useToast();
  const f = detail.financials;
  const [payOpen, setPayOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [reverse, setReverse] = useState(null);
  if (!f) return null;
  const lots = allLots(detail);
  const cancelled = detail.order.status === 'cancelled';

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Order amount" value={money(f.total_amount)} hint={cancelled ? 'Cancelled order' : undefined} />
        <Stat label="Received" value={money(f.amount_received)} tone="green" />
        <Stat label={f.outstanding < 0 ? 'Credit / refund due' : 'Outstanding'} value={money(Math.abs(f.outstanding))} tone={f.outstanding > 0 ? 'amber' : undefined} />
        <Stat label="Payments" value={detail.payments.length} hint="Including advances & corrections" />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card title="Amount breakdown" className="lg:col-span-2" padded={false}
          actions={can('orders.create') && !cancelled && <Button size="sm" variant="ghost" icon={LuPencil} onClick={() => setTermsOpen(true)}>Discount / charges</Button>}>
          <table className="w-full text-sm">
            <tbody>
              {lots.map((l) => (
                <tr key={l.lot_id} className="border-b border-line">
                  <td className="px-4 py-2">{lotLabel(l)}<span className="block text-xs text-slate-500">{qty(l.ordered)} × {money(l.unit_price)}</span></td>
                  <td className="px-4 py-2 text-right num">{money(l.ordered * Number(l.unit_price || 0))}</td>
                </tr>
              ))}
              <tr className="border-b border-line"><td className="px-4 py-2 text-slate-500">Subtotal</td><td className="px-4 py-2 text-right num">{money(f.subtotal)}</td></tr>
              <tr className="border-b border-line"><td className="px-4 py-2 text-slate-500">Discount</td><td className="px-4 py-2 text-right num">− {money(f.discount_amount)}</td></tr>
              <tr className="border-b border-line"><td className="px-4 py-2 text-slate-500">Additional charges{f.charges_note ? ` (${f.charges_note})` : ''}</td><td className="px-4 py-2 text-right num">+ {money(f.charges_amount)}</td></tr>
              <tr className="font-semibold"><td className="px-4 py-2.5">Final amount</td><td className="px-4 py-2.5 text-right num">{money(f.total_amount)}</td></tr>
            </tbody>
          </table>
        </Card>

        <Card title="Payments" className="lg:col-span-3" padded={false}
          actions={can('finance.record') && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => setPayOpen(true)}>{cancelled ? 'Record refund' : 'Record payment'}</Button>}>
          <DataTable rows={[...detail.payments].reverse()} empty="No payments yet" columns={[
            { key: 'receipt_no', header: 'Receipt', render: (p) => <span className="font-medium">{p.receipt_no}</span> },
            { key: 'payment_date', header: 'Date', render: (p) => date(p.payment_date) },
            { key: 'kind', header: 'Type', render: (p) => (
              <span className="flex flex-wrap gap-1">
                <Badge tone={p.kind === 'reversal' ? 'red' : p.kind === 'refund' ? 'amber' : p.kind === 'advance' ? 'navy' : 'green'}>{p.kind}</Badge>
                {p.reversed_by && <Badge tone="gray">Reversed</Badge>}
              </span>
            ) },
            { key: 'method_name', header: 'Method', render: (p) => <span>{p.method_name || '—'}{p.reference ? <span className="block text-xs text-slate-500">{p.reference}</span> : null}</span> },
            { key: 'amount', header: 'Amount', align: 'right', render: (p) => <b>{money(p.amount)}</b> },
            { key: 'x', header: '', align: 'right', render: (p) => (
              <div className="flex justify-end gap-1.5">
                <PdfButtons label="Receipt" filename={`${p.receipt_no}.pdf`} build={() => customerReceiptPdf(settings, p)} />
                {can('finance.correct') && p.kind !== 'reversal' && !p.reversed_by && <Button size="sm" variant="ghost" icon={LuUndo2} onClick={() => setReverse(p)}>Reverse</Button>}
              </div>
            ) },
          ]} />
        </Card>
      </div>

      <PaymentModal open={payOpen} onClose={() => setPayOpen(false)} target="customer" context={{ order_id: detail.order.id }} onDone={refresh}
        outstanding={Number(f.outstanding)}
        kinds={cancelled ? [['refund', 'Refund to customer']] : [['payment', 'Payment'], ['advance', 'Advance'], ['refund', 'Refund to customer']]} />
      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} detail={detail} onDone={refresh} />
      <ConfirmDialog open={Boolean(reverse)} onClose={() => setReverse(null)} title={`Reverse ${reverse?.receipt_no}?`} danger reason reasonLabel="Reason for correction"
        confirmLabel="Create reversal" onConfirm={async (r) => { const res = await rpc('reverse_customer_payment', { p_payment_id: reverse.id, p_reason: r }); toast.success(`Reversal ${res.receipt_no} created`); refresh(); }}>
        <p>The original payment of <b>{money(reverse?.amount)}</b> is kept. A reversal entry of the opposite amount is added so the correction stays traceable.</p>
      </ConfirmDialog>
    </div>
  );
}
