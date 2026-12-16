/**
 * WhatsApp click-to-chat messages. Nothing is sent automatically: the button opens WhatsApp
 * with the message filled in and the user taps Send. No API keys or per-message costs.
 */
import { date, qty } from './format';

/** Indian mobile numbers: keep digits, add 91 for 10-digit numbers. Returns null if unusable. */
export function whatsappNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function whatsappUrl(raw, text) {
  const num = whatsappNumber(raw);
  if (!num) return null;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

const sign = (business, name) => `\n\n— ${business || 'Garment unit'}${name ? `\n${name}` : ''}`;

/* Optional details are left out of the text when they are not known (e.g. a generic message from a profile). */
const line = (label, value) => (value === undefined || value === null || value === '' ? '' : `${label}: ${value}\n`);

/* ---------- Contractor messages ---------- */
export const contractorMessages = {
  assigned: ({ contractor, orderNo, garment, quantity, targetDate, business }) =>
    `Namaste ${contractor || ''},\n\nNaya kaam aapko diya gaya hai.\n${line('Order', orderNo)}${line('Garment', garment)}${quantity !== undefined ? `Quantity: ${qty(quantity)} pcs\n` : ''}${targetDate ? `Target date: ${date(targetDate)}\n` : ''}\nKripya samay par kaam poora karke bhejiye. Koi sawal ho to humse sampark karein.${sign(business)}`,
  deadlineApproaching: ({ contractor, orderNo, pending, targetDate, business }) =>
    `Namaste ${contractor || ''},\n\nYeh yaad dilane ke liye hai ki ${orderNo ? `order ${orderNo} ki ` : ''}deadline ${date(targetDate)} ko hai.${pending !== undefined ? `\nAbhi baaki kaam: ${qty(pending)} pcs.` : ''}\n\nKripya samay par bhejiye. Dhanyavaad.${sign(business)}`,
  workReceived: ({ contractor, challanNo, received, pending, business }) =>
    `Namaste ${contractor || ''},\n\nAapka kaam mil gaya hai.\n${line('Challan', challanNo)}${received !== undefined ? `Prapt hue: ${qty(received)} pcs\n` : ''}${pending > 0 ? `Abhi baaki: ${qty(pending)} pcs\n` : ''}\nDhanyavaad.${sign(business)}`,
  completed: ({ contractor, orderNo, business }) =>
    `Namaste ${contractor || ''},\n\n${orderNo ? `Order ${orderNo} ka ` : 'Aapka '}kaam poora ho gaya hai aur mil gaya hai. Aapke sahyog ke liye bahut bahut dhanyavaad! 🙏${sign(business)}`,
};

/* ---------- Customer messages ---------- */
export const customerMessages = {
  orderCreated: ({ customer, orderNo, quantity, targetDate, business }) =>
    `Namaste ${customer || ''},\n\n${orderNo ? `Aapka order ${orderNo} ` : 'Aapka order '}hamare yahan register ho gaya hai.\n${quantity !== undefined ? `Total: ${qty(quantity)} pcs\n` : ''}${targetDate ? `Expected date: ${date(targetDate)}\n` : ''}\nKisi bhi jaankari ke liye humse sampark karein.${sign(business)}`,
  challanGenerated: ({ customer, challanNo, orderNo, quantity, business }) =>
    `Namaste ${customer || ''},\n\n${orderNo ? `Order ${orderNo} ke liye ` : ''}delivery challan ${challanNo || ''} bana hai${quantity !== undefined ? ` (${qty(quantity)} pcs)` : ''}. Challan is message ke saath bheja gaya hai.\n\nKripya check karke confirm karein.${sign(business)}`,
  readyForDelivery: ({ customer, orderNo, quantity, business }) =>
    `Namaste ${customer || ''},\n\n${orderNo ? `Aapka order ${orderNo} ` : 'Aapka order '}${quantity !== undefined ? `(${qty(quantity)} pcs) ` : ''}delivery ke liye taiyar hai. Hum jald hi sampark karenge.${sign(business)}`,
  delivered: ({ customer, orderNo, challanNo, business }) =>
    `Namaste ${customer || ''},\n\n${orderNo ? `Aapka order ${orderNo} ` : 'Aapka order '}${challanNo ? `(challan ${challanNo}) ` : ''}aapko deliver ho gaya hai. Kripya check karke confirm karein.${sign(business)}`,
  completed: ({ customer, orderNo, business }) =>
    `Namaste ${customer || ''},\n\n${orderNo ? `Aapka order ${orderNo} ` : 'Aapka order '}poora ho gaya hai.${sign(business)}`,
  thanks: ({ customer, orderNo, business }) =>
    `Namaste ${customer || ''},\n\n${orderNo ? `Order ${orderNo} ke liye ` : ''}aapka bahut bahut dhanyavaad! Aapka vishwas hamare liye bahut mahatvapoorn hai. Phir se seva dene ka intezaar rahega. 🙏${sign(business)}`,
};
