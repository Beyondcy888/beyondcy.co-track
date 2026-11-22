// One login for the Tracker and the Beyond 360° Dashboard (update v5, file 03).
//   - the tracker's /login is the only login; the dashboard sends signed-out visitors to
//     {tracker}login?next=dashboard
//   - after signing in: an active Stakeholder → the Dashboard; an Admin who came with
//     ?next=dashboard → the Dashboard; everyone else → the Tracker (next is ignored)
//   - a signed-in active Stakeholder never sees the tracker: any tracker page → the Dashboard
// These rules are the exact complement of the dashboard's own gate (stakeholders and admins in,
// everyone else back here), so nobody bounces between the two. Only an ACTIVE stakeholder is
// sent away: an inactive one gets the tracker's "inactive" screen, and a profile that failed to
// load gets "Try again", never a redirect.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.js';
import { AppSkeleton } from '../components/skeleton/PageSkeletons.jsx';
import { Logo } from '../ui/bits.jsx';
import { isActiveStakeholder } from '../lib/roles.js';
import { siteLink } from '../siteLinks.js';

export const NEXT_DASHBOARD = 'dashboard';

/** 'dashboard' when the address asks to go back to the dashboard after signing in, else null. */
export function readNext(search) {
  return new URLSearchParams(search).get('next') === NEXT_DASHBOARD ? NEXT_DASHBOARD : null;
}

/** Where a signed-in person goes from the login page: { dashboard: true } or { path }. */
export function destinationAfterSignIn(profile, { next = null, from = '/' } = {}) {
  if (isActiveStakeholder(profile)) return { dashboard: true };
  if (next === NEXT_DASHBOARD && profile?.is_active && profile.role?.is_admin) return { dashboard: true };
  return { path: from || '/' };
}

const MOCK = import.meta.env.MODE === 'mock';

/** Leaves the tracker for the dashboard (replacing this page in the history). */
export function GoToDashboard() {
  const { signOut } = useAuth();
  const url = siteLink('dash');
  // never loop: if this page IS the dashboard's address (the dashboard isn't served here, so
  // the tracker answered instead), stay and say so
  const here = typeof window !== 'undefined' && window.location.href.startsWith(url);
  const stay = MOCK || here;

  useEffect(() => {
    if (!stay) window.location.replace(url);
  }, [stay, url]);

  if (!stay) return <AppSkeleton label="Opening the dashboard" />;
  return (
    <div className="center-screen">
      <div className="blocked">
        <Logo height={28} />
        <p className="blocked-message" role="status">
          {MOCK
            ? 'Stakeholder: the live tracker sends this account to the Beyond 360° Dashboard.'
            : "The Beyond 360° Dashboard isn't available at this address."}
        </p>
        <p className="dim">{url}</p>
        <div className="blocked-actions">
          <button type="button" className="btn btn-secondary" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}

// Pages the gate leaves alone: the login page makes the same decision itself (so a sign-in
// error such as "inactive" stays on screen), and a stakeholder may set a new password from
// the reset email.
const PASS_THROUGH = ['/login', '/reset-password', '/maintenance-preview'];

/**
 * Sits above the maintenance gate and every route, so a stakeholder never loads tracker data
 * and still reaches the dashboard during Tracker maintenance. While a signed-in person's
 * profile is loading it shows the skeleton (no flash of the tracker or the maintenance page).
 */
export function StakeholderGate({ children }) {
  const { ready, session, profile, profileStatus } = useAuth();
  const { pathname } = useLocation();
  if (PASS_THROUGH.includes(pathname)) return children;
  if (ready && session && (profileStatus === 'idle' || profileStatus === 'loading')) return <AppSkeleton label="Loading" />;
  if (ready && session && profileStatus === 'ready' && isActiveStakeholder(profile)) return <GoToDashboard />;
  return children;
}
