import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LuChevronLeft, LuChevronRight, LuX } from 'react-icons/lu';
import { TOURS } from '../lib/tours';
import { useLocation, useNavigate, useSearchParam } from '../lib/router';
import { Button } from './ui';

const SEEN_KEY = 'garment.tour.welcome.seen';
const seen = () => { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* storage unavailable */ } };

function findTarget(name) {
  if (!name) return null;
  const els = [...document.querySelectorAll(`[data-tour="${name}"]`)];
  // the first one that is actually visible (the mobile and desktop navs both exist in the page)
  return els.find((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }) || null;
}

/**
 * Runs the tour named in ?tour=<id> (or the welcome tour on a first visit to the dashboard).
 * Mounted once, inside AppLayout.
 */
export default function TourHost() {
  const [param, setParam] = useSearchParam('tour', '');
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [auto, setAuto] = useState(null);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const cardRef = useRef(null);
  const [cardPos, setCardPos] = useState(null);

  // First visit to the dashboard: offer the welcome tour once.
  useEffect(() => {
    if (pathname === '/' && !param && !seen()) setAuto('welcome');
  }, [pathname, param]);

  const id = param || auto;
  const tour = TOURS[id];

  // A tour that belongs to another page opens that page first.
  useEffect(() => {
    if (tour?.path && param && pathname !== tour.path) navigate(`${tour.path}?tour=${param}`, { replace: true });
  }, [tour, param, pathname, navigate]);
  useEffect(() => { setI(0); }, [id]);

  const close = useCallback(() => {
    if (id === 'welcome') markSeen();
    setAuto(null);
    if (param) setParam('');
  }, [id, param, setParam]);

  const step = tour?.steps[i];
  const onPage = tour && (!tour.path || tour.path === pathname);

  // Locate and frame the target.
  const measure = useCallback(() => {
    const el = findTarget(step?.target);
    if (!el) { setRect(null); return; }
    const r = el.getBoundingClientRect();
    setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
  }, [step]);

  useLayoutEffect(() => {
    if (!tour || !onPage) return undefined;
    const el = findTarget(step?.target);
    el?.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: 'auto' });
    measure();
    const t = setTimeout(measure, 250); // after layout settles / data loads
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [tour, onPage, step, measure]);

  // Place the card next to the highlight, kept inside the screen.
  useLayoutEffect(() => {
    const c = cardRef.current;
    if (!c) return;
    const w = c.offsetWidth, h = c.offsetHeight, vw = window.innerWidth, vh = window.innerHeight, m = 12;
    if (!rect) { setCardPos({ top: Math.max(m, (vh - h) / 2), left: Math.max(m, (vw - w) / 2) }); return; }
    let left; let top;
    if (rect.left + rect.width + w + 2 * m < vw) { left = rect.left + rect.width + m; top = rect.top; } // right of target
    else if (rect.top + rect.height + h + 2 * m < vh) { left = rect.left; top = rect.top + rect.height + m; } // below
    else if (rect.top - h - 2 * m > 0) { left = rect.left; top = rect.top - h - m; } // above
    else { left = rect.left - w - m; top = rect.top; } // left
    setCardPos({ left: Math.min(Math.max(m, left), vw - w - m), top: Math.min(Math.max(m, top), vh - h - m) });
  }, [rect, step, i]);

  const last = tour ? i === tour.steps.length - 1 : false;
  const next = useCallback(() => (last ? close() : setI((n) => n + 1)), [last, close]);
  const prev = useCallback(() => setI((n) => Math.max(0, n - 1)), []);

  useEffect(() => {
    if (!tour || !onPage) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      else if (e.key === 'ArrowLeft') prev();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [tour, onPage, close, next, prev]);

  if (!tour || !onPage || !step) return null;
  const pad = 6;
  return createPortal(
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={tour.title}>
      {/* the dim layer: a transparent box over the target whose huge shadow darkens everything else */}
      {rect
        ? <div className="pointer-events-none absolute rounded-lg ring-2 ring-amber-400 transition-all duration-200"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + 2 * pad, height: rect.height + 2 * pad, boxShadow: '0 0 0 9999px rgba(15,23,42,.62)' }} />
        : <div className="absolute inset-0 bg-slate-900/60" />}
      <div className="absolute inset-0" onClick={close} aria-hidden="true" />
      <div ref={cardRef} className="absolute w-[min(22rem,calc(100vw-1.5rem))] rounded-xl bg-white p-4 shadow-2xl ring-1 ring-line"
        style={cardPos ? { top: cardPos.top, left: cardPos.left } : { visibility: 'hidden', top: 0, left: 0 }}>
        <div className="mb-1 flex items-start justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-600">{tour.title} · {i + 1}/{tour.steps.length}</p>
          <button type="button" onClick={close} aria-label="Close tour" className="-mr-1 -mt-1 rounded p-1 text-slate-400 hover:bg-surface hover:text-slate-700"><LuX className="size-4" /></button>
        </div>
        <h3 className="text-base font-semibold text-slate-900">{step.title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">{step.body}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex gap-1" aria-hidden="true">
            {tour.steps.map((_, n) => <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? 'w-4 bg-navy-800' : 'w-1.5 bg-slate-300'}`} />)}
          </div>
          <div className="flex items-center gap-1.5">
            {i === 0 ? <Button size="sm" variant="ghost" onClick={close}>Skip</Button> : <Button size="sm" variant="ghost" icon={LuChevronLeft} onClick={prev}>Back</Button>}
            <Button size="sm" variant="primary" onClick={next}>{last ? 'Done' : <>Next <LuChevronRight className="ml-0.5 inline size-3.5" /></>}</Button>
          </div>
        </div>
        {last && tour.guide && (
          <button type="button" className="mt-2 text-xs font-medium text-navy-700 hover:underline"
            onClick={() => { close(); navigate(`/guide?section=${tour.guide}`); }}>Read the full guide for this page →</button>
        )}
      </div>
    </div>,
    document.body,
  );
}
