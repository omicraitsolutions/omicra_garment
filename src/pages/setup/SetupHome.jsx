import { useEffect, useState } from 'react';
import { LuArrowDown, LuArrowUp, LuCopy, LuPencil, LuPlus, LuTrash2, LuUpload } from 'react-icons/lu';
import { clearPaymentMethodsCache } from '../../components/forms';
import {
  Alert, Badge, Button, Card, Checkbox, ConfirmDialog, DataTable, ErrorState, Field, IconButton, Input, Modal, NumberInput, PageHeader,
  PageLoader, Select, Tabs, Textarea, cx, useToast,
} from '../../components/ui';
import { insertRow, list, rpc, updateRow } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { dateTime } from '../../lib/format';
import { useAction, useLoad } from '../../lib/hooks';
import { useSearchParam } from '../../lib/router';
import { BRANDING_BUCKET, supabase } from '../../lib/supabase';
import GarmentImage, { useSignedUrl } from '../../components/GarmentImage';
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

/* ------------------------------ Payment details ------------------------------ */
// Used by order payment screens (UPI QR, bank transfer) and by receipts.
function PaymentDetails() {
  const { settings, reloadSettings } = useAuth();
  const toast = useToast();
  const [v, setV] = useState(settings);
  const [busy, run] = useAction();
  useEffect(() => setV(settings), [settings]);
  if (!v) return <PageLoader />;
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const fields = ['upi_id', 'upi_payee_name', 'bank_account_name', 'bank_name', 'bank_account_no', 'bank_ifsc', 'bank_branch', 'payment_instructions'];
  const save = () => run(async () => {
    try {
      const upi = (v.upi_id || '').trim();
      if (upi && !upi.includes('@')) throw new Error('UPI ID must contain @, for example shop@bank.');
      const ifsc = (v.bank_ifsc || '').trim().toUpperCase();
      if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) throw new Error('IFSC looks wrong. It is 11 characters, for example SBIN0001234.');
      await updateRow('business_settings', 1, Object.fromEntries(fields.map((f) => [
        f, typeof v[f] === 'string' ? (f === 'bank_ifsc' ? ifsc : v[f].trim()) || null : v[f],
      ])));
      await reloadSettings();
      toast.success('Payment details saved');
    } catch (e) { toast.error(e); }
  });
  return (
    <Card title="Payment details" subtitle="Shown when collecting advance payments (UPI QR code, bank transfer) and on receipts"
      footer={<div className="flex justify-end"><Button variant="primary" loading={busy} onClick={save}>Save payment details</Button></div>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="UPI ID" hint="For example shop@okhdfcbank" className="sm:col-span-1"><Input value={v.upi_id || ''} onChange={set('upi_id')} placeholder="name@bank" /></Field>
        <Field label="UPI payee name" hint="Name shown to the customer in their UPI app"><Input value={v.upi_payee_name || ''} onChange={set('upi_payee_name')} /></Field>
        <Field label="Account holder name"><Input value={v.bank_account_name || ''} onChange={set('bank_account_name')} /></Field>
        <Field label="Bank name"><Input value={v.bank_name || ''} onChange={set('bank_name')} /></Field>
        <Field label="Account number"><Input value={v.bank_account_no || ''} onChange={set('bank_account_no')} inputMode="numeric" /></Field>
        <Field label="IFSC"><Input value={v.bank_ifsc || ''} onChange={set('bank_ifsc')} placeholder="SBIN0001234" className="uppercase" /></Field>
        <Field label="Branch"><Input value={v.bank_branch || ''} onChange={set('bank_branch')} /></Field>
        <Field label="Payment instructions" className="sm:col-span-2" hint="Printed under bank details, e.g. quote the order number"><Textarea rows={2} value={v.payment_instructions || ''} onChange={set('payment_instructions')} /></Field>
      </div>
    </Card>
  );
}

/* ------------------------------ Garment types ------------------------------ */
const IMAGE_TYPES = /image\/(png|jpe?g|webp)/;
/** Upload a garment/style image to the branding bucket and return its path. Throws a readable error. */
async function uploadGarmentImage(file, folder) {
  if (!IMAGE_TYPES.test(file.type)) throw new Error('Use a PNG, JPG or WebP image.');
  if (file.size > 2 * 1024 * 1024) throw new Error('Image must be under 2 MB.');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: upErr } = await supabase.storage.from(BRANDING_BUCKET).upload(path, file, { upsert: true, contentType: file.type });
  if (upErr) throw upErr;
  return path;
}

function GarmentThumb({ path, className = 'size-10' }) {
  return <GarmentImage path={path} className={className} />;
}

/** Styles: name plus an optional image of its own (falls back to the garment type's default image). */
function StyleList({ items, onChange, defaultPath }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [busyIdx, setBusyIdx] = useState(null);
  const add = () => {
    const v = text.trim();
    setText('');
    if (!v || items.some((x) => x.name.toLowerCase() === v.toLowerCase())) return;
    onChange([...items, { name: v, image_path: null }]);
  };
  const setImage = async (i, file) => {
    if (!file) return;
    setBusyIdx(i);
    try {
      const path = await uploadGarmentImage(file, 'garment-types/styles');
      onChange(items.map((x, j) => (j === i ? { ...x, image_path: path } : x)));
    } catch (e) { toast.error(e); } finally { setBusyIdx(null); }
  };
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-slate-700">Styles</p>
      {items.length === 0 && <span className="text-xs text-slate-400">None yet</span>}
      <div className="space-y-2">
        {items.map((x, i) => (
          <div key={x.name} className="flex flex-wrap items-center gap-3 rounded-md border border-line px-3 py-2">
            <GarmentImage path={x.image_path || defaultPath} className="size-10" title={x.name} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-800">{x.name}</p>
              <p className="text-xs text-slate-500">{x.image_path ? 'Own image' : defaultPath ? 'Uses the garment image' : 'No image'}</p>
            </div>
            <label className={cx('inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs hover:bg-surface', busyIdx === i && 'opacity-50')}>
              <LuUpload className="size-3.5" /> {busyIdx === i ? 'Uploading…' : x.image_path ? 'Change image' : 'Add image'}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={busyIdx === i} onChange={(e) => { setImage(i, e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {x.image_path && <Button size="sm" variant="ghost" onClick={() => onChange(items.map((y, j) => (j === i ? { ...y, image_path: null } : y)))}>Remove image</Button>}
            <button type="button" aria-label={`Remove style ${x.name}`} className="text-slate-400 hover:text-rose-600" onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Round neck, Polo, Half sleeve" className="max-w-xs" />
        <Button type="submit" icon={LuPlus}>Add</Button>
      </form>
      <p className="mt-1 text-xs text-slate-500">Choices for the Style field when an order is created. An image is optional; without one, the garment's default image is shown.</p>
    </div>
  );
}

/** Add/remove list of names (styles, colours). */
function NameList({ label, items, onChange, placeholder, hint }) {
  const [text, setText] = useState('');
  const add = () => {
    const v = text.trim();
    setText('');
    if (!v || items.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    onChange([...items, v]);
  };
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-slate-700">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.length === 0 && <span className="text-xs text-slate-400">None yet</span>}
        {items.map((x) => (
          <span key={x} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-slate-700">
            {x}
            <button type="button" aria-label={`Remove ${x}`} className="text-slate-400 hover:text-rose-600" onClick={() => onChange(items.filter((y) => y !== x))}>✕</button>
          </span>
        ))}
      </div>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className="max-w-xs" />
        <Button type="submit" icon={LuPlus}>Add</Button>
      </form>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

/** Ordered, editable list of measurement labels (rename, reorder, remove, add). */
function MeasurementList({ items, onChange }) {
  const [text, setText] = useState('');
  const add = () => {
    const v = text.trim();
    setText('');
    if (!v || items.some((x) => x.toLowerCase() === v.toLowerCase())) return;
    onChange([...items, v]);
  };
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <div>
      <p className="mb-1 text-[13px] font-medium text-slate-700">Custom measurements</p>
      <p className="mb-2 text-xs text-slate-500">The fields filled in for each individually measured garment of this type, in this order. Examples: Chest, Waist, Shoulder, Sleeve length.</p>
      {items.length === 0 && <p className="mb-2 text-xs text-slate-400">None yet. Custom measurements cannot be added to orders for this garment until you add fields.</p>}
      <ul className="space-y-1.5">
        {items.map((x, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <Input value={x} aria-label={`Measurement ${i + 1}`} className="max-w-xs"
              onChange={(e) => onChange(items.map((y, j) => (j === i ? e.target.value : y)))} />
            <IconButton icon={LuArrowUp} label="Move up" disabled={i === 0} onClick={() => move(i, -1)} />
            <IconButton icon={LuArrowDown} label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)} />
            <IconButton icon={LuTrash2} label={`Remove ${x}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ul>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Chest" className="max-w-xs" />
        <Button type="submit" icon={LuPlus}>Add field</Button>
      </form>
    </div>
  );
}

function GarmentTypes() {
  const toast = useToast();
  const { data, error, loading, reload } = useLoad(async () => {
    const [types, charts, links, styles, colours, fdefs, fabrics, measures] = await Promise.all([
      list('garment_types', (q) => q.order('sort_order').order('name')),
      list('size_charts', (q) => q.order('name')),
      list('garment_type_size_charts'),
      list('garment_type_styles', (q) => q.eq('is_active', true).order('sort_order').order('name')),
      list('garment_type_colours', (q) => q.eq('is_active', true).order('sort_order').order('name')),
      list('garment_type_fabric_defaults'),
      list('fabrics', (q) => q.eq('is_active', true).order('name')),
      list('garment_type_measurements', (q) => q.eq('is_active', true).order('sort_order')).catch(() => []),
    ]);
    return { types, charts, links, styles, colours, fdefs, fabrics, measures };
  }, []);
  const [edit, setEdit] = useState(null);
  const [busy, run] = useAction();
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoUrl = useSignedUrl(edit?.photo_path);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const chartName = (id) => data.charts.find((c) => c.id === id)?.name;

  const openEdit = (t) => setEdit(t ? {
    ...t,
    default_size_chart_id: t.default_size_chart_id || '',
    size_chart_ids: data.links.filter((l) => l.garment_type_id === t.id).map((l) => l.size_chart_id),
    photo_path: t.photo_path || null,
    styles: data.styles.filter((s) => s.garment_type_id === t.id).map((s) => ({ name: s.name, image_path: s.image_path || null })),
    colours: data.colours.filter((c) => c.garment_type_id === t.id).map((c) => c.name),
    measurements: data.measures.filter((m) => m.garment_type_id === t.id).map((m) => m.label),
    fabric_defaults: data.fdefs.filter((d) => d.garment_type_id === t.id).map((d) => ({ fabric_id: d.fabric_id, default_consumption: String(d.default_consumption ?? ''), notes: d.notes || '' })),
  } : {
    name: '', code: '', description: '', default_size_chart_id: '', size_chart_ids: [], is_active: true, sort_order: 0,
    photo_path: null, styles: [], colours: [], measurements: [], fabric_defaults: [],
  });
  const setFD = (i, patch) => setEdit({ ...edit, fabric_defaults: edit.fabric_defaults.map((d, j) => (j === i ? { ...d, ...patch } : d)) });

  const uploadPhoto = async (file) => {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const path = await uploadGarmentImage(file, 'garment-types');
      setEdit((e) => ({ ...e, photo_path: path }));
    } catch (e) { toast.error(e); } finally { setPhotoBusy(false); }
  };

  const save = () => run(async () => {
    try {
      const fabricIds = edit.fabric_defaults.filter((d) => d.fabric_id).map((d) => d.fabric_id);
      if (new Set(fabricIds).size !== fabricIds.length) throw new Error('The same fabric is listed twice. Remove the duplicate row.');
      const saved = await rpc('save_garment_type', { p: {
        ...edit,
        photo_path: edit.photo_path || null,
        styles: edit.styles,
        colours: edit.colours,
        fabric_defaults: edit.fabric_defaults
          .filter((d) => d.fabric_id)
          .map((d) => ({ fabric_id: d.fabric_id, default_consumption: Number(d.default_consumption || 0), notes: d.notes || null })),
      } });
      const labels = edit.measurements.map((x) => x.trim()).filter(Boolean);
      if (new Set(labels.map((x) => x.toLowerCase())).size !== labels.length) throw new Error('A measurement field is listed twice. Remove the duplicate.');
      await rpc('save_garment_measurements', { p_garment_type_id: saved.id, p_labels: labels });
      toast.success('Garment type saved'); setEdit(null); reload({ silent: true });
    } catch (e) { toast.error(e); }
  });

  return (
    <Card title="Garment types" padded={false} actions={<Button size="sm" variant="primary" icon={LuPlus} onClick={() => openEdit(null)}>Add garment type</Button>}>
      <DataTable rows={data.types} empty="No garment types yet" columns={[
        { key: 'photo', header: '', render: (t) => <GarmentThumb path={t.photo_path} /> },
        { key: 'name', header: 'Garment', render: (t) => <span className="font-medium">{t.name}{!t.is_active && <Badge className="ml-2">Inactive</Badge>}</span> },
        { key: 'code', header: 'Code', render: (t) => t.code || '—' },
        { key: 'styles', header: 'Styles & colours', render: (t) => {
          const st = data.styles.filter((s) => s.garment_type_id === t.id).length;
          const co = data.colours.filter((c) => c.garment_type_id === t.id).length;
          return `${st} style${st === 1 ? '' : 's'} · ${co} colour${co === 1 ? '' : 's'}`;
        } },
        { key: 'default', header: 'Default size chart', render: (t) => chartName(t.default_size_chart_id) || '—' },
        { key: 'charts', header: 'Allowed charts', render: (t) => data.links.filter((l) => l.garment_type_id === t.id).map((l) => chartName(l.size_chart_id)).join(', ') || 'All' },
        { key: 'x', header: '', align: 'right', render: (t) => <Button size="sm" variant="ghost" icon={LuPencil} onClick={() => openEdit(t)}>Edit</Button> },
      ]} />
      <Modal size="lg" open={Boolean(edit)} onClose={() => setEdit(null)} title={edit?.id ? 'Edit garment type' : 'New garment type'}
        footer={<><Button onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={busy} onClick={save}>Save</Button></>}>
        {edit && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Name" required><Input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus /></Field>
            <Field label="Code"><Input value={edit.code || ''} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></Field>
            <Field label="Default photo" hint="Default image for this garment, shown across orders unless a style has its own image. PNG, JPG or WebP, under 2 MB." className="sm:col-span-2">
              <div className="flex items-center gap-3">
                {photoUrl ? <img src={photoUrl} alt="" className="size-20 rounded-md border border-line bg-white object-cover" /> : <span className="flex size-20 items-center justify-center rounded-md border border-dashed border-line text-xs text-slate-400">No photo</span>}
                <label className={cx('inline-flex cursor-pointer items-center gap-2 rounded-md border border-line px-3 py-2 text-sm hover:bg-surface', photoBusy && 'opacity-50')}>
                  <LuUpload className="size-4" /> {photoBusy ? 'Uploading…' : 'Upload photo'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={photoBusy} onChange={(e) => uploadPhoto(e.target.files?.[0])} />
                </label>
                {edit.photo_path && <Button size="sm" variant="ghost" onClick={() => setEdit({ ...edit, photo_path: null })}>Remove</Button>}
              </div>
            </Field>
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
            <div className="sm:col-span-2">
<StyleList items={edit.styles} onChange={(styles) => setEdit({ ...edit, styles })} defaultPath={edit.photo_path} />
            </div>
            <div className="sm:col-span-2">
              <NameList label="Colours" items={edit.colours} onChange={(colours) => setEdit({ ...edit, colours })} placeholder="e.g. White, Sky blue, Navy"
                hint="Choices for the Colour field when an order is created." />
            </div>
            <div className="sm:col-span-2">
              <MeasurementList items={edit.measurements} onChange={(measurements) => setEdit({ ...edit, measurements })} />
            </div>
            <div className="sm:col-span-2">
              <p className="mb-1 text-[13px] font-medium text-slate-700">Default required fabric</p>
              <p className="mb-2 text-xs text-slate-500">Pre-fills the Fabric step when this garment is added to an order. It can still be changed for each order.</p>
              {edit.fabric_defaults.map((d, i) => {
                const fab = data.fabrics.find((f) => f.id === d.fabric_id);
                return (
                  <div key={i} className="mb-2 grid gap-2 sm:grid-cols-[1.2fr_auto_1fr_auto] sm:items-center">
                    <Select value={d.fabric_id} onChange={(e) => setFD(i, { fabric_id: e.target.value })} placeholder="Select fabric…">
                      {data.fabrics.map((f) => <option key={f.id} value={f.id}>{f.name}{f.color ? ` (${f.color})` : ''}</option>)}
                    </Select>
                    <div className="flex items-center gap-1.5">
                      <NumberInput value={d.default_consumption} onChange={(v) => setFD(i, { default_consumption: v })} className="w-24" aria-label="Default per piece" />
                      <span className="whitespace-nowrap text-xs text-slate-500">{fab?.unit || 'unit'} / pc</span>
                    </div>
                    <Input value={d.notes} onChange={(e) => setFD(i, { notes: e.target.value })} placeholder="Used for, e.g. body and sleeves" />
                    <IconButton icon={LuTrash2} label="Remove fabric" onClick={() => setEdit({ ...edit, fabric_defaults: edit.fabric_defaults.filter((_, j) => j !== i) })} />
                  </div>
                );
              })}
              <Button size="sm" icon={LuPlus} onClick={() => setEdit({ ...edit, fabric_defaults: [...edit.fabric_defaults, { fabric_id: '', default_consumption: '', notes: '' }] })}>Add fabric</Button>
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
    can('setup.manage') && { value: 'paydetails', label: 'Payment details' },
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
      {tab === 'paydetails' && <PaymentDetails />}
      {tab === 'opening' && <OpeningStock />}
      {tab === 'users' && isOwner && <Users />}
    </>
  );
}
