import { createBrowserClient } from '@supabase/ssr';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Check .env.local or the GitHub secrets.');
}

// ONE SIGN-IN FOR THE THREE SITES (domain update). beyondcy.co (portfolio + login),
// track.beyondcy.co and dash.beyondcy.co are separate sites, so the session is kept in a cookie
// shared on ".beyondcy.co" instead of this site's own storage. The portfolio (lib/supabase.js)
// and the dashboard (src/lib/supabase.js) make their client the same way: keep all three in step
// (same cookie options, same @supabase/ssr + @supabase/supabase-js versions, default cookie name).
// On localhost the cookie is the browser default (this address only).
const host = typeof window !== 'undefined' ? window.location.hostname : '';
const onBeyondcy = host === 'beyondcy.co' || host.endsWith('.beyondcy.co');

// The shared cookie is "Secure": it only works on https. Until "Enforce HTTPS" is on in the repo's
// Pages settings, an http:// visit is switched to https:// here (else sign-in never sticks).
if (onBeyondcy && window.location.protocol === 'http:') {
  window.location.replace(`https://${window.location.host}${window.location.pathname}${window.location.search}${window.location.hash}`);
}

// The one and only Supabase client. Import it from here everywhere.
// Only the project URL and the publishable (anon) key are ever used: RLS protects the data.
export const supabase = createBrowserClient(url, key, {
  ...(onBeyondcy ? { cookieOptions: { domain: '.beyondcy.co', path: '/', sameSite: 'lax', secure: true } } : {}),
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // update v6 (file 05): sign-in and password-reset links are handled by the login page in the
    // portfolio. The tracker must not read (and use up) a reset code on its own address.
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
