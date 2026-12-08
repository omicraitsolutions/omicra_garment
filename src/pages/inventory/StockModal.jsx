import { useEffect, useState } from 'react';
import { RecordSelect } from '../../components/forms';
import { Alert, Button, Field, Input, Modal, NumberInput, Select, Textarea, useToast } from '../../components/ui';
import { rpc } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { newClientRef, qty, today, toNumber } from '../../lib/format';
import { useAction } from '../../lib/hooks';

const TYPES = {
  purchase: { label: 'Purchase / addition', perm: 'inventory.manage', hint: 'Fabric received into the store' },
  opening: { label: 'Opening stock', perm: 'inventory.manage', hint: 'One-time starting balance for a fabric' },
  damage: { label: 'Damage / wastage (outside orders)', perm: 'inventory.adjust', hint: 'Reduces available stock' },
  adjustment: { label: 'Physical stock correction', perm: 'inventory.adjust', hint: 'Use + to add, − to reduce, to match the physical count' },
};

/** Manual stock transaction. Every change is a ledger row; stock is never overwritten. */
export default function StockModal({ open, onClose, fabric, defaultType = 'purchase', onDone }) {
  const { can } = useAuth();
  const toast = useToast();
  const [fabricId, setFabricId] = useState('');
  const [type, setType] = useState(defaultType);
  const [quantity, setQuantity] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [supplier, setSupplier] = useState('');
  const [txnDate, setTxnDate] = useState(today());
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => {
    if (!open) return;
    setFabricId(fabric?.fabric_id || ''); setType(defaultType); setQuantity(''); setUnitCost(''); setSupplier(''); setReference(''); setNotes(''); setTxnDate(today()); setRef(newClientRef());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const allowed = Object.entries(TYPES).filter(([, t]) => can(t.perm));
  const needsReason = type === 'damage' || type === 'adjustment';

  const submit = () => run(async () => {
    try {
      const res = await rpc('record_fabric_stock', {
        p: { client_ref: ref, fabric_id: fabricId, txn_type: type, quantity: toNumber(quantity), unit_cost: unitCost === '' ? null : toNumber(unitCost), supplier, txn_date: txnDate, reference, notes },
      });
      toast.success(`Stock updated · available ${qty(res.available, fabric?.unit)}`);
      onDone?.(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Modal open={open} onClose={onClose} title={fabric ? `Stock — ${fabric.name}` : 'Record stock transaction'}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={!fabricId || !toNumber(quantity) || (needsReason && !notes.trim())}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        {!fabric && (
          <Field label="Fabric" required className="sm:col-span-2">
            <RecordSelect table="fabrics" build={(q) => q.eq('is_active', true).order('name')} value={fabricId} onChange={setFabricId} render={(f) => `${f.name}${f.color ? ` (${f.color})` : ''}`} />
          </Field>
        )}
        <Field label="Transaction" className="sm:col-span-2" hint={TYPES[type]?.hint}>
          <Select value={type} onChange={(e) => setType(e.target.value)}>
            {allowed.map(([v, t]) => <option key={v} value={v}>{t.label}</option>)}
          </Select>
        </Field>
        <Field label={`Quantity${fabric ? ` (${fabric.unit})` : ''}`} required>
          <NumberInput value={quantity} onChange={setQuantity} min={type === 'adjustment' ? undefined : 0} autoFocus />
        </Field>
        <Field label="Date"><Input type="date" value={txnDate} onChange={(e) => setTxnDate(e.target.value)} /></Field>
        {(type === 'purchase' || type === 'opening') && (
          <>
            <Field label="Rate per unit (₹)" hint="Optional"><NumberInput value={unitCost} onChange={setUnitCost} /></Field>
            {type === 'purchase' && <Field label="Supplier"><Input value={supplier} onChange={(e) => setSupplier(e.target.value)} /></Field>}
            <Field label="Bill / reference"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
          </>
        )}
        <Field label={needsReason ? 'Reason' : 'Notes'} required={needsReason} className="sm:col-span-2"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      </div>
      {allowed.length === 0 && <Alert tone="warning" className="mt-3">You do not have permission to record stock transactions.</Alert>}
    </Modal>
  );
}
