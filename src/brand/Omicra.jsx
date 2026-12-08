// Omicra brand: logo mark, wordmark and "Powered by Omicra".
// The mark is the "o" of Omicra (a bold ring) with the amber orbit dot that every
// Omicra product shares. Change product name / colours here only.
export const BRAND = {
  company: 'Omicra',
  product: 'Garment',
  name: 'Omicra Garment',
  dot: '#FBBF24',
};

export function OmicraMark({ size = 28, ring = '#0F2340', dot = BRAND.dot, className = '', title }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" className={className} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <circle cx="240" cy="276" r="158" fill="none" stroke={ring} strokeWidth="70" />
      <circle cx="380" cy="128" r="54" fill={dot} />
    </svg>
  );
}

/** Mark + "Omicra <Product>" wordmark. */
export function OmicraLogo({ size = 28, ring, className = '', textClassName = '', productClassName = 'opacity-70 font-semibold' }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <OmicraMark size={size} ring={ring} title={BRAND.name} />
      <span className={`leading-none tracking-tight ${textClassName}`}>
        <span className="font-extrabold">Omicra</span> <span className={productClassName}>{BRAND.product}</span>
      </span>
    </span>
  );
}

export function PoweredByOmicra({ className = '' }) {
  return (
    <p className={`inline-flex items-center gap-1.5 text-xs opacity-70 ${className}`}>
      <OmicraMark size={14} ring="currentColor" /> Powered by <b>Omicra</b>
    </p>
  );
}
