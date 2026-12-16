import { useEffect, useMemo, useState } from 'react';
import { LuBan, LuPlus, LuTrash2, LuTruck, LuUserCheck } from 'react-icons/lu';
import { gridItems, QtyGrid, RecordSelect } from '../../../components/forms';
import WhatsAppMenu from '../../../components/WhatsAppMenu';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Drawer, EmptyState, Field, IconButton, Input, NumberInput, Select, Textarea, useToast,
} from '../../../components/ui';
import { list, rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { contractorMessages } from '../../../lib/whatsapp';
import { date, lotLabel, money, newClientRef, qty, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { Link } from '../../../lib/router';
import { allLots, contactPhone, garmentLabel, isWorkable, LotThumb, LotWithThumb, SizeChips, useContractorContacts } from './common';
import { AllocateDrawer, ReceiveDrawer } from './drawers';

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

/** Quantities completed by each employee per lot size (all active work entries). */
function completedBy(detail) {
  const out = {};
  detail.work_entries.filter((w) => w.status === 'active').forEach((w) => {
    out[w.employee_id] = out[w.employee_id] || {};
    w.items.forEach((i) => { out[w.employee_id][i.lot_size_id] = (out[w.employee_id][i.lot_size_id] || 0) + i.quantity; });
  });
  return out;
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
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRate, setNewRate] = useState('');
  const [newItems, setNewItems] = useState({});
  const [creating, runCreate] = useAction();
  const fin = can('finance.view');

  // garment types on this order, for building a new combination
  const garmentTypes = [...new Map(lots.map((l) => [l.garment_type_id, { id: l.garment_type_id, name: l.garment_name }])).values()];

  useEffect(() => {
    if (!open) return;
    setEmployeeId(''); setValues({}); setCombos([]); setNotes(''); setOverrides({}); setWorkDate(today()); setRef(newClientRef());
    setNewOpen(false); setNewName(''); setNewRate(''); setNewItems({});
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

  const createCombination = () => runCreate(async () => {
    try {
      const items = Object.entries(newItems).filter(([, q]) => toNumber(q) > 0)
        .map(([garment_type_id, q]) => ({ garment_type_id, quantity: toNumber(q) }));
      const r = await rpc('create_combination', { p: { name: newName.trim(), rate: toNumber(newRate), items } });
      const cs = await list('v_combination_catalog', (q) => q.eq('is_active', true).order('name'));
      setCatalog(cs);
      setComboRates((prev) => ({ ...prev, [r.id]: toNumber(newRate) }));
      setCombos((prev) => [...prev, { key: Math.random(), combination_id: r.id, count: '' }]);
      setNewOpen(false); setNewName(''); setNewRate(''); setNewItems({});
      toast.success(`Combination "${r.name}" created and added`);
    } catch (e) { toast.error(e); }
  });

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
                <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-slate-800"><LotThumb lot={l} />{lotLabel(l)} <span className="font-normal text-slate-500">{garmentLabel(l)}</span></p>
                <QtyGrid rows={rows} values={values} onChange={setValues}
                  info={[{ key: 'mine', header: 'Allocated to employee' }, { key: 'available_to_assign', header: 'Unassigned' }]}
                  inputs={[{ key: 'quantity', header: 'Completed', max: (r) => r.available_to_assign + r.mine }]} />
              </div>
            );
          })}
          {employeeId && overMax && <Alert tone="error">Some quantities exceed what is allocated to this employee plus unassigned cut pieces.</Alert>}

          {employeeId && (
            <div className="rounded-lg border border-line p-4">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="text-[13px] font-semibold text-slate-800">Combinations</p>
                  <p className="text-xs text-slate-500">Optional. Uses only the quantities in this entry; the rest is paid at individual rates.</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setNewOpen(!newOpen)}>{newOpen ? 'Hide new combination' : 'New combination'}</Button>
                  {catalog.length > 0 && <Button size="sm" icon={LuPlus} onClick={() => setCombos([...combos, { key: Math.random(), combination_id: '', count: '' }])}>Add</Button>}
                </div>
              </div>
              {newOpen && (
                <div className="mb-3 space-y-3 rounded-md bg-surface p-3">
                  <p className="text-xs text-slate-600">Create a combination that is not in the list yet. It is saved for future work as well.</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Name" required className="sm:col-span-2"><Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Shirt + trouser set" /></Field>
                    <Field label="Rate per set" required><NumberInput value={newRate} onChange={setNewRate} /></Field>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {garmentTypes.map((g) => (
                      <Field key={g.id} label={`${g.name} per set`}>
                        <NumberInput integer value={newItems[g.id] ?? ''} onChange={(v) => setNewItems({ ...newItems, [g.id]: v })} />
                      </Field>
                    ))}
                  </div>
                  <div className="flex justify-end">
                    <Button size="sm" variant="primary" loading={creating} disabled={!newName.trim() || toNumber(newRate) < 0 || !Object.values(newItems).some((q) => toNumber(q) > 0)} onClick={createCombination}>Save combination</Button>
                  </div>
                </div>
              )}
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
  const { can, settings } = useAuth();
  const toast = useToast();
  const contacts = useContractorContacts();
  const lots = allLots(detail);
  const workable = isWorkable(detail) && can('production.record');
  const [drawer, setDrawer] = useState(null);
  const [receive, setReceive] = useState(null);
  const [cancelAlloc, setCancelAlloc] = useState(null);
  const [voidEntry, setVoidEntry] = useState(null);
  const fin = can('finance.view');
  const lotById = Object.fromEntries(lots.map((l) => [l.lot_id, l]));
  const done = completedBy(detail);

  // Section B: entries recorded without any allocation to that employee for the same pieces.
  const allocatedSizes = {};
  detail.allocations.filter((a) => a.status === 'active').forEach((a) => {
    allocatedSizes[a.employee_id] = allocatedSizes[a.employee_id] || new Set();
    a.items.forEach((i) => allocatedSizes[a.employee_id].add(i.lot_size_id));
  });
  const directEntries = detail.work_entries.filter((w) => !w.items.some((i) => allocatedSizes[w.employee_id]?.has(i.lot_size_id)));
  const allocatedEntries = detail.work_entries.filter((w) => !directEntries.includes(w));

  // Section A: one row per challan, grouped by contractor.
  const challans = [...detail.distributions].sort((a, b) => a.contractor_name.localeCompare(b.contractor_name) || a.challan_no.localeCompare(b.challan_no));

  const challanOptions = (d) => {
    const opts = [];
    const business = settings?.business_name;
    if (d.received_qty > 0) {
      opts.push({ label: 'Work received', text: contractorMessages.workReceived({ contractor: d.contractor_name, challanNo: d.challan_no, received: d.received_qty, pending: d.pending_qty, business }) });
    }
    if (d.received_qty > 0 && d.pending_qty === 0) {
      opts.push({ label: 'Thank you', text: contractorMessages.completed({ contractor: d.contractor_name, orderNo: detail.order.order_no, business }) });
    }
    return opts;
  };

  return (
    <div className="space-y-4">
      <Card title="Stitching summary" padded={false}
        actions={workable && (
          <>
            <Button size="sm" onClick={() => setDrawer('allocate')}>Allocate to employee</Button>
            <Button size="sm" variant="primary" icon={LuUserCheck} onClick={() => setDrawer('work')}>Record completed work</Button>
          </>
        )}>
        <DataTable rowKey="lot_id" rows={lots} columns={[
          { key: 'garment', header: 'Garment', render: (l) => <LotWithThumb lot={l}><span className="font-medium">{lotLabel(l)}</span> <span className="text-xs text-slate-500">{garmentLabel(l)}</span></LotWithThumb> },
          { key: 'cut_qty', header: 'Cut', align: 'right' },
          { key: 'available_to_assign', header: 'Unassigned', align: 'right' },
          { key: 'contractor_received', header: 'From contractors', align: 'right' },
          { key: 'inhouse_received', header: 'In-house', align: 'right' },
          { key: 'stitched', header: 'Total stitched', align: 'right', render: (l) => <b>{l.stitched}</b> },
          { key: 'contractor_pending', header: 'Pending contractors', align: 'right' },
          { key: 'inhouse_pending', header: 'Pending in-house', align: 'right' },
        ]} />
      </Card>

      {/* A. Contractor work */}
      <Card title="A. Contractor work" subtitle="Stitching sent out on challans. Record returned garments with Receive work." padded={false}>
        <DataTable rows={challans} empty="No work has been sent to contractors yet" columns={[
          { key: 'contractor_name', header: 'Contractor', render: (d) => <Link to={`/contractors/${d.contractor_id}`} className="font-medium hover:underline">{d.contractor_name}</Link> },
          { key: 'challan_no', header: 'Challan', render: (d) => (
            <span>{d.challan_no}{d.status === 'void' && <Badge tone="red" className="ml-2">Cancelled</Badge>}</span>
          ) },
          { key: 'garment', header: 'Garment', render: (d) => <LotWithThumb lot={lotById[d.lot_id]} className="text-[13px]">{garmentLabel(lotById[d.lot_id]) || d.garment_name}</LotWithThumb> },
          { key: 'issued_qty', header: 'Assigned', align: 'right' },
          { key: 'received_qty', header: 'Received', align: 'right' },
          { key: 'shortfall_qty', header: 'Short / lost', align: 'right' },
          { key: 'pending_qty', header: 'Pending', align: 'right', render: (d) => <b className={d.pending_qty ? 'text-amber-700' : ''}>{d.pending_qty}</b> },
          { key: 'status', header: 'Status', render: (d) => (
            d.status === 'void' ? <Badge tone="gray">Cancelled</Badge>
              : d.pending_qty === 0 ? <Badge tone="green">Complete</Badge>
                : d.received_qty > 0 ? <Badge tone="blue">Partly received</Badge> : <Badge tone="amber">With contractor</Badge>
          ) },
          { key: 'actions', header: '', align: 'right', render: (d) => (
            <div className="flex justify-end gap-1.5">
              {workable && d.status === 'active' && d.pending_qty > 0 && <Button size="sm" icon={LuTruck} onClick={() => setReceive(d)}>Receive work</Button>}
              {challanOptions(d).length > 0 && (
                <WhatsAppMenu phone={contactPhone(contacts, d.contractor_id)} options={challanOptions(d)} label="WhatsApp" />
              )}
            </div>
          ) },
        ].filter(Boolean)} />
      </Card>

      {/* B. Allocated work */}
      <Card title="B. Allocated work" subtitle="Pieces given to in-house employees, and how many they have completed" padded={false}>
        <DataTable rows={detail.allocations} empty="No work allocated to employees for this order" columns={[
          { key: 'employee_name', header: 'Employee', render: (a) => <Link to={`/employees/${a.employee_id}`} className="font-medium hover:underline">{a.employee_name}</Link> },
          { key: 'lot', header: 'Garment', render: (a) => <LotWithThumb lot={lotById[a.lot_id]} className="text-[13px]">{lotLabel(lotById[a.lot_id])} <span className="text-slate-500">{garmentLabel(lotById[a.lot_id])}</span></LotWithThumb> },
          { key: 'allocation_date', header: 'Allocated on', render: (a) => date(a.allocation_date) },
          { key: 'items', header: 'Sizes allocated', render: (a) => <SizeChips items={a.items} /> },
          { key: 'allocated', header: 'Allocated', align: 'right', render: (a) => a.items.reduce((s, i) => s + i.quantity, 0) },
          { key: 'completed', header: 'Completed', align: 'right', render: (a) => (
            a.items.reduce((s, i) => s + Math.min(i.quantity, done[a.employee_id]?.[i.lot_size_id] || 0), 0)
          ) },
          { key: 'pending', header: 'Pending', align: 'right', render: (a) => {
            const p = a.items.reduce((s, i) => s + Math.max(0, i.quantity - (done[a.employee_id]?.[i.lot_size_id] || 0)), 0);
            return <b className={p ? 'text-amber-700' : 'text-emerald-700'}>{a.status === 'active' ? p : '—'}</b>;
          } },
          { key: 'status', header: 'Status', render: (a) => (a.status === 'active' ? <Badge tone="blue">Active</Badge> : <Badge tone="gray">Released</Badge>) },
          { key: 'x', header: '', align: 'right', render: (a) => workable && a.status === 'active' && <Button size="sm" variant="ghost" onClick={() => setCancelAlloc(a)}>Release remaining</Button> },
        ]} />
        {allocatedEntries.length > 0 && (
          <div className="border-t border-line px-4 py-3 text-xs text-slate-500">
            {allocatedEntries.length} in-house work {allocatedEntries.length === 1 ? 'entry was' : 'entries were'} recorded against allocations and are counted in the completed figures above.
          </div>
        )}
      </Card>

      {/* C. In-house work recorded directly */}
      <Card title="C. In-house work recorded directly" subtitle="Completed work entered without an allocation. Each entry is a separate payable batch." padded={false}>
        <DataTable rows={directEntries} empty="No work recorded directly" columns={[
          { key: 'entry_no', header: 'Entry', render: (w) => <span className="font-medium">{w.entry_no}{w.status === 'void' && <Badge tone="red" className="ml-2">Cancelled</Badge>}</span> },
          { key: 'work_date', header: 'Date', render: (w) => date(w.work_date) },
          { key: 'employee_name', header: 'Employee', render: (w) => <Link to={`/employees/${w.employee_id}`} className="hover:underline">{w.employee_name}</Link> },
          { key: 'garment_summary', header: 'Garments', render: (w) => <span className="text-[13px]">{w.garment_summary}</span> },
          { key: 'combination_summary', header: 'Combinations', render: (w) => <span className="text-[13px] text-slate-600">{w.combination_summary || '—'}</span> },
          { key: 'sizes', header: 'Sizes', render: (w) => <span className="text-xs text-slate-500">{w.items.map((i) => `${lotById[i.lot_id]?.garment_name || ''} ${i.size_label} ${i.quantity}`).join(' · ')}</span> },
          fin && { key: 'total_amount', header: 'Amount', align: 'right', render: (w) => money(w.total_amount) },
          fin && { key: 'is_paid', header: 'Payment', render: (w) => (w.status === 'void' ? '—' : w.is_paid ? <Badge tone="green">Paid</Badge> : <Badge tone="amber">Unpaid</Badge>) },
          { key: 'a', header: '', align: 'right', render: (w) => workable && w.status === 'active' && !w.is_paid && (
            <Button size="sm" variant="ghost" icon={LuBan} onClick={() => setVoidEntry(w)}>Cancel</Button>
          ) },
        ].filter(Boolean)} />
      </Card>

      <AllocateDrawer open={drawer === 'allocate'} onClose={() => setDrawer(null)} detail={detail} onDone={refresh} />
      <WorkEntryDrawer open={drawer === 'work'} onClose={() => setDrawer(null)} detail={detail} onDone={refresh} />
      <ReceiveDrawer open={Boolean(receive)} onClose={() => setReceive(null)} dist={receive} detail={detail} onDone={refresh} />
      <ConfirmDialog open={Boolean(cancelAlloc)} onClose={() => setCancelAlloc(null)} title="Release allocation" reason confirmLabel="Release"
        onConfirm={async (r) => { await rpc('cancel_allocation', { p_allocation_id: cancelAlloc.id, p_reason: r }); toast.success('Unreceived pieces released'); refresh(); }}>
        <p>Pieces already received from this employee are kept. Pieces not yet received become available to assign again.</p>
      </ConfirmDialog>
      <ConfirmDialog open={Boolean(voidEntry)} onClose={() => setVoidEntry(null)} title={`Cancel work entry ${voidEntry?.entry_no}?`} danger reason confirmLabel="Cancel entry"
        onConfirm={async (r) => { await rpc('void_work_entry', { p_entry_id: voidEntry.id, p_reason: r }); toast.success('Work entry cancelled'); refresh(); }}>
        <p>Only unpaid entries can be cancelled, and only if these garments have not gone through QC yet. The entry stays in history.</p>
      </ConfirmDialog>
    </div>
  );
}
