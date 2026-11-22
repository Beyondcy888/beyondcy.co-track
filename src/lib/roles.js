// Who is who (update v5, file 03). ONE place for the role rules, so every list agrees.
//   Admin        roles.is_admin: the Admin Dashboard, every tracker, People, Targets…
//   staff        a tracker role (not admin, has a layout): their own tracker
//   Stakeholder  role 'stakeholder' (not admin, no layout): the Beyond 360° Dashboard only.
//                Never part of a tracker: no PIC lists, Targets, project assignees, lanes or teams.
//   no role      a new account: "no tracker yet"

export const STAKEHOLDER = 'stakeholder';

/** A tracker role: not admin, has a layout, and isn't the Stakeholder role. */
export function isTrackerRole(role) {
  return Boolean(role && !role.is_admin && role.layout && role.id !== STAKEHOLDER);
}

/** An active stakeholder: the one case the tracker sends to the dashboard. */
export function isActiveStakeholder(profile) {
  return Boolean(profile && profile.is_active && profile.role_id === STAKEHOLDER);
}

/** A person (profile or `people` row) in a tracker role. */
export function isStaff(person, rolesById) {
  return Boolean(person?.role_id && isTrackerRole(rolesById?.[person.role_id]));
}

/** A person with an admin role. */
export function isAdminPerson(person, rolesById) {
  return Boolean(person?.role_id && rolesById?.[person.role_id]?.is_admin);
}

/** Can be assigned to a project: active staff or an active admin (the database agrees, v5). */
export function canBeAssigned(person, rolesById) {
  return Boolean(person?.is_active && (isStaff(person, rolesById) || isAdminPerson(person, rolesById)));
}
