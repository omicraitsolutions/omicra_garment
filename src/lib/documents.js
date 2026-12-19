import { list, one } from './api';
import { amountInWords, date, lotLabel, qty, today } from './format';
import { createDocument, downloadPdf, pdfMoney, printPdf } from './pdf';

function partyLines(p) {
  if (!p) return ['-'];
  return [p.name, p.contact_person && `Attn: ${p.contact_person}`, p.address, p.city, p.phone && `Ph: ${p.phone}`, p.gstin && `GSTIN: ${p.gstin}`];
}

function findLot(detail, lotId) {
  for (const g of detail.garments) {
    const l = g.lots.find((x) => x.lot_id === lotId);
    if (l) return { garment: g, lot: l };
  }
  return {};
}

/** Custom measurement entries (name + measurements) for the given pieces of a custom lot. Loaded when the detail lacks them. */
async function customEntriesFor(detail, pieces) {
  // pieces: [{ garmentId, label }]
  if (!pieces.length) return [];
  let rows = detail.customMeasurements;
  if (!rows) rows = await list('order_custom_measurements', (q) => q.eq('order_id', detail.order.id).order('sort_order')).catch(() => []);
  const out = [];
  pieces.forEach((p) => {
    const e = rows.find((r) => r.order_garment_id === p.garmentId && r.lot_size_label === p.label);
    if (e && !out.includes(e)) out.push(e);
  });
  return out;
}

/** Prints each individually measured piece with its name and measurements, so nobody needs another screen. */
function customSection(doc, entries) {
  if (!entries.length) return;
  doc.heading('Custom measurements (made to individual measurements)');
  doc.table({
    columns: [{ header: 'Person / reference', w: 2.2, bold: true }, { header: 'Measurements', w: 6 }],
    rows: entries.map((e) => [
      e.person_name,
      ((e.measurements || []).filter((m) => m.value !== '' && m.value != null).map((m) => `${m.label}: ${m.value}`).join(',   ') || 'No measurements entered')
        + (e.notes ? `\nNote: ${e.notes}` : ''),
    ]),
  });
}

/** Contractor job-work challan for one distribution. */
export async function jobChallanPdf(settings, detail, dist, { showRate } = {}) {
  const contractor = await one('contractors', (q) => q.eq('id', dist.contractor_id));
  const { garment, lot } = findLot(detail, dist.lot_id);
  const doc = await createDocument({ settings, title: `Challan ${dist.challan_no}` });
  doc.header({ docTitle: 'Job Work Challan', docNo: dist.challan_no, docDate: date(dist.issue_date), extra: [['Order', detail.order.order_no]] });
  doc.blocks([
    { title: 'Issued to', lines: partyLines(contractor) },
    { title: 'Work', lines: [lotLabel(lot), garment?.description, `Order ${detail.order.order_no}`, 'Stitching job work'] },
  ]);
  const items = dist.items || [];
  const rows = items.map((i) => [i.size_label, qty(i.quantity), qty(i.received), qty(i.shortfall), qty(i.quantity - i.received - i.shortfall)]);
  const tot = items.reduce((s, i) => [s[0] + i.quantity, s[1] + i.received, s[2] + i.shortfall], [0, 0, 0]);
  doc.heading('Cut pieces issued');
  doc.table({
    columns: [{ header: 'Size', w: 2 }, { header: 'Issued', align: 'right' }, { header: 'Received', align: 'right' }, { header: 'Short', align: 'right' }, { header: 'Pending', align: 'right', bold: true }],
    rows,
    totals: ['Total', qty(tot[0]), qty(tot[1]), qty(tot[2]), qty(tot[0] - tot[1] - tot[2])],
  });
  if (lot?.lot_kind === 'custom') customSection(doc, await customEntriesFor(detail, items.filter((i) => i.quantity > 0).map((i) => ({ garmentId: garment?.id, label: i.size_label }))));
  if (garment?.fabrics?.length) {
    doc.heading('Fabric / cut-piece details');
    doc.table({
      columns: [{ header: 'Fabric', w: 3 }, { header: 'Colour', w: 2 }, { header: 'Provided by', w: 2 }],
      rows: garment.fabrics.map((f) => [f.fabric_name, f.color || '-', f.ownership === 'customer' ? 'Customer' : 'Business']),
    });
  }
  if (showRate && dist.agreed_rate !== null && dist.agreed_rate !== undefined) {
    doc.summary([['Agreed rate per piece', pdfMoney(dist.agreed_rate)], ['Value of issued work', pdfMoney(tot[0] * Number(dist.agreed_rate)), true]]);
  }
  doc.paragraph(dist.instructions, { label: 'Instructions' });
  doc.paragraph(settings?.doc_terms, { label: 'Terms' });
  doc.signatures(['Issued by', `Received by (${contractor?.name || 'contractor'})`]);
  return doc.finish();
}

/**
 * Cutting challan for one garment lot: handed to the cutting master with the sizes to cut.
 * masterName is printed on the challan; leave it empty to print a blank line to fill in.
 */
export async function generateCuttingChallan(settings, detail, lotId, { masterName = '', issueDate } = {}) {
  const { garment, lot } = findLot(detail, lotId);
  const doc = await createDocument({ settings, title: `Cutting challan ${lotLabel(lot)}` });
  const style = [garment?.style, garment?.colour].filter(Boolean).join(' · ');
  doc.header({ docTitle: 'Cutting Challan', docNo: detail.order.order_no, docDate: date(issueDate || today()), extra: [['Order', detail.order.order_no]] });
  doc.blocks([
    { title: 'Cutting master', lines: [masterName || '______________________________', 'Name / signature on receipt'] },
    { title: 'Garment', lines: [garment?.garment_name, style && `Style / colour: ${style}`, garment?.description, `Lot: ${lotLabel(lot)}`, `Order ${detail.order.order_no}`] },
  ]);
  const sizes = lot.sizes || [];
  doc.heading('Sizes to cut');
  doc.table({
    columns: [{ header: 'Size', w: 2 }, { header: 'Quantity to cut', align: 'right' }, { header: 'Already cut', align: 'right' }, { header: 'Balance', align: 'right', bold: true }],
    rows: sizes.map((s) => [s.size_label, qty(s.ordered), qty(s.cut_qty), qty(s.ordered - s.cut_qty)]),
    totals: ['Total', qty(sizes.reduce((t, s) => t + s.ordered, 0)), qty(sizes.reduce((t, s) => t + s.cut_qty, 0)), qty(sizes.reduce((t, s) => t + (s.ordered - s.cut_qty), 0))],
  });
  if (lot.lot_kind === 'custom') customSection(doc, await customEntriesFor(detail, sizes.map((x) => ({ garmentId: garment?.id, label: x.size_label }))));
  if (lot.fabric_status?.length) {
    doc.heading('Fabric');
    doc.table({
      columns: [{ header: 'Fabric', w: 3 }, { header: 'Colour', w: 2 }, { header: 'Required', align: 'right' }, { header: 'Issued / received', align: 'right' }],
      rows: lot.fabric_status.map((f) => [f.fabric_name, f.color || '-', qty(f.estimated, f.unit), qty(f.ownership === 'customer' ? f.customer_received : f.issued, f.unit)]),
    });
  }
  doc.signatures(['Issued by', 'Received by (cutting master)']);
  return doc.finish();
}

/** Delivery challan / receipt for one delivery. */
export async function deliveryChallanPdf(settings, detail, delivery) {
  const doc = await createDocument({ settings, title: `Delivery ${delivery.delivery_no}` });
  doc.header({ docTitle: 'Delivery Challan', docNo: delivery.delivery_no, docDate: date(delivery.delivery_date), extra: [['Order', detail.order.order_no]] });
  doc.blocks([
    { title: 'Delivered to', lines: partyLines(detail.customer) },
    { title: 'Delivery details', lines: [`Order ${detail.order.order_no}`, delivery.receiver_name && `Receiver: ${delivery.receiver_name}`, delivery.vehicle_no && `Vehicle: ${delivery.vehicle_no}`, `Ordered on ${date(detail.order.order_date)}`] },
  ]);
  const items = delivery.items || [];
  doc.heading('Garments delivered');
  doc.table({
    columns: [{ header: 'Garment', w: 3 }, { header: 'Size', w: 1.2 }, { header: 'Quantity', align: 'right' }],
    rows: items.map((i) => [lotLabel(i), i.size_label, qty(i.quantity)]),
    totals: ['Total', '', qty(items.reduce((s, i) => s + i.quantity, 0))],
  });
  const customPieces = items.map((i) => ({ i, f: findLot(detail, i.lot_id) })).filter((x) => x.f.lot?.lot_kind === 'custom').map((x) => ({ garmentId: x.f.garment.id, label: x.i.size_label }));
  customSection(doc, await customEntriesFor(detail, customPieces));
  // order-level status per garment lot
  const lots = detail.garments.flatMap((g) => g.lots);
  doc.heading('Order status after this delivery');
  doc.table({
    columns: [{ header: 'Garment', w: 3 }, { header: 'Ordered', align: 'right' }, { header: 'Delivered to date', align: 'right' }, { header: 'Rejected', align: 'right' }, { header: 'Pending', align: 'right', bold: true }],
    rows: lots.map((l) => [lotLabel(l), qty(l.ordered), qty(l.delivered), qty(l.rejected), qty(Math.max(0, l.ordered - l.delivered - l.rejected - l.cut_writeoff - l.contractor_shortfall))]),
  });
  doc.paragraph(delivery.notes, { label: 'Notes' });
  doc.paragraph('Received the above goods in good condition.', {});
  doc.signatures(['For ' + (settings?.business_name || 'the business'), "Receiver's signature"]);
  return doc.finish();
}

/** Customer payment receipt. */
export async function customerReceiptPdf(settings, payment) {
  const [customer, fin] = await Promise.all([
    one('customers', (q) => q.eq('id', payment.customer_id)),
    one('v_order_financials', (q) => q.eq('order_id', payment.order_id)),
  ]);
  const isRefund = payment.kind === 'refund';
  const isReversal = payment.kind === 'reversal';
  const doc = await createDocument({ settings, title: `Receipt ${payment.receipt_no}` });
  doc.header({ docTitle: isRefund ? 'Refund Voucher' : isReversal ? 'Payment Reversal' : 'Payment Receipt', docNo: payment.receipt_no, docDate: date(payment.payment_date) });
  doc.blocks([
    { title: isRefund ? 'Refunded to' : 'Received from', lines: partyLines(customer) },
    { title: 'Against order', lines: [payment.order_no, `Payment type: ${payment.kind}`, payment.method_name && `Method: ${payment.method_name}`, payment.reference && `Ref: ${payment.reference}`] },
  ]);
  doc.summary([['Amount', pdfMoney(Math.abs(payment.amount)), true]]);
  doc.paragraph(amountInWords(payment.amount), { label: 'Amount in words' });
  if (fin) {
    doc.heading('Order account');
    doc.summary([
      ['Order amount', pdfMoney(fin.total_amount)],
      ['Total received to date', pdfMoney(fin.amount_received)],
      ['Balance outstanding', pdfMoney(fin.outstanding), true],
    ]);
  }
  doc.paragraph(payment.notes, { label: 'Notes' });
  doc.signatures([settings?.signature_label || 'Authorised signatory']);
  return doc.finish();
}

/** Contractor payment / advance voucher. */
export async function contractorVoucherPdf(settings, payment) {
  const [contractor, bal] = await Promise.all([
    one('contractors', (q) => q.eq('id', payment.contractor_id)),
    one('v_contractor_balances', (q) => q.eq('contractor_id', payment.contractor_id)),
  ]);
  const doc = await createDocument({ settings, title: `Voucher ${payment.payment_no}` });
  doc.header({ docTitle: payment.kind === 'reversal' ? 'Payment Reversal' : 'Payment Voucher', docNo: payment.payment_no, docDate: date(payment.payment_date) });
  doc.blocks([
    { title: 'Paid to', lines: partyLines(contractor) },
    { title: 'Details', lines: [`Type: ${payment.kind === 'advance' ? 'Advance' : payment.kind === 'reversal' ? 'Reversal' : 'Payment for job work'}`, payment.challan_no && `Against challan ${payment.challan_no}`, payment.method_name && `Method: ${payment.method_name}`, payment.reference && `Ref: ${payment.reference}`] },
  ]);
  doc.summary([['Amount', pdfMoney(Math.abs(payment.amount)), true]]);
  doc.paragraph(amountInWords(payment.amount), { label: 'Amount in words' });
  if (bal) doc.summary([['Total payable to date', pdfMoney(bal.total_payable)], ['Total paid to date', pdfMoney(bal.total_paid)], ['Balance outstanding', pdfMoney(bal.outstanding), true]]);
  doc.paragraph(payment.notes, { label: 'Notes' });
  doc.signatures([settings?.signature_label || 'Authorised signatory', "Receiver's signature"]);
  return doc.finish();
}

/** Employee payment voucher (settlement of work entries). */
export async function employeeSettlementPdf(settings, settlement) {
  const [employee, links, method] = await Promise.all([
    one('employees', (q) => q.eq('id', settlement.employee_id)),
    list('employee_settlement_entries', (q) => q.eq('settlement_id', settlement.reversal_of || settlement.id)),
    settlement.method_id ? one('payment_methods', (q) => q.eq('id', settlement.method_id)) : null,
  ]);
  const ids = links.map((l) => l.work_entry_id);
  const entries = ids.length ? await list('v_work_entries', (q) => q.in('id', ids).order('work_date')) : [];
  const amountOf = Object.fromEntries(links.map((l) => [l.work_entry_id, l.amount]));
  const doc = await createDocument({ settings, title: `Voucher ${settlement.voucher_no}` });
  doc.header({ docTitle: settlement.kind === 'reversal' ? 'Payment Reversal' : 'Employee Payment Voucher', docNo: settlement.voucher_no, docDate: date(settlement.settlement_date) });
  doc.blocks([
    { title: 'Paid to', lines: [employee?.name, employee?.phone && `Ph: ${employee.phone}`, employee?.upi_id && `UPI: ${employee.upi_id}`] },
    { title: 'Payment', lines: [method?.name ? `Method: ${method.name}` : 'Adjusted from advance', settlement.reference && `Ref: ${settlement.reference}`, `${entries.length} work entries settled in full`] },
  ]);
  doc.table({
    columns: [{ header: 'Entry', w: 1.3 }, { header: 'Date', w: 1.3 }, { header: 'Order', w: 1.3 }, { header: 'Work', w: 4 }, { header: 'Amount', align: 'right', w: 1.5 }],
    rows: entries.map((e) => [e.entry_no, date(e.work_date), e.order_no, [e.combination_summary && `Combos: ${e.combination_summary}`, e.garment_summary].filter(Boolean).join(' | '), pdfMoney(amountOf[e.id])]),
    totals: ['Total', '', '', '', pdfMoney(Math.abs(settlement.entries_total))],
  });
  doc.summary([
    ['Work entries total', pdfMoney(settlement.entries_total)],
    ['Less: advance adjusted', pdfMoney(settlement.advance_adjusted)],
    ['Paid now', pdfMoney(settlement.cash_paid), true],
  ]);
  doc.paragraph(amountInWords(settlement.cash_paid), { label: 'Amount paid in words' });
  doc.paragraph(settlement.notes, { label: 'Notes' });
  doc.signatures([settings?.signature_label || 'Authorised signatory', "Employee's signature"]);
  return doc.finish();
}

export async function employeeAdvancePdf(settings, adv) {
  const employee = await one('employees', (q) => q.eq('id', adv.employee_id));
  const doc = await createDocument({ settings, title: `Advance ${adv.voucher_no}` });
  doc.header({ docTitle: adv.kind === 'reversal' ? 'Advance Reversal' : 'Advance Voucher', docNo: adv.voucher_no, docDate: date(adv.txn_date || adv.advance_date) });
  doc.blocks([
    { title: 'Paid to', lines: [employee?.name, employee?.phone && `Ph: ${employee.phone}`] },
    { title: 'Details', lines: ['Advance against future work', adv.method_name && `Method: ${adv.method_name}`, adv.reference && `Ref: ${adv.reference}`] },
  ]);
  doc.summary([['Amount', pdfMoney(Math.abs(adv.amount)), true]]);
  doc.paragraph(amountInWords(adv.amount), { label: 'Amount in words' });
  doc.paragraph(adv.notes, { label: 'Notes' });
  doc.signatures([settings?.signature_label || 'Authorised signatory', "Employee's signature"]);
  return doc.finish();
}

/** Generic tabular report. columns: [{ header, w, align }], rows: string[][] */
export async function reportPdf(settings, { title, subtitle, columns, rows, totals }) {
  const doc = await createDocument({ settings, title, landscape: columns.length > 6 });
  doc.header({ docTitle: title, docDate: date(new Date()), extra: subtitle ? [['Period', subtitle]] : [] });
  doc.table({ columns, rows, totals, fontSize: columns.length > 8 ? 7.5 : 8.5 });
  return doc.finish();
}

/** Runs a builder and downloads or prints the result. */
export async function outputPdf(builder, filename, mode = 'download') {
  const bytes = await builder();
  if (mode === 'print') printPdf(bytes);
  else downloadPdf(bytes, filename);
}
