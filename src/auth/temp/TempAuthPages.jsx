// TEMPORARY (30 Nov 2026): the sign-in pages are back in the tracker while beyondcy.co/login is
// down (GitHub hasn't finished connecting the beyondcy.co domain). The tracker and the dashboard
// send signed-out people here (siteLinks.js: LOGIN_SITE). The session is the same shared
// ".beyondcy.co" cookie, so signing in here also signs you in on the dashboard.
// To undo: set LOGIN_SITE back to 'site' in BOTH siteLinks.js files, put the two OldAuthPage
// routes back in App.jsx, and delete this folder.
import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext.js';
import { supabase } from '../../lib/supabase.js';
import { isActiveStakeholder } from '../../lib/roles.js';
import { siteLink } from '../../siteLinks.js';
import { FluidBackground } from './FluidBackground.jsx';
import { AppSkeleton } from '../../components/skeleton/PageSkeletons.jsx';
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from '../../components/skeleton/Skeleton.jsx';
import { Logo } from '../../ui/bits.jsx';
import { IconAlert } from '../../ui/icons.jsx';
import './temp-login.css';

const MIN_LENGTH = 8;
const AUTH_PAGES = /\/(login|reset-password)\/?$/;

/** Sign-in and reset errors as plain sentences (same wording as the portfolio's login page). */
function authError(err) {
  const message = typeof err === 'string' ? err : err?.message || err?.error_description || err?.msg || '';
  const status = typeof err === 'object' ? err?.status : undefined;
  if (/invalid login credentials/i.test(message)) return 'Email or password is incorrect.';
  if (/email not confirmed/i.test(message)) return "This account isn't confirmed yet. Ask Admin Beyondcy.";
  if (status === 429 || /rate limit|too many|security purposes/i.test(message)) return 'Too many attempts. Wait a minute and try again.';
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(message)) return "Can't reach the server. Check your connection and try again.";
  if (/same.*password|different from the old/i.test(message)) return "Choose a password you haven't used before.";
  if (/session.*missing|jwt expired|invalid jwt|refresh token|code verifier|invalid.*code|expired/i.test(message)) return 'This link has expired. Ask for a new one.';
  return message || 'Something went wrong. Try again.';
}

/**
 * The `next` address, but ONLY a page of the Tracker or the Dashboard (never another site, never
 * http:// online, never the sign-in pages themselves). Anything else gives null.
 */
function safeNext(next) {
  if (typeof next !== 'string' || !next) return null;
  let url;
  try {
    url = new URL(next);
  } catch {
    return null;
  }
  if (url.username || url.password || AUTH_PAGES.test(url.pathname)) return null;
  for (const key of ['track', 'dash']) {
    const base = new URL(siteLink(key));
    if (url.origin === base.origin && url.pathname.startsWith(base.pathname)) return url.href;
  }
  return null;
}

function AuthLayout({ children }) {
  return (
    <div className="auth">
      <FluidBackground />
      <main className="auth-scroll">
        <div className="auth-card">
          <Logo height={28} className="auth-logo" />
          {children}
        </div>
        <p className="auth-foot">© {new Date().getFullYear()} Beyondcy Kreatif Global</p>
      </main>
    </div>
  );
}

function AuthError({ children }) {
  return (
    <p className="auth-error" role="alert">
      <IconAlert width={16} height={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** Leaves for `to` with a full page load (the tracker or the dashboard). */
function GoTo({ to }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);
  return <AppSkeleton label="Opening" />;
}

export function TempLoginPage() {
  const { ready, session, profile, profileStatus } = useAuth();
  const { search } = useLocation();
  const [mode, setMode] = useState('signin'); // signin | forgot | sent
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const next = safeNext(new URLSearchParams(search).get('next'));

  // Signed in (already, or just now): wait for the profile, then go where this person belongs.
  const signedIn = ready && session && !busy;
  if (signedIn && profileStatus === 'ready') {
    return <GoTo to={next ?? siteLink(isActiveStakeholder(profile) ? 'dash' : 'track')} />;
  }
  if (signedIn && profileStatus === 'error') return <GoTo to={siteLink('track')} />; // "Try again" lives there
  const waiting = busy || Boolean(ready && session);

  async function onSignIn(e) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) setError(authError(signInError));
    setBusy(false); // on success the profile loads, then the check above sends you on
  }

  async function onForgot(e) {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Enter the email you sign in with.');
      return;
    }
    setBusy(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: siteLink('track', 'reset-password'),
    });
    setBusy(false);
    if (resetError) setError(authError(resetError));
    else setMode('sent');
  }

  const switchMode = (nextMode) => {
    setError(null);
    setMode(nextMode);
  };

  return (
    <AuthLayout>
      {mode === 'signin' && (
        <form className="auth-form" onSubmit={onSignIn} noValidate aria-busy={waiting}>
          <h1 className="auth-title">Welcome back</h1>
          <p className="auth-text">One sign-in for the Beyondcy Tracker and the Beyond{' '}360°{' '}Dashboard.</p>
          <div className="field-box">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@beyondcy.co"
              autoFocus
            />
          </div>
          <div className="field-box">
            <label htmlFor="password">Password</label>
            <div className="field-box-row">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
              />
              <button
                type="button"
                className="field-box-toggle"
                onClick={() => setShowPassword((s) => !s)}
                aria-pressed={showPassword}
                aria-controls="password"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>
          {error && <AuthError>{error}</AuthError>}
          <button type="submit" className="btn btn-primary auth-submit" disabled={waiting}>
            {waiting ? 'Signing in…' : 'Sign in'}
          </button>
          <div className="auth-links">
            <button type="button" className="link-btn auth-link" onClick={() => switchMode('forgot')}>
              Forgot password?
            </button>
          </div>
        </form>
      )}

      {mode === 'forgot' && (
        <form className="auth-form" onSubmit={onForgot} noValidate>
          <h1 className="auth-title">Reset your password</h1>
          <p className="auth-text">Enter the email you sign in with. We'll send a link to set a new password.</p>
          <div className="field-box">
            <label htmlFor="reset-email">Email</label>
            <input
              id="reset-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@beyondcy.co"
              autoFocus
            />
          </div>
          {error && <AuthError>{error}</AuthError>}
          <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
            {busy ? 'Sending…' : 'Send reset link'}
          </button>
          <div className="auth-links">
            <button type="button" className="link-btn auth-link" onClick={() => switchMode('signin')}>
              Back to sign in
            </button>
          </div>
        </form>
      )}

      {mode === 'sent' && (
        <div className="auth-form" role="status">
          <h1 className="auth-title">Check your email</h1>
          <p className="auth-text">
            If an account exists for <strong>{email.trim()}</strong>, a reset link is on its way. Open it in this
            browser, on this device.
          </p>
          <div className="auth-links">
            <button type="button" className="link-btn auth-link" onClick={() => switchMode('signin')}>
              Back to sign in
            </button>
          </div>
        </div>
      )}
    </AuthLayout>
  );
}

/**
 * Landing page of the reset email. The tracker's client doesn't read codes from the address by
 * itself (detectSessionInUrl: false), so this page exchanges the ?code= once, here.
 */
export function TempResetPasswordPage() {
  const { ready, session } = useAuth();
  const [link, setLink] = useState('checking'); // checking | ok | expired
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    const url = new URL(window.location.href);
    const code = url.searchParams.get('code');
    const linkError = url.searchParams.get('error_description') || new URLSearchParams(url.hash.slice(1)).get('error_description');
    // take the code out of the address so a refresh doesn't try to use it twice
    if (code || linkError) window.history.replaceState(null, '', url.pathname);
    if (linkError) {
      setLink('expired');
      return undefined;
    }
    if (!code) {
      setLink('ok'); // no code: fine when already signed in (checked below)
      return undefined;
    }
    supabase.auth.exchangeCodeForSession(code).then(({ error: exchangeError }) => {
      if (alive) setLink(exchangeError ? 'expired' : 'ok');
    });
    return () => {
      alive = false;
    };
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_LENGTH) {
      setError(`Use at least ${MIN_LENGTH} characters.`);
      return;
    }
    if (password !== repeat) {
      setError("The two passwords don't match.");
      return;
    }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) setError(authError(updateError));
    else setDone(true);
  }

  let body;
  if (!ready || link === 'checking') {
    body = (
      <SkeletonRegion label="Checking your reset link" className="auth-form sk-auth">
        <SkeletonLine width="62%" size="xl" />
        <SkeletonLine width="86%" size="sm" />
        <SkeletonBlock height={48} radius={12} />
        <SkeletonBlock height={48} radius={12} />
        <SkeletonBlock height={48} radius={999} />
      </SkeletonRegion>
    );
  } else if (done) {
    body = (
      <div className="auth-form" role="status">
        <h1 className="auth-title">Password updated</h1>
        <p className="auth-text">You can use your new password from now on.</p>
        <button type="button" className="btn btn-primary auth-submit" onClick={() => window.location.replace(siteLink('track'))}>
          Continue
        </button>
      </div>
    );
  } else if (link === 'expired' || !session) {
    body = (
      <div className="auth-form">
        <h1 className="auth-title">This link has expired</h1>
        <p className="auth-text">
          Reset links work once, for a short time, and only in the browser where you asked for them. Request a new one
          from the sign-in page.
        </p>
        <a className="btn btn-primary auth-submit" href={siteLink('track', 'login')}>
          Go to sign in
        </a>
      </div>
    );
  } else {
    body = (
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <h1 className="auth-title">Set a new password</h1>
        <p className="auth-text">For your Beyondcy Tracker and Beyond 360° Dashboard sign-in.</p>
        <div className="field-box">
          <label htmlFor="new-password">New password</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={`At least ${MIN_LENGTH} characters`}
            autoFocus
          />
        </div>
        <div className="field-box">
          <label htmlFor="repeat-password">Repeat the password</label>
          <input
            id="repeat-password"
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
          />
        </div>
        {error && <AuthError>{error}</AuthError>}
        <button type="submit" className="btn btn-primary auth-submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save password'}
        </button>
      </form>
    );
  }

  return <AuthLayout>{body}</AuthLayout>;
}
