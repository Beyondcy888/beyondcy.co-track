// Brand-level access (update v7, file 01): who handles which brand, in ONE place, so the
// sidebar, pages, lanes, PIC choosers, Targets and People all agree. Pure functions only.
//   - Admin: every tracker, every brand (unchanged).
//   - staff: the brands in brand_members (`people.brand_ids`). A tracker is theirs when it holds
//     at least one of their brands, and inside it they see only their brands.
//   - profiles.role_id is only a staff member's main tracker: it never decides access.
// The database enforces the same rules (row-level security per brand); the app only makes the
// screens match, so a person never gets to a screen the database would refuse.
import { isStaff, STAKEHOLDER } from './roles.js';

const byName = (a, b) => a.display_name.localeCompare(b.display_name);

/** Does this person (a `people` row with brand_ids) handle the brand? */
export function handlesBrand(person, brandId) {
  return Boolean(person?.brand_ids?.includes(brandId));
}

/** Active staff who handle a brand, by name: who can be its content's PIC (the database agrees). */
export function staffOfBrand(people, brandId, rolesById) {
  return people.filter((p) => p.is_active && isStaff(p, rolesById) && handlesBrand(p, brandId)).sort(byName);
}

/**
 * The people who handle any of these brands (staff, active or not), by name. Lanes, PIC filters
 * and a tracker's "team" use it; inactive people stay so past months remain readable.
 */
export function peopleOfBrands(people, brandIds, rolesById) {
  const ids = new Set(brandIds);
  return people.filter((p) => isStaff(p, rolesById) && (p.brand_ids ?? []).some((b) => ids.has(b))).sort(byName);
}

/**
 * Short words for someone's access (the People dropdown when closed, the sidebar's footer):
 * "Admin", "Stakeholder", "No access", or their brands: "Beefix, Homy8", "Behomy (all 5)", "Corvel".
 * A tracker with 3+ brands that someone has completely is named once, with its count.
 */
export function accessSummary(person, { rolesById, trackers, brandsForRole }) {
  if (!person) return '';
  if (rolesById[person.role_id]?.is_admin) return 'Admin';
  if (person.role_id === STAKEHOLDER) return 'Stakeholder';
  const ids = new Set(person.brand_ids ?? []);
  if (!ids.size) return 'No access';
  const parts = [];
  for (const tracker of trackers) {
    const brands = brandsForRole(tracker.id);
    const have = brands.filter((b) => ids.has(b.id));
    if (!have.length) continue;
    if (brands.length >= 3 && have.length === brands.length) parts.push(`${tracker.name} (all ${brands.length})`);
    else parts.push(...have.map((b) => b.name));
  }
  return parts.length ? parts.join(', ') : 'No access';
}

/** 'admin' | 'stakeholder' | 'staff' | 'none': what the People dropdown has selected for a person. */
export function accessKind(person, rolesById) {
  if (!person) return 'none';
  if (rolesById[person.role_id]?.is_admin) return 'admin';
  if (person.role_id === STAKEHOLDER) return 'stakeholder';
  return (person.brand_ids ?? []).length ? 'staff' : 'none';
}
