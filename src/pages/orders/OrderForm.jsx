import { useEffect, useMemo, useState } from 'react';
import { LuCheck, LuPlus, LuTrash2, LuTriangleAlert } from 'react-icons/lu';
import { CUSTOMER_FIELDS, FABRIC_FIELDS, RecordFormModal } from '../../components/EntityForms';
import { PaymentMethodSelect } from '../../components/forms';
import {
  Alert, Badge, Button, Card, cx, ErrorState, Field, IconButton, Input, NumberInput, PageHeader, PageLoader, Select, Textarea, useToast,
} from '../../components/ui';
import { list, rpc } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { addDays, date, money, newClientRef, qty, toNumber, today } from '../../lib/format';
import { useAction, useLoad } from '../../lib/hooks';
import { useNavigate } from '../../lib/router';

let keySeq = 0;
const k = () => `k${(keySeq += 1)}`;

async function loadMasters() {
  const [customers, garmentTypes, charts, sizes, links, fabrics] = await Promise.all([
    list('customers', (q) => q.eq('is_active', true).order('name')),
    list('garment_types', (q) => q.eq('is_active', true).order('sort_order').order('name')),
    list('size_charts', (q) => q.eq('is_active', true).order('name')),
    list('size_chart_sizes', (q) => q.order('sort_order')),
    list('garment_type_size_charts'),
    list('v_fabric_stock', (q) => q.eq('is_active', true).order('name')),
  ]);
  const chartSizes = {};
  sizes.forEach((s) => { (chartSizes[s.size_chart_id] ||= []).push(s.label); });
  return { customers, garmentTypes, charts, chartSizes, links, fabrics };
}

function emptyGarment() {
  return { key: k(), garment_type_id: '', size_chart_id: '', description: '', unit_price: '', sizes: [], fabrics: [] };
}

function fromDetail(detail) {
  const o = detail.order;
  return {
    customer_id: o.customer_id,
    order_date: o.order_date,
    production_start_date: o.production_start_date || '',
    target_date: o.target_date || '',
    remarks: o.remarks || '',
    discount_amount: detail.financials?.discount_amount ?? '',
    charges_amount: detail.financials?.charges_amount ?? '',
    charges_note: detail.financials?.charges_note || '',
    garments: detail.garments.map((g) => {
      const lot = g.lots.find((l) => l.lot_no === 1);
      return {
        key: k(),
        garment_type_id: g.garment_type_id,
        size_chart_id: g.size_chart_id || '',
        description: g.description || '',
        unit_price: lot?.unit_price ?? '',
        sizes: (lot?.sizes || []).map((s) => ({ label: s.size_label, quantity: String(s.ordered) })),
        fabrics: g.fabrics.map((f) => ({
          key: k(), fabric_id: f.fabric_id, ownership: f.ownership, default_consumption: String(f.default_consumption ?? ''),
          notes: f.notes || '', consumptions: Object.fromEntries(f.consumptions.map((c) => [c.size_label, String(c.consumption)])),
        })),
      };
    }),
  };
}

const garmentTotal = (g) => g.sizes.reduce((s, x) => s + toNumber(x.quantity), 0);
const fabricEstimate = (g, f) => g.sizes.reduce((s, x) => {
  const c = f.consumptions[x.label];
  return s + toNumber(x.quantity) * toNumber(c === undefined || c === '' ? f.default_consumption : c);
}, 0);

/* ------------------------------------------------------------------ */
function StepNav({ steps, step, setStep, canGo }) {
  return (
    <ol className="mb-6 flex gap-1 overflow-x-auto">
      {steps.map((s, i) => (
        <li key={s} className="flex-1 min-w-24">
          <button type="button" onClick={() => canGo(i) && setStep(i)}
            className={cx('w-full border-t-2 pt-2 text-left text-xs font-medium transition-colors',
              i === step ? 'border-navy-900 text-navy-900' : i < step ? 'border-navy-300 text-slate-600' : 'border-line text-slate-400')}>
            <span className="num">{i + 1}.</span> {s}
          </button>
        </li>
      ))}
    </ol>
  );
}

function SizesEditor({ garment, chartSizes, onChange, disabled }) {
  const [custom, setCustom] = useState('');
  const labels = garment.sizes.map((s) => s.label);
  const setQty = (label, v) => onChange({ ...garment, sizes: garment.sizes.map((s) => (s.label === label ? { ...s, quantity: v } : s)) });
  const addCustom = () => {
    const l = custom.trim();
    if (!l || labels.some((x) => x.toLowerCase() === l.toLowerCase())) return;
    onChange({ ...garment, sizes: [...garment.sizes, { label: l, quantity: '', custom: true }] });
    setCustom('');
  };
  return (
    <div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
        {garment.sizes.map((s) => (
          <div key={s.label} className="rounded-md border border-line p-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">{s.label}</span>
              {s.custom && !disabled && (
                <button type="button" className="text-[11px] text-slate-400 hover:text-rose-600" aria-label={`Remove size ${s.label}`}
                  onClick={() => onChange({ ...garment, sizes: garment.sizes.filter((x) => x.label !== s.label) })}>✕</button>
              )}
            </div>
            <NumberInput integer value={s.quantity} onChange={(v) => setQty(s.label, v)} className="h-8.5" placeholder="0" disabled={disabled} aria-label={`Quantity ${s.label}`} />
          </div>
        ))}
      </div>
      {!disabled && (
        <div className="mt-3 flex items-center gap-2">
          <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Custom size (e.g. 3XL, 42)" className="max-w-56"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} />
          <Button size="sm" icon={LuPlus} onClick={addCustom}>Add size</Button>
          {chartSizes.length === 0 && <span className="text-xs text-slate-500">No size chart selected — add sizes manually.</span>}
        </div>
      )}
      <p className="mt-2 text-sm text-slate-600">Total: <span className="font-semibold text-slate-900 num">{qty(garmentTotal(garment))}</span> pcs</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export default function OrderForm({ orderId }) {
  const editing = Boolean(orderId);
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const showPricing = can('finance.view');
  const masters = useLoad(loadMasters, []);
  const detail = useLoad(() => (orderId ? rpc('get_order_detail', { p_order_id: orderId }) : Promise.resolve(null)), [orderId]);

  const [form, setForm] = useState(null);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState([]);
  const [clientRef] = useState(newClientRef);
  const [busy, run] = useAction();
  const [newCustomer, setNewCustomer] = useState(false);
  const [newFabricFor, setNewFabricFor] = useState(null);
  const [fabrics, setFabrics] = useState([]);
  const [customers, setCustomers] = useState([]);

  const started = Boolean(detail.data?.order?.production_started_at);

  useEffect(() => {
    if (!masters.data) return;
    setFabrics(masters.data.fabrics);
    setCustomers(masters.data.customers);
    if (editing) {
      if (detail.data) setForm(fromDetail(detail.data));
    } else if (!form) {
      setForm({
        customer_id: '', order_date: today(), production_start_date: today(), target_date: addDays(today(), 21), remarks: '',
        garments: [emptyGarment()], discount_amount: '', charges_amount: '', charges_note: '',
        advance: { amount: '', method_id: '', reference: '' },
      });
    }
  }, [masters.data, detail.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = masters.data;
  const steps = ['Customer & dates', 'Garments & sizes', 'Fabric', ...(showPricing ? [editing ? 'Pricing' : 'Pricing & payment'] : []), 'Review'];
  const stepName = steps[step];

  const totals = useMemo(() => {
    if (!form) return { subtotal: 0, total: 0, outstanding: 0 };
    const subtotal = form.garments.reduce((s, g) => s + garmentTotal(g) * toNumber(g.unit_price), 0);
    const total = subtotal - toNumber(form.discount_amount) + toNumber(form.charges_amount);
    return { subtotal, total, outstanding: total - toNumber(form.advance?.amount) };
  }, [form]);

  // business fabric requirement vs stock (all garments together)
  const fabricNeeds = useMemo(() => {
    const need = {};
    form?.garments.forEach((g) => g.fabrics.forEach((f) => {
      if (f.fabric_id && f.ownership === 'business') need[f.fabric_id] = (need[f.fabric_id] || 0) + fabricEstimate(g, f);
    }));
    return need;
  }, [form]);

  if (masters.error || detail.error) return <ErrorState error={masters.error || detail.error} onRetry={() => { masters.reload(); detail.reload(); }} />;
  if (!form || !m) return <PageLoader />;

  const setF = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setGarment = (key, g) => setForm((f) => ({ ...f, garments: f.garments.map((x) => (x.key === key ? g : x)) }));
  const gtName = (id) => m.garmentTypes.find((g) => g.id === id)?.name || 'Garment';
  const chartsFor = (gtId) => {
    const assigned = m.links.filter((l) => l.garment_type_id === gtId).map((l) => l.size_chart_id);
    return assigned.length ? m.charts.filter((c) => assigned.includes(c.id)) : m.charts;
  };
  const applyChart = (g, chartId) => {
    const labels = m.chartSizes[chartId] || [];
    const keep = Object.fromEntries(g.sizes.map((s) => [s.label, s.quantity]));
    const custom = g.sizes.filter((s) => s.custom);
    return { ...g, size_chart_id: chartId, sizes: [...labels.map((l) => ({ label: l, quantity: keep[l] ?? '' })), ...custom.filter((c) => !labels.includes(c.label))] };
  };
  const chooseType = (g, gtId) => {
    const gt = m.garmentTypes.find((x) => x.id === gtId);
    const chart = gt?.default_size_chart_id || chartsFor(gtId)[0]?.id || '';
    return applyChart({ ...g, garment_type_id: gtId }, chart);
  };
  const lockGarments = editing && started;

  function validate(i) {
    const e = [];
    const name = steps[i];
    if (name === 'Customer & dates') {
      if (!form.customer_id) e.push('Select a customer.');
      if (!form.order_date) e.push('Order date is required.');
      if (form.target_date && form.target_date < form.order_date) e.push('Target date cannot be before the order date.');
    }
    if (name === 'Garments & sizes' && !lockGarments) {
      if (!form.garments.length) e.push('Add at least one garment.');
      form.garments.forEach((g, idx) => {
        if (!g.garment_type_id) e.push(`Garment ${idx + 1}: choose a garment type.`);
        if (garmentTotal(g) <= 0) e.push(`${gtName(g.garment_type_id)}: enter at least one size quantity.`);
        if (g.sizes.some((s) => toNumber(s.quantity) < 0 || !Number.isInteger(toNumber(s.quantity)))) e.push(`${gtName(g.garment_type_id)}: quantities must be whole numbers.`);
      });
    }
    if (name === 'Fabric' && !lockGarments) {
      form.garments.forEach((g) => {
        const ids = g.fabrics.map((f) => f.fabric_id);
        if (g.fabrics.some((f) => !f.fabric_id)) e.push(`${gtName(g.garment_type_id)}: choose a fabric or remove the empty row.`);
        if (new Set(ids).size !== ids.length) e.push(`${gtName(g.garment_type_id)}: the same fabric is added twice.`);
      });
    }
    if (name.startsWith('Pricing')) {
      if (totals.total < 0) e.push('Discount cannot be more than the order amount.');
      if (!editing && toNumber(form.advance.amount) > 0 && !form.advance.method_id) e.push('Select the advance payment method.');
    }
    return e;
  }

  function next() {
    const e = validate(step);
    setErrors(e);
    if (!e.length) { setStep(step + 1); window.scrollTo(0, 0); }
  }

  const canGo = (i) => i <= step || steps.slice(0, i).every((_, j) => validate(j).length === 0);

  const payload = () => ({
    customer_id: form.customer_id,
    order_date: form.order_date,
    production_start_date: form.production_start_date || null,
    target_date: form.target_date || null,
    remarks: form.remarks,
    ...(showPricing ? { discount_amount: toNumber(form.discount_amount), charges_amount: toNumber(form.charges_amount), charges_note: form.charges_note } : {}),
    ...(lockGarments ? {} : {
      garments: form.garments.map((g) => ({
        garment_type_id: g.garment_type_id,
        size_chart_id: g.size_chart_id || null,
        description: g.description,
        unit_price: showPricing ? toNumber(g.unit_price) : 0,
        sizes: g.sizes.filter((s) => toNumber(s.quantity) > 0).map((s) => ({ label: s.label, quantity: toNumber(s.quantity) })),
        fabrics: g.fabrics.map((f) => ({
          fabric_id: f.fabric_id, ownership: f.ownership, default_consumption: toNumber(f.default_consumption), notes: f.notes,
          consumptions: Object.entries(f.consumptions).filter(([, v]) => v !== '' && v !== undefined).map(([size_label, c]) => ({ size_label, consumption: toNumber(c) })),
        })),
      })),
    }),
  });

  const submit = () => run(async () => {
    const all = steps.flatMap((_, i) => validate(i));
    if (all.length) { setErrors(all); return; }
    try {
      if (editing) {
        await rpc('update_order', { p: { order_id: orderId, ...payload() } });
        toast.success('Order updated');
        navigate(`/orders/${orderId}`, { replace: true });
      } else {
        const res = await rpc('create_order', {
          p: { ...payload(), client_ref: clientRef, advance: toNumber(form.advance.amount) > 0 ? { ...form.advance, amount: toNumber(form.advance.amount) } : null },
        });
        toast.success(`Order ${res.order_no} created`);
        navigate(`/orders/${res.id}`, { replace: true });
      }
    } catch (e) {
      setErrors([e.message]);
    }
  });

  const customer = customers.find((c) => c.id === form.customer_id);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={editing ? `Edit ${detail.data.order.order_no}` : 'New order'} back={editing ? `/orders/${orderId}` : '/orders'}
        subtitle={editing ? (started ? 'Production has started — only dates, remarks and pricing terms can be changed.' : 'Production has not started — everything can still be changed.') : 'Customer, garments, fabric and pricing'} />
      <StepNav steps={steps} step={step} setStep={setStep} canGo={canGo} />

      {errors.length > 0 && (
        <Alert tone="error" className="mb-4" title="Please fix the following">
          <ul className="list-disc pl-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </Alert>
      )}

      {stepName === 'Customer & dates' && (
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Customer" required className="sm:col-span-2">
              <div className="flex gap-2">
                <Select value={form.customer_id} onChange={(e) => setF({ customer_id: e.target.value })} placeholder="Select customer…" disabled={editing && started}>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
                </Select>
                {!(editing && started) && <Button icon={LuPlus} onClick={() => setNewCustomer(true)}>New</Button>}
              </div>
            </Field>
            <Field label="Order date" required><Input type="date" value={form.order_date} onChange={(e) => setF({ order_date: e.target.value })} /></Field>
            <Field label="Production start date" hint="Planned"><Input type="date" value={form.production_start_date} onChange={(e) => setF({ production_start_date: e.target.value })} /></Field>
            <Field label="Target completion / deadline"><Input type="date" value={form.target_date} onChange={(e) => setF({ target_date: e.target.value })} /></Field>
            <Field label="Order number" hint={editing ? undefined : 'Assigned automatically when the order is saved'}>
              <Input value={editing ? detail.data.order.order_no : 'Auto'} disabled />
            </Field>
            <Field label="Remarks" className="sm:col-span-2"><Textarea value={form.remarks} onChange={(e) => setF({ remarks: e.target.value })} placeholder="Special instructions, embroidery, labels…" /></Field>
          </div>
        </Card>
      )}

      {stepName === 'Garments & sizes' && (
        <div className="space-y-4">
          {lockGarments && <Alert tone="info">Quantities cannot be reduced after production starts. Use <b>Add quantity</b> on the order page to increase quantities.</Alert>}
          {form.garments.map((g, idx) => (
            <Card key={g.key} title={g.garment_type_id ? gtName(g.garment_type_id) : `Garment ${idx + 1}`}
              actions={!lockGarments && form.garments.length > 1 && <IconButton icon={LuTrash2} label="Remove garment" onClick={() => setF({ garments: form.garments.filter((x) => x.key !== g.key) })} />}>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Garment type" required>
                  <Select value={g.garment_type_id} onChange={(e) => setGarment(g.key, chooseType(g, e.target.value))} placeholder="Select…" disabled={lockGarments}>
                    {m.garmentTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </Select>
                </Field>
                <Field label="Size chart">
                  <Select value={g.size_chart_id} onChange={(e) => setGarment(g.key, applyChart(g, e.target.value))} placeholder="No chart (custom sizes)" disabled={lockGarments || !g.garment_type_id}>
                    {chartsFor(g.garment_type_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <Field label="Description" hint="Optional, e.g. colour or style">
                  <Input value={g.description} onChange={(e) => setGarment(g.key, { ...g, description: e.target.value })} disabled={lockGarments} />
                </Field>
              </div>
              {g.garment_type_id && (
                <div className="mt-4">
                  <p className="mb-2 text-[13px] font-medium text-slate-700">Size-wise quantities</p>
                  <SizesEditor garment={g} chartSizes={m.chartSizes[g.size_chart_id] || []} onChange={(x) => setGarment(g.key, x)} disabled={lockGarments} />
                </div>
              )}
            </Card>
          ))}
          {!lockGarments && <Button icon={LuPlus} onClick={() => setF({ garments: [...form.garments, emptyGarment()] })}>Add another garment</Button>}
        </div>
      )}

      {stepName === 'Fabric' && (
        <div className="space-y-4">
          <Alert tone="info">Fabric is optional for each garment. Customer-provided fabric is tracked separately and never reduces your stock.</Alert>
          {form.garments.map((g) => (
            <Card key={g.key} title={`${gtName(g.garment_type_id)} · ${qty(garmentTotal(g))} pcs`}
              actions={!lockGarments && (
                <Button size="sm" icon={LuPlus} onClick={() => setGarment(g.key, { ...g, fabrics: [...g.fabrics, { key: k(), fabric_id: '', ownership: 'business', default_consumption: '', consumptions: {}, notes: '' }] })}>
                  Add fabric
                </Button>
              )}>
              {g.fabrics.length === 0 ? (
                <p className="text-sm text-slate-500">No fabric selected — this garment will have one general cutting task.</p>
              ) : (
                <div className="space-y-5">
                  {g.fabrics.map((f) => {
                    const fab = fabrics.find((x) => x.fabric_id === f.fabric_id);
                    const est = fabricEstimate(g, f);
                    const setFab = (patch) => setGarment(g.key, { ...g, fabrics: g.fabrics.map((x) => (x.key === f.key ? { ...x, ...patch } : x)) });
                    const short = f.ownership === 'business' && fab && fabricNeeds[f.fabric_id] > Number(fab.available);
                    return (
                      <div key={f.key} className="rounded-lg border border-line p-4">
                        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
                          <Field label="Fabric">
                            <div className="flex gap-2">
                              <Select value={f.fabric_id} onChange={(e) => setFab({ fabric_id: e.target.value })} placeholder="Select fabric…" disabled={lockGarments}>
                                {fabrics.map((x) => <option key={x.fabric_id} value={x.fabric_id}>{x.name}{x.color ? ` (${x.color})` : ''} · {qty(x.available, x.unit)} in stock</option>)}
                              </Select>
                              {!lockGarments && <Button icon={LuPlus} onClick={() => setNewFabricFor({ g: g.key, f: f.key })} aria-label="New fabric">New</Button>}
                            </div>
                          </Field>
                          <Field label="Provided by">
                            <Select value={f.ownership} onChange={(e) => setFab({ ownership: e.target.value })} disabled={lockGarments}>
                              <option value="business">Business stock</option>
                              <option value="customer">Customer</option>
                            </Select>
                          </Field>
                          <Field label={`Default per pc (${fab?.unit || 'm'})`}>
                            <NumberInput value={f.default_consumption} onChange={(v) => setFab({ default_consumption: v })} className="w-28" disabled={lockGarments} />
                          </Field>
                          {!lockGarments && <IconButton icon={LuTrash2} label="Remove fabric" onClick={() => setGarment(g.key, { ...g, fabrics: g.fabrics.filter((x) => x.key !== f.key) })} />}
                        </div>
                        <div className="mt-3 scroll-x">
                          <table className="text-sm">
                            <thead>
                              <tr className="text-xs text-slate-500">
                                <th className="pr-4 py-1 text-left font-medium">Size</th>
                                {g.sizes.filter((s) => toNumber(s.quantity) > 0).map((s) => <th key={s.label} className="px-1 py-1 font-medium">{s.label} <span className="font-normal">({s.quantity})</span></th>)}
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td className="pr-4 text-xs text-slate-500 whitespace-nowrap">Per piece</td>
                                {g.sizes.filter((s) => toNumber(s.quantity) > 0).map((s) => (
                                  <td key={s.label} className="px-1 py-1">
                                    <NumberInput value={f.consumptions[s.label] ?? ''} placeholder={f.default_consumption || '0'} className="h-8 w-20" disabled={lockGarments}
                                      onChange={(v) => setFab({ consumptions: { ...f.consumptions, [s.label]: v } })} aria-label={`Consumption ${s.label}`} />
                                  </td>
                                ))}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                          <span className="text-slate-600">Estimated requirement: <b className="num text-slate-900">{qty(Math.round(est * 1000) / 1000, fab?.unit)}</b></span>
                          {f.ownership === 'customer' && <Badge tone="violet">Customer fabric</Badge>}
                          {short && <Badge tone="amber"><LuTriangleAlert className="size-3" /> Only {qty(fab.available, fab.unit)} in stock</Badge>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {stepName?.startsWith('Pricing') && (
        <div className="space-y-4">
          <Card title="Garment prices" padded={false}>
            <div className="scroll-x">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line bg-surface text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2 text-left font-medium">Garment</th><th className="px-4 py-2 text-right font-medium">Qty</th>
                  <th className="px-4 py-2 text-right font-medium">Price / pc</th><th className="px-4 py-2 text-right font-medium">Amount</th>
                </tr></thead>
                <tbody>
                  {form.garments.map((g) => (
                    <tr key={g.key} className="border-b border-line">
                      <td className="px-4 py-2">{gtName(g.garment_type_id)}{g.description ? <span className="text-slate-500"> · {g.description}</span> : ''}</td>
                      <td className="px-4 py-2 text-right num">{qty(garmentTotal(g))}</td>
                      <td className="px-4 py-2 text-right">
                        <NumberInput value={g.unit_price} onChange={(v) => setGarment(g.key, { ...g, unit_price: v })} className="ml-auto h-8.5 w-28" disabled={lockGarments} aria-label="Price per piece" />
                      </td>
                      <td className="px-4 py-2 text-right num font-medium">{money(garmentTotal(g) * toNumber(g.unit_price))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {lockGarments && <p className="px-4 py-2 text-xs text-slate-500">Prices are locked after production starts. Adjust the final amount with a discount or additional charge.</p>}
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Discount & charges">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Discount (₹)"><NumberInput value={form.discount_amount} onChange={(v) => setF({ discount_amount: v })} /></Field>
                <Field label="Additional charges (₹)"><NumberInput value={form.charges_amount} onChange={(v) => setF({ charges_amount: v })} /></Field>
                <Field label="Charges description" className="sm:col-span-2"><Input value={form.charges_note} onChange={(e) => setF({ charges_note: e.target.value })} placeholder="e.g. Embroidery, transport" /></Field>
              </div>
            </Card>
            <Card title={editing ? 'Order total' : 'Advance payment'}>
              {!editing && can('finance.record') && (
                <div className="mb-4 grid gap-3 sm:grid-cols-2">
                  <Field label="Advance received (₹)" hint="Optional"><NumberInput value={form.advance.amount} onChange={(v) => setF({ advance: { ...form.advance, amount: v } })} /></Field>
                  <Field label="Method"><PaymentMethodSelect value={form.advance.method_id} onChange={(v) => setF({ advance: { ...form.advance, method_id: v } })} /></Field>
                  <Field label="Reference" className="sm:col-span-2"><Input value={form.advance.reference} onChange={(e) => setF({ advance: { ...form.advance, reference: e.target.value } })} placeholder="UPI ref / cheque no." /></Field>
                </div>
              )}
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Garments subtotal</dt><dd className="num">{money(totals.subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd className="num">− {money(toNumber(form.discount_amount))}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Additional charges</dt><dd className="num">+ {money(toNumber(form.charges_amount))}</dd></div>
                <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Final order amount</dt><dd className="num">{money(totals.total)}</dd></div>
                {!editing && <div className="flex justify-between"><dt className="text-slate-500">Outstanding after advance</dt><dd className="num font-medium">{money(totals.outstanding)}</dd></div>}
              </dl>
            </Card>
          </div>
        </div>
      )}

      {stepName === 'Review' && (
        <div className="space-y-4">
          <Card title="Customer & dates">
            <dl className="grid gap-3 text-sm sm:grid-cols-4">
              <div><dt className="text-xs text-slate-500">Customer</dt><dd className="font-medium">{customer?.name}</dd></div>
              <div><dt className="text-xs text-slate-500">Order date</dt><dd>{date(form.order_date)}</dd></div>
              <div><dt className="text-xs text-slate-500">Production start</dt><dd>{date(form.production_start_date)}</dd></div>
              <div><dt className="text-xs text-slate-500">Deadline</dt><dd>{date(form.target_date)}</dd></div>
              {form.remarks && <div className="sm:col-span-4"><dt className="text-xs text-slate-500">Remarks</dt><dd>{form.remarks}</dd></div>}
            </dl>
          </Card>
          {form.garments.map((g) => (
            <Card key={g.key} title={`${gtName(g.garment_type_id)}${g.description ? ` · ${g.description}` : ''}`}
              subtitle={`${qty(garmentTotal(g))} pcs${showPricing ? ` × ${money(toNumber(g.unit_price))} = ${money(garmentTotal(g) * toNumber(g.unit_price))}` : ''}`}>
              <div className="flex flex-wrap gap-2">
                {g.sizes.filter((s) => toNumber(s.quantity) > 0).map((s) => (
                  <span key={s.label} className="rounded-md bg-surface px-2.5 py-1 text-sm"><b>{s.label}</b> <span className="num">{s.quantity}</span></span>
                ))}
              </div>
              {g.fabrics.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-slate-600">
                  {g.fabrics.map((f) => {
                    const fab = fabrics.find((x) => x.fabric_id === f.fabric_id);
                    return (
                      <li key={f.key}>
                        {fab?.name} — {f.ownership === 'customer' ? 'customer-provided' : 'business stock'}, estimated <b className="num">{qty(Math.round(fabricEstimate(g, f) * 1000) / 1000, fab?.unit)}</b>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ))}
          {showPricing && (
            <Card title="Amount">
              <dl className="grid gap-3 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-slate-500">Subtotal</dt><dd className="num">{money(totals.subtotal)}</dd></div>
                <div><dt className="text-xs text-slate-500">Discount / charges</dt><dd className="num">− {money(toNumber(form.discount_amount))} / + {money(toNumber(form.charges_amount))}</dd></div>
                <div><dt className="text-xs text-slate-500">Final amount</dt><dd className="num font-semibold">{money(totals.total)}</dd></div>
                {!editing && <div><dt className="text-xs text-slate-500">Advance · outstanding</dt><dd className="num">{money(toNumber(form.advance.amount))} · {money(totals.outstanding)}</dd></div>}
              </dl>
            </Card>
          )}
        </div>
      )}

      <div className="sticky bottom-16 z-10 mt-6 flex items-center justify-between gap-2 border-t border-line bg-white/95 py-3 backdrop-blur lg:bottom-0">
        <Button onClick={() => (step === 0 ? navigate(editing ? `/orders/${orderId}` : '/orders') : setStep(step - 1))}>{step === 0 ? 'Cancel' : 'Back'}</Button>
        {step < steps.length - 1
          ? <Button variant="primary" onClick={next}>Continue</Button>
          : <Button variant="primary" icon={LuCheck} loading={busy} onClick={submit}>{editing ? 'Save changes' : 'Create order'}</Button>}
      </div>

      <RecordFormModal open={newCustomer} onClose={() => setNewCustomer(false)} table="customers" entityLabel="Customer" fields={CUSTOMER_FIELDS}
        onSaved={(c) => { setCustomers((cs) => [...cs, c].sort((a, b) => a.name.localeCompare(b.name))); setF({ customer_id: c.id }); }} />
      <RecordFormModal open={Boolean(newFabricFor)} onClose={() => setNewFabricFor(null)} table="fabrics" entityLabel="Fabric" fields={FABRIC_FIELDS}
        onSaved={(f) => {
          setFabrics((fs) => [...fs, { fabric_id: f.id, name: f.name, color: f.color, unit: f.unit, available: 0 }]);
          setForm((fm) => ({
            ...fm,
            garments: fm.garments.map((g) => (g.key !== newFabricFor.g ? g : { ...g, fabrics: g.fabrics.map((x) => (x.key === newFabricFor.f ? { ...x, fabric_id: f.id } : x)) })),
          }));
        }} />
    </div>
  );
}
