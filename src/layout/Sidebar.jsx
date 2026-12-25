import { useEffect } from 'react';
import { Link, NavLink, useLocation, useMatch } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import { useAppData } from '../data/AppDataProvider.jsx';
import { useMaintenance } from '../maintenance/MaintenanceProvider.jsx';
import { useAttentionCount } from '../control/AttentionProvider.jsx';
import { NotificationsSwitch } from '../push/NotificationsSwitch.jsx';
import { accessSummary } from '../lib/access.js';
import { trackerPages } from './nav.js';
import { useSidebar } from './sidebarState.js';
import { AvatarEditor } from '../people/AvatarEditor.jsx';
import { Logo, LogoMark } from '../ui/bits.jsx';
import { IconActivity, IconDrawer, IconExternal, IconFlag, IconGrid, IconInbox, IconLayers, IconLogOut, IconMenu, IconPanel, IconPenNib, IconRaceFlag, IconTarget, IconUser, IconUsers, IconWrench, IconX } from '../ui/icons.jsx';
import { siteLink } from '../siteLinks.js';
import { useDesignRequests } from '../designRequests/DesignRequestsProvider.jsx';

function NavIcon({ icon, initial }) {
  if (icon === 'pen') return <IconPenNib />; // update v8: Design Request
  if (icon === 'race') return <IconRaceFlag />; // update v8: Leaderboard
  if (icon === 'master') return <IconLayers />;
  if (icon === 'me') return <IconUser />;
  if (icon === 'people') return <IconUsers />;
  if (icon === 'grid') return <IconGrid />;
  if (icon === 'target') return <IconTarget />;
  if (icon === 'flag') return <IconFlag />;
  if (icon === 'activity') return <IconActivity />;
  if (icon === 'wrench') return <IconWrench />;
  if (icon === 'inbox') return <IconInbox />;
  if (icon === 'drawer') return <IconDrawer />; // update v10: Backoffice
  return <span className="nav-initial">{initial}</span>;
}

/** `badge`: a small count after the label (Content Control: overdue + waiting for review). */
function NavItem({ to, end, label, icon, initial, className = '', badge = null, badgeLabel = null }) {
  return (
    <NavLink to={to} end={end} className={`nav-item ${className}`} title={badgeLabel ? `${label}: ${badgeLabel}` : label}>
      <span className="nav-icon" aria-hidden="true">
        <NavIcon icon={icon} initial={initial} />
      </span>
      <span className="nav-label">{label}</span>
      {badge != null && (
        <span className="nav-badge">
          <span aria-hidden="true">{badge > 99 ? '99+' : badge}</span>
          <span className="sr-only"> ({badgeLabel})</span>
        </span>
      )}
    </NavLink>
  );
}

/**
 * Trackers as expandable sections (Admin's "Trackers"; staff with brands in 2+ trackers, v7):
 * the open tracker shows its pages underneath.
 */
function TrackerList({ trackers, pagesFor, currentRoleId }) {
  return (
    <ul className="nav-wide">
      {trackers.map((t) => {
        const pages = pagesFor(t);
        const active = t.id === currentRoleId;
        const hasSub = pages.length > 1;
        return (
          <li key={t.id}>
            <Link
              to={pages.length === 1 ? pages[0].to : `/t/${t.id}`}
              className={`nav-item nav-tracker${active ? ' is-open' : ''}`}
              aria-current={active && !hasSub ? 'page' : undefined}
              title={t.name}
            >
              <span className="nav-icon" aria-hidden="true">
                <span className={`nav-dot${active ? ' is-active' : ''}`} />
              </span>
              <span className="nav-label">{t.name}</span>
            </Link>
            {active && hasSub && (
              <ul className="nav-sub">
                {pages.map((p) => (
                  <li key={p.to}>
                    <NavItem {...p} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const SHORTCUT = typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform ?? '') ? '⌘\\' : 'Ctrl+\\';

/** Shown at the top-left of the page header while the sidebar is hidden (desktop). */
export function SidebarReveal() {
  const sb = useSidebar();
  if (!sb || sb.mobile || sb.pinned) return null;
  return (
    <div className="page-reveal">
      <button
        type="button"
        className="icon-btn"
        data-sidebar-toggle="outside"
        aria-expanded={sb.peek}
        aria-controls="sidebar"
        title={`Show sidebar (${SHORTCUT})`}
        onClick={(e) => sb.setPinned(true, { keyboard: e.detail === 0 })}
      >
        <IconPanel width={18} height={18} />
        <span className="sr-only">Show sidebar</span>
      </button>
      <Link to="/" className="page-reveal-mark">
        <LogoMark height={26} />
      </Link>
    </div>
  );
}

export function Sidebar() {
  const { profile, signOut } = useAuth();
  const app = useAppData();
  const sb = useSidebar();
  const maintenance = useMaintenance();
  const attention = useAttentionCount();
  const designRequests = useDesignRequests(); // update v8: admins only (0 / nothing for everyone else)
  const newRequests = designRequests.newCount;
  const location = useLocation();
  const match = useMatch('/t/:roleId/*');

  const isAdmin = Boolean(profile?.role?.is_admin);
  const currentRoleId = match?.params.roleId ?? null;
  const { openDrawer } = sb;

  // a page change closes the phone drawer
  useEffect(() => openDrawer(false), [location.pathname, openDrawer]);

  // v7: staff see every tracker holding one of their brands, and inside it only their brands
  const pagesFor = (role) => trackerPages(role, app.visibleBrandsForRole(role.id), isAdmin);
  const mine = app.myTrackers;
  const openRole = app.rolesById[currentRoleId] && mine.some((t) => t.id === currentRoleId) ? app.rolesById[currentRoleId] : null;
  const currentRole = isAdmin ? openRole : openRole ?? (mine.length === 1 ? mine[0] : null);
  const currentPages = currentRole ? pagesFor(currentRole) : [];
  // the footer's second line: the role for Admin and stakeholders, the brands for staff (v7)
  const me = app.peopleById[profile?.id];
  const roleLine = isAdmin || !me ? profile?.role?.name : accessSummary(me, app);

  return (
    <>
      {/* phones (update v6, file 03): one compact bar: menu button, app icon, then the page's
          title and the small date/time widget (PageHeader puts those two into the slot) */}
      <div className="topbar">
        <button
          type="button"
          className="icon-btn topbar-menu"
          data-sidebar-toggle="outside"
          aria-expanded={sb.drawer}
          aria-controls="sidebar"
          onClick={(e) => sb.openDrawer(!sb.drawer, { keyboard: e.detail === 0 })}
        >
          <IconMenu width={22} height={22} />
          <span className="sr-only">Open menu</span>
          {/* update v8: new design requests wait in the menu (admins only) */}
          {isAdmin && newRequests > 0 && <span className="topbar-dot" aria-hidden="true" />}
        </button>
        <Link to="/" className="topbar-mark">
          <LogoMark height={28} />
        </Link>
        <div id="topbar-slot" className="topbar-slot" />
      </div>

      <aside
        id="sidebar"
        ref={sb.sidebarRef}
        className="sidebar"
        aria-label="Sidebar"
        data-open={sb.drawer}
        data-peek={sb.peek}
        inert={!sb.shown}
        onMouseEnter={sb.peek ? sb.panelEnter : undefined}
        onMouseLeave={sb.peek ? sb.panelLeave : undefined}
      >
        <div className="sidebar-head">
          <Link to="/" className="sidebar-mark">
            <Logo height={32} className="sidebar-logo" />
            <LogoMark height={30} className="sidebar-logo-mark" />
          </Link>
          {sb.mobile ? (
            <button type="button" className="icon-btn sidebar-toggle" onClick={() => sb.openDrawer(false)}>
              <IconX width={18} height={18} />
              <span className="sr-only">Close menu</span>
            </button>
          ) : (
            <button
              type="button"
              className="icon-btn sidebar-toggle"
              aria-expanded="true"
              aria-controls="sidebar"
              title={sb.peek ? 'Keep the sidebar open' : `Hide sidebar (${SHORTCUT})`}
              onClick={(e) => sb.setPinned(!sb.pinned || sb.peek, { keyboard: e.detail === 0 })}
            >
              <IconPanel width={18} height={18} />
              <span className="sr-only">{sb.peek ? 'Keep the sidebar open' : 'Hide sidebar'}</span>
            </button>
          )}
        </div>

        <nav className="sidebar-nav" aria-label="Main">
          {isAdmin ? (
            <>
              <NavItem to="/" end label="Dashboard" icon="grid" />
              {/* update v6 (file 01): for daily use, so right under Dashboard */}
              <NavItem
                to="/admin/content-control"
                label="Content Control"
                icon="inbox"
                badge={attention > 0 ? attention : null}
                badgeLabel={attention > 0 ? `${attention} overdue or waiting for review` : null}
              />
              <NavItem to="/admin/targets" label="Targets" icon="target" />
              {/* update v10 (file 01): the numbers of the Dashboard */}
              <NavItem to="/admin/backoffice" label="Backoffice" icon="drawer" />
              <NavItem to="/admin/projects" label="Projects" icon="flag" />
              {/* update v8 (file 05): the whole team's race, right after Projects */}
              <NavItem to="/leaderboard" label="Leaderboard" icon="race" />
              <NavItem to="/admin/activity" label="Activity Logs" icon="activity" />

              <p className="nav-section nav-wide">Trackers</p>
              <TrackerList trackers={app.trackers} pagesFor={pagesFor} currentRoleId={currentRoleId} />

              {/* icon rail: only the open tracker's pages */}
              {currentPages.length > 0 && (
                <ul className="nav-rail">
                  {currentPages.map((p) => (
                    <li key={p.to}>
                      <NavItem {...p} />
                    </li>
                  ))}
                </ul>
              )}

              <span className="nav-sep" aria-hidden="true" />
              <NavItem to="/admin/people" label="People" icon="people" />
              {/* only the Admin Beyondcy account (update v4, file 10) */}
              {maintenance.exempt === true && <NavItem to="/admin/maintenance" label="Maintenance" icon="wrench" />}
              {/* update v5 (file 04 §3): the Beyond 360° Dashboard, in a new tab */}
              <a href={siteLink('dash')} target="_blank" rel="noopener noreferrer" className="nav-item nav-external" title="Open Dashboard (new tab)">
                <span className="nav-icon" aria-hidden="true">
                  <IconExternal />
                </span>
                <span className="nav-label">
                  Open Dashboard <span aria-hidden="true">↗</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </span>
              </a>
              {/* update v8 (file 03): requests from the hidden public form, admins only, under Open Dashboard */}
              <NavItem
                to="/design-requests"
                label="Design Request"
                icon="pen"
                className="nav-item--requests"
                badge={newRequests > 0 ? newRequests : null}
                badgeLabel={newRequests > 0 ? `${newRequests} new ${newRequests === 1 ? 'request' : 'requests'}` : null}
              />
            </>
          ) : mine.length === 1 ? (
            <>
              <p className="nav-section nav-wide">{mine[0].name}</p>
              <ul>
                {currentPages.map((p) => (
                  <li key={p.to}>
                    <NavItem {...p} />
                  </li>
                ))}
              </ul>
              {/* update v8 (file 05): the Leaderboard, after the person's tracker pages */}
              <span className="nav-sep" aria-hidden="true" />
              <NavItem to="/leaderboard" label="Leaderboard" icon="race" />
            </>
          ) : (
            // brands in 2+ trackers (v7 §2): each tracker is its own section, like Admin's list
            <>
              <p className="nav-section nav-wide">Your trackers</p>
              <TrackerList trackers={mine} pagesFor={pagesFor} currentRoleId={currentRoleId} />
              {/* icon rail: the open tracker's pages, and one link for each other tracker */}
              <ul className="nav-rail">
                {mine.map((t) =>
                  t.id === currentRole?.id ? (
                    currentPages.map((p) => (
                      <li key={p.to}>
                        <NavItem {...p} />
                      </li>
                    ))
                  ) : (
                    <li key={t.id}>
                      <NavItem to={`/t/${t.id}`} label={t.name} icon="brand" initial={t.name.charAt(0)} />
                    </li>
                  ),
                )}
              </ul>
              {/* update v8 (file 05): the Leaderboard, after the person's trackers */}
              <span className="nav-sep" aria-hidden="true" />
              <NavItem to="/leaderboard" label="Leaderboard" icon="race" />
            </>
          )}
        </nav>

        <div className="sidebar-foot">
          {/* your own photo: click it to upload, adjust or remove (update v3, file 03); the same
              menu holds the Notifications switch (update v4, file 06) */}
          <AvatarEditor personId={profile?.id} size={32} className="who-photo" menuExtra={<NotificationsSwitch />} />
          <div className="who">
            <span className="who-name truncate">{profile?.display_name}</span>
            <span className="who-role">
              <span className="truncate" title={roleLine}>
                {roleLine}
              </span>
              <span aria-hidden="true"> · </span>
              <button type="button" className="link-btn who-signout" onClick={signOut}>
                Sign out
              </button>
            </span>
          </div>
          <button type="button" className="icon-btn rail-signout" onClick={signOut} title="Sign out">
            <IconLogOut />
            <span className="sr-only">Sign out</span>
          </button>
        </div>
      </aside>
      {sb.drawer && <div className="sidebar-scrim" onClick={() => sb.openDrawer(false)} aria-hidden="true" />}
    </>
  );
}
