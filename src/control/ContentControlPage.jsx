// Content Control (update v6, file 01): ONE place where admins see what needs their attention
// and act on it. Three tabs with live counts:
//   Overdue             → Nudge · Open
//   Waiting for review  → Mark as Uploaded · Request revision · Open   (oldest first)
//   In revision         → Nudge · Open
// The brand filter, the tab and the open item live in the address
// (/admin/content-control?tab=review&brands=beefix), so "N waiting for review" on any page can
// link straight to the right list.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { brandStyle, orderBrands } from '../config/brandStyle.js';
import { ListSkeleton } from '../components/skeleton/PageSkeletons.jsx';
import { FadeIn } from '../components/skeleton/Skeleton.jsx';
import { useAppData } from '../data/AppDataProvider.jsx';
import { TrackerProvider, useTracker } from '../data/TrackerProvider.jsx';
import { useNow, useToday } from '../data/useNow.js';
import { ItemDrawer } from '../drawer/ItemDrawer.jsx';
import { PageHeader } from '../layout/PageHeader.jsx';
import {
  inTab,
  isOverdue,
  needsAttention,
  overdueDays,
  overdueText,
  parseBrands,
  revisedRound,
  sortForTab,
  stageOf,
  STAGES,
  TAB_LABELS,
  TABS,
  waitingSince,
  waitingText,
} from '../lib/control.js';
import { STATUS_LABELS, TYPE_LABELS } from '../lib/fields.js';
import { safeHref, shortLink } from '../lib/links.js';
import { formatWeekdayDate } from '../lib/time.js';
import { NudgeButton, NudgeLine } from '../nudge/NudgeBits.jsx';
import { useNudges } from '../nudge/NudgeProvider.jsx';
import { Person } from '../people/Avatar.jsx';
import { ReviewButtons } from '../review/ReviewActions.jsx';
import { NeedsPicBadge, RelativeTime, TypeIcon } from '../ui/bits.jsx';
import { IconArrowUpRight, IconCalendar, IconComment, IconSearch } from '../ui/icons.jsx';
import { BrandChip } from './BrandChip.jsx';

const BASE = import.meta.env.BASE_URL;
const CONTROL_VIEW = { key: 'control', showBrand: true, brandChoices: null };
// What the cat says when a tab is empty (the owner's cat, update v6)
const EMPTY = {
  overdue: {
    title: 'Nothing overdue.',
    line: 'The cat looked everywhere and found nothing to glare at. Every dated item is on time.',
    foot: 'All caught up',
  },
  review: {
    title: 'Nothing to review.',
    line: 'The cat checked twice. No content is waiting for your approval right now.',
    foot: 'All reviewed',
  },
  revision: {
    title: 'Nothing in revision.',
    line: 'No content was sent back for changes. The cat has nothing to keep an eye on.',
    foot: 'All clear',
  },
};

/**
 * An empty tab: the owner's cat, calm and a little unimpressed, in the middle of the page (no
 * card), blinking now and then. With a brand filter or a search on, it says so and offers to
 * clear it. The picture is public/all-clear-cat.webp; it is decoration, the words carry the
 * message. The blink is two eyelids (in the cat's own colour) laid over its eyes.
 */
function EmptyCat({ tab, filterText = null, onClear = null }) {
  const e = EMPTY[tab];
  return (
    <div className="cc-clear" role="status">
      <div className="cc-cat" aria-hidden="true">
        <img className="cc-cat-img" src={`${BASE}all-clear-cat.webp`} alt="" width="736" height="894" decoding="async" draggable={false} />
        <span className="cc-cat-lid cc-cat-lid--left" />
        <span className="cc-cat-lid cc-cat-lid--right" />
      </div>
      <div className="cc-clear-text">
        <h3 className="cc-clear-title">{e.title}</h3>
        {filterText ? (
          <p className="cc-clear-line">
            Nothing here for {filterText}. The cat is still keeping watch over everything else.
          </p>
        ) : (
          <p className="cc-clear-line">{e.line}</p>
        )}
        {filterText ? (
          <button type="button" className="cc-clear-btn" onClick={onClear}>
            Clear the filter
          </button>
        ) : (
          <p className="cc-clear-foot">
            <span className="cc-clear-dot" aria-hidden="true" />
            {e.foot}
          </p>
        )}
      </div>
    </div>
  );
}

/** "Behomy", "Lahap and Corvel", "3 brands", plus "matching “sofa”" for a search. */
function describeFilter(brandNames, query) {
  const parts = [];
  if (brandNames.length === 1) parts.push(brandNames[0]);
  else if (brandNames.length === 2) parts.push(`${brandNames[0]} and ${brandNames[1]}`);
  else if (brandNames.length > 2) parts.push(`these ${brandNames.length} brands`);
  const q = query.trim();
  if (q) parts.push(`${parts.length ? '' : 'anything '}matching “${q}”`);
  return parts.join(' ');
}

/** /admin/content-control */
export function ContentControlPage() {
  return (
    <TrackerProvider scope="attention">
      <ControlView />
    </TrackerProvider>
  );
}

/** The right side of the progress line: what is wrong, in the tab's own words. */
function StateText({ item, tab, today, now }) {
  if (tab === 'overdue') return <span className="cc-when">{overdueText(overdueDays(item, today))}</span>;
  if (tab === 'review') return <span className="cc-when">{waitingText(waitingSince(item), now)}</span>;
  return (
    <span className="cc-when">
      Revision requested {item.revision_requested_at ? <RelativeTime value={item.revision_requested_at} /> : 'earlier'}
      {item.revision_requested_by_name ? ` by ${item.revision_requested_by_name}` : ''}
    </span>
  );
}

/**
 * One item as a card (the owner's reference: a dark glass card with a glow on its top edge):
 *   brand · type (small, dim)
 *   the title
 *   "2 of 4 · Planned" ........ "Overdue by 6 days"      + the progress bar
 *   comments · PIC · the publish date (in the tab's colour)
 *   the latest nudge, then the actions
 */
function Card({ item, tab, today, now, onOpen }) {
  const title = item.content || 'Untitled';
  const links = (item.links ?? []).map((l) => ({ href: safeHref(l), text: shortLink(l) })).filter((l) => l.href);
  const step = stageOf(item);
  const round = Number(item.revision_count) || 0;
  const revised = revisedRound(item);
  const late = overdueDays(item, today);
  const comments = item.comment_count ?? 0;
  return (
    <li className={`cc-card cc-card--${tab}`}>
      <p className="cc-eyebrow">
        <BrandChip brandId={item.brand_id} />
        {item.type && (
          <span className={`cc-type tw tw--${item.type}`}>
            <TypeIcon type={item.type} size={11} />
            {TYPE_LABELS[item.type]}
          </span>
        )}
        {revised && <span className="cc-badge cc-badge--revised">Revised · round {revised}</span>}
        {tab === 'revision' && round > 0 && <span className="cc-badge">round {round}</span>}
        {tab === 'revision' && late > 0 && <span className="cc-badge cc-badge--late">Overdue</span>}
      </p>

      <h3 className="cc-title">
        <button type="button" className={`cc-title-btn${item.content ? '' : ' dim'}`} onClick={() => onOpen(item.id)}>
          {title}
        </button>
      </h3>

      <div className="cc-progress">
        <p className="cc-progress-text">
          <span className="cc-step">
            <b className="mono">{step}</b> of {STAGES} · {STATUS_LABELS[item.status] ?? item.status}
          </span>
          <StateText item={item} tab={tab} today={today} now={now} />
        </p>
        <span className="cc-bar" role="img" aria-label={`Step ${step} of ${STAGES}: ${STATUS_LABELS[item.status] ?? item.status}`}>
          <span style={{ width: `${(step / STAGES) * 100}%` }} />
        </span>
      </div>

      {tab === 'revision' && item.revision_note && <p className="cc-note">{item.revision_note}</p>}
      {tab === 'review' && links.length > 0 && (
        <p className="cc-links">
          {links.map((l) => (
            <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="cc-link">
              {l.text}
              <IconArrowUpRight width={12} height={12} />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ))}
        </p>
      )}

      <p className="cc-facts">
        <span className="cc-fact">
          <IconComment width={17} height={17} />
          {comments} {comments === 1 ? 'comment' : 'comments'}
        </span>
        <span className="cc-fact cc-fact--pic">{item.pic_id ? <Person id={item.pic_id} size={20} /> : <NeedsPicBadge />}</span>
        <span className="cc-fact cc-fact--due">
          <IconCalendar width={17} height={17} />
          {item.publish_date ? `Due: ${formatWeekdayDate(item.publish_date)}` : 'No date'}
        </span>
      </p>

      <NudgeLine itemId={item.id} />

      <div className="cc-actions">
        {tab === 'review' ? <ReviewButtons item={item} size="md" /> : <NudgeButton item={item} />}
        <button type="button" className="btn btn-sm btn-secondary cc-open" onClick={() => onOpen(item.id)}>
          Open
        </button>
      </div>
    </li>
  );
}

function ControlView() {
  const t = useTracker();
  const app = useAppData();
  const nudges = useNudges();
  const today = useToday();
  const now = useNow(30000);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');

  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'overdue';
  const brands = useMemo(() => orderBrands(app.brands), [app.brands]);
  const known = useMemo(() => new Set(app.brands.map((b) => b.id)), [app.brands]);
  const brandParam = params.get('brands');
  const picked = useMemo(() => parseBrands(brandParam, known), [brandParam, known]);
  const openId = params.get('item');

  const change = useCallback(
    (patch, { replace = false } = {}) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value == null || value === '') next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace },
      ),
    [setParams],
  );

  const toggleBrand = (id) => {
    const next = picked.includes(id) ? picked.filter((b) => b !== id) : [...picked, id];
    change({ brands: next.join(',') }, { replace: true });
  };

  // a new day: yesterday's unfinished content is overdue now
  const { reload } = t;
  const loadedFor = useRef(today);
  useEffect(() => {
    if (loadedFor.current === today) return; // the first load is the provider's own
    loadedFor.current = today;
    reload({ quiet: true });
  }, [today, reload]);

  // everything on the page that matches the brand filter and the search (the tab counts follow them)
  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return t.items.filter((item) => {
      if (!needsAttention(item, today)) return false;
      if (picked.length && !picked.includes(item.brand_id)) return false;
      if (!q) return true;
      const pic = app.peopleById[item.pic_id]?.display_name ?? '';
      return (item.content ?? '').toLowerCase().includes(q) || pic.toLowerCase().includes(q);
    });
  }, [t.items, today, picked, query, app.peopleById]);

  const counts = useMemo(() => Object.fromEntries(TABS.map((k) => [k, scoped.filter((i) => inTab(i, k, today)).length])), [scoped, today]);
  const rows = useMemo(() => sortForTab(scoped.filter((i) => inTab(i, tab, today)), tab), [scoped, tab, today]);

  // the latest nudge of everything listed (admins read all nudges)
  const track = nudges?.track;
  const ids = useMemo(() => scoped.map((i) => i.id), [scoped]);
  useEffect(() => {
    if (ids.length) track?.(ids);
  }, [ids, track]);

  const filtered = picked.length > 0 || query.trim() !== '';
  const lateInRevision = tab === 'revision' ? rows.filter((i) => isOverdue(i, today)).length : 0;

  return (
    <div className="control-page">
      <PageHeader title="Content Control" />

      <div className="cc-tools">
        <label className="search cc-search">
          <IconSearch />
          <span className="sr-only">Search by title or PIC</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a title or a PIC" />
        </label>
      </div>

      <div className="cc-brands" role="group" aria-label="Brands">
        <button type="button" className={`al-chip${picked.length === 0 ? ' is-on' : ''}`} aria-pressed={picked.length === 0} onClick={() => change({ brands: null }, { replace: true })}>
          All brands
        </button>
        {brands.map((b) => {
          const style = brandStyle(b.id);
          const on = picked.includes(b.id);
          return (
            <button key={b.id} type="button" className={`al-chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggleBrand(b.id)}>
              {style.logo ? <img src={`${BASE}${style.logo}`} alt="" className="al-chip-logo" /> : null}
              {b.name}
            </button>
          );
        })}
      </div>

      <div className="cc-tabs" role="tablist" aria-label="What needs attention">
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`cc-tab-${key}`}
            className={`cc-tab cc-tab--${key}`}
            aria-selected={tab === key}
            aria-controls="cc-panel"
            onClick={() => change({ tab: key }, { replace: true })}
          >
            {TAB_LABELS[key]}
            <span className="cc-tab-count mono">{t.status === 'ready' ? counts[key] : '–'}</span>
          </button>
        ))}
      </div>

      <div id="cc-panel" role="tabpanel" aria-labelledby={`cc-tab-${tab}`} className="cc-panel">
        {t.status === 'loading' && <ListSkeleton label="Loading Content Control" count={6} />}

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
            {rows.length === 0 ? (
              <EmptyCat
                tab={tab}
                filterText={filtered ? describeFilter(picked.map((id) => app.brandsById[id]?.name ?? id), query) : null}
                onClear={() => {
                  setQuery('');
                  change({ brands: null }, { replace: true });
                }}
              />
            ) : (
              <>
                {lateInRevision > 0 && (
                  <p className="cc-hint">
                    {lateInRevision} of these {lateInRevision === 1 ? 'is' : 'are'} also overdue.
                  </p>
                )}
                <ul className="cc-list">
                  {rows.map((item) => (
                    <Card key={item.id} item={item} tab={tab} today={today} now={now} onOpen={(id) => change({ item: id })} />
                  ))}
                </ul>
              </>
            )}
          </FadeIn>
        )}
      </div>

      {openId && t.status === 'ready' && <ItemDrawer key={openId} itemId={openId} view={CONTROL_VIEW} onClose={() => change({ item: null }, { replace: true })} />}
    </div>
  );
}
