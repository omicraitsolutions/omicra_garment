import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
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

/* ------------------------------------------------------------------ */
/* Payment collection helpers (UPI QR and bank details from Setup)    */
/* ------------------------------------------------------------------ */

/** upi://pay link with the amount prefilled (standard UPI deep link, understood by all UPI apps). */
export function upiPayLink({ upiId, payeeName, amount, note }) {
  const p = new URLSearchParams({ pa: upiId, pn: payeeName || 'Payee', am: Number(amount || 0).toFixed(2), cu: 'INR', tn: note || 'Payment' });
  return `upi://pay?${p.toString()}`;
}

/** QR code image for a UPI link. Rendered to a data URL with the qrcode package. */
export function UpiQr({ upiId, payeeName, amount, note }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  const link = upiId ? upiPayLink({ upiId, payeeName, amount, note }) : '';
  useEffect(() => {
    let alive = true;
    setFailed(false);
    if (!link) { setSrc(null); return undefined; }
    QRCode.toDataURL(link, { margin: 1, width: 220, errorCorrectionLevel: 'M' })
      .then((url) => { if (alive) setSrc(url); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [link]);
  if (!upiId) {
    return <Alert tone="info">Add your UPI ID in <b>Setup › Payment details</b> to show a payment QR code.</Alert>;
  }
  return (
    <div className="flex flex-wrap items-center gap-4">
      {src ? <img src={src} alt={`UPI QR for ₹${amount}`} className="size-44 rounded-md border border-line bg-white p-2" /> : <div className="size-44 rounded-md border border-line bg-surface" />}
      <div className="space-y-1 text-sm">
        <p className="text-slate-500">Scan with any UPI app</p>
        <p><span className="text-slate-500">Pay to</span> <b>{payeeName || '—'}</b></p>
        <p><span className="text-slate-500">UPI ID</span> <span className="font-mono">{upiId}</span></p>
        <p><span className="text-slate-500">Amount</span> <b className="num">{money(amount)}</b></p>
        {failed && <p className="text-xs text-rose-600">Could not draw the QR code. Share the UPI ID instead.</p>}
      </div>
    </div>
  );
}

/** Configured bank account details, or a hint to set them up. */
export function BankDetails({ settings }) {
  const rows = [
    ['Account name', settings?.bank_account_name], ['Bank', settings?.bank_name], ['Account number', settings?.bank_account_no],
    ['IFSC', settings?.bank_ifsc], ['Branch', settings?.bank_branch],
  ].filter(([, v]) => v);
  if (!rows.length) {
    return <Alert tone="info">Add the bank account in <b>Setup › Payment details</b> to show it here.</Alert>;
  }
  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
      {settings?.payment_instructions && <p className="sm:col-span-2 text-xs text-slate-500">{settings.payment_instructions}</p>}
    </dl>
  );
}
