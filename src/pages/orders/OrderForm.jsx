import { useEffect, useMemo, useState } from 'react';
import GarmentImage, { pickGarmentImage } from '../../components/GarmentImage';
import { LuCheck, LuPlus, LuQrCode, LuTrash2, LuTriangleAlert } from 'react-icons/lu';
import DateInput from '../../components/DateInput';
import { CUSTOMER_FIELDS, FABRIC_FIELDS, RecordFormModal } from '../../components/EntityForms';
import { PaymentMethodSelect, usePaymentMethods } from '../../components/forms';
import { BankDetails, UpiQr } from '../../components/payments';
import {
  Alert, Badge, Button, Card, cx, ErrorState, Field, IconButton, Input, NumberInput, PageHeader, PageLoader, Select, Textarea, useToast,
} from '../../components/ui';
import { list, rpc } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { customerReceiptPdf } from '../../lib/documents';
import { addDays, date, money, newClientRef, qty, toNumber, today } from '../../lib/format';
import { useAction, useLoad } from '../../lib/hooks';
import { useNavigate } from '../../lib/router';
import { PdfButtons } from './tabs/common';

let keySeq = 0;
const k = () => `k${(keySeq += 1)}`;

async function loadMasters() {
  const [customers, garmentTypes, charts, sizes, links, fabrics, styles, colours, fabricDefaults, measures] = await Promise.all([
    list('customers', (q) => q.eq('is_active', true).order('name')),
    list('garment_types', (q) => q.eq('is_active', true).order('sort_order').order('name')),
    list('size_charts', (q) => q.eq('is_active', true).order('name')),
    list('size_chart_sizes', (q) => q.order('sort_order')),
    list('garment_type_size_charts'),
    list('v_fabric_stock', (q) => q.eq('is_active', true).order('name')),
    list('garment_type_styles', (q) => q.eq('is_active', true).order('sort_order').order('name')),
    list('garment_type_colours', (q) => q.eq('is_active', true).order('sort_order').order('name')),
    list('garment_type_fabric_defaults'),
    list('garment_type_measurements', (q) => q.eq('is_active', true).order('sort_order')).catch(() => []),
  ]);
  const chartSizes = {};
  sizes.forEach((s) => { (chartSizes[s.size_chart_id] ||= []).push(s.label); });
  return { customers, garmentTypes, charts, chartSizes, links, fabrics, styles, colours, fabricDefaults, measures };
}

function emptyGarment() {
  return { key: k(), garment_type_id: '', style: '', colour: '', size_chart_id: '', description: '', unit_price: '', sizes: [], cm: [], fabrics: [] };
}

/* Builds the edit form. get_order_detail has no style/colour per garment, so those come from
   order_garments (lines, matched by order_garment id) and charges from order_charges. */
function fromDetail(detail, { charges: chargeRows = [], lines = [], custom = [] }) {
  const o = detail.order;
  const lineById = Object.fromEntries(lines.map((l) => [l.id, l]));
  const charges = chargeRows.length
    ? chargeRows.map((c) => ({ key: k(), amount: String(c.amount), note: c.note || '' }))
    : (toNumber(detail.financials?.charges_amount) > 0
      ? [{ key: k(), amount: String(detail.financials.charges_amount), note: detail.financials.charges_note || '' }]
      : []);
  return {
    customer_id: o.customer_id,
    order_date: o.order_date,
    production_start_date: o.production_start_date || '',
    target_date: o.target_date || '',
    remarks: o.remarks || '',
    discount_amount: detail.financials?.discount_amount ?? '',
    charges,
    garments: detail.garments.map((g) => {
      // standard sizes live in the standard lot; custom pieces are a separate lot and are read from custom
      const lot = g.lots.find((l) => l.lot_kind !== 'custom' && l.lot_no === 1);
      const priceLot = lot || g.lots[0];
      return {
        key: k(),
        garment_type_id: g.garment_type_id,
        style: lineById[g.id]?.style || '',
        colour: lineById[g.id]?.colour || '',
        size_chart_id: g.size_chart_id || '',
        description: g.description || '',
        unit_price: priceLot?.unit_price ?? '',
        sizes: (lot?.sizes || []).filter((s) => s.size_label !== CUSTOM_FIT).map((s) => ({ label: s.size_label, quantity: String(s.ordered) })),
        cm: custom.filter((c) => c.order_garment_id === g.id).sort((a, b) => a.sort_order - b.sort_order).map((c) => ({
          key: k(), name: c.person_name, notes: c.notes || '',
          values: Object.fromEntries((c.measurements || []).map((x) => [x.label, x.value ?? ''])),
        })),
        fabrics: g.fabrics.map((f) => ({
          key: k(), fabric_id: f.fabric_id, ownership: f.ownership, default_consumption: String(f.default_consumption ?? ''),
          notes: f.notes || '', consumptions: Object.fromEntries(f.consumptions.map((c) => [c.size_label, String(c.consumption)])),
        })),
      };
    }),
  };
}

/* Individually measured pieces are produced as their own lot. Here they only add to the line total and the fabric estimate. */
const CUSTOM_FIT = 'Custom fit'; // label used by the first version; stripped when an older order is opened
const effSizes = (g) => (g.cm?.length ? [...g.sizes, { label: 'Custom measurements', quantity: String(g.cm.length) }] : g.sizes);
const garmentTotal = (g) => effSizes(g).reduce((s, x) => s + toNumber(x.quantity), 0);
const fabricEstimate = (g, f) => effSizes(g).reduce((s, x) => {
  const c = f.consumptions[x.label];
  return s + toNumber(x.quantity) * toNumber(c === undefined || c === '' ? f.default_consumption : c);
}, 0);

/* Options for a select; keeps the saved value visible even if it was later removed from Setup. */
const withCurrent = (opts, cur) => (cur && !opts.some((o) => o.name === cur) ? [...opts, { id: `cur-${cur}`, name: cur }] : opts);

/* Receipt for the advance payment taken with the order. */
function AdvanceReceipt({ orderId }) {
  const { settings } = useAuth();
  const payment = useLoad(() => list('v_customer_payments', (q) => q.eq('order_id', orderId).eq('kind', 'advance').order('created_at')), [orderId]);
  if (payment.error) return <Alert tone="error">{payment.error.message}</Alert>;
  const p = payment.data?.[0];
  if (!p) return <span className="text-sm text-slate-500">Preparing receipt…</span>;
  return <PdfButtons label="Download advance receipt" filename={`${p.receipt_no}.pdf`} build={() => customerReceiptPdf(settings, p)} />;
}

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

function SizesEditor({ garment, chartSizes, measureLabels = [], onChange, disabled }) {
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
      <CustomMeasurements garment={garment} labels={measureLabels} onChange={onChange} disabled={disabled} />
      <p className="mt-2 text-sm text-slate-600">
        {garment.cm.length > 0 && <>Standard sizes: <span className="num">{qty(garment.sizes.reduce((s, x) => s + toNumber(x.quantity), 0))}</span> · Custom measurements: <span className="num">{qty(garment.cm.length)}</span> · </>}
        Total: <span className="font-semibold text-slate-900 num">{qty(garmentTotal(garment))}</span> pcs
      </p>
    </div>
  );
}

/* One entry per individually measured garment: a name or reference plus the fields set up for this garment type. */
function CustomMeasurements({ garment, labels, onChange, disabled }) {
  const entries = garment.cm || [];
  const setEntry = (key, patch) => onChange({ ...garment, cm: entries.map((e) => (e.key === key ? { ...e, ...patch } : e)) });
  const add = () => onChange({ ...garment, cm: [...entries, { key: k(), name: '', notes: '', values: {} }] });
  const remove = (key) => onChange({ ...garment, cm: entries.filter((e) => e.key !== key) });
  if (disabled && !entries.length) return null;
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-slate-700">Custom measurements {entries.length > 0 && <span className="text-slate-400">({entries.length} pcs)</span>}</p>
        {!disabled && <Button size="sm" icon={LuPlus} disabled={labels.length === 0} onClick={add}>Add custom measurement</Button>}
      </div>
      {labels.length === 0 && !disabled && (
        <p className="mt-1 text-xs text-slate-500">No measurement fields are set up for this garment. Add them in Setup &gt; Garment types.</p>
      )}
      <div className="mt-2 space-y-2.5">
        {entries.map((e, i) => (
          <div key={e.key} className="rounded-md border border-line bg-surface/40 p-3">
            <div className="mb-2 flex items-end gap-2">
              <Field label={`Person ${i + 1}`} className="flex-1" required>
                <Input value={e.name} onChange={(ev) => setEntry(e.key, { name: ev.target.value })} placeholder="Name or reference, e.g. Ravi (Customer)" disabled={disabled} />
              </Field>
              {!disabled && <Button size="sm" variant="ghost" icon={LuTrash2} onClick={() => remove(e.key)} aria-label={`Remove custom measurement ${i + 1}`} title="Remove" />}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {labels.map((l) => (
                <label key={l} className="block text-xs text-slate-600">
                  <span className="mb-0.5 block font-medium">{l}</span>
                  <Input value={e.values[l] ?? ''} inputMode="decimal" disabled={disabled} aria-label={`${l} for ${e.name || `person ${i + 1}`}`}
                    onChange={(ev) => setEntry(e.key, { values: { ...e.values, [l]: ev.target.value } })} />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
export default function OrderForm({ orderId }) {
  const editing = Boolean(orderId);
  const { can, settings } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const showPricing = can('finance.view');
  const masters = useLoad(loadMasters, []);
  const detail = useLoad(() => (orderId ? rpc('get_order_detail', { p_order_id: orderId }) : Promise.resolve(null)), [orderId]);
  const extra = useLoad(async () => (orderId ? {
    charges: await list('order_charges', (q) => q.eq('order_id', orderId).order('created_at')),
    lines: await list('order_garments', (q) => q.eq('order_id', orderId).order('sort_order'), 'id, style, colour'),
    custom: await list('order_custom_measurements', (q) => q.eq('order_id', orderId)).catch(() => []),
  } : { charges: [], lines: [], custom: [] }), [orderId]);
  const methods = usePaymentMethods();

  const [form, setForm] = useState(null);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState([]);
  const [clientRef] = useState(newClientRef);
  const [busy, run] = useAction();
  const [newCustomer, setNewCustomer] = useState(false);
  const [newFabricFor, setNewFabricFor] = useState(null);
  const [fabrics, setFabrics] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [showQr, setShowQr] = useState(false);
  const [created, setCreated] = useState(null);

  const started = Boolean(detail.data?.order?.production_started_at);
  // Saving garments without their style/colour rows would silently clear them, so block that case.
  const styleGap = editing && Boolean(detail.data && extra.data)
    && detail.data.garments.some((g) => !extra.data.lines.some((l) => l.id === g.id));

  useEffect(() => {
    if (!masters.data) return;
    setFabrics(masters.data.fabrics);
    setCustomers(masters.data.customers);
    if (editing) {
      if (detail.data && extra.data) setForm(fromDetail(detail.data, extra.data));
    } else if (!form) {
      setForm({
        customer_id: '', order_date: today(), production_start_date: today(), target_date: addDays(today(), 21), remarks: '',
        garments: [emptyGarment()], discount_amount: '', charges: [],
        advance: { amount: '', method_id: '', reference: '' },
      });
    }
  }, [masters.data, detail.data, extra.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = masters.data;
  const steps = ['Customer & dates', 'Garments & sizes', 'Fabric', ...(showPricing ? [editing ? 'Pricing' : 'Pricing & payment'] : []), 'Review'];
  const stepName = steps[step];

  const totals = useMemo(() => {
    if (!form) return { subtotal: 0, charges: 0, total: 0, outstanding: 0 };
    const subtotal = form.garments.reduce((s, g) => s + garmentTotal(g) * toNumber(g.unit_price), 0);
    const charges = form.charges.reduce((s, c) => s + toNumber(c.amount), 0);
    const total = subtotal - toNumber(form.discount_amount) + charges;
    return { subtotal, charges, total, outstanding: total - toNumber(form.advance?.amount) };
  }, [form]);

  // business fabric requirement vs stock (all garments together)
  const fabricNeeds = useMemo(() => {
    const need = {};
    form?.garments.forEach((g) => g.fabrics.forEach((f) => {
      if (f.fabric_id && f.ownership === 'business') need[f.fabric_id] = (need[f.fabric_id] || 0) + fabricEstimate(g, f);
    }));
    return need;
  }, [form]);

  if (masters.error || detail.error || extra.error) {
    return <ErrorState error={masters.error || detail.error || extra.error} onRetry={() => { masters.reload(); detail.reload(); extra.reload(); }} />;
  }
  if (!form || !m) return <PageLoader />;

  if (created) {
    return (
      <div className="mx-auto max-w-xl">
        <PageHeader title={`Order ${created.order_no} created`} subtitle="Next steps" />
        <Card>
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {created.advance ? 'The order and advance payment are saved. You can give the customer the advance receipt now.' : 'The order is saved. No advance payment was recorded.'}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {created.advance && <AdvanceReceipt orderId={created.id} />}
              <Button variant="primary" onClick={() => navigate(`/orders/${created.id}`, { replace: true })}>Open order</Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const setF = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setGarment = (key, g) => setForm((f) => ({ ...f, garments: f.garments.map((x) => (x.key === key ? g : x)) }));
  const setCharge = (key, patch) => setF({ charges: form.charges.map((c) => (c.key === key ? { ...c, ...patch } : c)) });
  const gtName = (id) => m.garmentTypes.find((g) => g.id === id)?.name || 'Garment';
  const gtOf = (id) => m.garmentTypes.find((g) => g.id === id);
  const measuresFor = (gtId) => m.measures.filter((x) => x.garment_type_id === gtId).map((x) => x.label);
  const stylesFor = (gtId) => m.styles.filter((s) => s.garment_type_id === gtId);
  const coloursFor = (gtId) => m.colours.filter((c) => c.garment_type_id === gtId);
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
    const next = applyChart({ ...g, garment_type_id: gtId, style: '', colour: '', cm: g.garment_type_id === gtId ? g.cm : [] }, chart);
    const defaults = m.fabricDefaults.filter((d) => d.garment_type_id === gtId);
    // pre-fill the fabric the garment normally uses, only when none has been chosen yet
    if (!g.fabrics.length && defaults.length) {
      next.fabrics = defaults.map((d) => ({
        key: k(), fabric_id: d.fabric_id, ownership: 'business', default_consumption: String(d.default_consumption ?? ''), consumptions: {}, notes: d.notes || '',
      }));
    }
    return next;
  };
  const lockGarments = editing && started;
  const advMethod = methods.find((x) => x.id === form.advance?.method_id);
  const isUpi = /upi/i.test(advMethod?.name || '');
  const isBank = /bank/i.test(advMethod?.name || '');
  const advanceAmount = toNumber(form.advance?.amount);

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
        if (g.cm.some((c) => !c.name.trim())) e.push(`${gtName(g.garment_type_id)}: enter a name or reference for every custom measurement.`);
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
      if (!editing && advanceAmount > 0 && !form.advance.method_id) e.push('Select the advance payment method.');
      form.charges.forEach((c, idx) => {
        const amt = toNumber(c.amount);
        const note = (c.note || '').trim();
        if (c.amount !== '' && amt <= 0) e.push(`Charge ${idx + 1}: the amount must be above zero.`);
        if (amt > 0 && !note) e.push(`Charge ${idx + 1}: say what the charge is for.`);
        if (note && c.amount === '') e.push(`Charge ${idx + 1}: enter the amount.`);
      });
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
    ...(showPricing ? {
      discount_amount: toNumber(form.discount_amount),
      charges: form.charges.filter((c) => toNumber(c.amount) > 0).map((c) => ({ amount: toNumber(c.amount), note: c.note.trim() })),
    } : {}),
    ...(lockGarments ? {} : {
      garments: form.garments.map((g) => ({
        garment_type_id: g.garment_type_id,
        style: g.style || null,
        colour: g.colour || null,
        size_chart_id: g.size_chart_id || null,
        description: g.description,
        unit_price: showPricing ? toNumber(g.unit_price) : 0,
        sizes: g.sizes.filter((s) => toNumber(s.quantity) > 0).map((s) => ({ label: s.label, quantity: toNumber(s.quantity) })),
        custom_measurements: g.cm.map((c) => ({
          name: c.name.trim(), notes: c.notes || null,
          values: measuresFor(g.garment_type_id).map((l) => ({ label: l, value: (c.values[l] ?? '').toString().trim() })),
        })),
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
    if (styleGap && !lockGarments) { setErrors(['The style and colour of this order could not be loaded. Reload the page before saving.']); return; }
    try {
      if (editing) {
        await rpc('update_order', { p: { order_id: orderId, ...payload() } });
        toast.success('Order updated');
        navigate(`/orders/${orderId}`, { replace: true });
      } else {
        const res = await rpc('create_order', {
          p: { ...payload(), client_ref: clientRef, advance: advanceAmount > 0 ? { ...form.advance, amount: advanceAmount } : null },
        });
        toast.success(`Order ${res.order_no} created`);
        setCreated({ id: res.id, order_no: res.order_no, advance: advanceAmount > 0 });
        window.scrollTo(0, 0);
      }
    } catch (e) {
      setErrors([e.message]);
    }
  });

  const customer = customers.find((c) => c.id === form.customer_id);

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title={editing ? `Edit ${detail.data.order.order_no}` : 'New order'} helpSection="orders" tour={editing ? undefined : 'neworder'} back={editing ? `/orders/${orderId}` : '/orders'}
        subtitle={editing ? (started ? 'Production has started — only dates, remarks and pricing terms can be changed.' : 'Production has not started — everything can still be changed.') : 'Customer, garments, fabric and pricing'} />
      <div data-tour="order-steps"><StepNav steps={steps} step={step} setStep={setStep} canGo={canGo} /></div>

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
            <Field label="Order date" required hint="DD/MM/YYYY"><DateInput value={form.order_date} onChange={(v) => setF({ order_date: v })} aria-label="Order date" /></Field>
            <Field label="Production start date" hint="Planned, DD/MM/YYYY"><DateInput value={form.production_start_date} onChange={(v) => setF({ production_start_date: v })} aria-label="Production start date" /></Field>
            <Field label="Target completion / deadline" hint="DD/MM/YYYY"><DateInput value={form.target_date} onChange={(v) => setF({ target_date: v })} aria-label="Deadline" /></Field>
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
          {form.garments.map((g, idx) => {
            const gt = gtOf(g.garment_type_id);
            const styleOpts = withCurrent(stylesFor(g.garment_type_id), g.style);
            const colourOpts = withCurrent(coloursFor(g.garment_type_id), g.colour);
            return (
              <Card key={g.key} title={g.garment_type_id ? gtName(g.garment_type_id) : `Garment ${idx + 1}`}
                actions={!lockGarments && form.garments.length > 1 && <IconButton icon={LuTrash2} label="Remove garment" onClick={() => setF({ garments: form.garments.filter((x) => x.key !== g.key) })} />}>
                <div className="flex gap-4">
                  {g.garment_type_id && <GarmentImage path={pickGarmentImage(g.style, gt?.photo_path, stylesFor(g.garment_type_id))} className="size-16" title={`${gt?.name || ''}${g.style ? ` · ${g.style}` : ''}`} />}
                  <div className="grid flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="Garment type" required>
                      <Select value={g.garment_type_id} onChange={(e) => setGarment(g.key, chooseType(g, e.target.value))} placeholder="Select…" disabled={lockGarments}>
                        {m.garmentTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </Select>
                    </Field>
                    <Field label="Style" hint={g.garment_type_id && !styleOpts.length ? 'None set up — add in Setup' : undefined}>
                      <Select value={g.style} onChange={(e) => setGarment(g.key, { ...g, style: e.target.value })}
                        placeholder={styleOpts.length ? 'Select style…' : 'No styles'} disabled={lockGarments || !styleOpts.length}>
                        {styleOpts.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
                      </Select>
                    </Field>
                    <Field label="Colour" hint={g.garment_type_id && !colourOpts.length ? 'None set up — add in Setup' : undefined}>
                      <Select value={g.colour} onChange={(e) => setGarment(g.key, { ...g, colour: e.target.value })}
                        placeholder={colourOpts.length ? 'Select colour…' : 'No colours'} disabled={lockGarments || !colourOpts.length}>
                        {colourOpts.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                      </Select>
                    </Field>
                    <Field label="Size chart">
                      <Select value={g.size_chart_id} onChange={(e) => setGarment(g.key, applyChart(g, e.target.value))} placeholder="No chart (custom sizes)" disabled={lockGarments || !g.garment_type_id}>
                        {chartsFor(g.garment_type_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </Select>
                    </Field>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="Notes for this line" hint="Optional, e.g. collar detail, logo position">
                    <Input value={g.description} onChange={(e) => setGarment(g.key, { ...g, description: e.target.value })} disabled={lockGarments} />
                  </Field>
                </div>
                {g.garment_type_id && (
                  <div className="mt-4">
                    <p className="mb-2 text-[13px] font-medium text-slate-700">Size-wise quantities</p>
                    <SizesEditor garment={g} chartSizes={m.chartSizes[g.size_chart_id] || []} measureLabels={measuresFor(g.garment_type_id)} onChange={(x) => setGarment(g.key, x)} disabled={lockGarments} />
                  </div>
                )}
              </Card>
            );
          })}
          {!lockGarments && <Button icon={LuPlus} onClick={() => setF({ garments: [...form.garments, emptyGarment()] })}>Add another garment</Button>}

          {form.garments.some((g) => g.garment_type_id) && (
            <Card title="Summary" subtitle="Each style and colour combination is priced separately in the next step" padded={false}>
              <div className="scroll-x">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-line bg-surface text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-4 py-2 text-left font-medium">Garment</th>
                    <th className="px-4 py-2 text-left font-medium">Style · Colour</th>
                    <th className="px-4 py-2 text-right font-medium">Pieces</th>
                    {showPricing && <th className="px-4 py-2 text-right font-medium">Amount</th>}
                  </tr></thead>
                  <tbody>
                    {form.garments.filter((g) => g.garment_type_id).map((g) => (
                      <tr key={g.key} className="border-b border-line">
                        <td className="px-4 py-2">{gtName(g.garment_type_id)}{g.description ? <span className="text-slate-500"> · {g.description}</span> : ''}</td>
                        <td className="px-4 py-2 text-slate-600">{[g.style, g.colour].filter(Boolean).join(' · ') || '—'}</td>
                        <td className="px-4 py-2 text-right num">{qty(garmentTotal(g))}</td>
                        {showPricing && <td className="px-4 py-2 text-right num">{toNumber(g.unit_price) ? money(garmentTotal(g) * toNumber(g.unit_price)) : <span className="text-slate-400">price next</span>}</td>}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="font-semibold">
                      <td className="px-4 py-2" colSpan={2}>Total</td>
                      <td className="px-4 py-2 text-right num">{qty(form.garments.reduce((s, g) => s + garmentTotal(g), 0))} pcs</td>
                      {showPricing && <td className="px-4 py-2 text-right num">{money(totals.subtotal)}</td>}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {stepName === 'Fabric' && (
        <div className="space-y-4">
          <Alert tone="info" title="How to fill this in">
            <ol className="ml-4 list-decimal space-y-0.5">
              <li>Pick the fabric for the garment.</li>
              <li>Say where it is used, for example collar, sleeves or lining.</li>
              <li>Enter how much goes into one piece. Leave a size blank to use this default for that size.</li>
            </ol>
            <p className="mt-1">Fabric is optional. Customer-provided fabric is tracked separately and never reduces your stock.</p>
          </Alert>
          {form.garments.map((g) => (
            <Card key={g.key} title={`${gtName(g.garment_type_id)}${[g.style, g.colour].filter(Boolean).length ? ` · ${[g.style, g.colour].filter(Boolean).join(' · ')}` : ''} · ${qty(garmentTotal(g))} pcs`}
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
                          <Field label={`Required per piece (${fab?.unit || 'unit'})`}>
                            <NumberInput value={f.default_consumption} onChange={(v) => setFab({ default_consumption: v })} className="w-28" disabled={lockGarments} />
                          </Field>
                          {!lockGarments && <IconButton icon={LuTrash2} label="Remove fabric" onClick={() => setGarment(g.key, { ...g, fabrics: g.fabrics.filter((x) => x.key !== f.key) })} />}
                        </div>
                        <Field label="Used for" hint="Which part of the garment uses this fabric, e.g. collar, sleeves, lining" className="mt-3">
                          <Input value={f.notes} onChange={(e) => setFab({ notes: e.target.value })} placeholder="e.g. body and sleeves" disabled={lockGarments} />
                        </Field>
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
          <Card title="Garment prices" subtitle="Each style and colour has its own price" padded={false}>
            <div className="scroll-x">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line bg-surface text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2 text-left font-medium">Garment</th><th className="px-4 py-2 text-right font-medium">Qty</th>
                  <th className="px-4 py-2 text-right font-medium">Price / pc</th><th className="px-4 py-2 text-right font-medium">Amount</th>
                </tr></thead>
                <tbody>
                  {form.garments.map((g) => (
                    <tr key={g.key} className="border-b border-line">
                      <td className="px-4 py-2">{gtName(g.garment_type_id)}{[g.style, g.colour].filter(Boolean).length ? <span className="text-slate-500"> · {[g.style, g.colour].filter(Boolean).join(' · ')}</span> : ''}{g.description ? <span className="text-slate-500"> · {g.description}</span> : ''}</td>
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
            <Card title="Discount & additional charges">
              <div className="space-y-4">
                <Field label="Discount (₹)"><NumberInput value={form.discount_amount} onChange={(v) => setF({ discount_amount: v })} /></Field>
                <div>
                  <p className="mb-2 text-[13px] font-medium text-slate-700">Additional charges</p>
                  {form.charges.length === 0 && <p className="mb-2 text-xs text-slate-500">No additional charges. Add one for custom buttons, special finishing, design work and similar.</p>}
                  <div className="space-y-2">
                    {form.charges.map((c, idx) => (
                      <div key={c.key} className="grid gap-2 sm:grid-cols-[8rem_1fr_auto] sm:items-start">
                        <NumberInput value={c.amount} onChange={(v) => setCharge(c.key, { amount: v })} placeholder="₹ amount" aria-label={`Charge ${idx + 1} amount`} />
                        <Input value={c.note} onChange={(e) => setCharge(c.key, { note: e.target.value })} placeholder="What is it for? e.g. custom buttons" aria-label={`Charge ${idx + 1} note`} />
                        <IconButton icon={LuTrash2} label="Remove charge" onClick={() => setF({ charges: form.charges.filter((x) => x.key !== c.key) })} />
                      </div>
                    ))}
                  </div>
                  <Button size="sm" className="mt-2" icon={LuPlus} onClick={() => setF({ charges: [...form.charges, { key: k(), amount: '', note: '' }] })}>Add charge</Button>
                </div>
              </div>
            </Card>
            <Card title={editing ? 'Order total' : 'Advance payment'}>
              {!editing && can('finance.record') && (
                <div className="mb-4 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Advance received (₹)" hint="Optional"><NumberInput value={form.advance.amount} onChange={(v) => setF({ advance: { ...form.advance, amount: v } })} /></Field>
                    <Field label="Method"><PaymentMethodSelect value={form.advance.method_id} onChange={(v) => { setF({ advance: { ...form.advance, method_id: v } }); setShowQr(false); }} /></Field>
                    <Field label="Reference" className="sm:col-span-2"><Input value={form.advance.reference} onChange={(e) => setF({ advance: { ...form.advance, reference: e.target.value } })} placeholder="UPI ref / cheque no." /></Field>
                  </div>
                  {isUpi && (
                    <div className="rounded-lg border border-line p-3">
                      {!showQr ? (
                        <Button size="sm" icon={LuQrCode} onClick={() => setShowQr(true)}>Show payment QR code</Button>
                      ) : advanceAmount > 0 ? (
                        <UpiQr upiId={settings?.upi_id} payeeName={settings?.upi_payee_name || settings?.business_name} amount={advanceAmount}
                          note={`Advance ${form.advance.reference || ''}`.trim()} />
                      ) : (
                        <Alert tone="info">Enter the advance amount to prefill the QR code.</Alert>
                      )}
                    </div>
                  )}
                  {isBank && (
                    <div className="rounded-lg border border-line p-3">
                      <p className="mb-2 text-[13px] font-medium text-slate-700">Bank transfer details</p>
                      <BankDetails settings={settings} />
                    </div>
                  )}
                </div>
              )}
              <dl className="space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-slate-500">Garments subtotal</dt><dd className="num">{money(totals.subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd className="num">− {money(toNumber(form.discount_amount))}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Additional charges</dt><dd className="num">+ {money(totals.charges)}</dd></div>
                <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Final order amount</dt><dd className="num">{money(totals.total)}</dd></div>
                {!editing && <div className="flex justify-between"><dt className="text-slate-500">Outstanding after advance</dt><dd className="num font-medium">{money(totals.outstanding)}</dd></div>}
              </dl>
            </Card>
          </div>
        </div>
      )}

      {stepName === 'Review' && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card title="Customer">
              <p className="font-medium">{customer?.name}</p>
              {customer?.phone && <p className="text-sm text-slate-500">{customer.phone}</p>}
            </Card>
            <Card title="Dates">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-500">Order</dt><dd>{date(form.order_date)}</dd>
                <dt className="text-slate-500">Production start</dt><dd>{date(form.production_start_date)}</dd>
                <dt className="text-slate-500">Deadline</dt><dd>{date(form.target_date)}</dd>
              </dl>
            </Card>
          </div>
          {form.remarks && <Alert tone="info">{form.remarks}</Alert>}

          <Card title="Garments" padded={false}>
            <div className="scroll-x">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line bg-surface text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2 text-left font-medium">Garment</th>
                  <th className="px-4 py-2 text-left font-medium">Style · Colour</th>
                  <th className="px-4 py-2 text-left font-medium">Sizes</th>
                  <th className="px-4 py-2 text-right font-medium">Pcs</th>
                  {showPricing && <th className="px-4 py-2 text-right font-medium">Price / pc</th>}
                  {showPricing && <th className="px-4 py-2 text-right font-medium">Amount</th>}
                </tr></thead>
                <tbody>
                  {form.garments.map((g) => (
                    <tr key={g.key} className="border-b border-line align-top">
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-3">
                          <GarmentImage path={pickGarmentImage(g.style, gtOf(g.garment_type_id)?.photo_path, stylesFor(g.garment_type_id))} className="size-10" title={`${gtName(g.garment_type_id)}${g.style ? ` · ${g.style}` : ''}`} />
                          <span>{gtName(g.garment_type_id)}{g.description ? <span className="block text-xs text-slate-500">{g.description}</span> : null}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-slate-600">{[g.style, g.colour].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="px-4 py-2 text-slate-600">{effSizes(g).filter((s) => toNumber(s.quantity) > 0).map((s) => `${s.label}×${s.quantity}`).join(', ') || '—'}</td>
                      <td className="px-4 py-2 text-right num">{qty(garmentTotal(g))}</td>
                      {showPricing && <td className="px-4 py-2 text-right num">{money(toNumber(g.unit_price))}</td>}
                      {showPricing && <td className="px-4 py-2 text-right num font-medium">{money(garmentTotal(g) * toNumber(g.unit_price))}</td>}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="px-4 py-2" colSpan={3}>Total</td>
                    <td className="px-4 py-2 text-right num">{qty(form.garments.reduce((s, g) => s + garmentTotal(g), 0))}</td>
                    {showPricing && <td />}
                    {showPricing && <td className="px-4 py-2 text-right num">{money(totals.subtotal)}</td>}
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          {form.garments.some((g) => g.fabrics.length > 0) && (
            <Card title="Fabric">
              <ul className="space-y-2 text-sm">
                {form.garments.flatMap((g) => g.fabrics.map((f) => {
                  const fab = fabrics.find((x) => x.fabric_id === f.fabric_id);
                  return (
                    <li key={f.key} className="flex flex-wrap justify-between gap-2 border-b border-line pb-2 last:border-0">
                      <span><b>{fab?.name || 'Fabric'}</b> <span className="text-slate-500">for {gtName(g.garment_type_id)}{f.notes ? ` · ${f.notes}` : ''}</span></span>
                      <span className="text-slate-600">{f.ownership === 'customer' ? 'Customer-provided' : 'Business stock'} · est. <b className="num">{qty(Math.round(fabricEstimate(g, f) * 1000) / 1000, fab?.unit)}</b></span>
                    </li>
                  );
                }))}
              </ul>
            </Card>
          )}

          {showPricing && (
            <Card title="Amount & payment">
              <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                <div className="flex justify-between"><dt className="text-slate-500">Garments subtotal</dt><dd className="num">{money(totals.subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Discount</dt><dd className="num">− {money(toNumber(form.discount_amount))}</dd></div>
                {form.charges.filter((c) => toNumber(c.amount) > 0).map((c) => (
                  <div key={c.key} className="flex justify-between gap-4"><dt className="text-slate-500">{c.note || 'Additional charge'}</dt><dd className="num">+ {money(toNumber(c.amount))}</dd></div>
                ))}
                <div className="flex justify-between border-t border-line pt-2 text-base font-semibold sm:col-span-2"><dt>Final amount</dt><dd className="num">{money(totals.total)}</dd></div>
                {!editing && (
                  <>
                    <div className="flex justify-between"><dt className="text-slate-500">Advance{advMethod ? ` (${advMethod.name})` : ''}</dt><dd className="num">{money(advanceAmount)}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">Outstanding</dt><dd className="num font-medium">{money(totals.outstanding)}</dd></div>
                    {form.advance.reference && <div className="flex justify-between sm:col-span-2"><dt className="text-slate-500">Reference</dt><dd>{form.advance.reference}</dd></div>}
                  </>
                )}
              </dl>
              {!editing && advanceAmount > 0 && (
                <div className="mt-4 border-t border-line pt-3 text-sm">
                  <p className="mb-1.5 font-medium text-slate-700">Payment details</p>
                  {isUpi && (settings?.upi_id
                    ? <p>UPI ID <span className="font-mono">{settings.upi_id}</span>{settings.upi_payee_name ? <> · payee {settings.upi_payee_name}</> : null}</p>
                    : <Alert tone="warning">UPI is selected but no UPI ID is set. Add it in Setup › Payment details.</Alert>)}
                  {isBank && <BankDetails settings={settings} />}
                  {!isUpi && !isBank && <p className="text-slate-600">Method: {advMethod?.name || 'Not selected'}</p>}
                </div>
              )}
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
