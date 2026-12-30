// Brand logos and colours for the Admin Dashboard's brand cards (update v3, 04 §2).
// ONE place to change a logo or a colour.
//
//   logo   file in public/ (loaded via import.meta.env.BASE_URL), trimmed, max 512px, WebP
//   color  the brand's main non-neutral colour, taken from its logo. Where the chosen logo
//          is white/cream only, the colour comes from the coloured version in the same folder.
//   glow   only where `color` is too dark to glow on a dark card: the same hue, lifted.
//          The card's glow uses `glow ?? color`.
//   ratio  the logo's width ÷ height (wide wordmarks and compact marks get different slots)
//   ghost  optional: a different file for the large faint background logo (+ ghostRatio);
//          otherwise the card's logo is used there too
//
// The source files (and the ones not chosen) are in design-assets/tracker-brand-logo/.
// Chosen by the criteria in 04 §2: reads on a dark background, highest resolution,
// clear at small size, the official colour version. See docs/07 for the table.
// Update v4 (file 07): Homy8 has the owner's newest logo. The orange H8 mark is the card's
// logo (the tagline is too small to read at card size); the full logo (mark + MYEIGHT +
// tagline, white lettering) is the faint background. Card colour #D88C38 (the logo's orange).
export const BRAND_STYLE = {
  behomy: { logo: 'brand-logos/behomy.webp', color: '#F47F1F', ratio: 1.85 },
  behomy_group: { logo: 'brand-logos/behomy_group.webp', color: '#3C507E', glow: '#6E8BDB', ratio: 3.28 },
  homy8: { logo: 'brand-logos/homy8.webp', color: '#D88C38', ratio: 1.45, ghost: 'brand-logos/homy8_full.webp', ghostRatio: 3.85 },
  beefix: { logo: 'brand-logos/beefix.webp', color: '#F2E70E', ratio: 2.61 },
  purnava: { logo: 'brand-logos/purnava.webp', color: '#4D674A', glow: '#8DB486', ratio: 0.99 },
  hoteru: { logo: 'brand-logos/hoteru.webp', color: '#4A4233', glow: '#BFA77A', ratio: 1.86 },
  corvel: { logo: 'brand-logos/corvel.webp', color: '#792C02', glow: '#D9652B', ratio: 0.85 },
  kedai_makmoer_88: { logo: 'brand-logos/kedai_makmoer_88.webp', color: '#2D4F2B', glow: '#4FAE55', ratio: 1.95 },
  lahap: { logo: 'brand-logos/lahap.webp', color: '#FFEC3D', ratio: 1.1 },
  // update v7 (file 02): three new brands, each with its own tracker. The card logo is the
  // compact mark (ARKI: the dome skyline; Athero: the orange "i" figure); the full logo is the
  // faint background. Everue's light wordmark (with its lime dot) suits the dark card as it is.
  arki: { logo: 'brand-logos/arki-mark.webp', color: '#E41C28', ratio: 2.6, ghost: 'brand-logos/arki.webp', ghostRatio: 2.23 },
  athero: { logo: 'brand-logos/athero-mark.webp', color: '#C85800', ratio: 1.11, ghost: 'brand-logos/athero.webp', ghostRatio: 2.52 },
  everue: { logo: 'brand-logos/everue.webp', color: '#C4F430', ratio: 3.91 },
  // update v9 (file 07): Beyondcy's own Instagram. The card logo is the owner's own mark, unedited:
  // the green "b" WITH its white ring (design-assets/.../Beyondcy/logo_byc_2.png, only made smaller).
  // The wordmark is the faint background. Its colour is the tracker's own green: the card keeps name
  // and numbers in the normal text colour, like every other brand, so it never looks selected.
  beyondcy: { logo: 'brand-logos/beyondcy-mark.webp', color: '#9ECD59', ratio: 1.53, ghost: 'brand-logos/beyondcy.webp', ghostRatio: 4.74 },
  // update v11: three new clients. These are the owner's logos exactly as they were sent, only trimmed and
  // made smaller. To change one later: replace the file, and correct `ratio` when its shape is different.
  artisanerie: { logo: 'brand-logos/artisanerie.webp', color: '#FF6600', ratio: 1.08 },
  gihon: { logo: 'brand-logos/gihon.webp', color: '#B59A6C', ratio: 2.1 },
  sheriff_ranch: { logo: 'brand-logos/sheriff_ranch.webp', color: '#F9B91C', ratio: 0.92 },
};

/**
 * The owner's order for the sixteen brand tiles (update v11): from 1280px eight on top and eight
 * below, one scrolling row on smaller screens.
 * Lists and filters use the same order.
 */
export const BRAND_ORDER = [
  'behomy', 'behomy_group', 'purnava', 'hoteru', 'corvel', 'homy8', 'beefix', 'kedai_makmoer_88',
  'lahap', 'arki', 'athero', 'everue', 'beyondcy', 'artisanerie', 'gihon', 'sheriff_ranch',
];

/** How many tiles the top row has on desktop; the rest share the second row. */
export const BRAND_TOP_ROW = 8;

/** A brand added later has no entry yet: it gets its initial and the Beyondcy green. */
const FALLBACK = { logo: null, color: '#9ECD59', ratio: 1 };

export function brandStyle(brandId) {
  const style = BRAND_STYLE[brandId] ?? FALLBACK;
  return { ...style, glow: style.glow ?? style.color };
}

/** Brands in the owner's order; any brand not in the list follows, in the database's order. */
export function orderBrands(brands) {
  const byId = new Map(brands.map((b) => [b.id, b]));
  const listed = BRAND_ORDER.map((id) => byId.get(id)).filter(Boolean);
  const rest = brands.filter((b) => !BRAND_ORDER.includes(b.id)).sort((a, b) => a.sort_order - b.sort_order);
  return [...listed, ...rest];
}

/**
 * Where a brand's card goes (04 §2):
 *   single tracker       → the tracker            (Beefix, Homy8, ARKI, Athero, Everue, Beyondcy, Artisanerie, Gihon, Sheriff Ranch)
 *   several brand pages  → that brand's page      (Lahap, Kedai Makmoer 88)
 *   team tracker         → that brand's page too  (the Behomy brands, since update v6)
 */
export function brandHref(brandId, role) {
  if (!role) return null;
  if (role.layout === 'multi_brand' || role.layout === 'team') return `/t/${role.id}/brand/${brandId}`;
  return `/t/${role.id}`;
}
