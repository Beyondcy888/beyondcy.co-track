import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Navigate, Outlet, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { NoTrackerAccess } from '../auth/guards.jsx';
import { writeLastPage } from '../layout/nav.js';
import { useAppData } from '../data/AppDataProvider.jsx';
import { useMonth } from '../data/MonthContext.jsx';
import { TrackerProvider, useTracker } from '../data/TrackerProvider.jsx';
import { useCurrentMonth, useToday } from '../data/useNow.js';
import { PageHeader } from '../layout/PageHeader.jsx';
import { TrackModule } from '../track/TrackModule.jsx';
import { SummaryBoxes } from '../track/SummaryBoxes.jsx';
import { WeekReminder } from '../track/WeekReminder.jsx';
import { ContentTable } from '../table/ContentTable.jsx';
import { useContentFilters } from '../table/useContentFilters.js';
import { MonthCalendar } from '../calendar/MonthCalendar.jsx';
import { useCalendarMoves } from '../calendar/useCalendarMoves.js';
import { StatusBoard } from '../board/StatusBoard.jsx';
import { ItemDrawer } from '../drawer/ItemDrawer.jsx';
import { PageMenu, TrackerBanner } from '../banner/TrackerBanner.jsx';
import { useBanner } from '../banner/useBanner.js';
import { Avatar } from '../people/Avatar.jsx';
import { useProjects } from '../projects/ProjectsProvider.jsx';
import { Popover } from '../ui/Popover.jsx';
import { useToast } from '../ui/Toast.jsx';
import { FadeIn } from '../components/skeleton/Skeleton.jsx';
import { TrackerPageSkeleton } from '../components/skeleton/PageSkeletons.jsx';
import { reviewHref } from '../lib/control.js';
import { friendlyError } from '../lib/errors.js';
import { pageStats, targetsForMonth } from '../lib/progress.js';
import { isInMonth, monthName } from '../lib/time.js';
import { weekRange } from '../lib/week.js';
import { buildView } from './view.js';
import { useSavedView, ViewTabs } from './ViewTabs.jsx';

/**
 * /t/:roleId — the convenience lock. RLS is the real one: if this check were
 * skipped the database would still return nothing. No data loads on refusal.
 */
export function TrackerRoute() {
  const { roleId } = useParams();
  const app = useAppData();
  const role = app.rolesById[roleId];

  // v7: a tracker is yours when it holds at least one of your brands (Admin: every tracker)
  if (!app.myTrackers.some((t) => t.id === roleId)) return <NoTrackerAccess />;
  if (!role || role.is_admin || !role.layout) return <NoTrackerAccess />;

  return (
    <TrackerProvider key={roleId} roleId={roleId}>
      <Outlet />
    </TrackerProvider>
  );
}

function BrandPicker({ anchor, brands, onPick, onClose }) {
  return (
    <Popover anchor={anchor} onClose={onClose} label="Choose a brand" width={250}>
      <p className="popover-title">Which brand is it for?</p>
      {brands.map((b) => (
        <button key={b.id} type="button" className="menu-item" onClick={() => onPick(b.id)}>
          {b.name}
        </button>
      ))}
    </Popover>
  );
}

/**
 * Admin creating content (09 §6, update v7 §3): Brand (where the page has several) and PIC.
 * The PIC list is the active staff who handle the chosen brand (photo + name, v3 file 03).
 * Only one person handles it → pre-selected; several → Admin must choose (the database agrees);
 * nobody → nothing can be created until someone is given the brand in People.
 * People with a target for the brand that month are marked, as a hint.
 */
function BrandPicPicker({ anchor, brands, staffOf, targets, month, onPick, onClose }) {
  const id = useId();
  const [brand, setBrand] = useState(brands.length === 1 ? brands[0].id : '');
  const members = brand ? staffOf(brand) : [];
  const onlyOne = (brandId) => {
    const list = staffOf(brandId);
    return list.length === 1 ? list[0].id : '';
  };
  const [pic, setPic] = useState(() => (brand ? onlyOne(brand) : ''));
  const withTarget = new Set(
    brand
      ? targetsForMonth(targets, month)
          .filter((r) => r.brand_id === brand && r.target_reels + r.target_feed > 0)
          .map((r) => r.profile_id)
      : [],
  );
  const brandName = brands.find((b) => b.id === brand)?.name ?? '';
  const hint = !brand
    ? 'Choose the brand first.'
    : members.length === 0
      ? `Nobody handles ${brandName} yet. Give someone this brand in People first.`
      : members.length === 1
        ? `Pre-selected: the only person who handles ${brandName}.`
        : 'Choose the PIC: whose target this content counts toward.';

  return (
    <Popover anchor={anchor} onClose={onClose} label="New content" width={300} className="new-pop">
      <form
        className="new-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (brand && pic) onPick(brand, pic);
        }}
      >
        <p className="popover-title">New content</p>
        <label className="new-field" htmlFor={`${id}-brand`}>
          <span>Brand</span>
          <select
            id={`${id}-brand`}
            className="select"
            value={brand}
            onChange={(e) => {
              setBrand(e.target.value);
              setPic(onlyOne(e.target.value));
            }}
          >
            <option value="">Choose a brand</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="new-field new-pics" aria-describedby={`${id}-hint`}>
          <legend>PIC</legend>
          {members.length > 0 && (
            <div className="new-pic-list">
              {members.map((m) => (
                <label key={m.id} className={`new-pic${pic === m.id ? ' is-on' : ''}`}>
                  <input type="radio" name={`${id}-pic`} value={m.id} checked={pic === m.id} onChange={() => setPic(m.id)} required />
                  <Avatar id={m.id} size={28} />
                  <span className="truncate">{m.display_name}</span>
                  {withTarget.has(m.id) && members.length > 1 && <span className="new-pic-tag">has a target</span>}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <p className={`new-hint${brand && members.length === 0 ? ' is-warn' : ''}`} id={`${id}-hint`}>
          {hint}
        </p>
        <div className="new-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary btn-sm" disabled={!brand || !pic || !members.some((m) => m.id === pic)}>
            Create
          </button>
        </div>
      </form>
    </Popover>
  );
}

/**
 * One tracker page, top to bottom (update v3, file 05):
 * banner · greeting · four summary boxes · progress module with the this-week reminder ·
 * lanes · content table · calendar (drag to change a date) · status board; and the drawer.
 * Every section uses the same items as the page (My work = mine, Master = the tracker,
 * a brand page = that brand).
 * Update v4: staff see one of table / calendar / status board at a time (view tabs, file 03;
 * Admin keeps all three stacked), and the banner is the person's own (file 04).
 */
export function TrackerView({ kind }) {
  const { brandId } = useParams();
  const t = useTracker();
  const app = useAppData();
  const ps = useProjects();
  const toast = useToast();
  const { month, setMonth } = useMonth();
  const today = useToday();
  const currentMonth = useCurrentMonth();
  const moves = useCalendarMoves();
  const [searchParams, setSearchParams] = useSearchParams();
  const [picker, setPicker] = useState(null); // { anchor, publishDate }
  const [focusNew, setFocusNew] = useState(null);
  const [creating, setCreating] = useState(false);
  const [flashWeek, setFlashWeek] = useState(null);

  const baseView = useMemo(
    () => buildView({ role: t.role, brands: t.brands, kind, brandId, isAdmin: t.isAdmin, me: t.me, staffOf: t.staffOf }),
    [t.role, t.brands, kind, brandId, t.isAdmin, t.me, t.staffOf],
  );

  const items = useMemo(() => (baseView.filter ? t.items.filter(baseView.filter) : []), [t.items, baseView]);
  // v7: the PIC column also appears when this month's content has more than one PIC (someone who
  // no longer handles the brand, say), so it's clear whose each item is
  const view = useMemo(() => {
    if (!baseView.filter || baseView.showPic) return baseView;
    const pics = new Set(items.filter((i) => i.pic_id && (!i.publish_date || isInMonth(i.publish_date, month))).map((i) => i.pic_id));
    return pics.size > 1 ? { ...baseView, showPic: true } : baseView;
  }, [baseView, items, month]);
  const filters = useContentFilters({ items, month, view: view.filter ? view : EMPTY_VIEW });
  const openId = searchParams.get('item');
  const { roleId } = t;
  // the people who handle the page's brands (v7): lanes, the PIC filter, whose banner
  const { peopleOfBrands } = app;
  const pagePeople = useMemo(() => (view.laneBrands ? peopleOfBrands(view.laneBrands.map((b) => b.id)) : []), [view.laneBrands, peopleOfBrands]);
  const members = useMemo(() => pagePeople.filter((p) => p.is_active), [pagePeople]);
  // Admin chooses the PIC unless the page has one brand that exactly one person handles (v7 §3);
  // there the database picks them
  const adminPicksPic =
    t.isAdmin && !(view.brandChoices?.length === 1 && t.staffOf(view.brandChoices[0].id).length === 1);

  // whose banner: staff see their own; Admin sees the person's where one person handles the page, none otherwise
  const bannerOwner = t.isAdmin ? (members.length === 1 ? members[0].id : null) : t.me;

  // v7 §2: remember the last page this person used (they land there after the next login)
  const location = useLocation();
  useEffect(() => {
    if (!view.redirect && view.filter && !t.isAdmin) writeLastPage(t.me, location.pathname);
  }, [view.redirect, view.filter, t.isAdmin, t.me, location.pathname]);
  const banner = useBanner({
    profileId: bannerOwner,
    me: t.me,
    isAdmin: t.isAdmin,
    ownerName: bannerOwner ? t.peopleById[bannerOwner]?.display_name ?? null : null,
  });

  // staff: one view at a time, remembered per person and page; Admin: everything stacked
  const stacked = t.isAdmin;
  const [savedView, setSavedView] = useSavedView({ roleId, page: view.key ?? kind, personId: t.me });

  // the boxes and the progress module read the same numbers (05 §1)
  const stats = useMemo(
    () => (view.filter ? pageStats({ view, items, allItems: t.items, targets: t.targets, me: t.me, month, today }) : null),
    [view, items, t.items, t.targets, t.me, month, today],
  );

  // projects: staff see their own on every page of their tracker; Admin sees this tracker's people's
  const projects = useMemo(() => ps.forTracker(roleId), [ps, roleId]);

  const openItem = useCallback(
    (id) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('item', id);
        return next;
      });
    },
    [setSearchParams],
  );

  const closeItem = useCallback(() => {
    setFocusNew(null);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('item');
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  /** From the reminder: show the current month, open the calendar (staff), scroll to it, flash this week. */
  const showWeek = useCallback(() => {
    if (month !== currentMonth) setMonth(currentMonth);
    if (!stacked) setSavedView('calendar');
    setFlashWeek({ start: weekRange(today).start, key: Date.now() });
  }, [month, currentMonth, setMonth, today, stacked, setSavedView]);

  const create = async (brand, publishDate, picId = null) => {
    setPicker(null);
    if (creating) return;
    setCreating(true);
    const result = await t.createItem({ brandId: brand, publishDate, picId });
    setCreating(false);
    if (result.error) {
      toast(friendlyError(result.error), { tone: 'danger', duration: 6000 });
      return;
    }
    setFocusNew(result.data.id);
    openItem(result.data.id);
  };

  // New content: ask for the brand where there are several (and the PIC where Admin must choose)
  const startCreate = (anchor, publishDate = null) => {
    if (!adminPicksPic && view.brandChoices.length === 1) create(view.brandChoices[0].id, publishDate);
    else setPicker({ anchor, publishDate });
  };

  // keep ?item= (a nudge or notification opening an item) when the page sends you on
  if (view.redirect) return <Navigate to={{ pathname: view.redirect, search: location.search }} replace />;

  const scopeText = `${monthName(month)}, plus items with no date`;
  const tableEl = (
    <ContentTable view={view} items={items} people={pagePeople} filters={filters} onOpen={openItem} onCreate={startCreate} openId={openId} />
  );
  const calendarEl = (
    <MonthCalendar
      items={items}
      projects={projects}
      onOpen={openItem}
      onOpenProject={ps.openProject}
      onCreate={startCreate}
      showPic={view.showPic}
      drag={moves}
      flashWeek={flashWeek}
    />
  );
  const boardEl = (
    <StatusBoard
      view={view}
      items={filters.filtered}
      onOpen={openItem}
      filtersOn={filters.on}
      onClearFilters={filters.clear}
      scopeText={scopeText}
      progress={!filters.on && stats?.target ? { uploaded: stats.uploaded.total, target: stats.target.total } : null}
    />
  );
  const tabBase = `v-${view.key}`;
  const panel = (key, el) => (
    // every view stays mounted (instant switching, sorting and scroll kept); only one is shown
    <div key={key} className="view-panel" role="tabpanel" id={`${tabBase}-panel-${key}`} aria-labelledby={`${tabBase}-tab-${key}`} hidden={savedView !== key}>
      {el}
    </div>
  );

  return (
    <div className="tracker-page">
      <PageHeader
        crumb={view.crumb}
        title={view.title}
        showMonth
        menu={t.status === 'ready' ? <PageMenu ctl={banner} /> : null}
        top={t.status === 'ready' ? <TrackerBanner ctl={banner} /> : null}
      />

      {t.status === 'loading' && <TrackerPageSkeleton month={month} stacked={stacked} />}

      {t.status === 'error' && (
        <div className="notice notice-danger" role="alert">
          <div>
            <p>{t.error}</p>
            <button type="button" className="link-btn" onClick={() => t.reload()}>
              Try again
            </button>
          </div>
        </div>
      )}

      {t.status === 'ready' && (
        <FadeIn>
          <SummaryBoxes
            stats={stats}
            month={month}
            today={today}
            targetsHref={t.isAdmin ? `/admin/targets?month=${month}` : null}
            reviewHref={t.isAdmin ? reviewHref(view.brandChoices.map((b) => b.id)) : null}
            label={`${view.title} in numbers`}
            className="stat-boxes--page"
          />
          <TrackModule
            view={view}
            items={items}
            people={pagePeople}
            aside={<WeekReminder view={view} items={items} projects={projects} onOpen={openItem} onOpenProject={ps.openProject} onShowWeek={showWeek} />}
          />
          {stacked ? (
            <>
              {tableEl}
              {calendarEl}
              {boardEl}
            </>
          ) : (
            <div className="views">
              <ViewTabs value={savedView} onChange={setSavedView} idBase={tabBase} />
              {panel('table', tableEl)}
              {panel('calendar', calendarEl)}
              {panel('board', boardEl)}
            </div>
          )}
        </FadeIn>
      )}

      {picker &&
        (adminPicksPic ? (
          <BrandPicPicker
            anchor={picker.anchor}
            brands={view.brandChoices}
            staffOf={t.staffOf}
            targets={t.targets}
            month={picker.publishDate ? picker.publishDate.slice(0, 7) : month}
            onPick={(brand, pic) => create(brand, picker.publishDate, pic)}
            onClose={() => setPicker(null)}
          />
        ) : (
          <BrandPicker
            anchor={picker.anchor}
            brands={view.brandChoices}
            onPick={(id) => create(id, picker.publishDate)}
            onClose={() => setPicker(null)}
          />
        ))}

      {openId && t.status === 'ready' && (
        <ItemDrawer key={openId} itemId={openId} view={view} onClose={closeItem} focusContent={focusNew === openId} />
      )}
    </div>
  );
}

const EMPTY_VIEW = { showBrand: false, brandChoices: [] };
