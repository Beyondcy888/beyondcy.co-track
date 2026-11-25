// The maintenance page in the tracker: a thin React wrapper around the shared, framework-free
// module in ./page/. The dash repo (beyondcy.co-dash) has byte-identical copies of those two
// files in its maintenance/ folder: KEEP THEM IDENTICAL (change them here, then copy both there).
import { useEffect, useRef } from 'react';
import { mountMaintenance } from './page/maintenance.js';
import './page/maintenance.css';
import { TRACKER_LOGO } from '../ui/bits.jsx';
import { loginLink } from '../siteLinks.js';

/**
 * site: 'Tracker' | 'Dashboard' · endsAt · state: 'counting' | 'finishing' | 'back'
 * signIn: show the quiet "Sign in" link (tracker, signed out) · onCountdownEnd()
 */
export function MaintenanceScreen({ site = 'Tracker', endsAt = null, state = 'counting', signIn = false, onCountdownEnd }) {
  const ref = useRef(null);
  const page = useRef(null);
  const endRef = useRef(onCountdownEnd);
  endRef.current = onCountdownEnd;

  // signed-out visitors: the login page (in the portfolio), coming back to this page afterwards
  const signInOption = signIn ? { href: loginLink(typeof window !== 'undefined' ? window.location.href : '') } : null;

  useEffect(() => {
    page.current = mountMaintenance(ref.current, {
      site,
      endsAt,
      state,
      // update v6 (file 07): the logo is a setting of the shared module; the tracker shows its own
      logoSrc: TRACKER_LOGO.src,
      logoAlt: TRACKER_LOGO.alt,
      logoWidth: TRACKER_LOGO.width,
      logoHeight: TRACKER_LOGO.height,
      signIn: signInOption,
      onCountdownEnd: () => endRef.current?.(),
    });
    const title = document.title;
    document.title = `Maintenance · Beyondcy ${site}`;
    return () => {
      page.current?.destroy();
      page.current = null;
      document.title = title;
    };
    // mounted once; changes go through update() below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    page.current?.update({ site, endsAt, state, signIn: signInOption });
    // signInOption is rebuilt every render; `signIn` (the boolean) is what matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site, endsAt, state, signIn]);

  // the "beyondcy tracker" wordmark has two words: a little taller than the plain Beyondcy logo
  return <div ref={ref} className="maintenance-host" style={{ '--bym-logo-h': '32px', '--bym-logo-h-sm': '28px' }} />;
}
