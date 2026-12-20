import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApi } from '../data/ApiContext.js';
import { useAppData } from '../data/AppDataProvider.jsx';
import { useToast } from '../ui/Toast.jsx';
import { MonthProvider } from '../data/MonthContext.jsx';
import { AttentionProvider } from '../control/AttentionProvider.jsx';
import { DesignRequestsProvider } from '../designRequests/DesignRequestsProvider.jsx';
import { NudgeProvider } from '../nudge/NudgeProvider.jsx';
import { MaintenanceBar } from '../maintenance/MaintenanceAdminPage.jsx';
import { listenForNavigation, resync } from '../push/push.js';
import { Sidebar } from './Sidebar.jsx';
import { SidebarContext, useSidebarController } from './sidebarState.js';
import { usePageLock } from './usePageLock.js';

/** Push notifications (update v4, file 06): re-save this device silently, and follow taps on notifications. */
function PushHooks() {
  const api = useApi();
  const navigate = useNavigate();
  useEffect(() => {
    resync(api);
  }, [api]);
  useEffect(() => listenForNavigation(navigate), [navigate]);
  return null;
}

/**
 * Update v7 (01 §1): Admin changed my brands while I'm in the app. The data is already re-read
 * (AppDataProvider); here the person is told, and a tracker page that is no longer theirs is
 * left for their first available page ("/" picks it). A brand page of a tracker they still have
 * sends itself back to the tracker (pages/view.js).
 */
function AccessWatcher() {
  const app = useAppData();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const seen = useRef(app.accessVersion);
  const { accessVersion, myTrackers } = app;
  useEffect(() => {
    if (seen.current === accessVersion) return;
    seen.current = accessVersion;
    toast('Your brands were updated.');
    const m = /^\/t\/([^/]+)/.exec(location.pathname);
    if (m && !myTrackers.some((t) => t.id === m[1])) navigate('/', { replace: true });
  }, [accessVersion, myTrackers, location.pathname, navigate, toast]);
  return null;
}

export function Shell() {
  const sidebar = useSidebarController();
  usePageLock(); // update v9 (file 08): on phones, the page behind an open popup or menu does not scroll
  const state = sidebar.pinned ? 'pinned' : 'hidden';
  return (
    <MonthProvider>
      <SidebarContext.Provider value={sidebar}>
        {/* update v6 (file 01): the Content Control badge (admins) and nudges (the popup, the dialog) */}
        <AttentionProvider>
          {/* update v8 (file 03): design requests for admins (badge, toast, live cards); nothing for anyone else */}
          <DesignRequestsProvider>
            <NudgeProvider>
              <PushHooks />
              <AccessWatcher />
              <a className="skip-link" href="#main">
                Skip to content
              </a>
              <div className="app" data-sidebar={state}>
                <Sidebar />
                {sidebar.peekAllowed && (
                  // the far-left hot zone: hold the cursor here to peek at the hidden sidebar
                  <div className="peek-zone" aria-hidden="true" onMouseEnter={sidebar.edgeEnter} onMouseLeave={sidebar.edgeLeave} />
                )}
                <main className="app-main" id="main" tabIndex={-1}>
                  {/* Admin Beyondcy only, while maintenance is on (update v4, file 10) */}
                  <MaintenanceBar />
                  <div className="app-content">
                    <Outlet />
                  </div>
                </main>
              </div>
            </NudgeProvider>
          </DesignRequestsProvider>
        </AttentionProvider>
      </SidebarContext.Provider>
    </MonthProvider>
  );
}
