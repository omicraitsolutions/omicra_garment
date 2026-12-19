import { useEffect, useMemo, useState } from 'react';
import { LuChevronRight, LuChevronLeft, LuSearch, LuPlay, LuLightbulb, LuTriangleAlert, LuX } from 'react-icons/lu';
import { PageHeader } from '../../components/ui';
import { useNavigate, useSearchParam } from '../../lib/router';
import { Shot } from './screens';

/*
 * The User guide. Each section has a stable id, used by the help icons on each page
 * (e.g. /guide?section=production). Content describes what the app does today.
 * Blocks: { p: 'paragraph' } | { ul: ['item', ...] } | { steps: ['step', ...] } | { table: [[term, meaning], ...] }
 */
export const GUIDE_SECTIONS = [
  {
    id: 'getting-started',
    title: 'Getting started',
    screen: 'Sign-in and every screen',
    blocks: [
      { p: 'Sign in with the email and password your owner gave you. The first person who signs up becomes the owner and is activated automatically.' },
      { p: 'Anyone who signs up later sees "Waiting for activation" until the owner activates them under Setup → Users & permissions. Choose a role and the screens and actions they can use are set by the role.' },
      { ul: [
        'Owner: can do everything, including Setup and user access.',
        'Manager: runs orders, production, people, inventory and payments. By default cannot change Setup or reverse money entries.',
        'Staff: records production and opens reports by default. Prices, rates, balances and the Finance menu are hidden.',
      ] },
      { p: 'Anything you cannot do is hidden or shows a permission message. The database checks permissions again on every action, so hiding a button is never the only protection.' },
      { p: 'Look for the small ? icon on page headers. It opens the section of this guide that explains that page.' },
    ],
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    screen: 'Dashboard (home)',
    blocks: [
      { ul: [
        'Active, overdue and due-this-week orders.',
        'The production pipeline: pieces awaiting cutting, with contractors, awaiting QC and ready.',
        'Balances: what customers still owe and what is payable to contractors and employees.',
        'Upcoming deadlines and fabrics that are low on stock.',
        'Recent activity and a six-month chart of receipts.',
      ] },
    ],
  },
  {
    id: 'orders',
    title: 'Orders and the new order wizard',
    screen: 'Orders → list, and Orders → New order',
    blocks: [
      { p: 'The order list shows cards or a table. Use the filters and search to find an order by number, customer or status. Open an order to see its tabs.' },
      { p: 'New order is a five-step wizard:' },
      { steps: [
        'Customer & dates: pick the customer, order date, production start and target (delivery) date. Dates are shown as DD/MM/YYYY.',
        'Garments & sizes: add each garment type from Setup. Choose a style and colour (only the ones set up for that garment), enter quantities by size, and add a custom size if needed. Every style and colour combination has its own price, so add a separate line for each variant. For a garment made to individual measurements, press Add custom measurement under the sizes: enter the person\'s name or reference and fill in the measurement fields set up for that garment. Add one entry for each person. Each entry counts as one piece and is produced separately from the standard sizes, and the order total adds both. A photo of the garment helps the team pick the right one. A grand total of pieces appears at the bottom.',
        'Fabric: for each garment, add the fabric, the default amount needed per piece, and any size-specific amounts (for example XL uses more). Add a note for each fabric that says where it is used, such as collar, sleeves or lining. The screen shows the estimated requirement and warns when stock is short.',
        'Pricing & payment: set the price for each garment line, add a discount, and add any number of extra charges with the + Add Charge button. Each charge needs an amount and a note that says what it is for, such as custom buttons, special finishing or design work. Record an advance if the customer has paid. For UPI, a QR code opens with the amount filled in. For bank transfer, the configured bank details are shown. Confirming an advance produces a receipt.',
        'Review: a summary of the customer, garments, fabric, prices, charges, discount, advance and total. Check it and create the order (ORD-number).',
      ] },
      { p: 'After production starts you can no longer change the garments or quantities. Use Add quantity to add a new lot, which goes through cutting on its own.' },
    ],
  },
  {
    id: 'order-overview',
    title: 'Order overview',
    screen: 'Orders → an order → Overview',
    blocks: [
      { p: 'The Overview tab shows where every garment is right now. For each garment and size you can see how many were ordered, cut, sent to contractors, allocated in-house, checked in QC, sent to rework, accepted and delivered.' },
      { ul: [
        'Stage: the step a lot is in, such as cutting, stitching, QC, distribution, finishing or delivery.',
        'Progress %: a weighted score of cut, stitched, accepted and delivered pieces.',
        'Shortages: pieces lost at cutting are shown so you can see why the next stage has fewer pieces than ordered.',
      ] },
      { p: 'The completion checklist lists what still blocks the order, for example "2 pieces pending with contractors" or "accepted pieces not confirmed as delivered". The order can only be completed when the checklist is empty.' },
    ],
  },
  {
    id: 'cutting',
    title: 'Cutting',
    screen: 'Orders → an order → Cutting',
    blocks: [
      { p: 'On Cutting, Distribution, Stitching, QC, Finishing and Delivery the left panel has two parts. Garment types lists standard-size garments (All, then one row per type). Custom measurements lists garments made to individual measurements (All, then one row per type, with the number of pieces). Each part is its own production line: choose a row and the whole tab shows, and works on, only those garments. Cutting, distribution, stitching, QC and delivery of custom pieces are recorded separately from the standard sizes. Every custom piece appears under the person\'s name, and the cutting and job-work challans print each person\'s measurements, so the cutting master and the contractor need no other screen.' },
      { ul: [
        'Issue fabric from stock to the order before cutting. The amount issued must cover the estimated requirement.',
        'Mark cutting complete: this is blocked until the issued fabric covers the requirement. The message says how much is short. Customer-supplied fabric must be received first.',
        'Reopen a cutting task if it was completed by mistake (a reason is required).',
        'Write off damaged cut pieces. These appear as a shortage in later stages.',
        'Cutting challan: produce a printed list of the order, garment, size and quantity to hand to the cutting master or worker.',
      ] },
    ],
  },
  {
    id: 'distribution',
    title: 'Distribution',
    screen: 'Orders → an order → Distribution',
    blocks: [
      { ul: [
        'Job-work challan: send cut pieces to a contractor or your own branch, size by size. You can print it as a PDF.',
        'Agreed rate and garment price: the agreed rate per piece for the contractor is shown next to the garment price from the order. Use it to decide the contractor payment, especially when no default rate is set.',
        'Rate pending: a challan without an agreed rate is marked. Set the rate before paying.',
        'Receive work: record the completed pieces returned by the contractor. Pieces that were lost are recorded as shortfall and are not payable.',
        'Allocation: assign stitching to an in-house employee instead of an external contractor. Both options are on this tab.',
        'Deadline warnings: orders and contractors near their target date are flagged, and you can send a WhatsApp reminder.',
        'Cancel challan: use when a challan was created by mistake. The pieces become available again. See "Cancel" below.',
      ] },
    ],
  },
  {
    id: 'stitching',
    title: 'Stitching',
    screen: 'Orders → an order → Stitching',
    blocks: [
      { p: 'The Stitching tab is split into clear sections:' },
      { ul: [
        'Contractor work: everything sent to external contractors, with assigned quantity, pending quantity and status. Use Receive work when the contractor returns garments.',
        'Allocated work: work given to an in-house employee, with their allocated quantity and completion status.',
        'In-house work (recorded directly): completed work recorded without a prior allocation.',
        'Combinations: a set of garments paid at one rate (for example a school set of shirt and trouser). When recording completed work, choose a combination. If the combination does not exist yet, create it on the spot from the garment types, with its rate.',
        'Shortages: pieces lost at cutting, shown after the main stages, so the reason for lower quantities is visible.',
      ] },
    ],
  },
  {
    id: 'qc-rework',
    title: 'QC and rework',
    screen: 'Orders → an order → QC / Rework',
    blocks: [
      { p: 'Record a QC check for the pieces received. Accepted, rework and rejected quantities must add up to the number checked. Rework pieces go back to the garment maker and return to QC once finished. The Production page shows the rework list across all orders.' },
    ],
  },
  {
    id: 'finishing',
    title: 'Finishing',
    screen: 'Orders → an order → Finishing',
    blocks: [
      { p: 'Finishing is the last step in the production workflow: ironing, packing and labelling. Close finishing & packaging when it is done. The order cannot be completed until it is closed.' },
    ],
  },
  {
    id: 'delivery',
    title: 'Delivery',
    screen: 'Orders → an order → Delivery',
    blocks: [
      { ul: [
        'Customer contact: the customer\'s name and phone are shown on this tab, so you can call before delivery.',
        'Create a delivery challan: records the pieces handed over, with receiver and vehicle details. You can print it as a PDF. Creating a challan does not mark the garments as delivered.',
        'Mark as delivered: use this once the garments have actually reached the customer. Only confirmed deliveries count when you complete the order.',
        'The status of each challan shows "Challan issued" until you mark it as delivered, then "Delivered".',
        'Cancel challan: use when a challan was created by mistake. See "Cancel" below.',
      ] },
    ],
  },
  {
    id: 'financials',
    title: 'Financials',
    screen: 'Orders → an order → Financials',
    blocks: [
      { ul: [
        'Summary: order amount, discount, extra charges, amount received and outstanding balance.',
        'Record a payment: choose the method and date. A receipt PDF is produced with the amount in words.',
        'Reverse: cancels a payment with an offsetting entry. Nothing is deleted, so the history stays complete.',
        'A cancelled order with an advance shows the advance as a refund due.',
      ] },
    ],
  },
  {
    id: 'activity',
    title: 'Activity',
    screen: 'Orders → an order → Activity',
    blocks: [
      { p: 'Every recorded action on the order, newest first: edits, cutting, distributions, receipts, QC, deliveries and payments.' },
    ],
  },
  {
    id: 'production',
    title: 'Production board',
    screen: 'Production',
    blocks: [
      { p: 'Shows garment progress across all orders by stage, the work with contractors, and the rework list. Use it to see what is waiting for whom, without opening each order.' },
    ],
  },
  {
    id: 'contractors',
    title: 'Contractors',
    screen: 'Contractors and a contractor profile',
    blocks: [
      { ul: [
        'List: every contractor, with the balance payable.',
        'Profile: rates per garment type, work history with challans, amounts payable, amounts paid and the outstanding balance.',
        'Send WhatsApp: opens a ready message to the contractor (see WhatsApp below).',
      ] },
    ],
  },
  {
    id: 'customers',
    title: 'Customers',
    screen: 'Customers and a customer profile',
    blocks: [
      { ul: [
        'List: every customer with their outstanding balance.',
        'Profile: details, orders with production progress, balances and receipts.',
        'Send WhatsApp: opens a ready message to the customer (see WhatsApp below).',
      ] },
    ],
  },
  {
    id: 'employees',
    title: 'Employees, rates and wages',
    screen: 'Employees and an employee profile',
    blocks: [
      { ul: [
        'Rates: piece rates per garment type. A change creates a new rate from that date, so past entries keep their old rate.',
        'Work entries: each entry is a payable batch of completed work. The pay breakdown shows combinations first, then the remaining pieces at the garment rate.',
        'Unpaid entries: select entries and use Pay selected. You can adjust part of an advance against them, and a voucher PDF is produced.',
      ] },
    ],
  },
  {
    id: 'inventory',
    title: 'Fabric inventory',
    screen: 'Fabric inventory and a fabric detail page',
    blocks: [
      { ul: [
        'Stock: current quantity of each fabric, with the reorder level and low-stock warnings.',
        'Stock ledger: every movement (purchase, issue, return, consumption, wastage, damage and correction). Stock is the sum of the ledger, never a typed-in number.',
        'Consumption by order: how much fabric each order used, compared with the estimate (variance).',
        'Purchase / addition, damage / wastage and physical stock correction are recorded from this page.',
      ] },
    ],
  },
  {
    id: 'finance',
    title: 'Finance',
    screen: 'Finance',
    blocks: [
      { ul: [
        'Customer receivables: what customers still owe, by customer.',
        'Contractor payables: what is due to contractors and what has been paid.',
        'Employee payables: unpaid wage entries.',
        'Transactions: every payment in and out, with reversals.',
      ] },
    ],
  },
  {
    id: 'reports',
    title: 'Reports',
    screen: 'Reports',
    blocks: [
      { p: 'Fourteen reports, including orders, garment progress and employee balances. Filter by date, status or party, then export to CSV or PDF.' },
    ],
  },
  {
    id: 'setup',
    title: 'Setup',
    screen: 'Setup (owner or users with Business setup permission)',
    blocks: [
      { ul: [
        'Business: name, address, GSTIN, logo, footer and terms printed on documents.',
        'Documents & numbering: the next number for orders, challans, receipts and vouchers.',
        'Garment types: each garment with its code, default size chart, styles (for example Round neck, Polo), colours (for example White, Sky blue), default fabric needed per piece for each fabric, and a default photo. Each style can also have its own optional image. Wherever a garment appears on an order (Overview, Cutting, Distribution, Stitching, QC, Delivery, Finishing) a small thumbnail is shown: the style image if it has one, otherwise the garment photo, otherwise a plain placeholder. Click a thumbnail to see it larger.',
        'Payments & UPI: the UPI ID and payee name used for QR codes, and the bank account details (account name, bank, account number, IFSC, branch) shown for bank transfers, plus any payment instructions.',
        'Custom measurements: inside a garment type, list the measurement fields for that garment (for example Chest, Waist, Shoulder for a shirt). You can rename, reorder and remove them. Orders only offer the fields set up for the garment being ordered.',
        'Size charts: the sizes used for each garment.',
        'Payment methods: the methods offered when recording payments (turn them on or off).',
        'Users & permissions: activate people, choose their role, and set what each role can do.',
      ] },
    ],
  },
  {
    id: 'whatsapp',
    title: 'WhatsApp messages',
    screen: 'Contractor and customer profiles, and order tabs',
    blocks: [
      { p: 'The Send WhatsApp menu opens WhatsApp with a ready message filled in. You check it and tap Send. Nothing is sent automatically, and no WhatsApp account or paid service is needed. The contact needs a mobile number on their record.' },
      { ul: [
        'Contractors: new work assigned, deadline approaching, completed work received, and a thank-you when the work is complete.',
        'Customers: order created, delivery challan generated (attach the challan PDF yourself), order ready for delivery, order delivered, order completed, and a thank-you after completion.',
      ] },
    ],
  },
  {
    id: 'cancel-explained',
    title: 'What "Cancel" means',
    screen: 'Wherever a challan, receipt, work entry or delivery is cancelled',
    blocks: [
      { p: 'Older versions of the app said "Void". It now says "Cancel" because the meaning is clearer. It has the same effect.' },
      { ul: [
        'What it does: marks one record as cancelled and asks for a reason. The record stays in history, marked cancelled, so you can always see what happened. Nothing is deleted.',
        'Challan (distribution): the pieces become available again for another challan.',
        'Contractor receipt: blocked once those pieces have passed QC, because they are already in production.',
        'Work entry: only unpaid entries whose pieces have not been through QC can be cancelled.',
        'Delivery challan: cancel it if it was created by mistake.',
        'Orders: a whole order can be cancelled before cutting (orders.cancel_delete permission), and an order created by mistake can be deleted by the owner.',
        'Why it exists: a record that was created in error must be corrected without losing the audit trail. Use Reverse for payments; use Cancel for production records.',
      ] },
    ],
  },
  {
    id: 'glossary',
    title: 'Glossary: buttons and what they do',
    screen: 'Across the app',
    blocks: [
      { table: [
        ['New order', 'Starts the five-step order wizard.'],
        ['Add quantity', 'Adds a new lot to an order after production has started.'],
        ['Issue fabric', 'Moves fabric from stock to an order.'],
        ['Mark cutting complete', 'Confirms cutting for a lot. Blocked until the fabric covers the requirement.'],
        ['Reopen cutting task', 'Undoes a completed cutting task (reason required).'],
        ['Write off damaged cut pieces', 'Records cut pieces that cannot be used, as a shortage.'],
        ['Cutting challan', 'Prints the cutting list for a cutting master or worker.'],
        ['Distribute / job-work challan', 'Sends pieces to a contractor or branch.'],
        ['Set agreed rate', 'Sets the rate per piece for a challan that has none.'],
        ['Receive work', 'Records completed pieces returned by a contractor.'],
        ['Allocate', 'Gives stitching to an in-house employee.'],
        ['Record completed work', 'Records stitched pieces for pay (in-house work entry).'],
        ['Create combination', 'Adds a new set of garments with one rate, while recording work.'],
        ['Record QC', 'Splits checked pieces into accepted, rework and rejected.'],
        ['Finishing closed', 'Marks finishing and packaging as done.'],
        ['Create delivery challan', 'Records pieces handed over to the customer and produces the PDF.'],
        ['Mark as delivered', 'Confirms the garments reached the customer.'],
        ['Complete order', 'Closes the order once the checklist is clear.'],
        ['Record payment', 'Records a payment from a customer, to a contractor or to an employee.'],
        ['Reverse', 'Cancels a payment with an offsetting entry. Nothing is deleted.'],
        ['Pay selected', 'Pays the chosen employee wage entries.'],
        ['Cancel challan / receipt / entry / delivery', 'Marks a mistaken record as cancelled, with a reason. See "What Cancel means".'],
        ['Send WhatsApp', 'Opens WhatsApp with a ready message. You tap Send.'],
        ['Download PDF / voucher / challan', 'Produces a printable document.'],
        ['Export CSV / PDF', 'Exports a report.'],
        ['Activate', 'Lets a new user sign in with their role.'],
        ['?', 'Opens this guide at the section for the page you are on.'],
      ] },
    ],
  },
];


/* ---- Extras layered on the content above: groups, lead text, screens, tips and tours ---- */
const GROUPS = [
  { name: 'Basics', ids: ['getting-started', 'dashboard'] },
  { name: 'Orders and production', ids: ['orders', 'order-overview', 'cutting', 'distribution', 'stitching', 'qc-rework', 'finishing', 'delivery', 'financials', 'activity'] },
  { name: 'People and money', ids: ['production', 'contractors', 'customers', 'employees', 'inventory', 'finance', 'reports'] },
  { name: 'Setup and tips', ids: ['setup', 'whatsapp', 'cancel-explained', 'glossary'] },
];

const JOURNEY = [
  ['orders', 'Order'], ['cutting', 'Cutting'], ['distribution', 'Distribution'], ['stitching', 'Stitching'],
  ['qc-rework', 'QC'], ['finishing', 'Finishing'], ['delivery', 'Delivery'], ['financials', 'Payment'],
];

const EXTRAS = {
  'getting-started': { lead: 'Sign in, learn what your role can do, and take the 1-minute tour.', tour: { to: '/?tour=welcome', label: 'Take the welcome tour' },
    tip: 'Press "Page tour" at the top of any page for a short walkthrough of that page.' },
  dashboard: { lead: 'Your day at a glance: what is late, what is due and where the money stands.', shots: ['dashboard'], tour: { to: '/?tour=welcome', label: 'Tour the dashboard and menu' } },
  orders: { lead: 'Create an order in five steps. Everything later in production starts from what you enter here.', shots: ['new-order', 'new-order-payment'],
    tour: { to: '/orders/new?tour=neworder', label: 'Walk through a new order' },
    warn: 'After production starts you cannot change garments or quantities. Use Add quantity for more.' },
  'order-overview': { lead: 'One screen that tells you where every piece is and what is stopping the order from being completed.', shots: ['overview'], tour: { to: '/orders', label: 'Open Orders, then press Page tour inside an order' } },
  cutting: { lead: 'Issue fabric, cut, and hand the cutting master a printed list.', shots: ['cutting'], warn: 'Cutting cannot be marked complete until the fabric issued covers the requirement.' },
  distribution: { lead: 'Send cut pieces to contractors or your own employees, with the customer price beside the contractor rate.', shots: ['distribution'] },
  stitching: { lead: 'Contractor work, allocated work and directly recorded in-house work, in that order.', shots: ['stitching'], tip: 'Create a combination while recording work if the set you need does not exist yet.' },
  delivery: { lead: 'Issue a challan, then confirm delivery only when the customer really has the garments.', shots: ['delivery', 'whatsapp'], warn: 'Creating a challan does not mean delivered. Press Mark as delivered afterwards.' },
  setup: { lead: 'Configure garment types, styles, colours, photos, payment details and users.', shots: ['setup-garments'], tip: 'A style image wins over the garment photo. With neither, a plain placeholder is shown.' },
  whatsapp: { lead: 'Ready-made messages that open in WhatsApp. You check and press Send.', shots: ['whatsapp'] },
};

const textOf = (s) => [s.title, s.screen, EXTRAS[s.id]?.lead || '', ...s.blocks.flatMap((b) => [b.p || '', ...(b.ul || []), ...(b.steps || []), ...(b.table || []).flat()])].join(' ').toLowerCase();

function Callout({ kind, children }) {
  const warn = kind === 'warn';
  const Icon = warn ? LuTriangleAlert : LuLightbulb;
  return (
    <div className={`flex gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm leading-relaxed ${warn ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-sky-200 bg-sky-50 text-sky-900'}`}>
      <Icon className="mt-0.5 size-4 shrink-0" /><span><b>{warn ? 'Remember: ' : 'Tip: '}</b>{children}</span>
    </div>
  );
}

function Blocks({ blocks }) {
  return blocks.map((b, i) => {
    if (b.p) return <p key={i} className="text-sm leading-relaxed text-slate-700">{b.p}</p>;
    if (b.ul) {
      return (
        <ul key={i} className="ml-5 list-disc space-y-1.5 text-sm leading-relaxed text-slate-700">
          {b.ul.map((x) => <li key={x}>{x}</li>)}
        </ul>
      );
    }
    if (b.steps) {
      return (
        <ol key={i} className="space-y-2.5 text-sm leading-relaxed text-slate-700">
          {b.steps.map((x, n) => (
            <li key={x} className="flex gap-3">
              <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-navy-900 text-xs font-semibold text-white">{n + 1}</span>
              <span>{x}</span>
            </li>
          ))}
        </ol>
      );
    }
    if (b.table) {
      return (
        <div key={i} className="overflow-hidden rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-3 py-2 font-semibold">Button</th><th className="px-3 py-2 font-semibold">What it does</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {b.table.map(([term, meaning]) => (
                <tr key={term}><td className="px-3 py-2 align-top font-medium text-slate-900">{term}</td><td className="px-3 py-2 text-slate-700">{meaning}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    return null;
  });
}

export default function UserGuide() {
  const [section, setSection] = useSearchParam('section', '');
  const [q, setQ] = useState('');
  const navigate = useNavigate();

  const query = q.trim().toLowerCase();
  const visible = useMemo(() => GUIDE_SECTIONS.filter((s) => !query || textOf(s).includes(query)), [query]);
  const order = GUIDE_SECTIONS.map((s) => s.id);

  useEffect(() => {
    if (!section) return;
    const el = document.getElementById(section);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [section]);

  const go = (id) => { setQ(''); setSection(id); setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); };

  return (
    <div>
      <PageHeader title="User guide" subtitle="Learn the app by screen, with annotated pictures and guided tours." />

      <div className="mb-6 overflow-hidden rounded-2xl bg-navy-900 p-5 text-white sm:p-7">
        <h2 className="text-xl font-semibold sm:text-2xl">New here? Start with a 1-minute tour.</h2>
        <p className="mt-1 max-w-2xl text-sm text-navy-100/90">The tour points at the real buttons on the real screen. You can also open a page and press <b>Page tour</b> in its header at any time.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate('/?tour=welcome')} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-sm font-semibold text-navy-900 hover:bg-amber-300"><LuPlay className="size-4" />Welcome tour</button>
          <button type="button" onClick={() => navigate('/orders/new?tour=neworder')} className="rounded-lg border border-white/30 px-3.5 py-2 text-sm font-medium hover:bg-white/10">Creating an order</button>
          <button type="button" onClick={() => navigate('/orders?tour=orders')} className="rounded-lg border border-white/30 px-3.5 py-2 text-sm font-medium hover:bg-white/10">Finding orders</button>
        </div>
        <div className="relative mt-5 max-w-xl">
          <LuSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the guide: challan, UPI, shortage, WhatsApp"
            aria-label="Search the guide" className="w-full rounded-lg border-0 bg-white py-2.5 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400" />
          {q && <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"><LuX className="size-4" /></button>}
        </div>
      </div>

      {!query && (
        <div className="mb-6 rounded-xl border border-line bg-white p-4 shadow-sm">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">The life of an order. Click a stage.</p>
          <ol className="flex flex-wrap items-center gap-y-2">
            {JOURNEY.map(([id, label], i) => (
              <li key={id} className="flex items-center">
                <button type="button" onClick={() => go(id)} className="flex items-center gap-2 rounded-full border border-slate-200 bg-surface px-3 py-1.5 text-sm font-medium text-slate-700 hover:border-navy-900 hover:text-navy-900">
                  <span className="grid size-5 place-items-center rounded-full bg-navy-900 text-[11px] text-white">{i + 1}</span>{label}
                </button>
                {i < JOURNEY.length - 1 && <LuChevronRight className="mx-1 size-4 text-slate-300" />}
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Guide contents" className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
          {GROUPS.map((g) => {
            const items = g.ids.map((id) => GUIDE_SECTIONS.find((s) => s.id === id)).filter((s) => s && visible.includes(s));
            if (!items.length) return null;
            return (
              <div key={g.name} className="mb-4">
                <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{g.name}</p>
                <ul className="space-y-0.5 text-sm">
                  {items.map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => go(s.id)}
                        className={`flex w-full items-center rounded-md px-2.5 py-1.5 text-left hover:bg-surface ${section === s.id ? 'bg-navy-50 font-medium text-navy-900' : 'text-slate-600'}`}>
                        {s.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="space-y-6">
          {query && <p className="text-sm text-slate-500">{visible.length ? `${visible.length} section${visible.length === 1 ? '' : 's'} match "${q.trim()}"` : `Nothing matches "${q.trim()}". Try a shorter word.`}</p>}
          {visible.map((s) => {
            const x = EXTRAS[s.id] || {};
            const idx = order.indexOf(s.id);
            const prev = GUIDE_SECTIONS[idx - 1];
            const next = GUIDE_SECTIONS[idx + 1];
            return (
              <section key={s.id} id={s.id} className="scroll-mt-20 rounded-xl border border-line bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h2 className="text-lg font-semibold text-slate-900">{idx + 1}. {s.title}</h2>
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs text-slate-500"><LuChevronRight className="size-3" />{s.screen}</span>
                </div>
                {x.lead && <p className="mb-4 text-[15px] text-slate-600">{x.lead}</p>}
                <div className="space-y-4">
                  {(x.shots || []).map((id) => <Shot key={id} id={id} />)}
                  <Blocks blocks={s.blocks} />
                  {x.tip && <Callout kind="tip">{x.tip}</Callout>}
                  {x.warn && <Callout kind="warn">{x.warn}</Callout>}
                  {x.tour && (
                    <button type="button" onClick={() => navigate(x.tour.to)} className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-navy-800">
                      <LuPlay className="size-4" />{x.tour.label}
                    </button>
                  )}
                </div>
                {!query && (
                  <div className="mt-5 flex justify-between gap-3 border-t border-line pt-3 text-sm">
                    {prev ? <button type="button" onClick={() => go(prev.id)} className="inline-flex items-center gap-1 text-slate-500 hover:text-navy-900"><LuChevronLeft className="size-4" />{prev.title}</button> : <span />}
                    {next ? <button type="button" onClick={() => go(next.id)} className="inline-flex items-center gap-1 text-slate-500 hover:text-navy-900">{next.title}<LuChevronRight className="size-4" /></button> : <span />}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
