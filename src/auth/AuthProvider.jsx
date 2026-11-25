import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { friendlyError } from '../lib/errors.js';
import { loginLink, siteLink } from '../siteLinks.js';
import { AuthContext } from './AuthContext.js';

const PROFILE_SELECT = 'id, display_name, role_id, is_active, role:roles(id, name, is_admin, layout)';

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = still checking
  const [profileState, setProfileState] = useState({ status: 'idle', profile: null, error: null });
  const [leaving, setLeaving] = useState(false);
  const request = useRef(0);

  // 1. session: read once, then follow changes. Never call Supabase inside the
  //    onAuthStateChange callback itself (it can deadlock the auth client).
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setSession(data.session ?? null);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next ?? null);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;

  // 2. profile + role for the signed-in person
  const loadProfile = useCallback(async (id) => {
    const ticket = ++request.current;
    // a reload keeps showing the current profile; only a first load shows "loading"
    setProfileState((s) => (s.profile?.id === id ? s : { status: 'loading', profile: null, error: null }));
    const { data, error } = await supabase.from('profiles').select(PROFILE_SELECT).eq('id', id).maybeSingle();
    if (ticket !== request.current) return; // a newer request won
    setProfileState({
      status: error ? 'error' : 'ready',
      profile: data ?? null,
      error: error ? friendlyError(error) : null,
    });
  }, []);

  useEffect(() => {
    if (!userId) {
      request.current += 1;
      setProfileState({ status: 'idle', profile: null, error: null });
      return;
    }
    loadProfile(userId);
  }, [userId, loadProfile]);

  // Sign out → signed out of the Tracker and the Dashboard → the login page (in the portfolio),
  // which comes back to the tracker's first page after the next sign-in (update v6, file 05).
  const signOut = useCallback(async () => {
    setLeaving(true);
    await supabase.removeAllChannels();
    await supabase.auth.signOut({ scope: 'local' });
    window.location.replace(loginLink(siteLink('track')));
  }, []);

  const reloadProfile = useCallback(() => {
    if (userId) loadProfile(userId);
  }, [userId, loadProfile]);

  const value = useMemo(
    () => ({
      ready: session !== undefined,
      session: session ?? null,
      user: session?.user ?? null,
      profile: profileState.profile,
      profileStatus: profileState.status,
      profileError: profileState.error,
      leaving,
      signOut,
      reloadProfile,
    }),
    [session, profileState, leaving, signOut, reloadProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
