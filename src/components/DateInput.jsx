import { useEffect, useRef, useState } from 'react';
import { LuCalendar } from 'react-icons/lu';
import { cx, Input } from './ui';

/** 'yyyy-mm-dd' -> 'dd/mm/yyyy' (empty string when not set). */
export function isoToDmy(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** 'dd/mm/yyyy' -> 'yyyy-mm-dd', or null when the text is not a real calendar date. */
export function dmyToIso(text) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(text || '').trim());
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Date field shown as DD/MM/YYYY. Typing inserts the slashes. The value passed to onChange is
 * always 'yyyy-mm-dd' (what the database expects), and only complete, valid dates are reported.
 * The calendar button opens a native date picker for mouse or touch users.
 */
export default function DateInput({ value, onChange, disabled, required, className, id, 'aria-label': ariaLabel, ...rest }) {
  const [text, setText] = useState(isoToDmy(value));
  const [err, setErr] = useState('');
  const nativeRef = useRef(null);

  useEffect(() => { setText(isoToDmy(value)); setErr(''); }, [value]);

  const handle = (raw) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let out = digits.slice(0, 2);
    if (digits.length > 2) out += `/${digits.slice(2, 4)}`;
    if (digits.length > 4) out += `/${digits.slice(4)}`;
    setText(out);
    if (!out) { setErr(''); onChange?.(''); return; }
    if (out.length < 10) { setErr(''); return; }
    const iso = dmyToIso(out);
    if (!iso) { setErr('Enter a real date as DD/MM/YYYY'); return; }
    setErr('');
    onChange?.(iso);
  };

  const openPicker = () => {
    const el = nativeRef.current;
    if (!el) return;
    if (typeof el.showPicker === 'function') el.showPicker();
    else el.click();
  };

  return (
    <div className="relative">
      <Input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YYYY"
        maxLength={10}
        value={text}
        disabled={disabled}
        required={required}
        aria-label={ariaLabel}
        invalid={Boolean(err)}
        onChange={(e) => handle(e.target.value)}
        className={cx('pr-9', className)}
        {...rest}
      />
      <button type="button" disabled={disabled} onClick={openPicker} aria-label="Open calendar"
        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 disabled:opacity-40">
        <LuCalendar className="size-4" />
      </button>
      <input ref={nativeRef} type="date" tabIndex={-1} aria-hidden="true" value={value || ''} disabled={disabled}
        onChange={(e) => onChange?.(e.target.value)} className="pointer-events-none absolute right-0 top-0 h-0 w-0 opacity-0" />
      {err && <p className="mt-1 text-xs text-rose-600">{err}</p>}
    </div>
  );
}
