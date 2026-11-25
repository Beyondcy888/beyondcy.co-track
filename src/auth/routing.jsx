// One login for the Tracker and the Beyond 360° Dashboard. Since update v6 (file 05) the login
// page lives in the PORTFOLIO ({portfolio}login/ and {portfolio}reset-password/):
//   - signed out, on any tracker page → {portfolio}login/?next=<this exact page>; after signing
//     in the login page sends the person back here (it only accepts Tracker and Dashboard addresses)
//   - sign out → the login page (coming back to the tracker's first page)
//   - the tracker's old /login and /reset-password are redirects to the portfolio versions, with
//     the same query and hash, so reset links that were already emailed still work
//   - a signed-in active Stakeholder never sees the tracker: any tracker page → the Dashboard
// The stakeholder rule is the exact complement of the dashboard's own gate (stakeholders and
// admins in, everyone else back here), so nobody bounces between the two. Only an ACTIVE
// stakeholder is sent away: an inactive one gets the tracker's "inactive" screen, and a profile
// that failed to load gets "Try again", never a redirect.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.js';
import { AppSkeleton } from '../components/skeleton/PageSkeletons.jsx';
import { Logo } from '../ui/bits.jsx';
import { isActiveStakeholder } from '../lib/roles.js';
import { authPageLink, loginLink, siteLink } from '../siteLinks.js';

const MOCK = import.meta.env.MODE === 'mock';

/**
 * Leaves the tracker for another Beyondcy site (replacing this page in the history).
 * Never loops: if this page already IS that address (the other site isn't served here, so the
 * tracker answered instead), it stays and says so. The dev mock never leaves; it says where the
 * live tracker would go.
 */
function Leave({ to, label, mockNote, missingNote }) {
  const { signOut, session } = useAuth();
  const here = typeof window !== 'undefined' && window.location.href.startsWith(to.split('?')[0]);
  const stay = MOCK || here;

  useEffect(() => {
    if (!stay) window.location.replace(to);
  }, [stay, to]);

  if (!stay) return <AppSkeleton label={label} />;
  return (
    <div className="center-screen">
      <div className="blocked">
        <Logo height={32} />
        <p className="blocked-message" role="status">
          {MOCK ? mockNote : missingNote}
        </p>
        <p className="dim leave-url">{to}</p>
        {session && (
          <div className="blocked-actions">
            <button type="button" className="btn btn-secondary" onClick={signOut}>
              Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Leaves the tracker for the dashboard. */
export function GoToDashboard() {
  return (
    <Leave
      to={siteLink('dash')}
      label="Opening the dashboard"
      mockNote="Stakeholder: the live tracker sends this account to the Beyond 360° Dashboard."
      missingNote="The Beyond 360° Dashboard isn't available at this address."
    />
  );
}

/** Signed out: straight to the login page, coming back to this exact page afterwards. */
export function GoToLogin() {
  const next = typeof window !== 'undefined' ? window.location.href : '';
  return (
    <Leave
      to={loginLink(next)}
      label="Opening the sign-in page"
      mockNote="Signed out: the live tracker opens the login page (in the portfolio) here."
      missingNote="The sign-in page isn't available at this address. On this computer, run npm run preview:both in the dashboard folder."
    />
  );
}

/** The tracker's old /login and /reset-password: on to the portfolio's page, query and hash included. */
export function OldAuthPage({ page }) {
  const { search, hash } = useLocation();
  return (
    <Leave
      to={authPageLink(page, search, hash)}
      label="Opening the sign-in page"
      mockNote="The live tracker sends this old address to the login page in the portfolio."
      missingNote="The sign-in page isn't available at this address. On this computer, run npm run preview:both in the dashboard folder."
    />
  );
}

// Pages the gate leaves alone: the two old sign-in addresses (they only redirect) and the
// maintenance preview.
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
