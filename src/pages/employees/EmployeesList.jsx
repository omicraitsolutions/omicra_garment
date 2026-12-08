import { useState } from 'react';
import { LuPencil, LuPhone, LuPlus, LuTrash2, LuUsers } from 'react-icons/lu';
import { EMPLOYEE_FIELDS, RecordFormModal } from '../../components/EntityForms';
import {
  Alert, Badge, Button, Card, Checkbox, DataTable, EmptyState, ErrorState, Field, IconButton, Input, Modal, NumberInput, PageHeader,
  PageLoader, SearchInput, Select, Tabs, Toolbar, useToast,
} from '../../components/ui';
import { likeTerm, list, rpc } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { money } from '../../lib/format';
import { useAction, useDebounced, useLoad } from '../../lib/hooks';
import { Link, useNavigate, useSearchParam } from '../../lib/router';

function CombinationModal({ open, onClose, combo, types, onDone }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [rate, setRate] = useState('');
  const [items, setItems] = useState([]);
  const [active, setActive] = useState(true);
  const [busy, run] = useAction();
  const [init, setInit] = useState(null);
  if (open && init !== (combo?.id || 'new')) {
    setInit(combo?.id || 'new');
    setName(combo?.name || ''); setRate(combo?.rate ?? ''); setActive(combo?.is_active ?? true);
    setItems(combo?.items?.length ? combo.items.map((i) => ({ garment_type_id: i.garment_type_id, quantity: String(i.quantity) })) : [{ garment_type_id: '', quantity: '1' }, { garment_type_id: '', quantity: '1' }]);
  }
  if (!open && init) setInit(null);
  const submit = () => run(async () => {
    try {
      await rpc('save_combination', { p: { id: combo?.id || null, name, rate: Number(rate), is_active: active, items: items.filter((i) => i.garment_type_id).map((i) => ({ garment_type_id: i.garment_type_id, quantity: Number(i.quantity) })) } });
      toast.success('Combination saved'); onDone(); onClose();
    } catch (e) { toast.error(e); }
  });
  return (
    <Modal open={open} onClose={onClose} title={combo ? 'Edit combination' : 'New combination'}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit}>Save</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name" required><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Shirt + Pant" /></Field>
          <Field label="Payment per complete combination (₹)" required><NumberInput value={rate} onChange={setRate} /></Field>
        </div>
        <div>
          <p className="mb-2 text-[13px] font-medium text-slate-700">Garments in one combination</p>
          {items.map((it, idx) => (
            <div key={idx} className="mb-2 flex items-center gap-2">
              <Select value={it.garment_type_id} onChange={(e) => setItems(items.map((x, i) => (i === idx ? { ...x, garment_type_id: e.target.value } : x)))} placeholder="Garment…">
                {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
              <NumberInput integer value={it.quantity} onChange={(v) => setItems(items.map((x, i) => (i === idx ? { ...x, quantity: v } : x)))} className="w-20" aria-label="Quantity" />
              <IconButton icon={LuTrash2} label="Remove" onClick={() => setItems(items.filter((_, i) => i !== idx))} />
            </div>
          ))}
          <Button size="sm" icon={LuPlus} onClick={() => setItems([...items, { garment_type_id: '', quantity: '1' }])}>Add garment</Button>
        </div>
        <Checkbox label="Active" checked={active} onChange={setActive} />
        <Alert tone="info">When recording work, the combination is selected manually and uses only that entry's quantities. Changing the rate does not affect past entries.</Alert>
      </div>
    </Modal>
  );
}

function Combinations() {
  const { can } = useAuth();
  const [modal, setModal] = useState(null);
  const { data, error, loading, reload } = useLoad(async () => {
    const [combos, catalog, types] = await Promise.all([
      list('combinations', (q) => q.order('name')),
      list('v_combination_catalog'),
      list('garment_types', (q) => q.eq('is_active', true).order('name')),
    ]);
    const items = Object.fromEntries(catalog.map((c) => [c.id, c.items]));
    return { combos: combos.map((c) => ({ ...c, items: items[c.id] || [] })), types };
  }, []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <Card title="Combination rates" subtitle="Payment for completing a set of garments together" padded={false}
      actions={can('rates.manage') && <Button size="sm" variant="primary" icon={LuPlus} onClick={() => setModal({})}>New combination</Button>}>
      <DataTable rows={data.combos} empty="No combinations defined" columns={[
        { key: 'name', header: 'Combination', render: (c) => <span className="font-medium">{c.name}{!c.is_active && <Badge className="ml-2">Inactive</Badge>}</span> },
        { key: 'items', header: 'Includes', render: (c) => c.items.map((i) => `${i.quantity} × ${i.garment_name}`).join(' + ') },
        { key: 'rate', header: 'Rate', align: 'right', render: (c) => money(c.rate) },
        { key: 'x', header: '', align: 'right', render: (c) => can('rates.manage') && <Button size="sm" variant="ghost" icon={LuPencil} onClick={() => setModal(c)}>Edit</Button> },
      ]} />
      <CombinationModal open={Boolean(modal)} onClose={() => setModal(null)} combo={modal?.id ? modal : null} types={data.types} onDone={() => reload({ silent: true })} />
    </Card>
  );
}

export default function EmployeesList() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const fin = can('finance.view');
  const [tab, setTab] = useSearchParam('tab', 'employees');
  const [search, setSearch] = useSearchParam('q', '');
  const [status, setStatus] = useSearchParam('status', 'active');
  const [open, setOpen] = useState(false);
  const term = useDebounced(search).trim();
  const { data, error, loading, reload } = useLoad(async () => {
    const [rows, bal] = await Promise.all([
      list('employees', (q) => {
        let x = q.order('name');
        if (status !== 'all') x = x.eq('is_active', status === 'active');
        if (term) x = x.or(`name.ilike.${likeTerm(term)},phone.ilike.${likeTerm(term)}`);
        return x;
      }),
      fin ? list('v_employee_balances') : [],
    ]);
    const b = Object.fromEntries(bal.map((x) => [x.employee_id, x]));
    return rows.map((r) => ({ ...r, bal: b[r.id] }));
  }, [term, status, fin]);

  return (
    <>
      <PageHeader title="Employees" subtitle="In-house tailors, their work entries and earnings"
        actions={tab === 'employees' && can('people.manage') && <Button variant="primary" icon={LuPlus} onClick={() => setOpen(true)}>New employee</Button>} />
      {(fin || can('rates.manage')) && <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ value: 'employees', label: 'Employees' }, { value: 'combinations', label: 'Combinations' }]} />}
      {tab === 'combinations' ? <Combinations /> : (
        <>
          <Toolbar>
            <SearchInput value={search} onChange={setSearch} placeholder="Search employees…" className="sm:w-80" />
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-40" aria-label="Status">
              <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option>
            </Select>
          </Toolbar>
          {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !data.length ? (
            <EmptyState icon={LuUsers} title="No employees found" action={can('people.manage') && <Button icon={LuPlus} onClick={() => setOpen(true)}>Add an employee</Button>} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {data.map((e) => (
                <Link key={e.id} to={`/employees/${e.id}`} className="rounded-lg border border-line bg-white p-4 transition-colors hover:border-navy-300">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy-50 text-sm font-semibold text-navy-800">{e.name.slice(0, 1).toUpperCase()}</div>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{e.name}</p>
                        <p className="flex items-center gap-1.5 text-[13px] text-slate-500"><LuPhone className="size-3.5" />{e.phone || 'No phone'}</p>
                      </div>
                    </div>
                    {!e.is_active && <Badge>Inactive</Badge>}
                  </div>
                  {fin && e.bal && (
                    <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-md bg-surface py-2"><p className="text-[11px] text-slate-500">Earned</p><p className="text-sm font-semibold num">{money(e.bal.total_earned).replace(/\.00$/, '')}</p></div>
                      <div className="rounded-md bg-surface py-2"><p className="text-[11px] text-slate-500">Unpaid</p><p className={`text-sm font-semibold num ${Number(e.bal.outstanding) > 0 ? 'text-amber-700' : ''}`}>{money(e.bal.outstanding).replace(/\.00$/, '')}</p></div>
                      <div className="rounded-md bg-surface py-2"><p className="text-[11px] text-slate-500">Advance</p><p className="text-sm font-semibold num">{money(e.bal.advance_balance).replace(/\.00$/, '')}</p></div>
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </>
      )}
      <RecordFormModal open={open} onClose={() => setOpen(false)} table="employees" entityLabel="Employee" fields={EMPLOYEE_FIELDS} onSaved={(e) => navigate(`/employees/${e.id}`)} />
    </>
  );
}
