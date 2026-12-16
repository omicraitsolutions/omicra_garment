import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { LuShirt, LuX } from 'react-icons/lu';
import { BRANDING_BUCKET, supabase } from '../lib/supabase';

const cx = (...a) => a.filter(Boolean).join(' ');

// Signed URLs are cached so a screen with many rows asks storage once per image.
const cache = new Map(); // path -> { url, exp }
async function signed(path) {
  const hit = cache.get(path);
  if (hit && hit.exp > Date.now()) return hit.url;
  const { data } = await supabase.storage.from(BRANDING_BUCKET).createSignedUrl(path, 3600);
  const url = data?.signedUrl || null;
  if (url) cache.set(path, { url, exp: Date.now() + 50 * 60 * 1000 });
  return url;
}

/** Signed URL for a file in the branding bucket (null while loading or when there is no file). */
export function useSignedUrl(path) {
  const [url, setUrl] = useState(() => (path && cache.get(path)?.exp > Date.now() ? cache.get(path).url : null));
  useEffect(() => {
    if (!path) { setUrl(null); return undefined; }
    let alive = true;
    signed(path).then((u) => { if (alive) setUrl(u); }).catch(() => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [path]);
  return url;
}

/**
 * The one rule for which image to show for a garment line:
 *   1. the style's own image, if that style has one
 *   2. otherwise the garment type's default image
 *   3. otherwise null (the UI then shows a plain placeholder)
 * styleRows: [{ name, image_path }] for that garment type.
 */
export function pickGarmentImage(styleName, typePhoto, styleRows = []) {
  const s = styleName ? styleRows.find((r) => r.name?.toLowerCase() === String(styleName).toLowerCase()) : null;
  return s?.image_path || typePhoto || null;
}

/**
 * Small garment thumbnail. Click to open a larger view. With no image it shows a quiet placeholder
 * (not clickable), so a missing or broken image never breaks the row.
 */
export default function GarmentImage({ path, title = '', className = 'size-8', clickable = true }) {
  const url = useSignedUrl(path);
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [url]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (!url || broken) {
    return (
      <span className={cx(className, 'inline-flex shrink-0 items-center justify-center rounded border border-dashed border-line bg-surface text-slate-300')} aria-hidden="true">
        <LuShirt className="size-1/2" />
      </span>
    );
  }
  const img = <img src={url} alt={title} onError={() => setBroken(true)} className={cx(className, 'shrink-0 rounded border border-line bg-white object-cover')} />;
  if (!clickable) return img;
  return (
    <>
      <button type="button" className="shrink-0 cursor-zoom-in rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
        title="Click to enlarge" aria-label={`Enlarge image${title ? `: ${title}` : ''}`}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        {img}
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title || 'Garment image'}
          onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
          <div className="absolute inset-0 bg-slate-900/70" />
          <figure className="relative max-h-full max-w-full" onClick={(e) => e.stopPropagation()}>
            <button type="button" aria-label="Close" onClick={() => setOpen(false)}
              className="absolute -right-2 -top-2 z-10 rounded-full bg-white p-1.5 text-slate-700 shadow hover:bg-slate-100"><LuX className="size-4" /></button>
            <img src={url} alt={title} className="max-h-[85vh] max-w-[92vw] rounded-lg bg-white object-contain shadow-2xl" />
            {title && <figcaption className="mt-2 text-center text-sm text-white">{title}</figcaption>}
          </figure>
        </div>,
        document.body,
      )}
    </>
  );
}
