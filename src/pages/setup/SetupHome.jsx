import { useEffect, useState } from 'react';
import { LuCopy, LuPencil, LuPlus, LuTrash2, LuUpload } from 'react-icons/lu';
import { clearPaymentMethodsCache } from '../../components/forms';
import {
  Alert, Badge, Button, Card, Checkbox, ConfirmDialog, DataTable, ErrorState, Field, IconButton, Input, Modal, NumberInput, PageHeader,
  PageLoader, Select, Tabs, Textarea, useToast,
} from '../../components/ui';
import { insertRow, list, rpc, updateRow } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { dateTime } from '../../lib/format';
import { useAction, useLoad } from '../../lib/hooks';
import { useSearchParam } from '../../lib/router';
import { BRANDING_BUCKET, supabase } from '../../lib/supabase';
import StockModal from '../inventory/StockModal';

/* ------------------------------ Business ------------------------------ */
function BusinessDetails() {
  const { settings, reloadSettings } = useAuth();
  const toast = useToast();
  const [v, setV] = useState(settings);
  const [busy, run] = useAction();
  const [logoUrl, setLogoUrl] = useState(null);
  useEffect(() => setV(settings), [settings]);
  useEffect(() => {
    if (!settings?.logo_path) { setLogoUrl(null); return; }
    supabase.storage.from(BRANDING_BUCKET).createSignedUrl(settings.logo_path, 600).then(({ data }) => setLogoUrl(data?.signedUrl || null));
  }, [settings?.logo_path]);
  if (!v) return <PageLoader />;
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const fields = ['business_name', 'tagline', 'contact_person', 'phone', 'alt_phone', 'email', 'address', 'city', 'state', 'pincode', 'gstin', 'currency_symbol'];
  const save = () => run(async () => {
    try {
      if (!v.business_name?.trim()) throw new Error('Business name is required.');
      await updateRow('business_settings', 1, Object.fromEntries(fields.map((f) => [f, typeof v[f] === 'string' ? v[f].trim() || null : v[f]])));
      await reloadSettings();
      toast.success('Business details saved');
    } catch (e) { toast.error(e); }
  });
  const upload = async (file) => {
    if (!file) return;
    if (!/image\/(png|jpe?g)/.test(file.type)) { toast.error('Use a PNG or JPG image.'); return; }
    if (file.size > 1024 * 1024) { toast.error('Logo must be under 1 MB.'); return; }
    const path = `logo-${Date.now()}.${file.type === 'image/png' ? 'png' : 'jpg'}`;
    const { error } = await supabase.storage.from(BRANDING_BUCKET).upload(path, file, { upsert: true, contentType: file.type });
    if (error) { toast.error(error.message); return; }
    await updateRow('business_settings', 1, { logo_path: path });
    await reloadSettings();
    toast.success('Logo updated');
  };
  return (
    <Card title="Business details" subtitle="Shown on challans, receipts and reports" footer={<div className="flex justify-end"><Button variant="primary" loading={busy} onClick={save}>Save</Button></div>}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Business name" required className="lg:col-span-2"><Input value={v.business_name || ''} onChange={set('business_name')} /></Field>
        <Field label="Tagline"><Input value={v.tagline || ''} onChange={set('tagline')} /></Field>
        <Field label="Contact person"><Input value={v.contact_person || ''} onChange={set('contact_person')} /></Field>
        <Field label="Phone"><Input value={v.phone || ''} onChange={set('phone')} /></Field>
        <Field label="Alternate phone"><Input value={v.alt_phone || ''} onChange={set('alt_phone')} /></Field>
        <Field label="Email"><Input type="email" value={v.email || ''} onChange={set('email')} /></Field>
        <Field label="GSTIN"><Input value={v.gstin || ''} onChange={set('gstin')} /></Field>
        <Field label="Currency symbol"><Input value={v.currency_symbol || ''} onChange={set('currency_symbol')} className="max-w-24" /></Field>
        <Field label="Address" className="sm:col-span-2 lg:col-span-3"><Textarea rows={2} value={v.address || ''} onChange={set('address')} /></Field>
        <Field label="City"><Input value={v.city || ''} onChange={set('city')} /></Field>
        <Field label="State"><Input value={v.state || ''} onChange={set('state')} /></Field>
        <Field label="PIN code"><Input value={v.pincode || ''} onChange={set('pincode')} /></Field>
        <Field label="Logo" hint="PNG or JPG, under 1 MB" className="sm:col-span-2">
          <div className="flex items-center gap-3">
            {logoUrl ? <img src={logoUrl} alt="Logo" className="h-12 w-auto rounded border border-line bg-white p-1" /> : <span className="text-sm text-slate-400">No logo</span>}
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-2 text-sm hover:bg-surface">
              <LuUpload className="size-4" /> Upload
              <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            </label>
          </div>
        </Field>
      </div>
    </Card>
  );
}

/* ------------------------------ Documents ------------------------------ */
function DocumentSettings() {
  const { settings, reloadSettings } = useAuth();
  const toast = useToast();
  const [v, setV] = useState(settings);
  const [busy, run] = useAction();
  const seq = useLoad(() => list('doc_sequences', (q) => q.order('doc_type')), []);
  const [edits, setEdits] = useState({});
  useEffect(() => setV(settings), [settings]);
  if (!v) return <PageLoader />;
  const save = () => run(async () => {
    try {
      await updateRow('business_settings', 1, { doc_footer: v.doc_footer || null, doc_terms: v.doc_terms || null, signature_label: v.signature_label || 'Authorised Signatory', challan_show_rates: Boolean(v.challan_show_rates), paper_size: v.paper_size });
      for (const [docType, e] of Object.entries(edits)) {
        const row = seq.data.find((s) => s.doc_type === docType);
        const prefix = (e.prefix ?? row.prefix).trim();
        if (!prefix) throw new Error('Prefix cannot be empty.');
        // doc_sequences is keyed by doc_type
        const { error } = await supabase.from('doc_sequences').update({ prefix, pad: Number(e.pad ?? row.pad) }).eq('doc_type', docType).select();
        if (error) throw error;
      }
      setEdits({});
      await reloadSettings(); seq.reload({ silent: true });
      toast.success('Document settings saved');
    } catch (e) { toast.error(e); }
  });
  return (
    <div className="space-y-4">
      <Card title="Print & PDF settings">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Paper size"><Select value={v.paper_size} onChange={(e) => setV({ ...v, paper_size: e.target.value })}><option>A4</option><option>A5</option><option>Letter</option></Select></Field>
          <Field label="Signature label"><Input value={v.signature_label || ''} onChange={(e) => setV({ ...v, signature_label: e.target.value })} /></Field>
          <Field label="Footer text" className="sm:col-span-2"><Input value={v.doc_footer || ''} onChange={(e) => setV({ ...v, doc_footer: e.target.value })} /></Field>
          <Field label="Terms printed on challans" className="sm:col-span-2"><Textarea rows={3} value={v.doc_terms || ''} onChange={(e) => setV({ ...v, doc_terms: e.target.value })} /></Field>
          <Checkbox className="sm:col-span-2" label="Show agreed rate on contractor challans" description="Only for users who can view financial information" checked={v.challan_show_rates} onChange={(c) => setV({ ...v, challan_show_rates: c })} />
        </div>
      </Card>
      <Card title="Document numbering" subtitle="Numbers are generated by the database and never repeat" padded={false}>
        {seq.error ? <ErrorState error={seq.error} /> : !seq.data ? <PageLoader /> : (
          <DataTable rowKey="doc_type" rows={seq.data} columns={[
            { key: 'label', header: 'Document' },
            { key: 'prefix', header: 'Prefix', render: (s) => <Input value={edits[s.doc_type]?.prefix ?? s.prefix} onChange={(e) => setEdits({ ...edits, [s.doc_type]: { ...edits[s.doc_type], prefix: e.target.value } })} className="h-8 w-28" /> },
            { key: 'pad', header: 'Digits', render: (s) => <NumberInput integer value={edits[s.doc_type]?.pad ?? s.pad} onChange={(x) => setEdits({ ...edits, [s.doc_type]: { ...edits[s.doc_type], pad: x } })} className="h-8 w-20" /> },
            { key: 'next', header: 'Next number', render: (s) => <span className="font-mono text-[13px]">{(edits[s.doc_type]?.prefix ?? s.prefix)}-{String(s.next_value).padStart(Number(edits[s.doc_type]?.pad ?? s.pad), '0')}</span> },
          ]} />
        )}
      </Card>
      <div className="flex justify-end"><Button variant="primary" loading={busy} onClick={save}>Save document settings</Button></div>
    </div>
  );
}

/* ------------------------------ Garment types ------------------------------ */
function GarmentTypes() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => {
    const [types, charts, links] = await Promise.all([
      list('garment_types', (q) => q.order('sort_order').order('name')), list('size_charts', (q) => q.order('name')), list('garment_type_size_charts'),
    ]);
    return { types, charts, links };
  }, []);
  const [edit, setEdit] = useState(null);
  const [busy, run] = useAction();
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const chartName = (id) => data.charts.find((c) => c.id === id)?.name;
  const save = () => run(async () => {
    try {
      await rpc('save_garment_type', { p: edit });
      toast.success('Garment type saved'); setEdit(null); reload({ silent: true });
    } catch (e) { toast.error(e); }
  });
  return (
    <Card title="Garment types" padded={false} actions={<Button size="sm" variant="primary" icon={LuPlus} onClick={() => setEdit({ name: '', code: '', description: '', default_size_chart_id: '', size_chart_ids: [], is_active: true, sort_order: 0 })}>Add garment type</Button>}>
      <DataTable rows={data.types} empty="No garment types yet" columns={[
        { key: 'name', header: 'Garment', render: (t) => <span className="font-medium">{t.name}{!t.is_active && <Badge className="ml-2">Inactive</Badge>}</span> },
        { key: 'code', header: 'Code', render: (t) => t.code || '—' },
        { key: 'default', header: 'Default size chart', render: (t) => chartName(t.default_size_chart_id) || '—' },
        { key: 'charts', header: 'Allowed charts', render: (t) => data.links.filter((l) => l.garment_type_id === t.id).map((l) => chartName(l.size_chart_id)).join(', ') || 'All' },
        { key: 'x', header: '', align: 'right', render: (t) => <Button size="sm" variant="ghost" icon={LuPencil} onClick={() => setEdit({ ...t, default_size_chart_id: t.default_size_chart_id || '', size_chart_ids: data.links.filter((l) => l.garment_type_id === t.id).map((l) => l.size_chart_id) })}>Edit</Button> },
      ]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit garment type' : 'New garment type'}
        footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
        {edit && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus /></Field>
            <Field label="Code"><Input value={edit.code || ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field>
            <Field label="Default size chart" className="sm:col-span-2">
              <Select value={edit.default_size_chart_id} onChange={(e) => setEdit({ ...edit, default_size_chart_id: e.target.value })} placeholder="None">
                {data.charts.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <p className="mb-1.5 text-[13px] font-medium text-slate-700">Size charts allowed for this garment</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.charts.filter((c) => c.is_active).map((c) => (
                  <Checkbox key={c.id} label={c.name} checked={edit.size_chart_ids.includes(c.id) || edit.default_size_chart_id === c.id}
                    onChange={(on) => setEdit({ ...edit, size_chart_ids: on ? [...edit.size_chart_ids, c.id] : edit.size_chart_ids.filter((x) => x !== c.id) })} />
                ))}
              </div>
              <p className="mt-1 text-xs text-slate-500">If none are selected, all charts can be used.</p>
            </div>
            <Field label="Description" className="sm:col-span-2"><Input value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <Field label="Display order"><NumberInput integer value={edit.sort_order} onChange={(x) => setEdit({ ...edit, sort_order: x })} /></Field>
            <Checkbox label="Active" className="self-end" checked={edit.is_active} onChange={(x) => setEdit({ ...edit, is_active: x })} />
          </div>
        )}
      </Modal>
    </Card>
  );
}

/* ------------------------------ Size charts ------------------------------ */
function SizeCharts() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => {
    const [charts, sizes] = await Promise.all([list('size_charts', (q) => q.order('name')), list('size_chart_sizes', (q) => q.order('sort_order'))]);
    return charts.map((c) => ({ ...c, sizes: sizes.filter((s) => s.size_chart_id === c.id).map((s) => s.label) }));
  }, []);
  const [edit, setEdit] = useState(null);
  const [copy, setCopy] = useState(null);
  const [newSize, setNewSize] = useState('');
  const [busy, run] = useAction();
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const save = () => run(async () => {
    try {
      await rpc('save_size_chart', { p: { id: edit.id, name: edit.name, description: edit.description, is_active: edit.is_active, sizes: edit.sizes } });
      toast.success('Size chart saved'); setEdit(null); reload({ silent: true });
    } catch (e) { toast.error(e); }
  });
  const move = (i, d) => { const s = [...edit.sizes]; const j = i + d; if (j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; setEdit({ ...edit, sizes: s }); };
  return (
    <Card title="Size charts" padded={false} actions={<Button size="sm" variant="primary" icon={LuPlus} onClick={() => setEdit({ name: '', description: '', sizes: [], is_active: true })}>New size chart</Button>}>
      <DataTable rows={data} empty="No size charts yet" columns={[
        { key: 'name', header: 'Chart', render: (c) => <span className="font-medium">{c.name}{!c.is_active && <Badge className="ml-2">Inactive</Badge>}</span> },
        { key: 'sizes', header: 'Sizes', render: (c) => <span className="flex flex-wrap gap-1">{c.sizes.map((s) => <span key={s} className="rounded bg-surface px-1.5 py-0.5 text-xs">{s}</span>)}</span> },
        { key: 'x', header: '', align: 'right', render: (c) => (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" icon={LuCopy} onClick={() => setCopy(c)}>Copy</Button>
            <Button size="sm" variant="ghost" icon={LuPencil} onClick={() => setEdit({ ...c })}>Edit</Button>
          </div>
        ) },
      ]} />
      <Modal open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit size chart' : 'New size chart'}
        footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
        {edit && (
          <div className="space-y-4">
            <Field label="Name" required><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus /></Field>
            <Field label="Description"><Input value={edit.description || ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-slate-700">Sizes (in order)</p>
              <ul className="space-y-1.5">
                {edit.sizes.map((s, i) => (
                  <li key={s} className="flex items-center gap-2 rounded-md border border-line px-2 py-1">
                    <span className="flex-1 text-sm font-medium">{s}</span>
                    <button type="button" className="px-1 text-slate-400 hover:text-slate-800" onClick={() => move(i, -1)} aria-label="Move up">↑</button>
                    <button type="button" className="px-1 text-slate-400 hover:text-slate-800" onClick={() => move(i, 1)} aria-label="Move down">↓</button>
                    <IconButton size="sm" icon={LuTrash2} label="Remove" onClick={() => setEdit({ ...edit, sizes: edit.sizes.filter((x) => x !== s) })} />
                  </li>
                ))}
              </ul>
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); const l = newSize.trim(); if (l && !edit.sizes.some((x) => x.toLowerCase() === l.toLowerCase())) setEdit({ ...edit, sizes: [...edit.sizes, l] }); setNewSize(''); }}>
                <Input value={newSize} onChange={(e) => setNewSize(e.target.value)} placeholder="Add size, e.g. XL or 38" />
                <Button type="submit" icon={LuPlus}>Add</Button>
              </form>
            </div>
            <Checkbox label="Active" checked={edit.is_active} onChange={(x) => setEdit({ ...edit, is_active: x })} />
            <p className="text-xs text-slate-500">Existing orders keep their own sizes; editing a chart only affects new orders.</p>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={Boolean(copy)} onClose={() => setCopy(null)} title={`Copy "${copy?.name}"`} reason reasonLabel="Name for the new chart" confirmLabel="Copy"
        onConfirm={async (name) => { await rpc('copy_size_chart', { p_id: copy.id, p_new_name: name }); toast.success('Size chart copied'); reload({ silent: true }); }} />
    </Card>
  );
}

/* ------------------------------ Payment methods ------------------------------ */
function PaymentMethods() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(() => list('payment_methods', (q) => q.order('sort_order').order('name')), []);
  const [name, setName] = useState('');
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const add = async () => {
    try { await insertRow('payment_methods', { name: name.trim(), sort_order: data.length + 1 }); setName(''); clearPaymentMethodsCache(); reload({ silent: true }); toast.success('Payment method added'); } catch (e) { toast.error(e); }
  };
  const toggle = async (m) => {
    try { await updateRow('payment_methods', m.id, { is_active: !m.is_active }); clearPaymentMethodsCache(); reload({ silent: true }); } catch (e) { toast.error(e); }
  };
  return (
    <Card title="Payment methods" padded={false}>
      <DataTable rows={data} columns={[
        { key: 'name', header: 'Method', render: (m) => <span className="font-medium">{m.name}</span> },
        { key: 'is_active', header: 'Status', render: (m) => (m.is_active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>) },
        { key: 'x', header: '', align: 'right', render: (m) => <Button size="sm" variant="ghost" onClick={() => toggle(m)}>{m.is_active ? 'Deactivate' : 'Activate'}</Button> },
      ]} />
      <form className="flex gap-2 border-t border-line p-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add(); }}>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Card, Credit note" className="max-w-xs" />
        <Button type="submit" icon={LuPlus}>Add</Button>
      </form>
    </Card>
  );
}

/* ------------------------------ Users & permissions ------------------------------ */
function Users() {
  const { profile: me, reloadAccess } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => {
    const [users, perms, rp] = await Promise.all([list('profiles', (q) => q.order('created_at')), list('permissions', (q) => q.order('sort_order')), list('role_permissions')]);
    return { users, perms, rp };
  }, []);
  const [saving, setSaving] = useState(null);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const allowed = (role, code) => data.rp.find((r) => r.role === role && r.permission === code)?.allowed;
  const setUser = async (u, patch) => {
    setSaving(u.id);
    try {
      await rpc('update_user_access', { p_user_id: u.id, p_role: patch.role ?? u.role, p_is_active: patch.is_active ?? u.is_active });
      toast.success('User updated'); reload({ silent: true }); if (u.id === me.id) reloadAccess();
    } catch (e) { toast.error(e); } finally { setSaving(null); }
  };
  const setPerm = async (role, code, on) => {
    try { await rpc('set_role_permission', { p_role: role, p_permission: code, p_allowed: on }); reload({ silent: true }); } catch (e) { toast.error(e); }
  };
  const pending = data.users.filter((u) => !u.is_active);
  return (
    <div className="space-y-4">
      <Alert tone="info">New staff create their own account from the sign-in page ("Create an account"). They appear here as inactive until you activate them and choose a role.</Alert>
      {pending.length > 0 && <Alert tone="warning">{pending.length} account(s) waiting for activation.</Alert>}
      <Card title="Users" padded={false}>
        <DataTable rows={data.users} columns={[
          { key: 'full_name', header: 'Name', render: (u) => <span className="font-medium">{u.full_name || '—'}{u.id === me.id && <Badge tone="navy" className="ml-2">You</Badge>}</span> },
          { key: 'email', header: 'Email' },
          { key: 'created_at', header: 'Joined', render: (u) => dateTime(u.created_at) },
          { key: 'role', header: 'Role', render: (u) => (
            <Select value={u.role} onChange={(e) => setUser(u, { role: e.target.value })} className="h-8 w-32" disabled={saving === u.id}>
              <option value="owner">Owner</option><option value="manager">Manager</option><option value="staff">Staff</option>
            </Select>
          ) },
          { key: 'is_active', header: 'Status', render: (u) => (
            <Button size="sm" variant={u.is_active ? 'ghost' : 'primary'} loading={saving === u.id} onClick={() => setUser(u, { is_active: !u.is_active })}>
              {u.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          ) },
        ]} />
      </Card>
      <Card title="Role permissions" subtitle="Owner always has full access. Changes apply immediately and are enforced by the database." padded={false}>
        <DataTable rowKey="code" rows={data.perms} columns={[
          { key: 'label', header: 'Permission', render: (p) => <span><span className="font-medium">{p.label}</span><span className="block text-xs text-slate-500">{p.description}</span></span> },
          { key: 'manager', header: 'Manager', align: 'center', render: (p) => <input type="checkbox" className="size-4 accent-navy-900" checked={!!allowed('manager', p.code)} onChange={(e) => setPerm('manager', p.code, e.target.checked)} aria-label={`Manager ${p.label}`} /> },
          { key: 'staff', header: 'Staff', align: 'center', render: (p) => <input type="checkbox" className="size-4 accent-navy-900" checked={!!allowed('staff', p.code)} onChange={(e) => setPerm('staff', p.code, e.target.checked)} aria-label={`Staff ${p.label}`} /> },
        ]} />
      </Card>
    </div>
  );
}

function OpeningStock() {
  const [open, setOpen] = useState(false);
  return (
    <Card title="Opening fabric stock" subtitle="Enter the starting balance for each fabric once. Later changes are purchases or stock adjustments.">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon={LuPlus} onClick={() => setOpen(true)}>Enter opening stock</Button>
        <span className="text-sm text-slate-500">Add new fabrics from Fabric inventory first if they are not listed.</span>
      </div>
      <StockModal open={open} onClose={() => setOpen(false)} defaultType="opening" />
    </Card>
  );
}

export default function SetupHome() {
  const { isOwner, can } = useAuth();
  const [tab, setTab] = useSearchParam('tab', can('setup.manage') ? 'business' : 'users');
  const tabs = [
    can('setup.manage') && { value: 'business', label: 'Business' },
    can('setup.manage') && { value: 'documents', label: 'Documents & numbering' },
    can('setup.manage') && { value: 'garments', label: 'Garment types' },
    can('setup.manage') && { value: 'sizes', label: 'Size charts' },
    can('setup.manage') && { value: 'payments', label: 'Payment methods' },
    can('inventory.manage') && { value: 'opening', label: 'Opening stock' },
    isOwner && { value: 'users', label: 'Users & permissions' },
  ];
  return (
    <>
      <PageHeader title="Setup" subtitle="Business details, garments, sizes, documents and user access" />
      <Tabs className="mb-5" value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'business' && <BusinessDetails />}
      {tab === 'documents' && <DocumentSettings />}
      {tab === 'garments' && <GarmentTypes />}
      {tab === 'sizes' && <SizeCharts />}
      {tab === 'payments' && <PaymentMethods />}
      {tab === 'opening' && <OpeningStock />}
      {tab === 'users' && isOwner && <Users />}
    </>
  );
}
