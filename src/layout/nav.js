// Which pages a tracker has, per layout (02 §1 "What each person sees after login"), for the
// brands this viewer has (update v7, file 01 §2). `brands` are the tracker's brands the viewer
// may see: all of them for Admin, only their own for staff.
//   single      → the brand page
//   multi_brand → Master · one page per brand           (one brand of it: just that brand's page)
//   team        → My work · Master · one page per brand  (one brand of it: My work · that brand)
//                 Admin has no lane of their own, so Master · the brands.
// Master needs two or more brands: it adds up the viewer's brands of that tracker.

const brandPage = (base, b) => ({ to: `${base}/brand/${b.id}`, end: true, label: b.name, icon: 'brand', initial: b.name.charAt(0) });

export function trackerPages(role, brands, isAdmin) {
  if (!role || !brands.length) return [];
  const base = `/t/${role.id}`;
  switch (role.layout) {
    case 'single': {
      const name = brands[0]?.name ?? role.name;
      return [{ to: base, end: true, label: name, icon: 'brand', initial: name.charAt(0) }];
    }
    case 'multi_brand':
      if (brands.length === 1) return [brandPage(base, brands[0])];
      return [{ to: base, end: true, label: 'Master', icon: 'master' }, ...brands.map((b) => brandPage(base, b))];
    case 'team': {
      const brandPages = brands.map((b) => brandPage(base, b));
      if (isAdmin) return [{ to: `${base}/master`, end: true, label: 'Master', icon: 'master' }, ...brandPages];
      return [
        { to: base, end: true, label: 'My work', icon: 'me' },
        ...(brands.length >= 2 ? [{ to: `${base}/master`, end: true, label: 'Master', icon: 'master' }] : []),
        ...brandPages,
      ];
    }
    default:
      return [];
  }
}

/**
 * Where someone goes when a page isn't theirs. Since update v7 staff land on "/" too, which
 * opens the last page they used (or their first tracker): see Home in App.jsx.
 */
export function homePathFor() {
  return '/';
}

/** Is `path` (a router path like /t/behomy/brand/corvel) one of the pages this viewer has? */
export function pathAllowed(path, { trackers, visibleBrandsForRole, isAdmin }) {
  const m = /^\/t\/([^/?#]+)/.exec(path ?? '');
  if (!m) return false;
  const role = trackers.find((t) => t.id === m[1]);
  if (!role) return false;
  const pages = trackerPages(role, visibleBrandsForRole(role.id), isAdmin);
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return pages.some((p) => p.to === clean);
}

/**
 * Where a staff member lands after login (v7 §2): the last page they used, if it's still theirs,
 * else the first page of their first tracker (roles.sort_order). Null without any tracker.
 * ctx: { trackers (= mine), visibleBrandsForRole, isAdmin }
 */
export function landingPath(personId, ctx) {
  const last = readLastPage(personId);
  if (last && pathAllowed(last, ctx)) return last;
  const first = ctx.trackers[0];
  if (!first) return null;
  return trackerPages(first, ctx.visibleBrandsForRole(first.id), ctx.isAdmin)[0]?.to ?? `/t/${first.id}`;
}

// ------------------------------------------------------------------ the last page used (v7 §2)
const lastKey = (personId) => `byc.lastPage.${personId}`;

/** The last tracker page this person opened on this device, or null. */
export function readLastPage(personId) {
  if (!personId) return null;
  try {
    return localStorage.getItem(lastKey(personId));
  } catch {
    return null;
  }
}

export function writeLastPage(personId, path) {
  if (!personId || !path) return;
  try {
    localStorage.setItem(lastKey(personId), path);
  } catch {
    /* private mode or blocked storage: the person lands on their first tracker instead */
  }
}
