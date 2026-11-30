// SITE LINKS: the three Beyondcy sites, kept in ONE place (on their own domain since the
// domain update; the old github.io links forward here).
// (The tracker's own links never use these: they come from the router and BASE_URL.)
// The dashboard repo (beyondcy.co-dash, src/siteLinks.js) has this same file, and the portfolio
// (beyondcy.co, lib/siteLinks.js) the same list: keep all three in step.
export const SITE_LINKS = {
  site: 'https://beyondcy.co/',
  dash: 'https://dash.beyondcy.co/',
  track: 'https://track.beyondcy.co/',
};

// On this computer the three sites are served from ONE address (localhost:5173, the dash repo's
// `npm run preview:both`), each in its own folder below, so the sign-in cookie is shared there too.
const LOCAL_PATHS = {
  site: '/beyondcy.co/',
  dash: '/beyondcy.co-dash/',
  track: '/beyondcy.co-track/',
};

const IS_LOCAL = typeof window !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

/** The address of one of the sites (+ an optional path inside it, e.g. 'admin/maintenance'). */
export function siteLink(key, path = '') {
  const base = IS_LOCAL ? `${window.location.origin}${LOCAL_PATHS[key]}` : SITE_LINKS[key];
  return base + path;
}

// The ONE login page lives in the portfolio (update v6, file 05). Its pages end with "/" because
// the portfolio is exported that way (login/index.html): linking to the exact address avoids a
// redirect on the way.
// TEMPORARY (30 Nov 2026): beyondcy.co/login is down while GitHub finishes connecting the domain,
// so the login is back in the TRACKER (track.beyondcy.co/login, src/auth/temp/ in the tracker).
// To undo: set LOGIN_SITE back to 'site' here AND in the other app's siteLinks.js.
const LOGIN_SITE = 'track';
const authPath = (page) => (LOGIN_SITE === 'site' ? `${page}/` : page);

/** The login page; `next` (a full address of this site) is where to come back to after signing in. */
export function loginLink(next = '') {
  return siteLink(LOGIN_SITE, authPath('login')) + (next ? `?next=${encodeURIComponent(next)}` : '');
}

/** The login page for an old link: the same query and hash go along (emailed reset links keep working). */
export function authPageLink(page, search = '', hash = '') {
  return siteLink(LOGIN_SITE, authPath(page)) + search + hash;
}
