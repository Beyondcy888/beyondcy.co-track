// A brand's small chip: its logo (or a dot in its colour) and its name. Used by Content
// Control rows and the nudge popup.
import { useAppDataOptional } from '../data/AppDataProvider.jsx';
import { brandStyle } from '../config/brandStyle.js';

const BASE = import.meta.env.BASE_URL;

export function BrandChip({ brandId, className = '' }) {
  const app = useAppDataOptional();
  const brand = app?.brandsById?.[brandId];
  if (!brand) return null;
  const style = brandStyle(brandId);
  return (
    <span className={`brand-chip ${className}`} style={{ '--brand': style.glow }}>
      {style.logo ? <img src={`${BASE}${style.logo}`} alt="" decoding="async" /> : <span className="brand-chip-dot" aria-hidden="true" />}
      <span className="truncate">{brand.name}</span>
    </span>
  );
}
