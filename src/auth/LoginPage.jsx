// The one login page for the Tracker and the Beyond 360° Dashboard (update v5, file 03).
// The background is the maintenance page's fluid shapes; on top, a frosted dark card.
// No sign-up: accounts are created by Admin Beyondcy in Supabase.
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.js';
import { FluidBackground } from './FluidBackground.jsx';
import { destinationAfterSignIn, GoToDashboard, readNext } from './routing.jsx';
import { Logo } from '../ui/bits.jsx';
import { IconAlert } from '../ui/icons.jsx';

export function AuthLayout({ children }) {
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

export function AuthError({ children }) {
  return (
    <p className="auth-error" role="alert">
      <IconAlert width={16} height={16} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function LoginPage() {
  const { ready, session, profile, profileStatus, signIn, requestPasswordReset } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState('signin'); // signin | forgot | sent
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // ?next=dashboard lives in the address, so it survives a failed attempt and "Forgot password?"
  const next = readNext(location.search);
  const from = typeof location.state?.from === 'string' ? location.state.from : '/';

  // Signed in (already, or just now): wait for the profile, then go where this person belongs.
  const signedIn = ready && session && !busy;
  if (signedIn && profileStatus === 'ready') {
    const dest = destinationAfterSignIn(profile, { next, from });
    return dest.dashboard ? <GoToDashboard /> : <Navigate to={dest.path} replace />;
  }
  if (signedIn && profileStatus === 'error') return <Navigate to={from} replace />; // "Try again" lives there
  const waiting = busy || Boolean(ready && session); // signing in, or the profile is on its way

  async function onSignIn(e) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    const result = await signIn(email, password);
    if (result.error) setError(result.error);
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
    const result = await requestPasswordReset(email);
    setBusy(false);
    if (result.error) setError(result.error);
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
          <p className="auth-text">One sign-in for the Beyondcy Tracker and the Beyond{' '}360°{' '}Dashboard.</p>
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
