// Brand: Fink, from "Fink Brand Identity" by Alena Orlova for Geex Arts (Dribbble, marked "Free to use").
// Name and mark used with credit; the mark is redrawn here as SVG. Change BRAND to rename the product.
export const BRAND = 'fink';
export const BRAND_TITLE = 'Fink';

/** Bird-K mark: a K whose stem is a small bird. */
export function BirdK({ color = '#fff', eye = '#0f1a24', size = 40 }: { color?: string; eye?: string; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <path d="M33 82 Q30 82 30 78 L30 42 Q30 22 44 20 Q55 19 56 31 L56 78 Q56 82 52 82 Z" fill={color} />
      <path d="M31 30 L18 35 L31 38 Z" fill={color} />
      <path d="M54 60 Q60 42 82 20 Q86 46 60 64 Z" fill={color} />
      <path d="M54 58 L80 80 Q82 84 77 84 L64 84 Q60 84 58 80 L50 66 Z" fill={color} />
      <circle cx="44" cy="31" r="4" fill={eye} />
    </svg>
  );
}

/** App icon: dark rounded square with a soft mint glow and an optional red count badge. */
export function AppIcon({ size = 56, badge }: { size?: number; badge?: number }) {
  return (
    <span className="app-icon" style={{ width: size, height: size }}>
      <BirdK size={size * 0.78} />
      {badge ? <span className="app-badge">{badge}</span> : null}
    </span>
  );
}

/** Lowercase rounded wordmark. */
export function Wordmark({ size = 34, light }: { size?: number; light?: boolean }) {
  return <span className={`wordmark ${light ? 'light' : ''}`} style={{ fontSize: size }}>{BRAND}</span>;
}
