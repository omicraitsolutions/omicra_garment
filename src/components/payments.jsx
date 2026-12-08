import { useEffect, useState } from 'react';
import { rpc } from '../lib/api';
import { money, newClientRef, today, toNumber } from '../lib/format';
import { useAction } from '../lib/hooks';
import { PaymentMethodSelect } from './forms';
import { Alert, Button, Field, Input, Modal, NumberInput, Select, Textarea, useToast } from './ui';

/**
 * Shared payment entry modal.
 * kind options and the RPC are chosen by `target`: customer | contractor | employee_advance
 */
export function PaymentModal({ open, onClose, target, context, onDone, outstanding, kinds, defaultKind, distributions = [] }) {
  const toast = useToast();
  const [kind, setKind] = useState(defaultKind || kinds?.[0]?.[0]);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('');
  const [pdate, setPdate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [distributionId, setDistributionId] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => {
    if (!open) return;
    setKind(defaultKind || kinds?.[0]?.[0]);
    setAmount(outstanding > 0 && target !== 'employee_advance' ? String(outstanding) : '');
    setPdate(today()); setReference(''); setNotes(''); setDistributionId(''); setRef(newClientRef());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => run(async () => {
    try {
      const base = { client_ref: ref, amount: toNumber(amount), method_id: method || null, reference, notes };
      let res;
      if (target === 'customer') res = await rpc('record_customer_payment', { p: { ...base, order_id: context.order_id, kind, payment_date: pdate } });
      else if (target === 'contractor') res = await rpc('record_contractor_payment', { p: { ...base, contractor_id: context.contractor_id, kind, payment_date: pdate, distribution_id: distributionId || null } });
      else res = await rpc('record_employee_advance', { p: { ...base, employee_id: context.employee_id, advance_date: pdate } });
      toast.success(`Recorded ${res.receipt_no || res.payment_no || res.voucher_no}`);
      onDone?.(res);
      onClose();
    } catch (e) { toast.error(e); }
  });

  const over = target === 'customer' && kind !== 'refund' && outstanding !== undefined && toNumber(amount) > outstanding && outstanding >= 0;
  const title = target === 'employee_advance' ? 'Give advance' : target === 'contractor' ? 'Record contractor payment' : 'Record customer payment';

  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={!toNumber(amount)}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {kinds && kinds.length > 1 && (
          <Field label="Type" className="sm:col-span-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              {kinds.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Amount (₹)" required hint={outstanding !== undefined ? `Outstanding ${money(outstanding)}` : undefined}>
          <NumberInput value={amount} onChange={setAmount} autoFocus />
        </Field>
        <Field label="Date"><Input type="date" value={pdate} onChange={(e) => setPdate(e.target.value)} /></Field>
        <Field label="Method" required={kind !== 'refund'}><PaymentMethodSelect value={method} onChange={setMethod} /></Field>
        <Field label="Reference"><Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UPI ref, cheque no." /></Field>
        {target === 'contractor' && distributions.length > 0 && (
          <Field label="Against challan" hint="Optional" className="sm:col-span-2">
            <Select value={distributionId} onChange={(e) => setDistributionId(e.target.value)} placeholder="Not linked to a challan">
              {distributions.map((d) => <option key={d.distribution_id} value={d.distribution_id}>{d.challan_no} · {d.order_no} · {d.garment_name} · payable {money(d.payable_amount)}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
      {over && <Alert tone="warning" className="mt-3">This is more than the outstanding amount. The extra will show as a credit on the order.</Alert>}
    </Modal>
  );
}
