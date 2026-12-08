import { useEffect, useMemo, useState } from 'react';
import { LuBan, LuPlus, LuTrash2, LuUserCheck } from 'react-icons/lu';
import { gridItems, QtyGrid, RecordSelect } from '../../../components/forms';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Drawer, EmptyState, Field, IconButton, Input, NumberInput, Select, Textarea, useToast,
} from '../../../components/ui';
import { list, rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { date, lotLabel, money, newClientRef, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { Link } from '../../../lib/router';
import { allLots, isWorkable, SizeChips } from './common';

/** pending allocation per lot_size for one employee */
function employeePending(detail, employeeId) {
  const alloc = {};
  const recv = {};
  detail.allocations.filter((a) => a.employee_id === employeeId && a.status === 'active')
    .forEach((a) => a.items.forEach((i) => { alloc[i.lot_size_id] = (alloc[i.lot_size_id] || 0) + i.quantity; }));
  detail.work_entries.filter((w) => w.employee_id === employeeId && w.status === 'active')
    .forEach((w) => w.items.forEach((i) => { recv[i.lot_size_id] = (recv[i.lot_size_id] || 0) + i.quantity; }));
  const out = {};
  Object.keys(alloc).forEach((k) => { out[k] = Math.max(0, alloc[k] - (recv[k] || 0)); });
  return out;
}

function AllocateDrawer({ open, onClose, detail, onDone }) {
  const toast = useToast();
  const lots = allLots(detail).filter((l) => l.cutting_completed_at && l.available_to_assign > 0);
  const [employeeId, setEmployeeId] = useState('');
  const [lotId, setLotId] = useState('');
  const [values, setValues] = useState({});
  const [allocDate, setAllocDate] = useState(today());
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  useEffect(() => { if (open) { setEmployeeId(''); setLotId(lots[0]?.lot_id || ''); setValues({}); setNotes(''); setRef(newClientRef()); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const lot = lots.find((l) => l.lot_id === lotId);
  const rows = (lot?.sizes || []).map((s) => ({ ...s, id: s.lot_size_id, size: s.size_label }));
  const invalid = rows.some((r) => toNumber(values[r.id]?.quantity) > r.available_to_assign);
  const submit = () => run(async () => {
    try {
      const items = gridItems(values);
      if (!employeeId || !items.length) throw new Error('Select an employee and enter quantities.');
      await rpc('create_allocation', { p: { client_ref: ref, employee_id: employeeId, lot_id: lotId, allocation_date: allocDate, notes, items } });
      toast.success('Work allocated');
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });
  return (
    <Drawer open={open} onClose={onClose} title="Allocate stitching to an employee" subtitle="Optional — completed work can also be recorded directly without an allocation."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} disabled={invalid} onClick={submit}>Allocate</Button></>}>
      {lots.length === 0 ? <EmptyState title="Nothing available to allocate">Cut pieces appear here after cutting is complete.</EmptyState> : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Employee" required><RecordSelect table="employees" build={(q) => q.eq('is_active', true).order('name')} value={employeeId} onChange={setEmployeeId} /></Field>
            <Field label="Garment" required>
              <Select value={lotId} onChange={(e) => { setLotId(e.target.value); setValues({}); }}>
                {lots.map((l) => <option key={l.lot_id} value={l.lot_id}>{lotLabel(l)}</option>)}
              </Select>
            </Field>
            <Field label="Date"><Input type="date" value={allocDate} onChange={(e) => setAllocDate(e.target.value)} /></Field>
          </div>
          <QtyGrid rows={rows} values={values} onChange={setValues} info={[{ key: 'available_to_assign', header: 'Available' }]}
            inputs={[{ key: 'quantity', header: 'Allocate', max: (r) => r.available_to_assign }]} remaining={(r, v) => r.available_to_assign - toNumber(v.quantity)} />
          <Field label="Note"><Input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        </div>
      )}
    </Drawer>
  );
}

function WorkEntryDrawer({ open, onClose, detail, onDone }) {
  const { can } = useAuth();
  const toast = useToast();
  const lots = allLots(detail).filter((l) => l.cutting_completed_at);
  const [employeeId, setEmployeeId] = useState('');
  const [workDate, setWorkDate] = useState(today());
  const [values, setValues] = useState({});
  const [combos, setCombos] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [comboRates, setComboRates] = useState({});
  const [rates, setRates] = useState({});
  const [overrides, setOverrides] = useState({});
  const [notes, setNotes] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();
  const fin = can('finance.view');

  useEffect(() => {
    if (!open) return;
    setEmployeeId(''); setValues({}); setCombos([]); setNotes(''); setOverrides({}); setWorkDate(today()); setRef(newClientRef());
    list('v_combination_catalog', (q) => q.eq('is_active', true).order('name')).then(setCatalog).catch(() => setCatalog([]));
    if (fin) list('combinations').then((cs) => setComboRates(Object.fromEntries(cs.map((c) => [c.id, c.rate])))).catch(() => {});
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!employeeId || !fin) { setRates({}); return; }
    list('v_employee_current_rates', (q) => q.eq('employee_id', employeeId)).then((rs) => setRates(Object.fromEntries(rs.map((r) => [r.garment_type_id, r.rate])))).catch(() => {});
  }, [employeeId, fin]);

  const pend = useMemo(() => (employeeId ? employeePending(detail, employeeId) : {}), [employeeId, detail]);

  // quantities per garment type in this entry
  const byType = {};
  lots.forEach((l) => l.sizes.forEach((s) => {
    const v = toNumber(values[s.lot_size_id]?.quantity);
    if (v) byType[l.garment_type_id] = { name: l.garment_name, qty: (byType[l.garment_type_id]?.qty || 0) + v };
  }));
  const used = {};
  combos.forEach((c) => {
    const def = catalog.find((x) => x.id === c.combination_id);
    def?.items.forEach((i) => { used[i.garment_type_id] = (used[i.garment_type_id] || 0) + i.quantity * toNumber(c.count); });
  });
  const comboErrors = Object.entries(used).filter(([gt, u]) => u > (byType[gt]?.qty || 0)).map(([gt, u]) => {
    const name = catalog.flatMap((c) => c.items).find((i) => i.garment_type_id === gt)?.garment_name;
    return `Combinations need ${u} × ${name} but this entry has only ${byType[gt]?.qty || 0}.`;
  });
  const overMax = lots.some((l) => l.sizes.some((s) => toNumber(values[s.lot_size_id]?.quantity) > s.available_to_assign + (pend[s.lot_size_id] || 0)));
  let estimate = 0; let missingRate = [];
  combos.forEach((c) => { estimate += toNumber(c.count) * toNumber(comboRates[c.combination_id]); });
  Object.entries(byType).forEach(([gt, v]) => {
    const individual = v.qty - (used[gt] || 0);
    const r = overrides[gt] !== undefined && overrides[gt] !== '' ? toNumber(overrides[gt]) : rates[gt];
    if (individual > 0 && (r === undefined || r === null)) missingRate.push(v.name);
    estimate += Math.max(0, individual) * toNumber(r);
  });
  if (!fin) missingRate = [];

  const submit = () => run(async () => {
    try {
      const items = gridItems(values);
      if (!employeeId) throw new Error('Select the employee.');
      if (!items.length) throw new Error('Enter the completed quantities.');
      const rateOverrides = can('rates.manage') ? Object.fromEntries(Object.entries(overrides).filter(([, v]) => v !== '')) : {};
      const res = await rpc('record_work_entry', {
        p: {
          client_ref: ref, employee_id: employeeId, order_id: detail.order.id, work_date: workDate, notes, items,
          combinations: combos.filter((c) => c.combination_id && toNumber(c.count) > 0).map((c) => ({ combination_id: c.combination_id, count: toNumber(c.count) })),
          rates: rateOverrides,
        },
      });
      toast.success(`Work entry ${res.entry_no} recorded${res.total_amount !== null && res.total_amount !== undefined ? ` · ${money(res.total_amount)}` : ''}`);
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Drawer open={open} onClose={onClose} width="max-w-3xl" title="Record completed in-house work" subtitle={`Order ${detail.order.order_no} · each entry is a separate payable batch`}
      footer={(
        <>
          {fin && <span className="mr-auto text-sm text-slate-600">Estimated amount <b className="num text-slate-900">{money(estimate)}</b></span>}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} onClick={submit} disabled={!employeeId || comboErrors.length > 0 || overMax || missingRate.length > 0}>Save work entry</Button>
        </>
      )}>
      {lots.length === 0 ? <EmptyState title="No cut garments yet">Work can be recorded after cutting is complete.</EmptyState> : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employee" required><RecordSelect table="employees" build={(q) => q.eq('is_active', true).order('name')} value={employeeId} onChange={(v) => { setEmployeeId(v); setValues({}); }} /></Field>
            <Field label="Work date"><Input type="date" value={workDate} onChange={(e) => setWorkDate(e.target.value)} /></Field>
          </div>
          {employeeId && lots.map((l) => {
            const rows = l.sizes.map((s) => ({ ...s, id: s.lot_size_id, size: s.size_label, mine: pend[s.lot_size_id] || 0 }));
            if (!rows.some((r) => r.available_to_assign + r.mine > 0) && !rows.some((r) => toNumber(values[r.id]?.quantity))) return null;
            return (
              <div key={l.lot_id}>
                <p className="mb-2 text-[13px] font-semibold text-slate-800">{lotLabel(l)}</p>
                <QtyGrid rows={rows} values={values} onChange={setValues}
                  info={[{ key: 'mine', header: 'Allocated to employee' }, { key: 'available_to_assign', header: 'Unassigned' }]}
                  inputs={[{ key: 'quantity', header: 'Completed', max: (r) => r.available_to_assign + r.mine }]} />
              </div>
            );
          })}
          {employeeId && overMax && <Alert tone="error">Some quantities exceed what is allocated to this employee plus unassigned cut pieces.</Alert>}

          {employeeId && catalog.length > 0 && (
            <div className="rounded-lg border border-line p-4">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-semibold text-slate-800">Combinations</p>
                  <p className="text-xs text-slate-500">Optional. Uses only the quantities in this entry; the rest is paid at individual rates.</p>
                </div>
                <Button size="sm" icon={LuPlus} onClick={() => setCombos([...combos, { key: Math.random(), combination_id: '', count: '' }])}>Add</Button>
              </div>
              {combos.map((c) => (
                <div key={c.key} className="mt-2 flex items-end gap-2">
                  <Field label="Combination" className="flex-1">
                    <Select value={c.combination_id} placeholder="Select…" onChange={(e) => setCombos(combos.map((x) => (x.key === c.key ? { ...x, combination_id: e.target.value } : x)))}>
                      {catalog.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.items.map((i) => `${i.quantity} ${i.garment_name}`).join(' + ')}){fin && comboRates[x.id] !== undefined ? ` · ${money(comboRates[x.id])}` : ''}</option>)}
                    </Select>
                  </Field>
                  <Field label="Count"><NumberInput integer value={c.count} onChange={(v) => setCombos(combos.map((x) => (x.key === c.key ? { ...x, count: v } : x)))} className="w-24" /></Field>
                  <IconButton icon={LuTrash2} label="Remove" onClick={() => setCombos(combos.filter((x) => x.key !== c.key))} />
                </div>
              ))}
              {comboErrors.map((e) => <Alert key={e} tone="error" className="mt-2">{e}</Alert>)}
            </div>
          )}

          {employeeId && fin && Object.keys(byType).length > 0 && (
            <div className="rounded-lg border border-line">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line bg-surface text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2 text-left font-medium">Garment</th><th className="px-3 py-2 text-right font-medium">In entry</th>
                  <th className="px-3 py-2 text-right font-medium">In combos</th><th className="px-3 py-2 text-right font-medium">Individual</th>
                  <th className="px-3 py-2 text-right font-medium">Rate</th>
                </tr></thead>
                <tbody>
                  {Object.entries(byType).map(([gt, v]) => (
                    <tr key={gt} className="border-b border-line last:border-0">
                      <td className="px-3 py-1.5">{v.name}</td>
                      <td className="px-3 py-1.5 text-right num">{v.qty}</td>
                      <td className="px-3 py-1.5 text-right num">{used[gt] || 0}</td>
                      <td className="px-3 py-1.5 text-right num">{Math.max(0, v.qty - (used[gt] || 0))}</td>
                      <td className="px-3 py-1.5 text-right">
                        {can('rates.manage') ? (
                          <NumberInput value={overrides[gt] ?? rates[gt] ?? ''} onChange={(x) => setOverrides({ ...overrides, [gt]: x })} className="ml-auto h-8 w-24" aria-label={`Rate ${v.name}`} />
                        ) : rates[gt] !== undefined ? money(rates[gt]) : <Badge tone="red">No rate</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {missingRate.length > 0 && <Alert tone="warning">No rate is set for this employee for: {missingRate.join(', ')}. Set it on the employee profile{can('rates.manage') ? ' or enter a rate above' : ''}.</Alert>}
          {employeeId && <Field label="Note"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>}
        </div>
      )}
    </Drawer>
  );
}

export default function Stitching({ detail, refresh }) {
  const { can } = useAuth();
  const toast = useToast();
  const lots = allLots(detail);
  const workable = isWorkable(detail) && can('production.record');
  const [drawer, setDrawer] = useState(null);
  const [cancelAlloc, setCancelAlloc] = useState(null);
  const [voidEntry, setVoidEntry] = useState(null);
  const fin = can('finance.view');
  const lotById = Object.fromEntries(lots.map((l) => [l.lot_id, l]));

  return (
    <div className="space-y-4">
      <Card title="Stitching summary" padded={false}
        actions={workable && (
          <>
            <Button size="sm" onClick={() => setDrawer('allocate')}>Allocate (optional)</Button>
            <Button size="sm" variant="primary" icon={LuUserCheck} onClick={() => setDrawer('work')}>Record completed work</Button>
          </>
        )}>
        <DataTable rowKey="lot_id" rows={lots} columns={[
          { key: 'garment', header: 'Garment', render: (l) => <span className="font-medium">{lotLabel(l)}</span> },
          { key: 'cut_qty', header: 'Cut', align: 'right' },
          { key: 'available_to_assign', header: 'Unassigned', align: 'right' },
          { key: 'contractor_received', header: 'From contractors', align: 'right' },
          { key: 'inhouse_received', header: 'In-house', align: 'right' },
          { key: 'stitched', header: 'Total stitched', align: 'right', render: (l) => <b>{l.stitched}</b> },
          { key: 'contractor_pending', header: 'Pending contractors', align: 'right' },
          { key: 'inhouse_pending', header: 'Pending in-house', align: 'right' },
        ]} />
      </Card>

      <Card title="In-house work entries" subtitle="Each entry is an independent payable batch" padded={false}>
        <DataTable rows={detail.work_entries} empty="No in-house work recorded for this order" columns={[
          { key: 'entry_no', header: 'Entry', render: (w) => <span className="font-medium">{w.entry_no}{w.status === 'void' && <Badge tone="red" className="ml-2">Void</Badge>}</span> },
          { key: 'work_date', header: 'Date', render: (w) => date(w.work_date) },
          { key: 'employee_name', header: 'Employee', render: (w) => <Link to={`/employees/${w.employee_id}`} className="hover:underline">{w.employee_name}</Link> },
          { key: 'garment_summary', header: 'Garments', render: (w) => <span className="text-[13px]">{w.garment_summary}</span> },
          { key: 'combination_summary', header: 'Combinations', render: (w) => <span className="text-[13px] text-slate-600">{w.combination_summary || '—'}</span> },
          { key: 'sizes', header: 'Sizes', render: (w) => <span className="text-xs text-slate-500">{w.items.map((i) => `${lotById[i.lot_id]?.garment_name || ''} ${i.size_label} ${i.quantity}`).join(' · ')}</span> },
          fin && { key: 'total_amount', header: 'Amount', align: 'right', render: (w) => money(w.total_amount) },
          fin && { key: 'is_paid', header: 'Payment', render: (w) => (w.status === 'void' ? '—' : w.is_paid ? <Badge tone="green">Paid</Badge> : <Badge tone="amber">Unpaid</Badge>) },
          { key: 'a', header: '', align: 'right', render: (w) => workable && w.status === 'active' && !w.is_paid && (
            <Button size="sm" variant="ghost" icon={LuBan} onClick={() => setVoidEntry(w)}>Void</Button>
          ) },
        ].filter(Boolean)} />
      </Card>

      <Card title="Allocations" subtitle="Optional planning of in-house work" padded={false}>
        <DataTable rows={detail.allocations} empty="No allocations — completed work can be recorded directly" columns={[
          { key: 'allocation_date', header: 'Date', render: (a) => date(a.allocation_date) },
          { key: 'employee_name', header: 'Employee' },
          { key: 'lot', header: 'Garment', render: (a) => lotLabel(lotById[a.lot_id]) },
          { key: 'items', header: 'Allocated', render: (a) => <SizeChips items={a.items} /> },
          { key: 'status', header: 'Status', render: (a) => (a.status === 'active' ? <Badge tone="blue">Active</Badge> : <Badge tone="gray">Cancelled</Badge>) },
          { key: 'x', header: '', align: 'right', render: (a) => workable && a.status === 'active' && <Button size="sm" variant="ghost" onClick={() => setCancelAlloc(a)}>Release remaining</Button> },
        ]} />
      </Card>

      <AllocateDrawer open={drawer === 'allocate'} onClose={() => setDrawer(null)} detail={detail} onDone={refresh} />
      <WorkEntryDrawer open={drawer === 'work'} onClose={() => setDrawer(null)} detail={detail} onDone={refresh} />
      <ConfirmDialog open={Boolean(cancelAlloc)} onClose={() => setCancelAlloc(null)} title="Release allocation" reason confirmLabel="Release"
        onConfirm={async (r) => { await rpc('cancel_allocation', { p_allocation_id: cancelAlloc.id, p_reason: r }); toast.success('Unreceived pieces released'); refresh(); }}>
        <p>Pieces already received from this employee are kept. Pieces not yet received become available to assign again.</p>
      </ConfirmDialog>
      <ConfirmDialog open={Boolean(voidEntry)} onClose={() => setVoidEntry(null)} title={`Void work entry ${voidEntry?.entry_no}?`} danger reason confirmLabel="Void entry"
        onConfirm={async (r) => { await rpc('void_work_entry', { p_entry_id: voidEntry.id, p_reason: r }); toast.success('Work entry voided'); refresh(); }}>
        <p>Only unpaid entries can be voided, and only if these garments have not gone through QC yet. The entry stays in history.</p>
      </ConfirmDialog>
    </div>
  );
}
