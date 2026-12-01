// Who is who (update v5, file 03; brands since update v7). ONE place for the role rules, so every list agrees.
//   Admin        roles.is_admin: the Admin Dashboard, every tracker, People, Targets…
//   staff        not admin, not stakeholder, and at least one BRAND (v7: people.brand_ids).
//                profiles.role_id is only their main tracker now; it never decides access.
//   Stakeholder  role 'stakeholder' (not admin, no layout): the Beyond 360° Dashboard only.
//                Never part of a tracker: no PIC lists, Targets, project assignees, lanes or teams.
//   no access    a new account, or someone whose access was removed: "no tracker yet"

export const STAKEHOLDER = 'stakeholder';

/** A tracker role: not admin, has a layout, and isn't the Stakeholder role. */
export function isTrackerRole(role) {
  return Boolean(role && !role.is_admin && role.layout && role.id !== STAKEHOLDER);
}

/** An active stakeholder: the one case the tracker sends to the dashboard. */
export function isActiveStakeholder(profile) {
  return Boolean(profile && profile.is_active && profile.role_id === STAKEHOLDER);
}

/** A person with an admin role. */
export function isAdminPerson(person, rolesById) {
  return Boolean(person?.role_id && rolesById?.[person.role_id]?.is_admin);
}

/**
 * A staff member (a `people` row): not admin, not stakeholder, with at least one brand (v7).
 * Rows without `brand_ids` (an older shape) fall back to "has a tracker role".
 */
export function isStaff(person, rolesById) {
  if (!person || isAdminPerson(person, rolesById) || person.role_id === STAKEHOLDER) return false;
  if (Array.isArray(person.brand_ids)) return person.brand_ids.length > 0;
  return isTrackerRole(rolesById?.[person.role_id]);
}

/** Can be assigned to a project: active staff (≥ 1 brand) or an active admin (the database agrees, v7). */
export function canBeAssigned(person, rolesById) {
  return Boolean(person?.is_active && (isStaff(person, rolesById) || isAdminPerson(person, rolesById)));
}
