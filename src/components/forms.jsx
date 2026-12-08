import { useEffect, useState } from 'react';
import { list } from '../lib/api';
import { qty, toNumber } from '../lib/format';
import { cx, NumberInput, Select } from './ui';

/**
 * Size-wise quantity entry table.
 * rows: [{ id, size, ...info }]
 * info: [{ key, header, render?(row) }] read-only columns shown before the inputs
 * inputs: [{ key, header, max?(row) }] editable integer columns
 * values: { [rowId]: { [inputKey]: string } }
 * remaining?: (row, values) => number  — optional computed "after" column
 */
export function QtyGrid({ rows, info = [], inputs, values, onChange, remaining, remainingHeader = 'Remaining', errors = {} }) {
  const set = (id, key, v) => onChange({ ...values, [id]: { ...(values[id] || {}), [key]: v } });
  const totals = (key) => rows.reduce((s, r) => s + toNumber(values[r.id]?.[key]), 0);
  const infoTotal = (c) => rows.reduce((s, r) => s + toNumber(c.value ? c.value(r) : r[c.key]), 0);
  return (
    <div className="scroll-x rounded-lg border border-line">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line bg-surface text-xs uppercase tracking-wide text-slate-500">
            <th className="px-3 py-2 text-left font-medium">Size</th>
            {info.map((c) => <th key={c.key} className="px-3 py-2 text-right font-medium whitespace-nowrap">{c.header}</th>)}
            {inputs.map((c) => <th key={c.key} className="px-3 py-2 text-right font-medium whitespace-nowrap">{c.header}</th>)}
            {remaining && <th className="px-3 py-2 text-right font-medium whitespace-nowrap">{remainingHeader}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const rem = remaining?.(r, values[r.id] || {});
            return (
              <tr key={r.id} className="border-b border-line last:border-0">
                <td className="px-3 py-1.5 font-medium text-slate-800 whitespace-nowrap">{r.size}</td>
                {info.map((c) => (
                  <td key={c.key} className="px-3 py-1.5 text-right num text-slate-600">{c.render ? c.render(r) : qty(c.value ? c.value(r) : r[c.key])}</td>
                ))}
                {inputs.map((c) => {
                  const max = c.max?.(r);
                  const v = values[r.id]?.[c.key] ?? '';
                  const over = max !== undefined && toNumber(v) > max;
                  return (
                    <td key={c.key} className="px-2 py-1 text-right">
                      <NumberInput integer value={v} onChange={(x) => set(r.id, c.key, x)} aria-label={`${c.header} ${r.size}`}
                        className={cx('ml-auto h-8.5 w-24', (over || errors[r.id]) && 'border-rose-400 bg-rose-50')}
                        disabled={c.disabled?.(r)} placeholder={max !== undefined ? String(max) : '0'} />
                    </td>
                  );
                })}
                {remaining && (
                  <td className={cx('px-3 py-1.5 text-right num font-medium', rem < 0 ? 'text-rose-700' : 'text-slate-700')}>{qty(rem)}</td>
                )}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-surface/70 text-sm font-semibold text-slate-800">
            <td className="px-3 py-2">Total</td>
            {info.map((c) => <td key={c.key} className="px-3 py-2 text-right num">{c.noTotal ? '' : qty(infoTotal(c))}</td>)}
            {inputs.map((c) => <td key={c.key} className="px-3 py-2 text-right num">{qty(totals(c.key))}</td>)}
            {remaining && <td className="px-3 py-2 text-right num">{qty(rows.reduce((s, r) => s + toNumber(remaining(r, values[r.id] || {})), 0))}</td>}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Builds [{ lot_size_id, quantity, ... }] from QtyGrid values, dropping empty rows. */
export function gridItems(values, keys = ['quantity']) {
  return Object.entries(values)
    .map(([id, v]) => {
      const item = { lot_size_id: id };
      keys.forEach((k) => { item[k] = toNumber(v[k]); });
      return item;
    })
    .filter((i) => keys.some((k) => i[k] > 0));
}

let methodsCache = null;
export function usePaymentMethods() {
  const [methods, setMethods] = useState(methodsCache || []);
  useEffect(() => {
    if (methodsCache) return;
    list('payment_methods', (q) => q.eq('is_active', true).order('sort_order')).then((m) => {
      methodsCache = m;
      setMethods(m);
    }).catch(() => {});
  }, []);
  return methods;
}
export function clearPaymentMethodsCache() {
  methodsCache = null;
}

export function PaymentMethodSelect({ value, onChange, allowEmpty }) {
  const methods = usePaymentMethods();
  useEffect(() => {
    if (!value && !allowEmpty && methods.length) onChange(methods[0].id);
  }, [methods.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Select value={value || ''} onChange={(e) => onChange(e.target.value)} placeholder={allowEmpty ? '—' : undefined}>
      {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </Select>
  );
}

/** Generic select backed by a table/view. */
export function RecordSelect({ table, build = (q) => q, labelKey = 'name', value, onChange, placeholder = 'Select…', render, deps = [], ...rest }) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    list(table, build).then(setRows).catch(() => setRows([]));
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Select value={value || ''} onChange={(e) => onChange(e.target.value, rows.find((r) => r.id === e.target.value))} placeholder={placeholder} {...rest}>
      {rows.map((r) => <option key={r.id} value={r.id}>{render ? render(r) : r[labelKey]}</option>)}
    </Select>
  );
}
