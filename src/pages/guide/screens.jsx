import { useState } from 'react';

/*
 * Annotated screens for the User guide.
 *
 * Every screen is drawn here in the app's own colours, so the guide works without any image files.
 * To use a real screenshot instead, save it as  public/guide/<id>.png  (for example public/guide/cutting.png).
 * It is picked up automatically and replaces the drawing. The numbered legend stays the same.
 */

const cx = (...a) => a.filter(Boolean).join(' ');

/** Numbered marker that points at a part of the screen. */
function Pin({ n, className }) {
  return (
    <span className={cx('absolute z-10 grid size-[18px] place-items-center rounded-full bg-amber-500 text-[10px] font-bold text-white shadow ring-2 ring-white', className)}>{n}</span>
  );
}
/** Wrapper that carries a Pin at its top-left corner. */
function P({ n, children, className, pin = '-left-2 -top-2' }) {
  return <div className={cx('relative', className)}><Pin n={n} className={pin} />{children}</div>;
}
const Chip = ({ tone = 'gray', children }) => (
  <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium', {
    gray: 'bg-slate-100 text-slate-600', green: 'bg-emerald-50 text-emerald-700', amber: 'bg-amber-50 text-amber-700',
    red: 'bg-rose-50 text-rose-700', blue: 'bg-sky-50 text-sky-700', violet: 'bg-violet-50 text-violet-700',
  }[tone])}>{children}</span>
);
const Btn = ({ primary, children }) => (
  <span className={cx('inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-medium', primary ? 'bg-navy-900 text-white' : 'border border-slate-300 bg-white text-slate-700')}>{children}</span>
);
const Line = ({ w = 'w-full' }) => <span className={cx('block h-1.5 rounded bg-slate-200', w)} />;
const Card = ({ title, right, children, className }) => (
  <div className={cx('rounded-lg border border-slate-200 bg-white', className)}>
    {(title || right) && <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2"><b className="text-[11px] text-slate-800">{title}</b>{right}</div>}
    <div className="p-3">{children}</div>
  </div>
);
/** Garment thumbnail placeholder (a shirt shape). */
const Thumb = ({ tone = 'bg-sky-100' }) => (
  <span className={cx('grid size-8 shrink-0 place-items-center rounded border border-slate-200', tone)}>
    <svg viewBox="0 0 24 24" className="size-5 text-slate-500" fill="currentColor"><path d="M8 3 3 6l2 4 2-1v11h10V9l2 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.500 4.500 8 3Z" opacity=".55" /></svg>
  </span>
);
const Tab = ({ children, on }) => <span className={cx('border-b-2 px-2 py-1.5 text-[10.5px] font-medium', on ? 'border-navy-900 text-navy-900' : 'border-transparent text-slate-400')}>{children}</span>;

/** The window the screens sit in: address bar, sidebar, content. */
function Window({ path, active = 'Orders', children }) {
  const items = ['Dashboard', 'Orders', 'Production', 'Fabric', 'Customers', 'Setup'];
  return (
    <div className="overflow-hidden rounded-xl border border-slate-300 bg-white shadow-lg">
      <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-100 px-3 py-1.5">
        <span className="size-2 rounded-full bg-rose-300" /><span className="size-2 rounded-full bg-amber-300" /><span className="size-2 rounded-full bg-emerald-300" />
        <span className="ml-2 truncate rounded bg-white px-2 py-0.5 text-[10px] text-slate-500">{path}</span>
      </div>
      <div className="flex min-h-[250px]">
        <div className="hidden w-24 shrink-0 space-y-0.5 border-r border-slate-200 bg-slate-50 p-2 sm:block">
          {items.map((x) => <div key={x} className={cx('rounded px-2 py-1 text-[10px]', x === active ? 'bg-white font-semibold text-navy-900 ring-1 ring-slate-200' : 'text-slate-500')}>{x}</div>)}
        </div>
        <div className="min-w-0 flex-1 space-y-3 bg-white p-3 sm:p-4">{children}</div>
      </div>
    </div>
  );
}
const Head = ({ title, children }) => <div className="flex items-center justify-between gap-2"><b className="text-sm text-slate-900">{title}</b><div className="flex items-center gap-1.5">{children}</div></div>;
const OrderTabs = ({ on }) => (
  <div className="flex gap-0.5 overflow-hidden border-b border-slate-200">{['Overview', 'Cutting', 'Distribution', 'Stitching', 'QC', 'Delivery', 'Finishing'].map((t) => <Tab key={t} on={t === on}>{t}</Tab>)}</div>
);

/* ------------------------------------------------------------------ screens */
export const SCREENS = {
  dashboard: {
    title: 'Dashboard', path: 'garment.app / Dashboard',
    legend: ['Key numbers: active, overdue and due-this-week orders.', 'The production pipeline: pieces waiting for cutting, with contractors, waiting for QC and ready.', 'Upcoming deadlines, so nothing is missed.'],
    render: () => (
      <Window path="Dashboard" active="Dashboard">
        <Head title="Good morning, Rajesh"><Btn primary>+ New order</Btn></Head>
        <P n={1}><div className="grid grid-cols-3 gap-2">{[['Active', '12'], ['Overdue', '2'], ['Due this week', '4']].map(([a, b]) => <Card key={a}><p className="text-[10px] text-slate-500">{a}</p><p className="text-lg font-semibold text-slate-900">{b}</p></Card>)}</div></P>
        <div className="grid gap-2 sm:grid-cols-2">
          <P n={2}><Card title="Production pipeline"><div className="flex h-3 overflow-hidden rounded"><span className="w-1/5 bg-slate-300" /><span className="w-2/5 bg-sky-400" /><span className="w-1/5 bg-amber-400" /><span className="w-1/5 bg-emerald-400" /></div><div className="mt-2 flex gap-2 text-[9px] text-slate-500"><span>Cutting</span><span>Contractors</span><span>QC</span><span>Ready</span></div></Card></P>
          <P n={3}><Card title="Deadlines"><div className="space-y-2"><Line /><Line w="w-4/5" /><Line w="w-3/5" /></div></Card></P>
        </div>
      </Window>
    ),
  },
  'new-order': {
    title: 'New order: garments and sizes', path: 'garment.app / Orders / New order',
    legend: ['The steps. You can go back to any step you have reached.', 'Garment type, then Style and Colour. The image is the style image, or the garment photo if the style has none. Each style and colour combination is its own line with its own price.', 'A running total of pieces and amount for everything you added.', 'Next moves on; Review comes last.'],
    render: () => (
      <Window path="Orders / New order">
        <Head title="New order"><span className="rounded-full border border-slate-300 px-2 py-0.5 text-[9px] text-slate-500">Page tour</span></Head>
        <P n={1}><div className="flex gap-1 text-[10px]">{['Customer', 'Garments', 'Fabric', 'Pricing', 'Review'].map((s, i) => <span key={s} className={cx('flex-1 border-t-2 pt-1', i === 1 ? 'border-navy-900 font-semibold text-navy-900' : 'border-slate-200 text-slate-400')}>{i + 1}. {s}</span>)}</div></P>
        <P n={2}><Card><div className="flex gap-3"><Thumb /><div className="grid flex-1 grid-cols-3 gap-2 text-[10px]">{[['Garment', 'Shirt'], ['Style', 'Polo'], ['Colour', 'White']].map(([a, b]) => <div key={a}><p className="text-slate-500">{a}</p><div className="mt-0.5 rounded border border-slate-300 px-2 py-1 text-slate-800">{b}</div></div>)}</div></div></Card></P>
        <div className="flex items-end justify-between gap-2">
          <P n={3} className="flex-1"><Card><div className="flex justify-between text-[11px]"><span className="text-slate-500">Shirt · Polo · White</span><b>45 pcs</b></div><div className="mt-1 flex justify-between text-[11px]"><span className="text-slate-500">Total</span><b>102 pcs · ₹31,640</b></div></Card></P>
          <P n={4}><Btn primary>Next</Btn></P>
        </div>
      </Window>
    ),
  },
  'new-order-payment': {
    title: 'New order: pricing and payment', path: 'garment.app / Orders / New order / Pricing',
    legend: ['Add as many extra charges as you need. Each one has an amount and a note saying what it is for.', 'Choose UPI to show a QR code with the amount already filled in.', 'Choose Bank transfer to show your bank details. Both come from Setup.'],
    render: () => (
      <Window path="Orders / New order / Pricing & payment">
        <P n={1}><Card title="Additional charges" right={<Btn>+ Add charge</Btn>}><div className="space-y-1.5 text-[10.5px]">{[['₹150', 'Custom buttons'], ['₹200', 'Special finishing']].map(([a, b]) => <div key={b} className="flex gap-2"><span className="w-14 rounded border border-slate-300 px-1.5 py-0.5">{a}</span><span className="flex-1 rounded border border-slate-300 px-1.5 py-0.5 text-slate-600">{b}</span></div>)}</div></Card></P>
        <div className="grid gap-2 sm:grid-cols-2">
          <P n={2}><Card title="Advance by UPI"><div className="flex items-center gap-3"><div className="grid size-16 shrink-0 grid-cols-5 gap-px bg-white p-0.5 ring-1 ring-slate-300">{Array.from({ length: 25 }, (_, i) => <span key={i} className={[0, 1, 3, 4, 5, 7, 9, 10, 12, 14, 15, 19, 20, 21, 23, 24].includes(i) ? 'bg-slate-900' : 'bg-white'} />)}</div><div className="text-[10px] text-slate-600"><p>Pay ₹5,000</p><p className="text-slate-400">omicra.demo@upi</p></div></div></Card></P>
          <P n={3}><Card title="Bank transfer"><div className="space-y-1 text-[10px] text-slate-600"><p>Demo Bank, Solapur</p><p>A/c 0000 0000 0000</p><p>IFSC DEMO0000001</p></div></Card></P>
        </div>
      </Window>
    ),
  },
  overview: {
    title: 'Order overview', path: 'garment.app / Orders / ORD-0001',
    legend: ['Order number, customer and status. The ? icon opens the guide, Page tour starts a walkthrough.', 'The tabs follow the work from cutting to delivery. Finishing is the last stage.', 'Where the pieces are now: how many are in each phase and what that means.'],
    render: () => (
      <Window path="Orders / ORD-0001">
        <P n={1}><Head title="ORD-0001"><Chip tone="blue">In production</Chip></Head></P>
        <P n={2}><OrderTabs on="Overview" /></P>
        <P n={3}><Card title="Where the pieces are now"><div className="space-y-1.5 text-[10.5px]">{[['Cutting', '20', 'gray'], ['With contractors', '45', 'blue'], ['Awaiting QC', '12', 'amber'], ['Ready to deliver', '25', 'green']].map(([a, b, t]) => <div key={a} className="flex items-center justify-between"><span>{a}</span><Chip tone={t}>{b} pcs</Chip></div>)}</div></Card></P>
      </Window>
    ),
  },
  cutting: {
    title: 'Cutting', path: 'garment.app / Orders / ORD-0001 / Cutting',
    legend: ['The garment image sits beside the garment name and stage. Click it to enlarge.', 'Fabric needed and fabric issued. Cutting cannot be completed until enough fabric is issued.', 'Mark complete, once the fabric is issued.', 'Cutting challan: a printout for the cutting master with sizes and quantities.'],
    render: () => (
      <Window path="Orders / ORD-0001 / Cutting">
        <OrderTabs on="Cutting" />
        <Card>
          <P n={1}><div className="flex items-center gap-2"><Thumb /><b className="text-[12px]">Shirt</b><span className="text-[10px] text-slate-500">Polo · White</span><Chip tone="amber">Awaiting cutting</Chip></div></P>
          <P n={2} className="mt-3"><div className="rounded border border-slate-200 p-2 text-[10.5px]"><div className="flex justify-between"><span>Cotton Poplin · body and sleeves</span><span className="text-slate-500">Needed 54 m</span></div><div className="mt-1.5 h-1.5 rounded bg-slate-200"><span className="block h-1.5 w-2/3 rounded bg-amber-400" /></div><p className="mt-1 text-[9.5px] text-amber-700">36 m of 54 m issued</p></div></P>
          <div className="mt-3 flex gap-2"><P n={3}><Btn primary>Mark complete</Btn></P><P n={4}><Btn>Cutting challan</Btn></P></div>
        </Card>
      </Window>
    ),
  },
  distribution: {
    title: 'Distribution', path: 'garment.app / Orders / ORD-0001 / Distribution',
    legend: ['Customer price for the garment, shown next to the agreed rate per piece, so you can set the contractor rate with the margin in view.', 'Distribute: give cut pieces to an outside contractor on a challan.', 'Allocate in-house: give the pieces to your own employees instead.', 'A deadline warning appears when the order is due within 3 days.'],
    render: () => (
      <Window path="Orders / ORD-0001 / Distribution">
        <OrderTabs on="Distribution" />
        <P n={4}><div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10.5px] text-amber-800">Deadline in 2 days. 45 pieces are still with contractors.</div></P>
        <Card>
          <div className="flex items-center gap-2"><Thumb /><b className="text-[12px]">Shirt</b><span className="text-[10px] text-slate-500">Polo · White</span></div>
          <P n={1} className="mt-3"><div className="flex gap-4 text-[10.5px]"><span>Customer price <b>₹360</b></span><span>Agreed rate per piece <span className="rounded border border-slate-300 px-1.5 py-0.5">₹45</span></span></div></P>
          <div className="mt-3 flex gap-2"><P n={2}><Btn primary>Distribute</Btn></P><P n={3}><Btn>Allocate in-house</Btn></P></div>
        </Card>
      </Window>
    ),
  },
  stitching: {
    title: 'Stitching', path: 'garment.app / Orders / ORD-0001 / Stitching',
    legend: ['Contractor work: what was given out, what is pending, and Receive work when garments come back.', 'Allocated work: pieces given to in-house employees and how many they have finished.', 'In-house work recorded directly: finished work entered without an allocation.'],
    render: () => (
      <Window path="Orders / ORD-0001 / Stitching">
        <OrderTabs on="Stitching" />
        <P n={1}><Card title="A. Contractor work" right={<Btn>Receive work</Btn>}><div className="space-y-1.5"><Line /><Line w="w-3/4" /></div></Card></P>
        <P n={2}><Card title="B. Allocated work"><div className="space-y-1.5"><Line w="w-5/6" /><Line w="w-2/3" /></div></Card></P>
        <P n={3}><Card title="C. In-house work recorded directly"><div className="space-y-1.5"><Line w="w-4/5" /></div></Card></P>
      </Window>
    ),
  },
  delivery: {
    title: 'Delivery', path: 'garment.app / Orders / ORD-0001 / Delivery',
    legend: ['The customer\'s contact details, so you can call before delivery.', 'The challan status: Challan issued until the garments really reach the customer.', 'Mark as delivered: press it after the customer has received the garments.', 'Send WhatsApp: a ready-made message, such as the challan details or a delivered message.'],
    render: () => (
      <Window path="Orders / ORD-0001 / Delivery">
        <OrderTabs on="Delivery" />
        <P n={1}><Card><p className="text-[11px] font-semibold">Edge Case Test Co</p><p className="text-[10px] text-slate-500">Meera Iyer · 98000 00999 · Pune</p></Card></P>
        <Card>
          <div className="flex items-center justify-between"><b className="text-[11px]">DC-0001 · 30 pieces</b><P n={2}><Chip tone="amber">Challan issued</Chip></P></div>
          <div className="mt-3 flex gap-2"><P n={3}><Btn primary>Mark as delivered</Btn></P><P n={4}><Btn>Send WhatsApp</Btn></P></div>
        </Card>
      </Window>
    ),
  },
  whatsapp: {
    title: 'WhatsApp messages', path: 'garment.app / Orders / ORD-0001 / Delivery',
    legend: ['Press Send WhatsApp to see the messages that fit this screen.', 'Choose one. WhatsApp opens with the message already written. Nothing is sent until you press Send in WhatsApp.'],
    render: () => (
      <Window path="Orders / ORD-0001 / Delivery">
        <OrderTabs on="Delivery" />
        <div className="flex justify-end"><P n={1}><span className="inline-flex items-center rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">Send WhatsApp</span></P></div>
        <div className="ml-auto w-48"><P n={2}><div className="rounded-lg border border-slate-200 bg-white py-1 text-[11px] shadow-lg">{['Challan generated', 'Delivered', 'Thank you'].map((x) => <div key={x} className="px-3 py-1.5 text-slate-700">{x}</div>)}</div></P></div>
      </Window>
    ),
  },
  'setup-garments': {
    title: 'Setup: garment types', path: 'garment.app / Setup / Garment types',
    legend: ['The default photo for the garment. It is shown wherever a style has no image of its own.', 'Styles, each with an optional image of its own.', 'Colours that can be chosen when creating an order.', 'Default fabric needed per piece, filled in on new orders.'],
    render: () => (
      <Window path="Setup / Garment types / Shirt" active="Setup">
        <P n={1}><Card><div className="flex items-center gap-3"><Thumb /><div><p className="text-[11px] font-semibold">Default photo</p><p className="text-[10px] text-slate-500">Used when a style has no image</p></div><span className="ml-auto"><Btn>Upload photo</Btn></span></div></Card></P>
        <P n={2}><Card title="Styles">{[['Round neck', 'Uses the garment image'], ['Polo', 'Own image']].map(([a, b]) => <div key={a} className="flex items-center gap-2 py-1"><Thumb tone={a === 'Polo' ? 'bg-amber-100' : 'bg-sky-100'} /><div className="flex-1 text-[10.5px]"><b>{a}</b><span className="block text-slate-500">{b}</span></div><Btn>Add image</Btn></div>)}</Card></P>
        <div className="grid grid-cols-2 gap-2">
          <P n={3}><Card title="Colours"><div className="flex flex-wrap gap-1"><Chip>White</Chip><Chip>Sky blue</Chip><Chip>Navy</Chip></div></Card></P>
          <P n={4}><Card title="Default fabric"><p className="text-[10.5px] text-slate-600">Cotton Poplin · 1.2 m · body and sleeves</p></Card></P>
        </div>
      </Window>
    ),
  },
};

/** One illustrated screen with its numbered legend. A real screenshot at public/guide/<id>.png replaces the drawing. */
export function Shot({ id }) {
  const s = SCREENS[id];
  const [real, setReal] = useState(false);
  if (!s) return null;
  return (
    <figure className="my-1">
      <img src={`/guide/${id}.png`} alt={s.title} onLoad={() => setReal(true)} onError={() => setReal(false)}
        className={cx('w-full rounded-xl border border-slate-300 shadow-lg', real ? 'block' : 'hidden')} />
      {!real && s.render()}
      <figcaption className="mt-3">
        <p className="text-xs font-semibold text-slate-800">{s.title}</p>
        <ol className="mt-1.5 space-y-1.5">
          {s.legend.map((t, i) => (
            <li key={i} className="flex gap-2 text-[13px] leading-snug text-slate-700">
              <span className="mt-px grid size-[18px] shrink-0 place-items-center rounded-full bg-amber-500 text-[10px] font-bold text-white">{i + 1}</span>{t}
            </li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}
