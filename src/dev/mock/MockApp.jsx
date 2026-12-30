// DEV ONLY: `npm run mock` → the real UI on fake data, no Supabase.
// Pick who you are with ?as=admin|admin2|excel|dika|zaki|arum|ilyas|anne|rina|bagas|client|out
// (remembered for the tab). ?bar=0 hides the persona bar (for clean screenshots).
// ?race=leader|overtake|newcomer|takeover (v11): everybody has seen the race, then this overtake happens; so
// whoever opens the Leaderboard sees it once. Reload the address to get it again.
// "admin" is Admin Beyondcy (maintenance-exempt); "admin2" is a second Admin who is locked out.
import { useCallback, useMemo, useRef, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AppRoutes, UiProviders } from '../../App.jsx';
import { AuthContext } from '../../auth/AuthContext.js';
import { ApiContext } from '../../data/ApiContext.js';
import { currentMonthWIB, monthStart, shiftMonth } from '../../lib/time.js';
import { createStore } from './store.js';
import { createMockApi } from './mockApi.js';
import { standings } from './v8.js';
import '../dev.css';

const PERSONAS = {
  admin: 'u-admin',
  admin2: 'u-admin2',
  excel: 'u-excel',
  dika: 'u-dika',
  zaki: 'u-zaki',
  arum: 'u-arum',
  ilyas: 'u-ilyas',
  anne: 'u-anne',
  rina: 'u-rina',
  bagas: 'u-bagas',
  client: 'u-client', // a Stakeholder (v5): the tracker sends them to the dashboard
  out: null,
};

function read(key, fallback) {
  try {
    return sessionStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function initialPersona() {
  const params = new URLSearchParams(window.location.search);
  const as = params.get('as');
  if (as && as in PERSONAS) write('mock-as', as);
  if (params.has('bar')) write('mock-bar', params.get('bar'));
  // ?slow=1500: every mock answer takes that much longer (see the skeleton loading); ?slow=0 turns it off
  if (params.has('slow')) write('mock-slow', params.get('slow'));
  globalThis.__mockDelay = Math.min(Number(read('mock-slow', '0')) || 0, 10000);
  return read('mock-as', 'arum');
}

const store = createStore(); // one store per page load (survives StrictMode re-renders)
const race = new URLSearchParams(window.location.search).get('race');
let raceReady = !['leader', 'overtake', 'newcomer', 'takeover'].includes(race);
/** ?race=…: the order of now is what everybody has seen, and then somebody overtakes. */
function prepareRace(api) {
  if (raceReady) return;
  raceReady = true;
  const month = monthStart(currentMonthWIB());
  const order = standings(store, month, monthStart(shiftMonth(currentMonthWIB(), 1))).slice(0, 3).map((s) => s.profile_id);
  store.people.forEach((p) => (store.leaderboardSeen[p.id] = { month, order, seen_at: new Date().toISOString() }));
  api.lbScenario(race);
}

export function MockApp() {
  const [persona, setPersona] = useState(initialPersona);
  const [version, setVersion] = useState(0);
  const personaRef = useRef(PERSONAS[persona]);
  personaRef.current = PERSONAS[persona];
  const api = useMemo(() => {
    const made = createMockApi(store, personaRef);
    prepareRace(made);
    return made;
  }, []);
  if (typeof window !== 'undefined') window.__mock = { api, store };

  const switchTo = useCallback((next) => {
    write('mock-as', next);
    setPersona(next);
    window.history.replaceState(null, '', import.meta.env.BASE_URL);
  }, []);

  const person = store.people.find((p) => p.id === PERSONAS[persona]) ?? null;
  const role = person ? store.roles.find((r) => r.id === person.role_id) ?? null : null;

  const auth = useMemo(
    () => ({
      ready: true,
      session: person ? { user: { id: person.id } } : null,
      user: person ? { id: person.id } : null,
      profile: person ? { id: person.id, display_name: person.display_name, role_id: person.role_id, is_active: person.is_active, role } : null,
      profileStatus: person ? 'ready' : 'idle',
      profileError: null,
      leaving: false,
      // the live tracker goes to the login page in the portfolio; the mock just becomes "signed out"
      async signOut() {
        write('mock-as', 'out');
        setPersona('out');
      },
      reloadProfile: () => setVersion((v) => v + 1),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [persona, version, person?.role_id, person?.is_active, person?.display_name],
  );

  const showBar = read('mock-bar', '1') !== '0';

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ApiContext.Provider value={api}>
        <AuthContext.Provider value={auth}>
          <UiProviders>
            <AppRoutes key={persona} />
            {showBar && (
              <div className="mock-bar">
                <span>Mock data</span>
                <label>
                  <span className="sr-only">View as</span>
                  <select value={persona} onChange={(e) => switchTo(e.target.value)}>
                    {Object.keys(PERSONAS).map((k) => (
                      <option key={k} value={k}>
                        {k === 'out' ? 'signed out' : k}
                      </option>
                    ))}
                  </select>
                </label>
                {/* update v8: try the live parts without the public form or real uploads */}
                <button type="button" title="Somebody sends the public design request form (admins see the card, badge and toast)" onClick={() => api.remoteDesignRequest()}>
                  + Request
                </button>
                {/* update v9: try the race, the tug of war and the "database not updated yet" state */}
                <label>
                  <span className="sr-only">Race test</span>
                  <select
                    value=""
                    title="Leaderboard tests: the change plays on the open Leaderboard, or the next time it is opened"
                    onChange={(e) => {
                      if (e.target.value) api.lbScenario(e.target.value);
                    }}
                  >
                    <option value="">Race test…</option>
                    <option value="leader">2nd takes 1st (trip + trophy)</option>
                    <option value="overtake">3rd takes 2nd (overtake)</option>
                    <option value="newcomer">Newcomer takes 3rd</option>
                    <option value="takeover">4th goes straight to 1st</option>
                    <option value="reels">+1 Reels upload</option>
                    <option value="feed">+1 Feed upload</option>
                    <option value="two">Only two runners</option>
                    <option value="one">Only one runner</option>
                    <option value="nobody">Nobody yet</option>
                    <option value="v8">Database not updated (toggle)</option>
                  </select>
                </label>
              </div>
            )}
          </UiProviders>
        </AuthContext.Provider>
      </ApiContext.Provider>
    </BrowserRouter>
  );
}
