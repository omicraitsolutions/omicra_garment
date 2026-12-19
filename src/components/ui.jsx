import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  LuArrowLeft, LuCircleAlert, LuCircleCheck, LuCircleHelp, LuEllipsisVertical, LuInfo, LuTriangleAlert, LuX,
} from 'react-icons/lu';
import { Link, useNavigate } from '../lib/router';

export const cx = (...c) => c.filter(Boolean).join(' ');

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */
const btnVariants = {
  primary: 'bg-navy-900 text-white hover:bg-navy-800 border border-navy-900 shadow-xs',
  secondary: 'bg-white text-slate-700 border border-line hover:bg-surface hover:border-slate-300 shadow-xs',
  ghost: 'text-slate-600 hover:bg-surface hover:text-slate-900 border border-transparent',
  danger: 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50',
  dangerSolid: 'bg-rose-700 text-white border border-rose-700 hover:bg-rose-800',
};
const btnSizes = { sm: 'h-8 px-2.5 text-[13px] gap-1.5', md: 'h-9.5 px-3.5 text-sm gap-2', lg: 'h-11 px-5 text-[15px] gap-2' };

export function Spinner({ className = 'size-4' }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Button({ variant = 'secondary', size = 'md', icon: Icon, loading, className, children, type = 'button', disabled, ...rest }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed select-none',
        btnVariants[variant], btnSizes[size], className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, size = 'md', ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx('inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-surface hover:text-slate-900 transition-colors',
        size === 'sm' ? 'size-7' : 'size-9', className)}
      {...rest}
    >
      <Icon className="size-4.5" aria-hidden="true" />
    </button>
  );
}

export function ButtonLink({ to, variant = 'secondary', size = 'md', icon: Icon, className, children }) {
  return (
    <Link to={to} className={cx('inline-flex items-center justify-center rounded-md font-medium whitespace-nowrap transition-colors', btnVariants[variant], btnSizes[size], className)}>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden="true" />}
      {children}
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */
const control = 'w-full rounded-md border border-line bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs transition-colors focus:border-navy-400 focus:outline-none focus:ring-3 focus:ring-navy-100 disabled:bg-surface disabled:text-slate-500';

const FieldIdContext = createContext(undefined);

export function Field({ label, hint, error, required, children, className, htmlFor }) {
  const autoId = useId();
  const id = htmlFor || autoId;
  return (
    <div className={cx('min-w-0', className)}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-slate-700">
          {label}
          {required && <span className="text-rose-600"> *</span>}
        </label>
      )}
      <FieldIdContext.Provider value={id}>{children}</FieldIdContext.Provider>
      {error ? <p className="mt-1 text-xs text-rose-700">{error}</p> : hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function useFieldId(id) {
  const ctx = useContext(FieldIdContext);
  return id ?? ctx;
}

export function Input({ className, invalid, id, ...rest }) {
  return <input id={useFieldId(id)} className={cx(control, 'h-9.5', invalid && 'border-rose-400', className)} {...rest} />;
}

export function NumberInput({ className, value, onChange, min = 0, step = 'any', integer, id, ...rest }) {
  const fid = useFieldId(id);
  return (
    <input
      id={fid}
      type="number"
      inputMode={integer ? 'numeric' : 'decimal'}
      min={min}
      step={integer ? 1 : step}
      value={value ?? ''}
      onChange={(e) => onChange?.(e.target.value)}
      onWheel={(e) => e.currentTarget.blur()}
      className={cx(control, 'h-9.5 num text-right', className)}
      {...rest}
    />
  );
}

export function Textarea({ className, rows = 3, id, ...rest }) {
  return <textarea id={useFieldId(id)} rows={rows} className={cx(control, 'py-2 leading-relaxed', className)} {...rest} />;
}

export function Select({ className, children, placeholder, id, ...rest }) {
  const fid = useFieldId(id);
  return (
    <select id={fid} className={cx(control, 'h-9.5 pr-8 appearance-none bg-no-repeat bg-[right_0.6rem_center] bg-[length:14px]', className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...rest}
    >
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {children}
    </select>
  );
}

export function Checkbox({ label, checked, onChange, disabled, className, description }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cx('flex items-start gap-2.5 text-sm text-slate-700', disabled ? 'opacity-60' : 'cursor-pointer', className)}>
      <input id={id} type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)}
        className="mt-0.5 size-4 rounded border-slate-300 accent-navy-900" />
      <span>
        {label}
        {description && <span className="block text-xs text-slate-500">{description}</span>}
      </span>
    </label>
  );
}

export function Segmented({ options, value, onChange, size = 'md' }) {
  return (
    <div className="inline-flex rounded-md border border-line bg-surface p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} title={o.label}
          className={cx('inline-flex items-center gap-1.5 rounded-[5px] font-medium transition-colors',
            size === 'sm' ? 'h-7 px-2 text-xs' : 'h-8 px-3 text-[13px]',
            value === o.value ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-500 hover:text-slate-800')}>
          {o.icon && <o.icon className="size-4" />}
          {o.showLabel !== false && o.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Display                                                             */
/* ------------------------------------------------------------------ */
const tones = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  navy: 'bg-navy-50 text-navy-800 ring-navy-200',
  blue: 'bg-sky-50 text-sky-800 ring-sky-200',
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-800 ring-rose-200',
  violet: 'bg-violet-50 text-violet-800 ring-violet-200',
};

export function Badge({ tone = 'gray', children, className, dot }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap', tones[tone], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current opacity-70" />}
      {children}
    </span>
  );
}

export const ORDER_STATUS = {
  open: { label: 'Not started', tone: 'gray' },
  in_production: { label: 'In production', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' },
};

export function OrderStatusBadge({ status }) {
  const s = ORDER_STATUS[status] || { label: status, tone: 'gray' };
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}

const STAGE_TONES = {
  'Awaiting cutting': 'gray', Cutting: 'amber', Stitching: 'blue', 'QC / Rework': 'violet',
  'Ready for delivery': 'navy', Finishing: 'amber', Completed: 'green', Cancelled: 'red',
};
export function StageBadge({ stage }) {
  return <Badge tone={STAGE_TONES[stage] || 'gray'}>{stage}</Badge>;
}

export function Card({ title, subtitle, actions, children, className, padded = true, footer }) {
  return (
    <section className={cx('rounded-lg border border-line bg-white', className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? 'p-4' : ''}>{children}</div>
      {footer && <footer className="border-t border-line px-4 py-3">{footer}</footer>}
    </section>
  );
}

export function Stat({ label, value, hint, tone, to, icon: Icon }) {
  const body = (
    <div className={cx('rounded-lg border border-line bg-white p-4 h-full', to && 'hover:border-navy-300 transition-colors')}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">{label}</p>
        {Icon && <Icon className="size-4 text-slate-400" />}
      </div>
      <p className={cx('mt-1.5 text-2xl font-semibold num', tone === 'red' ? 'text-rose-700' : tone === 'amber' ? 'text-amber-700' : tone === 'green' ? 'text-emerald-700' : 'text-slate-900')}>
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
  return to ? <Link to={to} className="block">{body}</Link> : body;
}

export function KeyValue({ items, cols = 2 }) {
  return (
    <dl className={cx('grid gap-x-6 gap-y-3 text-sm', cols === 3 ? 'sm:grid-cols-3' : cols === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2')}>
      {items.filter(Boolean).map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-slate-500">{k}</dt>
          <dd className="mt-0.5 text-slate-900 break-words">{v === null || v === undefined || v === '' ? '—' : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProgressBar({ value, className, tone = 'navy' }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-slate-100', className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-all', tone === 'green' ? 'bg-emerald-600' : 'bg-navy-700')} style={{ width: `${v}%` }} />
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action, compact }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'py-6' : 'py-12 px-4')}>
      {Icon && <div className="mb-3 rounded-full bg-surface p-3"><Icon className="size-5 text-slate-400" /></div>}
      <p className="text-sm font-medium text-slate-800">{title}</p>
      {children && <div className="mt-1 max-w-md text-sm text-slate-500">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
      <Spinner /> {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-start gap-3">
      <LuCircleAlert className="size-5 shrink-0 mt-0.5" />
      <div className="flex-1">
        <p className="font-medium">Could not load this data</p>
        <p className="mt-0.5">{error?.message || String(error)}</p>
      </div>
      {onRetry && <Button size="sm" onClick={() => onRetry()}>Retry</Button>}
    </div>
  );
}

export function Alert({ tone = 'info', title, children, className, action }) {
  const map = {
    info: ['bg-navy-50 border-navy-100 text-navy-900', LuInfo],
    warning: ['bg-amber-50 border-amber-200 text-amber-900', LuTriangleAlert],
    error: ['bg-rose-50 border-rose-200 text-rose-900', LuCircleAlert],
    success: ['bg-emerald-50 border-emerald-200 text-emerald-900', LuCircleCheck],
  };
  const [cls, Icon] = map[tone];
  return (
    <div className={cx('flex items-start gap-3 rounded-lg border p-3 text-sm', cls, className)}>
      <Icon className="size-4.5 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={title ? 'mt-0.5 opacity-90' : ''}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** Small round help button that opens the matching section of the User guide. */
export function HelpLink({ section, label = 'How this works' }) {
  const navigate = useNavigate();
  return (
    <IconButton icon={LuCircleHelp} label={label} title={label}
      onClick={() => navigate(`/guide?section=${encodeURIComponent(section)}`)}
      className="size-7 rounded-full border border-line text-slate-500 hover:text-navy-800" />
  );
}

export function PageHeader({ title, subtitle, back, actions, meta, helpSection, tour }) {
  const navigate = useNavigate();
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {back && (
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(back))}
            className="mb-1.5 inline-flex items-center gap-1 text-[13px] text-slate-500 hover:text-slate-900">
            <LuArrowLeft className="size-3.5" /> Back
          </button>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">{title}</h1>
          {meta}
          {helpSection && <HelpLink section={helpSection} label="Help for this page" />}
          {tour && (
            <button type="button" onClick={() => { const p = new URLSearchParams(window.location.search); p.set('tour', tour); navigate(`${window.location.pathname}?${p.toString()}`); }}
              className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-navy-800">Page tour</button>
          )}
        </div>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current?.querySelector('[data-active="true"]');
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  return (
    <div ref={ref} className={cx('scroll-x border-b border-line', className)} role="tablist">
      <div className="flex min-w-max gap-1">
        {tabs.filter(Boolean).map((t) => (
          <button key={t.value} type="button" role="tab" aria-selected={value === t.value} data-active={value === t.value}
            onClick={() => onChange(t.value)}
            className={cx('-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors',
              value === t.value ? 'border-navy-900 text-navy-900' : 'border-transparent text-slate-500 hover:text-slate-800')}>
            {t.label}
            {t.count !== undefined && t.count !== null && t.count !== 0 && (
              <span className={cx('rounded px-1.5 text-[11px] num', value === t.value ? 'bg-navy-900 text-white' : 'bg-slate-100 text-slate-600')}>{t.count}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Table                                                               */
/* ------------------------------------------------------------------ */
/**
 * columns: [{ key, header, render?(row), align?: 'right'|'center', className?, width? }]
 * Scrolls horizontally on small screens (first column stays visible).
 */
const WRAP_KEYS = new Set(['garment_summary', 'combination_summary', 'notes', 'items', 'sizes', 'breakdown', 'detail', 'description', 'reason', 'label', 'summary']);

export function DataTable({ columns, rows, rowKey = 'id', empty, onRowClick, footer, dense, stickyFirst = true, className }) {
  if (!rows?.length) {
    return typeof empty === 'string' || !empty ? <EmptyState compact title={empty || 'Nothing here yet'} /> : empty;
  }
  return (
    <div className={cx('scroll-x', className)}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line bg-surface/70">
            {columns.map((c, i) => (
              <th key={c.key} scope="col" style={c.width ? { width: c.width } : undefined}
                className={cx('px-3 py-2 text-xs font-medium uppercase tracking-wide text-slate-500 whitespace-nowrap',
                  c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                  stickyFirst && i === 0 && 'sticky left-0 bg-surface z-1', c.headerClassName)}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={typeof rowKey === 'function' ? rowKey(r, idx) : r[rowKey] ?? idx}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cx('border-b border-line last:border-0 group', onRowClick && 'cursor-pointer hover:bg-surface/60')}>
              {columns.map((c, i) => (
                <td key={c.key}
                  className={cx(dense ? 'px-3 py-1.5' : 'px-3 py-2.5', 'align-middle',
                    c.wrap || WRAP_KEYS.has(c.key) ? 'min-w-48' : 'whitespace-nowrap',
                    c.align === 'right' ? 'text-right num' : c.align === 'center' ? 'text-center' : 'text-left',
                    stickyFirst && i === 0 && 'sticky left-0 bg-white group-hover:bg-surface/60 z-1 whitespace-nowrap', c.className)}>
                  {c.render ? c.render(r, idx) : r[c.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && <tfoot>{footer}</tfoot>}
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Overlays: Modal (centered), Drawer (side panel / full screen mobile) */
/* ------------------------------------------------------------------ */
function useOverlay(open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  useOverlay(open, onClose);
  if (!open) return null;
  const w = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className={cx('relative flex max-h-[92vh] w-full flex-col rounded-t-xl bg-white shadow-xl sm:rounded-xl', w)}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <IconButton icon={LuX} label="Close" onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-safe">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Drawer({ open, onClose, title, subtitle, children, footer, width = 'max-w-2xl' }) {
  useOverlay(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className={cx('relative flex h-full w-full flex-col bg-white shadow-2xl', width)}>
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-slate-500">{subtitle}</p>}
          </div>
          <IconButton icon={LuX} label="Close" onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-white px-5 py-3 pb-safe">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/**
 * Confirmation for sensitive/destructive actions.
 * reason: ask for a reason (required). typeToConfirm: user must type this text.
 */
export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel = 'Confirm', danger, reason, reasonLabel = 'Reason', typeToConfirm }) {
  const [text, setText] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (open) { setText(''); setTyped(''); setError(''); }
  }, [open]);
  const disabled = (reason && !text.trim()) || (typeToConfirm && typed.trim() !== typeToConfirm);
  return (
    <Modal open={open} onClose={busy ? undefined : onClose} title={title} size="sm"
      footer={(
        <>
          <Button onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={danger ? 'dangerSolid' : 'primary'} loading={busy} disabled={disabled}
            onClick={async () => {
              setBusy(true); setError('');
              try { await onConfirm(text.trim()); onClose(); } catch (e) { setError(e.message); } finally { setBusy(false); }
            }}>
            {confirmLabel}
          </Button>
        </>
      )}>
      <div className="space-y-4 text-sm text-slate-600">
        {children}
        {reason && (
          <Field label={reasonLabel} required>
            <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          </Field>
        )}
        {typeToConfirm && (
          <Field label={<>Type <span className="font-mono font-semibold">{typeToConfirm}</span> to confirm</>}>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus={!reason} />
          </Field>
        )}
        {error && <Alert tone="error">{error}</Alert>}
      </div>
    </Modal>
  );
}

/**
 * Dropdown for secondary actions. items: [{ label, onClick, icon, danger, hidden, disabled }]
 * The panel is rendered in a portal and positioned from the trigger's rectangle, so it is never
 * clipped by table/card containers. It opens upward when there is no room below, keeps inside the
 * viewport horizontally, and scrolls internally if it is taller than the space available.
 */
export function Menu({ items, label = 'More actions', align = 'right', trigger }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const panelRef = useRef(null);
  const visible = items.filter((i) => i && !i.hidden);

  const place = useCallback(() => {
    const btn = btnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const gap = 6, margin = 8, width = 208;
    const panelH = panelRef.current?.scrollHeight ?? visible.length * 40 + 8;
    const below = window.innerHeight - r.bottom - gap - margin;
    const above = r.top - gap - margin;
    const openUp = below < Math.min(panelH, 240) && above > below;
    const maxHeight = Math.max(120, openUp ? above : below);
    let left = align === 'right' ? r.right - width : r.left;
    left = Math.min(Math.max(margin, left), window.innerWidth - width - margin);
    const top = openUp ? Math.max(margin, r.top - gap - Math.min(panelH, maxHeight)) : r.bottom + gap;
    setPos({ top, left, width, maxHeight });
  }, [align, visible.length]);

  useEffect(() => {
    if (!open) return undefined;
    place();
    const onDown = (e) => {
      if (btnRef.current?.contains(e.target) || panelRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onScroll = () => place();
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, place]);

  if (!visible.length) return null;
  const toggle = (e) => { e.stopPropagation(); setPos(null); setOpen((o) => !o); };

  return (
    <div className="relative inline-flex" ref={btnRef}>
      {trigger ? (
        <span onClick={toggle} aria-haspopup="menu" aria-expanded={open}>{trigger}</span>
      ) : (
        <IconButton icon={LuEllipsisVertical} label={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle} />
      )}
      {open && createPortal(
        <div ref={panelRef} role="menu" style={pos ? { top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight } : { visibility: 'hidden', top: 0, left: 0 }}
          className="fixed z-[60] overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-lg">
          {visible.map((i) => (
            <button key={i.label} type="button" role="menuitem" disabled={i.disabled}
              onClick={(e) => { e.stopPropagation(); setOpen(false); i.onClick(); }}
              className={cx('flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm whitespace-nowrap disabled:opacity-40',
                i.danger ? 'text-rose-700 hover:bg-rose-50' : 'text-slate-700 hover:bg-surface')}>
              {i.icon && <i.icon className="size-4 shrink-0 opacity-70" />}
              {i.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */
const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((tone, message, action) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, tone, message, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'error' ? 7000 : 4500);
  }, []);
  const api = useCallback(() => ({
    success: (m, a) => push('success', m, a),
    error: (m) => push('error', typeof m === 'string' ? m : m?.message || 'Something went wrong'),
    info: (m, a) => push('info', m, a),
  }), [push]);
  return (
    <ToastContext.Provider value={api}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:pr-6" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={cx('pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg bg-white',
              t.tone === 'error' ? 'border-rose-200' : 'border-line')}>
              {t.tone === 'error' ? <LuCircleAlert className="mt-0.5 size-4.5 shrink-0 text-rose-600" />
                : t.tone === 'success' ? <LuCircleCheck className="mt-0.5 size-4.5 shrink-0 text-emerald-600" />
                  : <LuInfo className="mt-0.5 size-4.5 shrink-0 text-navy-600" />}
              <p className="flex-1 text-slate-800">{t.message}</p>
              {t.action && (
                <button type="button" className="font-medium text-navy-800 hover:underline whitespace-nowrap" onClick={() => { t.action.onClick(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>
                  {t.action.label}
                </button>
              )}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext)();
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */
export function SearchInput({ value, onChange, placeholder = 'Search…', className }) {
  return (
    <div className={cx('relative', className)}>
      <svg className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
      <Input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

export function Toolbar({ children, className }) {
  return <div className={cx('mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center', className)}>{children}</div>;
}

export function Timeline({ items }) {
  if (!items?.length) return <EmptyState compact title="No activity yet" />;
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {items.map((a) => (
        <li key={a.id} className="relative">
          <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full border-2 border-white bg-navy-600 ring-1 ring-line" />
          <p className="text-sm text-slate-800">{a.summary}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {a.when}{a.user_name ? ` · ${a.user_name}` : ''}
          </p>
        </li>
      ))}
    </ol>
  );
}
