import { useEffect, useState } from 'react';
import { LuBan, LuHandshake, LuPackage, LuTruck, LuUserCheck } from 'react-icons/lu';
import { gridItems, QtyGrid, RecordSelect } from '../../../components/forms';
import WhatsAppMenu from '../../../components/WhatsAppMenu';
import {
  Alert, Badge, Button, Card, ConfirmDialog, DataTable, Drawer, EmptyState, Field, Input, Menu, NumberInput, Textarea, useToast,
} from '../../../components/ui';
import { jobChallanPdf, outputPdf } from '../../../lib/documents';
import { one, rpc } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { contractorMessages } from '../../../lib/whatsapp';
import { date, lotLabel, money, newClientRef, qty, today, toNumber } from '../../../lib/format';
import { useAction } from '../../../lib/hooks';
import { Link } from '../../../lib/router';
import { allLots, GarmentTypeSplit, contactPhone, daysToDeadline, garmentLabel, isWorkable, LotTitle, PdfButtons, useContractorContacts } from './common';
import { AllocateDrawer, ReceiveDrawer } from './drawers';

function DistributeDrawer({ open, onClose, lot, detail, onDone }) {
  const { can, settings } = useAuth();
  const toast = useToast();
  const [contractorId, setContractorId] = useState('');
  const [issueDate, setIssueDate] = useState(today());
  const [values, setValues] = useState({});
  const [rate, setRate] = useState('');
  const [defaultRate, setDefaultRate] = useState(null);
  const [instructions, setInstructions] = useState('');
  const [ref, setRef] = useState(newClientRef);
  const [busy, run] = useAction();

  useEffect(() => {
    if (open) { setContractorId(''); setValues({}); setRate(''); setDefaultRate(null); setInstructions(''); setIssueDate(today()); setRef(newClientRef()); }
  }, [open]);
  useEffect(() => {
    if (!contractorId || !lot || !can('finance.view')) return;
    one('v_contractor_current_rates', (q) => q.eq('contractor_id', contractorId).eq('garment_type_id', lot.garment_type_id))
      .then((r) => { setDefaultRate(r?.rate ?? null); setRate(r?.rate ?? ''); }).catch(() => {});
  }, [contractorId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!lot) return null;
  const rows = lot.sizes.map((s) => ({ ...s, id: s.lot_size_id, size: s.size_label }));
  const total = rows.reduce((s, r) => s + toNumber(values[r.id]?.quantity), 0);
  const invalid = rows.some((r) => toNumber(values[r.id]?.quantity) > r.available_to_assign);

  const submit = () => run(async () => {
    try {
      const items = gridItems(values);
      if (!contractorId) throw new Error('Select a contractor.');
      if (!items.length) throw new Error('Enter quantities to distribute.');
      const overrides = can('rates.manage') && rate !== '' && Number(rate) !== Number(defaultRate);
      const res = await rpc('create_distribution', {
        p: { client_ref: ref, lot_id: lot.lot_id, contractor_id: contractorId, issue_date: issueDate, instructions, items, ...(overrides ? { agreed_rate: toNumber(rate) } : {}) },
      });
      toast.success(`Challan ${res.challan_no} created${res.rate_pending ? ' (rate pending)' : ''}`, {
        label: 'Download challan',
        onClick: async () => {
          const d = await rpc('get_order_detail', { p_order_id: detail.order.id });
          const dist = d.distributions.find((x) => x.distribution_id === res.id);
          await outputPdf(() => jobChallanPdf(settings, d, dist, { showRate: settings?.challan_show_rates && can('finance.view') }), `${res.challan_no}.pdf`);
        },
      });
      onDone(); onClose();
    } catch (e) { toast.error(e); }
  });

  return (
    <Drawer open={open} onClose={onClose} title={`Distribute ${lotLabel(lot)}`} subtitle={`Order ${detail.order.order_no} · ${garmentLabel(lot)} · cut pieces to a contractor or branch`}
      footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" loading={busy} onClick={submit} disabled={!total || invalid || !contractorId}>Create challan ({qty(total)} pcs)</Button></>}>
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Contractor / branch" required>
            <RecordSelect table="contractors" build={(q) => q.eq('is_active', true).order('name')} value={contractorId} onChange={setContractorId}
              render={(c) => `${c.name}${c.kind === 'branch' ? ' (branch)' : ''}`} />
          </Field>
          <Field label="Issue date"><Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /></Field>
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[13px] font-medium text-slate-700">Size-wise quantities</p>
            <Button size="sm" variant="ghost" onClick={() => setValues(Object.fromEntries(rows.filter((r) => r.available_to_assign > 0).map((r) => [r.id, { quantity: String(r.available_to_assign) }])))}>Fill all available</Button>
          </div>
          <QtyGrid rows={rows} values={values} onChange={setValues}
            info={[{ key: 'cut_qty', header: 'Cut' }, { key: 'available_to_assign', header: 'Available' }]}
            inputs={[{ key: 'quantity', header: 'Distribute', max: (r) => r.available_to_assign }]}
            remaining={(r, v) => r.available_to_assign - toNumber(v.quantity)} />
          {invalid && <Alert tone="error" className="mt-2">Some quantities are more than the available cut pieces.</Alert>}
        </div>
        {can('finance.view') && contractorId && (
          <Field label="Agreed rate per piece"
            hint={`${defaultRate === null ? 'No default rate for this contractor and garment.' : `Default rate ${money(defaultRate)}.`}${lot.unit_price !== undefined && lot.unit_price !== null ? ` Customer price for ${garmentLabel(lot)}: ${money(lot.unit_price)} per piece.` : ''}${can('rates.manage') ? ' You can override it for this challan.' : ''}`}>
            <NumberInput value={rate} onChange={setRate} className="max-w-40" disabled={!can('rates.manage')} />
          </Field>
        )}
        {!can('finance.view') && contractorId && <p className="text-xs text-slate-500">The contractor's default rate is applied automatically.</p>}
        <Field label="Instructions for the contractor"><Textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Thread colour, buttons, labels, return date…" /></Field>
      </div>
    </Drawer>
  );
}

function RateModal({ open, onClose, dist, onDone }) {
  const { can } = useAuth();
  const toast = useToast();
  const [rate, setRate] = useState('');
  const [reason, setReason] = useState('');
  useEffect(() => { if (open) { setRate(dist?.agreed_rate ?? ''); setReason(''); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dist) return null;
  const correcting = dist.agreed_rate !== null && dist.agreed_rate !== undefined;
  const allowed = correcting ? can('finance.correct') : can('rates.manage');
  return (
    <ConfirmDialog open={open} onClose={onClose} title={correcting ? `Correct agreed rate — ${dist.challan_no}` : `Set agreed rate — ${dist.challan_no}`}
      confirmLabel="Save rate" onConfirm={async () => {
        if (!allowed) throw new Error('You do not have permission to change this rate.');
        await rpc('set_distribution_rate', { p_distribution_id: dist.distribution_id, p_rate: toNumber(rate), p_reason: reason });
        toast.success('Rate saved'); onDone();
      }}>
      <div className="space-y-3">
        <Field label="Rate per piece"><NumberInput value={rate} onChange={setRate} autoFocus /></Field>
        {correcting && <Field label="Reason for correction" required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
        <p className="text-xs text-slate-500">{correcting ? 'The previous rate is kept in the rate change history.' : 'Sets the payable rate for this challan only.'}</p>
      </div>
    </ConfirmDialog>
  );
}

export default function Distribution({ detail, refresh }) {
  const { can, settings } = useAuth();
  const toast = useToast();
  const contacts = useContractorContacts();
  const lots = allLots(detail);
  const workable = isWorkable(detail) && can('production.record');
  const [distLot, setDistLot] = useState(null);
  const [allocOpen, setAllocOpen] = useState(false);
  const [receive, setReceive] = useState(null);
  const [voidDist, setVoidDist] = useState(null);
  const [voidReceipt, setVoidReceipt] = useState(null);
  const [rateDist, setRateDist] = useState(null);
  const fin = can('finance.view');
  const daysLeft = daysToDeadline(detail);
  const nearDeadline = daysLeft !== null && daysLeft <= 3 && ['open', 'in_production'].includes(detail.order.status);
  const withContractors = lots.reduce((s, l) => s + l.contractor_pending, 0);

  // WhatsApp options for one challan. Messages use only the challan's own numbers.
  const challanOptions = (d, lot) => {
    const contractor = d.contractor_name;
    const orderNo = detail.order.order_no;
    const business = settings?.business_name;
    const targetDate = detail.order.target_date;
    const garment = garmentLabel(lot);
    const opts = [
      { label: 'New work assigned', text: contractorMessages.assigned({ contractor, orderNo, garment, quantity: d.issued_qty, targetDate, business }) },
    ];
    if (nearDeadline && d.pending_qty > 0) {
      opts.push({ label: 'Deadline approaching', text: contractorMessages.deadlineApproaching({ contractor, orderNo, pending: d.pending_qty, targetDate, business }) });
    }
    if (d.received_qty > 0) {
      opts.push({ label: 'Work received', text: contractorMessages.workReceived({ contractor, challanNo: d.challan_no, received: d.received_qty, pending: d.pending_qty, business }) });
    }
    if (d.received_qty > 0 && d.pending_qty === 0) {
      opts.push({ label: 'Thank you (completed)', text: contractorMessages.completed({ contractor, orderNo, business }) });
    }
    return opts;
  };

  return (
    <div className="space-y-4">
      {nearDeadline && withContractors > 0 && (
        <Alert tone={daysLeft < 0 ? 'error' : 'warning'} title={daysLeft < 0 ? 'Deadline has passed' : `Deadline in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`}>
          {qty(withContractors)} pieces are still with contractors. Follow up with them on the work received so far.
        </Alert>
      )}
      <GarmentTypeSplit lots={lots}>{(shownLots) => shownLots.map((l) => {
        const dists = detail.distributions.filter((d) => d.lot_id === l.lot_id);
        return (
          <Card key={l.lot_id} padded={false} title={<LotTitle lot={l} />}
            actions={workable && (
              <>
                <Button size="sm" icon={LuUserCheck} disabled={!l.cutting_completed_at || l.available_to_assign <= 0} onClick={() => setAllocOpen(true)}>Allocate in-house</Button>
                <Button size="sm" variant="primary" icon={LuHandshake} disabled={!l.cutting_completed_at || l.available_to_assign <= 0} onClick={() => setDistLot(l)}>
                  Distribute
                </Button>
              </>
            )}>
            <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-line px-4 py-3 text-[13px] text-slate-600">
              {!l.cutting_completed_at ? (
                <span className="text-amber-700">Waiting for cutting to complete ({l.tasks_done}/{l.tasks_total} tasks) — distribution is not available yet.</span>
              ) : (
                <>
                  <span>Cut <b className="num text-slate-900">{qty(l.cut_qty)}</b></span>
                  <span>Available to assign <b className="num text-slate-900">{qty(l.available_to_assign)}</b></span>
                  <span>Issued to contractors <b className="num text-slate-900">{qty(l.contractor_issued)}</b></span>
                  <span>Received <b className="num text-slate-900">{qty(l.contractor_received)}</b></span>
                  <span>Pending <b className="num text-slate-900">{qty(l.contractor_pending)}</b></span>
                  {fin && l.unit_price !== undefined && l.unit_price !== null && (
                    <span>Customer price per piece <b className="num text-slate-900">{money(l.unit_price)}</b></span>
                  )}
                </>
              )}
            </div>
            {dists.length === 0 ? <EmptyState compact icon={LuPackage} title="No distributions for this garment yet" /> : (
              <DataTable rowKey="distribution_id" rows={dists} columns={[
                { key: 'challan_no', header: 'Challan', render: (d) => (
                  <div><span className="font-medium">{d.challan_no}</span>{d.status === 'void' && <Badge tone="red" className="ml-2">Cancelled</Badge>}</div>
                ) },
                { key: 'contractor_name', header: 'Contractor', render: (d) => <Link className="hover:underline" to={`/contractors/${d.contractor_id}`}>{d.contractor_name}</Link> },
                { key: 'issue_date', header: 'Issued', render: (d) => date(d.issue_date) },
                { key: 'sizes', header: 'Sizes (issued/received)', render: (d) => (
                  <span className="text-xs text-slate-600">{d.items.map((i) => `${i.size_label} ${i.quantity}/${i.received}`).join(' · ')}</span>
                ) },
                { key: 'issued_qty', header: 'Issued', align: 'right' },
                { key: 'received_qty', header: 'Received', align: 'right' },
                { key: 'shortfall_qty', header: 'Short', align: 'right' },
                { key: 'pending_qty', header: 'Pending', align: 'right', render: (d) => <b className={d.pending_qty ? 'text-amber-700' : ''}>{d.pending_qty}</b> },
                fin && { key: 'agreed_rate', header: 'Contractor rate', align: 'right', render: (d) => (d.agreed_rate === null ? <Badge tone="amber">Pending</Badge> : money(d.agreed_rate)) },
                fin && { key: 'customer_price', header: 'Customer price', align: 'right', render: () => (l.unit_price === undefined || l.unit_price === null ? '—' : money(l.unit_price)) },
                { key: 'actions', header: '', align: 'right', render: (d) => (
                  <div className="flex justify-end gap-1.5">
                    {workable && d.status === 'active' && d.pending_qty > 0 && <Button size="sm" icon={LuTruck} onClick={() => setReceive(d)}>Receive</Button>}
                    <WhatsAppMenu phone={contactPhone(contacts, d.contractor_id)} options={challanOptions(d, l)} label="WhatsApp" />
                    <PdfButtons label="Challan" filename={`${d.challan_no}.pdf`}
                      build={() => jobChallanPdf(settings, detail, d, { showRate: settings?.challan_show_rates && fin })} />
                    <Menu items={[
                      { label: d.agreed_rate === null ? 'Set agreed rate' : 'Correct agreed rate', onClick: () => setRateDist(d),
                        hidden: !fin || (d.agreed_rate === null ? !can('rates.manage') : !can('finance.correct')) },
                      { label: 'Cancel challan', icon: LuBan, danger: true, onClick: () => setVoidDist(d), hidden: !workable || d.status !== 'active' || d.receipts.some((r) => r.status === 'active') },
                    ]} />
                  </div>
                ) },
              ].filter(Boolean)} />
            )}
            {dists.some((d) => d.receipts.length) && (
              <div className="border-t border-line px-4 py-3">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Receipt history</p>
                <ul className="space-y-1.5 text-[13px]">
                  {dists.flatMap((d) => d.receipts.map((r) => ({ ...r, d }))).map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.receipt_no}</span>
                      <span className="text-slate-500">{date(r.receipt_date)} · {r.d.contractor_name} · {r.d.challan_no}</span>
                      <span className="text-slate-700">{r.items.map((i) => `${i.size_label} ${i.quantity}${i.shortfall ? ` (+${i.shortfall} short)` : ''}`).join(', ')}</span>
                      {r.status === 'void' ? <Badge tone="red">Cancelled: {r.void_reason}</Badge> : workable && (
                        <button type="button" className="text-xs text-rose-700 hover:underline" onClick={() => setVoidReceipt(r)}>Cancel receipt</button>
                      )}
                      {r.notes && <span className="text-xs text-slate-500">“{r.notes}”</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        );
      })}</GarmentTypeSplit>
      <DistributeDrawer open={Boolean(distLot)} onClose={() => setDistLot(null)} lot={distLot} detail={detail} onDone={refresh} />
      <AllocateDrawer open={allocOpen} onClose={() => setAllocOpen(false)} detail={detail} onDone={refresh} />
      <ReceiveDrawer open={Boolean(receive)} onClose={() => setReceive(null)} dist={receive} detail={detail} onDone={refresh} />
      <RateModal open={Boolean(rateDist)} onClose={() => setRateDist(null)} dist={rateDist} onDone={refresh} />
      <ConfirmDialog open={Boolean(voidDist)} onClose={() => setVoidDist(null)} title={`Cancel challan ${voidDist?.challan_no}?`} danger reason confirmLabel="Cancel challan"
        onConfirm={async (reason) => { await rpc('void_distribution', { p_distribution_id: voidDist.distribution_id, p_reason: reason }); toast.success('Challan cancelled'); refresh(); }}>
        <p>Use this when a challan was created by mistake. The pieces become available again. The cancelled challan stays in history.</p>
      </ConfirmDialog>
      <ConfirmDialog open={Boolean(voidReceipt)} onClose={() => setVoidReceipt(null)} title={`Cancel receipt ${voidReceipt?.receipt_no}?`} danger reason confirmLabel="Cancel receipt"
        onConfirm={async (reason) => { await rpc('void_contractor_receipt', { p_receipt_id: voidReceipt.id, p_reason: reason }); toast.success('Receipt cancelled'); refresh(); }}>
        <p>Blocked if these garments have already gone through QC. The receipt stays in history marked as cancelled.</p>
      </ConfirmDialog>
    </div>
  );
}
