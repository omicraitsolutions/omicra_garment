/*
 * Guided tours. A step highlights the element marked data-tour="<target>" on the real screen.
 * If that element is not on screen (other role, small screen, empty page) the step is shown
 * as a centred card instead, so a tour never breaks.
 * `path`: the page the tour starts on (the tour host opens it first). Omit to run on the current page.
 * `guide`: the User guide section that explains the page in full.
 */
export const TOURS = {
  welcome: {
    title: 'Welcome to Omicra Garment',
    path: '/',
    guide: 'getting-started',
    steps: [
      { title: 'Welcome', body: 'This 1-minute tour shows where everything is. You can leave at any time and restart it from the User guide.' },
      { target: 'nav-orders', title: 'Orders', body: 'Every customer order lives here. Create an order, then follow it through cutting, stitching, QC, finishing and delivery.' },
      { target: 'nav-production', title: 'Production board', body: 'See all running orders and which stage each one is in. Good for the morning check.' },
      { target: 'nav-inventory', title: 'Fabric inventory', body: 'Fabric stock, purchases, issues to cutting and returns, with a full ledger.' },
      { target: 'nav-people', title: 'Customers, contractors and employees', body: 'Contact details, rates, balances and payments for each person. WhatsApp messages can be sent from their profiles.' },
      { target: 'nav-business', title: 'Finance, Reports and Setup', body: 'Money in and out, reports, and business settings: garment types, UPI and bank details, users and permissions. You only see what your role allows.' },
      { target: 'nav-guide', title: 'User guide', body: 'Open it any time. Look for the small ? icon on page headers; it opens the matching part of the guide.' },
    ],
  },
  orders: {
    title: 'Orders list',
    path: '/orders',
    guide: 'orders',
    steps: [
      { target: 'new-order-btn', title: 'Create an order', body: 'Start here. The wizard asks for the customer, garments, fabric, pricing and the advance, then shows a review before saving.' },
      { title: 'Open an order', body: 'Click any order to see its tabs. Once you are inside an order, press "Page tour" at the top for a walkthrough of the tabs.' },
    ],
  },
  neworder: {
    title: 'Creating an order',
    path: '/orders/new',
    guide: 'orders',
    steps: [
      { target: 'order-steps', title: 'Step by step', body: 'Customer & dates, Garments & sizes, Fabric, Pricing & payment, then Review. You can go back to any step you have already reached.' },
      { title: 'Garments & sizes', body: 'Pick a garment type, then its style and colour. Each style and colour combination is a separate line with its own price. The garment photo shows next to the line, and a summary below totals the pieces.' },
      { title: 'Fabric', body: 'Fabric rows fill in from the garment type defaults. Add a note for each row, such as collar, sleeves or lining.' },
      { title: 'Pricing & payment', body: 'Add several extra charges with + Add charge, each with a note. For an advance by UPI you can show a QR code with the amount filled in; for bank transfer your bank details are shown. Set both in Setup.' },
      { title: 'Review', body: 'A clear summary of the whole order. After saving you can download the advance receipt.' },
    ],
  },
  order: {
    title: 'Inside an order',
    guide: 'order-overview',
    steps: [
      { target: 'order-tabs', title: 'The order follows these tabs', body: 'Overview, Cutting, Distribution, Stitching, QC / Rework, Delivery, Finishing, then Financials and Activity. Finishing is the last production stage.' },
      { target: 'order-where', title: 'Where the pieces are now', body: 'Each phase shows how many pieces are in it right now, so you always know where the work is and whether anything is short.' },
      { title: 'Cutting', body: 'Issue fabric, mark cutting complete (blocked if the fabric issued is less than needed), and print a Cutting challan for the cutting master.' },
      { title: 'Distribution and Stitching', body: 'Give cut pieces to a contractor with a challan, or allocate them to in-house employees. Stitching shows contractor, allocated and in-house work separately, plus shortages.' },
      { title: 'Delivery', body: 'Create a delivery challan, then press Mark as delivered once the garments have actually reached the customer. The challan alone does not mean delivered.' },
      { title: 'Garment images', body: 'Small garment images appear beside each garment. Click one to see it larger.' },
    ],
  },
};
