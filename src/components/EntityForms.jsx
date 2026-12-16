import { useEffect, useState } from 'react';
import { insertRow, updateRow } from '../lib/api';
import { useAction } from '../lib/hooks';
import DateInput from './DateInput';
import { Alert, Button, Checkbox, Field, Input, Modal, NumberInput, Select, Textarea, useToast } from './ui';

/**
 * Generic create/edit modal for master-data tables.
 * fields: [{ key, label, type?: 'text'|'textarea'|'number'|'select'|'date'|'email'|'tel', required?, options?, span?: 2, hint? }]
 */
export function RecordFormModal({ open, onClose, table, title, fields, initial, onSaved, entityLabel = 'Record' }) {
  const toast = useToast();
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [busy, run] = useAction();
  const editing = Boolean(initial?.id);

  useEffect(() => {
    if (open) {
      const v = {};
      fields.forEach((f) => { v[f.key] = initial?.[f.key] ?? f.default ?? (f.type === 'checkbox' ? true : ''); });
      setValues(v);
      setError('');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setValues((s) => ({ ...s, [k]: v }));

  const save = () => run(async () => {
    setError('');
    const missing = fields.filter((f) => f.required && !String(values[f.key] ?? '').trim());
    if (missing.length) { setError(`${missing.map((m) => m.label).join(', ')} required.`); return; }
    const payload = {};
    fields.forEach((f) => {
      let v = values[f.key];
      if (f.type === 'number') v = v === '' || v === null ? null : Number(v);
      else if (f.type === 'checkbox') v = Boolean(v);
      else if (typeof v === 'string') v = v.trim() || null;
      payload[f.key] = v;
    });
    try {
      const row = editing ? await updateRow(table, initial.id, payload) : await insertRow(table, payload);
      toast.success(`${entityLabel} ${editing ? 'updated' : 'created'}`);
      onSaved?.(row);
      onClose();
    } catch (e) {
      setError(e.message);
    }
  });

  return (
    <Modal open={open} onClose={onClose} title={title || `${editing ? 'Edit' : 'New'} ${entityLabel.toLowerCase()}`} size="lg"
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>{editing ? 'Save changes' : `Create ${entityLabel.toLowerCase()}`}</Button></>}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {fields.map((f) => (
          <div key={f.key} className={f.span === 2 || f.type === 'textarea' || f.type === 'checkbox' ? 'sm:col-span-2' : ''}>
            {f.type === 'checkbox' ? (
              <Checkbox label={f.label} description={f.hint} checked={values[f.key]} onChange={(v) => set(f.key, v)} />
            ) : (
              <Field label={f.label} required={f.required} hint={f.hint}>
                {f.type === 'textarea' ? <Textarea rows={2} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} />
                  : f.type === 'number' ? <NumberInput value={values[f.key]} onChange={(v) => set(f.key, v)} />
                    : f.type === 'select' ? (
                      <Select value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>
                        {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                      </Select>
                    ) : f.type === 'date' ? (
                      <DateInput value={values[f.key] ?? ''} onChange={(v) => set(f.key, v)} aria-label={f.label} />
                    ) : <Input type={f.type || 'text'} value={values[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} autoFocus={f === fields[0]} />}
              </Field>
            )}
          </div>
        ))}
        <button type="submit" className="hidden" />
      </form>
      {error && <Alert tone="error" className="mt-4">{error}</Alert>}
    </Modal>
  );
}

export const CUSTOMER_FIELDS = [
  { key: 'name', label: 'Customer / business name', required: true, span: 2 },
  { key: 'contact_person', label: 'Contact person' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'alt_phone', label: 'Alternate phone', type: 'tel' },
  { key: 'email', label: 'Email', type: 'email' },
  { key: 'address', label: 'Address', type: 'textarea' },
  { key: 'city', label: 'City' },
  { key: 'gstin', label: 'GSTIN' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];

export const FABRIC_FIELDS = [
  { key: 'name', label: 'Fabric name', required: true },
  { key: 'color', label: 'Colour / shade' },
  { key: 'fabric_type', label: 'Type / composition', hint: 'e.g. Cotton poplin, 60s' },
  { key: 'unit', label: 'Unit', type: 'select', options: [['m', 'Metres (m)'], ['kg', 'Kilograms (kg)'], ['yd', 'Yards (yd)'], ['pcs', 'Pieces']], default: 'm' },
  { key: 'reorder_level', label: 'Low-stock alert level', type: 'number', hint: 'Optional' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];

export const CONTRACTOR_FIELDS = [
  { key: 'name', label: 'Contractor name', required: true },
  { key: 'kind', label: 'Type', type: 'select', options: [['contractor', 'Outside contractor'], ['branch', 'Own branch / unit']], default: 'contractor' },
  { key: 'contact_person', label: 'Contact person' },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'alt_phone', label: 'Alternate phone', type: 'tel' },
  { key: 'address', label: 'Address', type: 'textarea' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];

export const EMPLOYEE_FIELDS = [
  { key: 'name', label: 'Employee name', required: true },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'alt_phone', label: 'Alternate phone', type: 'tel' },
  { key: 'joining_date', label: 'Joining date', type: 'date' },
  { key: 'address', label: 'Address', type: 'textarea' },
  { key: 'id_proof', label: 'ID proof (type & number)' },
  { key: 'emergency_contact', label: 'Emergency contact' },
  { key: 'upi_id', label: 'UPI ID' },
  { key: 'bank_details', label: 'Bank details' },
  { key: 'notes', label: 'Notes', type: 'textarea' },
];

export const withActive = (fields) => [...fields, { key: 'is_active', label: 'Active', type: 'checkbox', hint: 'Inactive records are hidden from selection lists but keep their history.' }];
