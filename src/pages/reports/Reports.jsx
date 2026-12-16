import { useMemo, useState } from 'react';
import { LuChartColumn, LuDownload, LuFileText } from 'react-icons/lu';
import { RecordSelect } from '../../components/forms';
import {
  Button, Card, cx, DataTable, EmptyState, ErrorState, Field, Input, PageHeader, PageLoader, Select, useToast,
} from '../../components/ui';
import { list } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { outputPdf, reportPdf } from '../../lib/documents';
import { addDays, date, lotLabel, money, qty, today } from '../../lib/format';
import { useLoad } from '../../lib/hooks';
import { useSearchParam } from '../../lib/router';

const M = (v) => money(v);
const Q = (v) => qty(v);
const D = (v) => date(v);

const REPORTS = [
  { id: 'orders', group: 'Orders', title: 'Orders', view: 'v_orders', dateCol: 'order_date', status: ['open', 'in_production', 'completed', 'cancelled'], party: 'customer',
    columns: [['order_no', 'Order'], ['customer_name', 'Customer'], ['order_date', 'Date', D], ['target_date', 'Deadline', D], ['status', 'Status'], ['total_qty', 'Qty', Q, true], ['delivered_qty', 'Delivered', Q, true], ['rejected_qty', 'Rejected', Q, true], ['progress_pct', '%']] },
  { id: 'order_values', group: 'Orders', title: 'Order values & balances', fin: true, view: 'v_order_financials', dateCol: 'order_date', party: 'customer',
    columns: [['order_no', 'Order'], ['customer_name', 'Customer'], ['order_date', 'Date', D], ['status', 'Status'], ['total_amount', 'Amount', M, true], ['amount_received', 'Received', M, true], ['outstanding', 'Outstanding', M, true]] },
  { id: 'customers', group: 'Customers', title: 'Customer balances', fin: true, view: 'v_customer_balances',
    columns: [['name', 'Customer'], ['order_count', 'Orders', Q, true], ['total_order_value', 'Order value', M, true], ['total_received', 'Received', M, true], ['outstanding', 'Outstanding', M, true]] },
  { id: 'production', group: 'Production', title: 'Garment progress (active orders)', view: 'v_lot_progress', filter: (q) => q.in('order_status', ['open', 'in_production']).order('target_date'),
    columns: [['order_no', 'Order'], ['customer_name', 'Customer'], ['garment', 'Garment', null, false, lotLabel], ['stage', 'Stage'], ['ordered', 'Ordered', Q, true], ['cut_qty', 'Cut', Q, true], ['stitched', 'Stitched', Q, true], ['accepted', 'Accepted', Q, true], ['rejected', 'Rejected', Q, true], ['delivered', 'Delivered', Q, true], ['ready_to_deliver', 'Ready', Q, true], ['target_date', 'Deadline', D]] },
  { id: 'contractor_work', group: 'Production', title: 'Contractor work', view: 'v_distribution_summary', dateCol: 'issue_date', party: 'contractor', filter: (q) => q.eq('status', 'active'),
    columns: [['challan_no', 'Challan'], ['issue_date', 'Date', D], ['contractor_name', 'Contractor'], ['order_no', 'Order'], ['garment', 'Garment', null, false, lotLabel], ['issued_qty', 'Issued', Q, true], ['received_qty', 'Received', Q, true], ['shortfall_qty', 'Short', Q, true], ['pending_qty', 'Pending', Q, true]] },
  { id: 'contractor_payable', group: 'Production', title: 'Contractor work value', fin: true, view: 'v_distribution_financials', dateCol: 'issue_date', party: 'contractor', filter: (q) => q.eq('status', 'active'),
    columns: [['challan_no', 'Challan'], ['issue_date', 'Date', D], ['contractor_name', 'Contractor'], ['order_no', 'Order'], ['garment_name', 'Garment'], ['received_qty', 'Received', Q, true], ['agreed_rate', 'Rate', M], ['payable_amount', 'Payable', M, true]] },
  { id: 'employee_work', group: 'Employees', title: 'Employee work entries', view: 'v_work_entries', finView: 'v_work_entry_payments', dateCol: 'work_date', party: 'employee', filter: (q) => q.eq('status', 'active'),
    columns: [['entry_no', 'Entry'], ['work_date', 'Date', D], ['employee_name', 'Employee'], ['order_no', 'Order'], ['garment_summary', 'Garments'], ['combination_summary', 'Combinations'], ['total_pieces', 'Pieces', Q, true]],
    finColumns: [['total_amount', 'Amount', M, true], ['is_paid', 'Paid', (v) => (v ? 'Yes' : 'No')]] },
  { id: 'employee_balances', group: 'Employees', title: 'Employee earnings & balances', fin: true, view: 'v_employee_balances',
    columns: [['name', 'Employee'], ['total_earned', 'Earned', M, true], ['total_paid_entries', 'Paid', M, true], ['outstanding', 'Unpaid', M, true], ['unpaid_entries', 'Unpaid entries', Q, true], ['advance_balance', 'Advance balance', M, true]] },
  { id: 'customer_payments', group: 'Payments', title: 'Customer payments', fin: true, view: 'v_customer_payments', dateCol: 'payment_date', party: 'customer',
    columns: [['receipt_no', 'Receipt'], ['payment_date', 'Date', D], ['customer_name', 'Customer'], ['order_no', 'Order'], ['kind', 'Type'], ['method_name', 'Method'], ['reference', 'Reference'], ['amount', 'Amount', M, true]] },
  { id: 'contractor_payments', group: 'Payments', title: 'Contractor payments', fin: true, view: 'v_contractor_payments', dateCol: 'payment_date', party: 'contractor',
    columns: [['payment_no', 'Voucher'], ['payment_date', 'Date', D], ['contractor_name', 'Contractor'], ['challan_no', 'Challan'], ['kind', 'Type'], ['method_name', 'Method'], ['amount', 'Amount', M, true]] },
  { id: 'employee_payments', group: 'Payments', title: 'Employee payments & advances', fin: true, view: 'v_employee_payments', dateCol: 'txn_date', party: 'employee',
    columns: [['voucher_no', 'Voucher'], ['txn_date', 'Date', D], ['employee_name', 'Employee'], ['record_type', 'Record'], ['kind', 'Type'], ['entries_total', 'Entries total', M, true], ['advance_adjusted', 'Advance used', M, true], ['amount', 'Paid', M, true]] },
  { id: 'fabric_stock', group: 'Fabric', title: 'Fabric stock', view: 'v_fabric_stock', filter: (q) => q.order('name'),
    columns: [['name', 'Fabric'], ['color', 'Colour'], ['unit', 'Unit'], ['available', 'Available', Q, true], ['issued_open', 'Issued (open)', Q, true], ['total_added', 'Purchased', Q, true], ['total_consumed', 'Consumed', Q, true], ['order_wastage', 'Order wastage', Q, true], ['damaged', 'Damaged', Q, true], ['customer_fabric_held', 'Customer fabric', Q, true]] },
  { id: 'fabric_consumption', group: 'Fabric', title: 'Fabric consumption & variance', view: 'v_fabric_reconciliations', dateCol: 'created_at', party: 'customer',
    columns: [['order_no', 'Order'], ['customer_name', 'Customer'], ['garment', 'Garment', null, false, lotLabel], ['fabric_name', 'Fabric'], ['ownership', 'From'], ['estimated', 'Estimated', Q, true], ['issued', 'Issued', Q, true], ['actual_used', 'Used', Q, true], ['wastage', 'Wastage', Q, true], ['remaining', 'Remaining', Q, true], ['variance', 'Variance', Q, true]] },
  { id: 'deliveries', group: 'Orders', title: 'Delivery history', view: 'v_deliveries', dateCol: 'delivery_date', party: 'customer', filter: (q) => q.eq('status', 'active'),
    columns: [['delivery_no', 'Challan'], ['delivery_date', 'Date', D], ['order_no', 'Order'], ['customer_name', 'Customer'], ['receiver_name', 'Receiver'], ['total_qty', 'Pieces', Q, true]] },
];

const PARTY = {
  customer: { table: 'customers', col: 'customer_id', label: 'Customer' },
  contractor: { table: 'contractors', col: 'contractor_id', label: 'Contractor' },
  employee: { table: 'employees', col: 'employee_id', label: 'Employee' },
};

function toCsv(columns, rows) {
  const esc = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.map((c) => esc(c[1])).join(','), ...rows.map((r) => columns.map((c) => esc(c[4] ? c[4](r) : r[c[0]])).join(','))].join('\n');
}

export default function Reports() {
  const { can, settings } = useAuth();
  const toast = useToast();
  const fin = can('finance.view');
  const available = REPORTS.filter((r) => !r.fin || fin);
  const [id, setId] = useSearchParam('r', 'orders');
  const report = available.find((r) => r.id === id) || available[0];
  const [from, setFrom] = useState(addDays(today(), -90));
  const [to, setTo] = useState(today());
  const [status, setStatus] = useState('');
  const [party, setParty] = useState('');
  const view = fin && report.finView ? report.finView : report.view;
  const columns = useMemo(() => [...report.columns, ...(fin && report.finColumns ? report.finColumns : [])], [report, fin]);

  const { data, error, loading, reload } = useLoad(() => list(view, (q) => {
    let x = report.filter ? report.filter(q) : q;
    if (report.dateCol) {
      x = x.gte(report.dateCol, from);
      x = x.lte(report.dateCol, report.dateCol === 'created_at' ? `${to}T23:59:59` : to);
      x = x.order(report.dateCol, { ascending: false });
    }
    if (status && report.status) x = x.eq('status', status);
    if (party && report.party) x = x.eq(PARTY[report.party].col, party);
    return x.limit(5000);
  }), [view, from, to, status, party]);

  const cell = (c, r) => (c[4] ? c[4](r) : c[2] ? c[2](r[c[0]]) : r[c[0]] ?? '—');
  const totals = data && columns.some((c) => c[3]) ? columns.map((c, i) => (i === 0 ? 'Total' : c[3] ? (c[2] || Q)(data.reduce((s, r) => s + Number(r[c[0]] || 0), 0)) : '')) : null;
  const period = report.dateCol ? `${date(from)} – ${date(to)}` : undefined;

  const exportCsv = () => {
    const blob = new Blob([`﻿${toCsv(columns, data)}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${report.id}_${today()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const exportPdf = async () => {
    try {
      await outputPdf(() => reportPdf(settings, {
        title: report.title, subtitle: period,
        columns: columns.map((c) => ({ header: c[1], align: c[2] === M || c[2] === Q ? 'right' : 'left', w: ['Customer', 'Garments', 'Garment', 'Employee', 'Contractor', 'Combinations'].includes(c[1]) ? 2 : 1 })),
        rows: data.map((r) => columns.map((c) => String(cell(c, r)))),
        totals,
      }), `${report.id}_${today()}.pdf`);
    } catch (e) { toast.error(e); }
  };

  const groups = [...new Set(available.map((r) => r.group))];
  return (
    <>
      <PageHeader title="Reports" helpSection="reports" subtitle="Filter by date and party, then export to CSV or PDF" />
      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <nav className="space-y-4" aria-label="Reports">
          {groups.map((g) => (
            <div key={g}>
              <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{g}</p>
              {available.filter((r) => r.group === g).map((r) => (
                <button key={r.id} type="button" onClick={() => { setId(r.id); setStatus(''); setParty(''); }}
                  className={cx('block w-full rounded-md px-2 py-1.5 text-left text-sm', r.id === report.id ? 'bg-navy-50 font-medium text-navy-900' : 'text-slate-600 hover:bg-surface')}>
                  {r.title}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <Card padded={false} title={report.title} subtitle={period}
          actions={data?.length > 0 && <><Button size="sm" icon={LuDownload} onClick={exportCsv}>CSV</Button><Button size="sm" icon={LuFileText} onClick={exportPdf}>PDF</Button></>}>
          <div className="flex flex-wrap items-end gap-3 border-b border-line px-4 py-3">
            {report.dateCol && (
              <>
                <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
                <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
              </>
            )}
            {report.status && (
              <Field label="Status">
                <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All">
                  {report.status.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                </Select>
              </Field>
            )}
            {report.party && (
              <Field label={PARTY[report.party].label} className="min-w-48">
                <RecordSelect table={PARTY[report.party].table} build={(q) => q.order('name')} value={party} onChange={setParty} placeholder="All" deps={[report.party]} />
              </Field>
            )}
            {data && <span className="ml-auto pb-2 text-xs text-slate-500">{data.length} rows</span>}
          </div>
          {error ? <div className="p-4"><ErrorState error={error} onRetry={reload} /></div> : loading && !data ? <PageLoader /> : !data.length ? <EmptyState icon={LuChartColumn} title="No data for these filters" /> : (
            <DataTable rows={data} rowKey={(r, i) => `${report.id}-${i}`}
              columns={columns.map((c) => ({ key: c[0], header: c[1], align: c[2] === M || c[2] === Q ? 'right' : undefined, render: (r) => cell(c, r) }))}
              footer={totals && <tr className="bg-surface font-semibold">{totals.map((t, i) => <td key={columns[i][0]} className={cx('px-3 py-2', columns[i][3] && 'text-right num')}>{t}</td>)}</tr>} />
          )}
        </Card>
      </div>
    </>
  );
}
