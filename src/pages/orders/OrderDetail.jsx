import { pickGarmentImage } from '../../components/GarmentImage';
import { useState } from 'react';
import { LuBan, LuCircleCheck, LuPencil, LuPlus, LuTrash2 } from 'react-icons/lu';
import { QtyGrid } from '../../components/forms';
import {
  Alert, Badge, Button, ConfirmDialog, Drawer, ErrorState, Field, Input, Menu, NumberInput, OrderStatusBadge, PageHeader,
  PageLoader, ProgressBar, Select, Tabs, useToast,
} from '../../components/ui';
import { list, rpc } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { date, daysUntil, money, newClientRef, qty, toNumber } from '../../lib/format';
import { useAction, useLoad } from '../../lib/hooks';
import { Link, useNavigate, useSearchParam } from '../../lib/router';
import Overview from './tabs/Overview';
import Cutting from './tabs/Cutting';
import Distribution from './tabs/Distribution';
import Stitching from './tabs/Stitching';
import Quality from './tabs/Quality';
import Finishing from './tabs/Finishing';
import Delivery from './tabs/Delivery';
import Financials from './tabs/Financials';
import Activity from './tabs/Activity';
import { allLots, ScopeLayout } from './tabs/common';

function AddQuantityDrawer({ open, onClose, detail, onDone }) {
  const toast = useToast();
  const { can } = useAuth();
  const [garmentId, setGarmentId] = useState('');
  const [values, setValues] = useState({});
  const [custom, setCustom] = useState('');
  const [extra, setExtra] = useState([]);
  const [reason, setReason] = useState('');
  const [price, setPrice] = useState('');
  const [ref] = useState(newClientRef);
  const [busy, run] = useAction();
  const garment = detail.garments.find((g) => g.id === garmentId);
  const base = garment ? garment.lots.find((l) => l.lot_no === 1) : null;
  const labels = base ? [...base.sizes.map((s) => s.size_label), ...extra] : [];
  const rows = labels.map((l) => ({ id: l, size: l, current: garment.lots.reduce((s, lot) => s + (lot.sizes.find((x) => x.size_label === l)?.ordered || 0), 0) }));

  const submit = () => run(async () => {
    try {
      const sizes = rows.map((r) => ({ label: r.id, quantity: toNumber(values[r.id]?.quantity) })).filter((s) => s.quantity > 0);
      if (!sizes.length) throw new Error('Enter at least one additional quantity.');
      await rpc('add_order_quantity', { p: { order_garment_id: garmentId, sizes, reason, unit_price: price === '' ? null : toNumber(price), client_ref: ref } });
      toast.success('Additional quantity added — it starts at cutting');
      onDone();
      onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Drawer open={open} onClose={onClose} title="Add quantity" subtitle="Additional pieces are tracked separately and go through cutting, stitching and QC on their own."
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={!garmentId}>Add quantity</Button></>}>
      <div className="space-y-4">
        <Field label="Garment" required>
          <Select value={garmentId} onChange={(e) => { setGarmentId(e.target.value); setValues({}); setExtra([]); }} placeholder="Select garment…">
            {detail.garments.map((g) => <option key={g.id} value={g.id}>{g.garment_name}{g.description ? ` · ${g.description}` : ''}</option>)}
          </Select>
        </Field>
        {garment && (
          <>
            <QtyGrid rows={rows} info={[{ key: 'current', header: 'Ordered so far' }]} inputs={[{ key: 'quantity', header: 'Add' }]} values={values} onChange={setValues}
              remaining={(r, v) => r.current + toNumber(v.quantity)} remainingHeader="New total" />
            <div className="flex gap-2">
              <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Another size" className="max-w-48" />
              <Button size="sm" icon={LuPlus} onClick={() => { const l = custom.trim(); if (l && !labels.includes(l)) setExtra([...extra, l]); setCustom(''); }}>Add size</Button>
            </div>
            {can('finance.view') && (
              <Field label="Price per piece" hint={`Leave empty to use the original price (${money(base?.unit_price)})`}>
                <NumberInput value={price} onChange={setPrice} className="max-w-40" />
              </Field>
            )}
            <Field label="Reason / note"><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer added 2 more classes" /></Field>
          </>
        )}
      </div>
    </Drawer>
  );
}

export default function OrderDetail({ orderId }) {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useSearchParam('tab', 'overview');
  // get_order_detail is the main payload. Style/colour per garment line and the delivery
  // confirmation status are read alongside it and merged in, so every tab sees them.
  const { data, error, loading, reload } = useLoad(async () => {
    const [detail, lines, dels, types, styleRows, customRows] = await Promise.all([
      rpc('get_order_detail', { p_order_id: orderId }),
      list('order_garments', (q) => q.eq('order_id', orderId), 'id, style, colour'),
      list('v_deliveries', (q) => q.eq('order_id', orderId), 'id, delivery_status, delivered_confirmed_at'),
      // Images are optional decoration: a failure here must never stop the order from opening.
      list('garment_types', (q) => q, 'id, photo_path').catch(() => []),
      list('garment_type_styles', (q) => q, 'garment_type_id, name, image_path').catch(() => []),
      list('order_custom_measurements', (q) => q.eq('order_id', orderId).order('sort_order')).catch(() => []),
    ]);
    if (!detail?.order) return detail;
    const lineById = Object.fromEntries(lines.map((x) => [x.id, x]));
    const delById = Object.fromEntries(dels.map((x) => [x.id, x]));
    const typeById = Object.fromEntries(types.map((x) => [x.id, x]));
    return {
      ...detail,
      customMeasurements: customRows.map((c) => {
        const g = detail.garments.find((x) => x.id === c.order_garment_id);
        return { ...c, garment_name: g?.garment_name, style: lineById[c.order_garment_id]?.style ?? null, colour: lineById[c.order_garment_id]?.colour ?? null };
      }),
      garments: detail.garments.map((g) => {
        const style = lineById[g.id]?.style ?? null;
        return {
          ...g, style, colour: lineById[g.id]?.colour ?? null,
          // style image first, then the garment type's default image, else none
          image_path: pickGarmentImage(style, typeById[g.garment_type_id]?.photo_path, styleRows.filter((r) => r.garment_type_id === g.garment_type_id)),
        };
      }),
      deliveries: detail.deliveries.map((d) => ({ ...d, delivery_status: delById[d.id]?.delivery_status ?? 'challan_issued', delivered_confirmed_at: delById[d.id]?.delivered_confirmed_at ?? null })),
    };
  }, [orderId]);
  const [dialog, setDialog] = useState(null);

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data?.order) return <ErrorState error={{ message: 'Order not found or deleted.' }} />;
  const o = data.order;
  const lots = allLots(data);
  const refresh = () => reload({ silent: true });
  const d = o.target_date ? daysUntil(o.target_date) : null;
  const active = o.status === 'open' || o.status === 'in_production';
  const sum = (k) => lots.reduce((s, l) => s + (l[k] || 0), 0);

  const tabs = [
    { value: 'overview', label: 'Overview' },
    { value: 'cutting', label: 'Cutting', count: lots.filter((l) => !l.cutting_completed_at).length },
    { value: 'distribution', label: 'Distribution', count: sum('contractor_pending') },
    { value: 'stitching', label: 'Stitching', count: sum('inhouse_pending') },
    { value: 'qc', label: 'QC / Rework', count: sum('pending_qc') + sum('in_rework') + sum('rework_awaiting_qc') },
    { value: 'delivery', label: 'Delivery', count: sum('ready_to_deliver') },
    { value: 'finishing', label: 'Finishing' },
    can('finance.view') && { value: 'financials', label: 'Financials' },
    { value: 'activity', label: 'Activity' },
  ];
  const props = { detail: data, refresh };

  return (
    <>
      <PageHeader back="/orders" title={o.order_no} helpSection="order-overview" tour="order"
        meta={<><OrderStatusBadge status={o.status} />{o.is_overdue && <Badge tone="red">{-d} days overdue</Badge>}</>}
        subtitle={(
          <span>
            <Link to={`/customers/${o.customer_id}`} className="font-medium text-slate-700 hover:underline">{o.customer_name}</Link>
            {' · '}Ordered {date(o.order_date)}{o.target_date ? ` · Deadline ${date(o.target_date)}` : ''}
          </span>
        )}
        actions={(
          <>
            {active && can('orders.create') && o.production_started_at && <Button icon={LuPlus} onClick={() => setDialog('add')}>Add quantity</Button>}
            {active && can('production.record') && (
              <Button variant={data.completion_blockers.length ? 'secondary' : 'primary'} icon={LuCircleCheck} onClick={() => setDialog('complete')}>Complete order</Button>
            )}
            <Menu items={[
              { label: o.production_started_at ? 'Edit dates & terms' : 'Edit order', icon: LuPencil, onClick: () => navigate(`/orders/${o.id}/edit`), hidden: !can('orders.create') || o.status === 'cancelled' },
              { label: 'Cancel order', icon: LuBan, onClick: () => setDialog('cancel'), hidden: !can('orders.cancel_delete') || !active || Boolean(o.cutting_started_at), danger: true },
              { label: 'Delete order', icon: LuTrash2, onClick: () => setDialog('delete'), hidden: !can('orders.cancel_delete') || Boolean(o.production_started_at) || o.status === 'cancelled', danger: true },
            ]} />
          </>
        )} />

      <div className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['Ordered', qty(o.total_qty)],
          ['Cut', qty(sum('cut_qty'))],
          ['Stitched', qty(sum('stitched'))],
          ['Accepted (QC)', qty(o.accepted_qty)],
          ['Delivered', qty(o.delivered_qty)],
          ['Rejected / lost', qty(o.rejected_qty + sum('cut_writeoff') + sum('contractor_shortfall'))],
        ].map(([k, v]) => (
          <div key={k} className="bg-white px-4 py-3">
            <p className="text-xs text-slate-500">{k}</p>
            <p className="text-lg font-semibold num text-slate-900">{v}</p>
          </div>
        ))}
      </div>
      <ProgressBar value={o.progress_pct} className="mb-5" tone={o.status === 'completed' ? 'green' : 'navy'} />

      {o.status === 'cancelled' && <Alert tone="error" className="mb-4" title="This order is cancelled">{data.order_meta?.cancel_reason}</Alert>}

      <div data-tour="order-tabs" className="sticky top-0 z-30 -mx-4 mb-5 bg-white px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"><Tabs tabs={tabs} value={tab} onChange={setTab} /></div>

      {tab === 'overview' && <Overview {...props} />}
      {tab === 'cutting' && <ScopeLayout detail={data}>{(scoped) => <Cutting {...props} detail={scoped} />}</ScopeLayout>}
      {tab === 'distribution' && <ScopeLayout detail={data}>{(scoped) => <Distribution {...props} detail={scoped} />}</ScopeLayout>}
      {tab === 'stitching' && <ScopeLayout detail={data}>{(scoped) => <Stitching {...props} detail={scoped} />}</ScopeLayout>}
      {tab === 'qc' && <ScopeLayout detail={data}>{(scoped) => <Quality {...props} detail={scoped} />}</ScopeLayout>}
      {tab === 'finishing' && <ScopeLayout detail={data}>{(scoped) => <Finishing {...props} detail={scoped} />}</ScopeLayout>}
      {tab === 'delivery' && <ScopeLayout detail={data}>{(scoped) => <Delivery {...props} detail={scoped} />}</ScopeLayout>}
      {tab === 'financials' && can('finance.view') && <Financials {...props} />}
      {tab === 'activity' && <Activity {...props} />}

      <AddQuantityDrawer open={dialog === 'add'} onClose={() => setDialog(null)} detail={data} onDone={refresh} />

      <ConfirmDialog open={dialog === 'complete'} onClose={() => setDialog(null)} title="Complete order"
        confirmLabel="Mark completed" onConfirm={async () => { await rpc('complete_order', { p_order_id: o.id }); toast.success('Order completed'); refresh(); }}>
        {data.completion_blockers.length ? (
          <Alert tone="warning" title="This order cannot be completed yet">
            <ul className="mt-1 list-disc pl-4">{data.completion_blockers.map((b) => <li key={b}>{b}</li>)}</ul>
          </Alert>
        ) : (
          <p>All production is closed, QC and rework are resolved and every accepted garment is delivered. Outstanding customer payment does not block completion.</p>
        )}
      </ConfirmDialog>

      <ConfirmDialog open={dialog === 'cancel'} onClose={() => setDialog(null)} title={`Cancel ${o.order_no}?`} danger reason reasonLabel="Cancellation reason"
        confirmLabel="Cancel order" onConfirm={async (reason) => { await rpc('cancel_order', { p_order_id: o.id, p_reason: reason }); toast.success('Order cancelled'); refresh(); }}>
        <p>Cancellation is only possible before cutting starts. Any issued fabric is returned to stock automatically. The order and its history are kept. Advances can then be refunded from the Financials tab.</p>
      </ConfirmDialog>

      <ConfirmDialog open={dialog === 'delete'} onClose={() => setDialog(null)} title={`Delete ${o.order_no}?`} danger typeToConfirm={o.order_no}
        confirmLabel="Delete permanently" onConfirm={async (_r) => {
          await rpc('delete_order', { p_order_id: o.id, p_confirm_order_no: o.order_no });
          toast.success(`Order ${o.order_no} deleted`);
          navigate('/orders', { replace: true });
        }}>
        <p>Use this only for orders created by mistake. Deletion is blocked once production starts or if any payment has been recorded — cancel the order instead.</p>
      </ConfirmDialog>
    </>
  );
}
