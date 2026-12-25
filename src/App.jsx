import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthProvider.jsx';
import { useAuth } from './auth/AuthContext.js';
import { BlockedScreen, FullScreenLoading, NO_TRACKER, RequireAdmin, RequireAuth } from './auth/guards.jsx';
import { landingPath } from './layout/nav.js';
import { OldAuthPage, StakeholderGate } from './auth/routing.jsx';
import { ApiContext } from './data/ApiContext.js';
import { supabaseApi } from './data/api.js';
import { AppDataProvider, useAppData } from './data/AppDataProvider.jsx';
import { Shell } from './layout/Shell.jsx';
import { TrackerRoute, TrackerView } from './pages/TrackerPages.jsx';
import { Dashboard } from './admin/Dashboard.jsx';
import { PeoplePage } from './admin/PeoplePage.jsx';
import { TargetsPage } from './admin/TargetsPage.jsx';
import { BackofficePage } from './backoffice/BackofficePage.jsx';
import { ProjectsPage } from './projects/ProjectsPage.jsx';
import { ProjectsProvider } from './projects/ProjectsProvider.jsx';
import { ActivityPage } from './activity/ActivityPage.jsx';
import { ContentControlPage } from './control/ContentControlPage.jsx';
import { MaintenanceProvider } from './maintenance/MaintenanceProvider.jsx';
import { MaintenanceGate } from './maintenance/MaintenanceGate.jsx';
import { MaintenanceAdminPage, MaintenancePreview, RequireExempt } from './maintenance/MaintenanceAdminPage.jsx';
import { ToastProvider } from './ui/Toast.jsx';
import { ConfirmProvider } from './ui/Confirm.jsx';
import { PageHeader } from './layout/PageHeader.jsx';
import { DesignRequestsPage } from './designRequests/DesignRequestsPage.jsx';
import { LeaderboardPage } from './leaderboard/LeaderboardPage.jsx';

/** Update v8: the Leaderboard is for the tracker team: admins, and staff with at least one tracker. */
function RequireTeam({ children }) {
  const { profile } = useAuth();
  const app = useAppData();
  if (!profile?.role?.is_admin && !app.myTrackers.length) return <Navigate to="/" replace />;
  return children;
}

// The connection-test page only exists on the dev server (08 §5); it is not in production builds.
const DevCheck = import.meta.env.DEV ? lazy(() => import('./dev/DevCheck.jsx')) : null;

/**
 * "/" → Admin's Dashboard (09 §9). Staff (update v7, 01 §2) land on the last page they used,
 * if it's still theirs, else the first page of their first tracker.
 */
function Home() {
  const { profile } = useAuth();
  const app = useAppData();
  if (profile.role?.is_admin) return <Dashboard />;
  const to = landingPath(profile.id, { trackers: app.myTrackers, visibleBrandsForRole: app.visibleBrandsForRole, isAdmin: false });
  if (!to) return <BlockedScreen message={NO_TRACKER} />;
  return <Navigate to={to} replace />;
}

function AppDataGate({ children }) {
  const app = useAppData();
  const { profile } = useAuth();
  if (app.status === 'loading') return <FullScreenLoading />;
  // a staff role without a single brand (v7): nothing to show yet. (After a live change the
  // profile is re-read too, and RequireAuth takes over; no flash while it arrives.)
  if (app.status === 'ready' && app.accessVersion === 0 && !profile?.role?.is_admin && app.myTrackers.length === 0) {
    return <BlockedScreen message={NO_TRACKER} />;
  }
  if (app.status === 'error') {
    return (
      <div className="center-screen">
        <div className="notice notice-danger" role="alert">
          <div>
            <p>{app.error}</p>
            <button type="button" className="link-btn" onClick={app.reload}>
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }
  return children;
}

function SignedInLayout() {
  const { user } = useAuth();
  return (
    <AppDataProvider key={user?.id}>
      <AppDataGate>
        {/* projects are loaded once for the whole app: calendars, reminders and the popup read them */}
        <ProjectsProvider>
          <Shell />
        </ProjectsProvider>
      </AppDataGate>
    </AppDataProvider>
  );
}

function NotFound() {
  return (
    <>
      <PageHeader title="Not found" />
      <div className="notice">
        <p>
          This page doesn't exist. <Link to="/">Go to your tracker</Link>
        </p>
      </div>
    </>
  );
}

// Maintenance (update v4, file 10) is read before routing: the gate shows the maintenance page
// on every route while Tracker maintenance is on (except for the Admin Beyondcy account).
// Above it (update v5, file 03), a signed-in Stakeholder is sent to the Dashboard before any
// tracker data loads, also during Tracker maintenance.
// It lives here, in the shared path, so the dev mock gets it too.
export function AppRoutes() {
  return (
    <StakeholderGate>
      <MaintenanceProvider>
        <MaintenanceGate>
          <RoutesInner />
        </MaintenanceGate>
      </MaintenanceProvider>
    </StakeholderGate>
  );
}

function RoutesInner() {
  return (
    <Routes>
      {/* update v6 (file 05): the login page lives in the portfolio; these old addresses redirect */}
      <Route path="/login" element={<OldAuthPage page="login" />} />
      <Route path="/reset-password" element={<OldAuthPage page="reset-password" />} />
      <Route path="/maintenance-preview" element={<MaintenancePreview />} />
      {DevCheck && (
        <Route
          path="/dev-check"
          element={
            <Suspense fallback={<FullScreenLoading />}>
              <DevCheck />
            </Suspense>
          }
        />
      )}
      <Route element={<RequireAuth />}>
        <Route element={<SignedInLayout />}>
          <Route index element={<Home />} />
          <Route
            path="admin/content-control"
            element={
              <RequireAdmin>
                <ContentControlPage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/targets"
            element={
              <RequireAdmin>
                <TargetsPage />
              </RequireAdmin>
            }
          />
          {/* update v10 (file 01): where admins put in the numbers the Dashboard shows */}
          <Route
            path="admin/backoffice"
            element={
              <RequireAdmin>
                <BackofficePage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/projects"
            element={
              <RequireAdmin>
                <ProjectsPage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/activity"
            element={
              <RequireAdmin>
                <ActivityPage />
              </RequireAdmin>
            }
          />
          <Route
            path="admin/people"
            element={
              <RequireAdmin>
                <PeoplePage />
              </RequireAdmin>
            }
          />
          {/* update v8 (file 03): admins only; staff and stakeholders get the usual "not yours" handling */}
          <Route
            path="design-requests"
            element={
              <RequireAdmin>
                <DesignRequestsPage />
              </RequireAdmin>
            }
          />
          {/* update v8 (file 05): the whole team (admins and staff); stakeholders never reach the tracker */}
          <Route
            path="leaderboard"
            element={
              <RequireTeam>
                <LeaderboardPage />
              </RequireTeam>
            }
          />
          <Route
            path="admin/maintenance"
            element={
              <RequireExempt>
                <MaintenanceAdminPage />
              </RequireExempt>
            }
          />
          <Route path="t/:roleId" element={<TrackerRoute />}>
            <Route index element={<TrackerView kind="main" />} />
            <Route path="master" element={<TrackerView kind="master" />} />
            <Route path="brand/:brandId" element={<TrackerView kind="brand" />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Route>
    </Routes>
  );
}

/** Shared UI providers (also used by the dev mock). */
export function UiProviders({ children }) {
  return (
    <ToastProvider>
      <ConfirmProvider>{children}</ConfirmProvider>
    </ToastProvider>
  );
}

// The router lives under the app's base path (import.meta.env.BASE_URL): "/" online and with
// npm run dev, a sub-folder in the local preview of all three sites. In-app links use router paths; never hard-code the base.
export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ApiContext.Provider value={supabaseApi}>
        <AuthProvider>
          <UiProviders>
            <AppRoutes />
          </UiProviders>
        </AuthProvider>
      </ApiContext.Provider>
    </BrowserRouter>
  );
}
