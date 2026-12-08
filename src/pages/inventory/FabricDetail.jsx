import { useState } from 'react';
import { LuPencil } from 'react-icons/lu';
import { FABRIC_FIELDS, RecordFormModal, withActive } from '../../components/EntityForms';
import {
  Badge, Button, DataTable, ErrorState, PageHeader, PageLoader, Stat, Tabs,
} from '../../components/ui';
import { list, one } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { date, dateTime, lotLabel, qty } from '../../lib/format';
import { useLoad } from '../../lib/hooks';
import { Link, useSearchParam } from '../../lib/router';
import StockModal from './StockModal';

const TXN_LABEL = {
  opening: ['Opening stock', 'navy'], purchase: ['Purchase', 'green'], adjustment: ['Adjustment', 'amber'], damage: ['Damage', 'red'],
  issue: ['Issued to order', 'blue'], issue_return: ['Returned to stock', 'green'], consumption: ['Consumed', 'gray'],
  order_wastage: ['Order wastage', 'red'], customer_in: ['Customer fabric in', 'violet'], customer_return: ['Customer fabric out', 'violet'],
};

export default function FabricDetail({ fabricId }) {
  const { can } = useAuth();
  const [tab, setTab] = useSearchParam('tab', 'ledger');
  const [modal, setModal] = useState(null);
  const { data, error, loading, reload } = useLoad(async () => {
    const [stock, fabric, ledger, recs] = await Promise.all([
      one('v_fabric_stock', (q) => q.eq('fabric_id', fabricId)),
      one('fabrics', (q) => q.eq('id', fabricId)),
      list('v_fabric_ledger', (q) => q.eq('fabric_id', fabricId).order('created_at', { ascending: false }).limit(500)),
      list('v_fabric_reconciliations', (q) => q.eq('fabric_id', fabricId).order('created_at', { ascending: false })),
    ]);
    return { stock, fabric, ledger, recs };
  }, [fabricId]);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const { stock: s, fabric, ledger, recs } = data;
  if (!s) return <ErrorState error={{ message: 'Fabric not found' }} />;
  const u = s.unit;
  const refresh = () => reload({ silent: true });

  return (
    <>
      <PageHeader back="/inventory" title={s.name} meta={<>{s.is_low && <Badge tone="amber">Low stock</Badge>}{!s.is_active && <Badge>Inactive</Badge>}</>}
        subtitle={[s.color, s.fabric_type, `Unit: ${u}`].filter(Boolean).join(' · ')}
        actions={(
          <>
            {can('inventory.manage') && <Button icon={LuPencil} onClick={() => setModal('edit')}>Edit</Button>}
            {(can('inventory.manage') || can('inventory.adjust')) && <Button variant="primary" onClick={() => setModal('stock')}>Record stock</Button>}
          </>
        )} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Available" value={qty(s.available, u)} tone={s.is_low ? 'amber' : undefined} hint={s.reorder_level ? `Alert below ${qty(s.reorder_level, u)}` : undefined} />
        <Stat label="Issued to open orders" value={qty(s.issued_open, u)} hint="Reserved until finishing" />
        <Stat label="Total purchased" value={qty(s.total_added, u)} hint={`Adjustments ${qty(s.adjustments, u)}`} />
        <Stat label="Consumed / wasted" value={`${qty(s.total_consumed)} / ${qty(Number(s.order_wastage) + Number(s.damaged))}`} hint={u} />
      </div>
      <Tabs className="mt-6 mb-4" value={tab} onChange={setTab} tabs={[{ value: 'ledger', label: 'Stock ledger', count: ledger.length }, { value: 'consumption', label: 'Consumption by order', count: recs.length }]} />
      {tab === 'ledger' && (
        <div className="rounded-lg border border-line">
          <DataTable rows={ledger} empty="No transactions yet" columns={[
            { key: 'created_at', header: 'When', render: (t) => <span>{date(t.txn_date)}<span className="block text-xs text-slate-400">{dateTime(t.created_at)}</span></span> },
            { key: 'txn_type', header: 'Type', render: (t) => <span className="flex gap-1"><Badge tone={TXN_LABEL[t.txn_type][1]}>{TXN_LABEL[t.txn_type][0]}</Badge>{t.ownership === 'customer' && <Badge tone="violet">Customer</Badge>}</span> },
            { key: 'order', header: 'Order / reference', render: (t) => (t.order_id
              ? <Link to={`/orders/${t.order_id}?tab=cutting`} className="hover:underline">{t.order_no} · {lotLabel({ garment_name: t.garment_name, lot_no: t.lot_no, lot_kind: t.lot_no > 1 ? 'additional' : 'original' })}</Link>
              : [t.supplier, t.reference].filter(Boolean).join(' · ') || '—') },
            { key: 'store_delta', header: 'Stock change', align: 'right', render: (t) => (Number(t.store_delta) ? <b className={Number(t.store_delta) > 0 ? 'text-emerald-700' : 'text-rose-700'}>{Number(t.store_delta) > 0 ? '+' : ''}{qty(t.store_delta)}</b> : '—') },
            { key: 'issued_delta', header: 'With orders', align: 'right', render: (t) => (Number(t.issued_delta) ? `${Number(t.issued_delta) > 0 ? '+' : ''}${qty(t.issued_delta)}` : '—') },
            { key: 'notes', header: 'Notes', render: (t) => <span className="text-[13px] text-slate-600">{t.notes || '—'}</span> },
            { key: 'created_by_name', header: 'By', render: (t) => t.created_by_name || '—' },
          ]} />
        </div>
      )}
      {tab === 'consumption' && (
        <div className="rounded-lg border border-line">
          <DataTable rows={recs} empty="No reconciled usage yet" columns={[
            { key: 'order_no', header: 'Order', render: (r) => <Link to={`/orders/${r.order_id}?tab=finishing`} className="font-medium hover:underline">{r.order_no}</Link> },
            { key: 'customer_name', header: 'Customer' },
            { key: 'garment', header: 'Garment', render: (r) => lotLabel(r) },
            { key: 'ownership', header: 'From', render: (r) => (r.ownership === 'customer' ? <Badge tone="violet">Customer</Badge> : <Badge>Business</Badge>) },
            { key: 'estimated', header: 'Estimated', align: 'right', render: (r) => qty(r.estimated) },
            { key: 'issued', header: 'Issued', align: 'right', render: (r) => qty(r.issued) },
            { key: 'actual_used', header: 'Used', align: 'right', render: (r) => qty(r.actual_used) },
            { key: 'wastage', header: 'Wastage', align: 'right', render: (r) => qty(r.wastage) },
            { key: 'remaining', header: 'Remaining', align: 'right', render: (r) => qty(r.remaining) },
            { key: 'variance', header: 'Variance', align: 'right', render: (r) => <b className={Number(r.variance) > 0 ? 'text-rose-700' : 'text-emerald-700'}>{Number(r.variance) > 0 ? '+' : ''}{qty(r.variance)}</b> },
          ]} />
        </div>
      )}
      <RecordFormModal open={modal === 'edit'} onClose={() => setModal(null)} table="fabrics" entityLabel="Fabric" fields={withActive(FABRIC_FIELDS)} initial={fabric} onSaved={refresh} />
      <StockModal open={modal === 'stock'} onClose={() => setModal(null)} fabric={s} onDone={refresh} />
    </>
  );
}
