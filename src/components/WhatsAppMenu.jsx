import { LuMessageCircle } from 'react-icons/lu';
import { Menu } from './ui';
import { whatsappNumber, whatsappUrl } from '../lib/whatsapp';

/**
 * "Send WhatsApp" dropdown. options: [{ label, text }] (text is the ready-made message).
 * Opens WhatsApp in a new tab with the message filled in; the user taps Send.
 * Disabled with a hint when the contact has no usable mobile number.
 */
export default function WhatsAppMenu({ phone, options, label = 'Send WhatsApp', className = '' }) {
  const ok = Boolean(whatsappNumber(phone));
  const items = options.map((o) => ({
    label: o.label,
    icon: LuMessageCircle,
    onClick: () => window.open(whatsappUrl(phone, o.text), '_blank', 'noopener,noreferrer'),
  }));
  const chip = `inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${ok ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' : 'cursor-not-allowed border-line text-slate-400'}`;
  if (!ok) {
    return (
      <span className={className} title="Add a mobile number to send WhatsApp messages">
        <span className={chip}><LuMessageCircle className="size-3.5" /> {label}</span>
      </span>
    );
  }
  return (
    <span className={className}>
      <Menu label={label} align="right" items={items} trigger={<span className={chip}><LuMessageCircle className="size-3.5" /> {label}</span>} />
    </span>
  );
}
