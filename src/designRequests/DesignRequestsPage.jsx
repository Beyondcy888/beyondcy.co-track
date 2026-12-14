// /design-requests (update v8, file 03): ADMINS ONLY (the route is wrapped in RequireAdmin, and
// the database returns nothing to anyone else). Requests from the hidden public form at
// beyondcy.co/design-request, as cards; ?open=<id> opens one in the popup (the push uses it).
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApi } from '../data/ApiContext.js';
import { useToday } from '../data/useNow.js';
import { PageHeader } from '../layout/PageHeader.jsx';
import { SkeletonBlock, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { useConfirm } from '../ui/Confirm.jsx';
import { IconLink, IconSearch } from '../ui/icons.jsx';
import { useToast } from '../ui/Toast.jsx';
import { drError, useDesignRequests } from './DesignRequestsProvider.jsx';
import { DR_TABS, FORM_URL, matchesQuery, sortRequests } from './drText.js';
import { RequestCard } from './RequestCard.jsx';
import { RequestPopup } from './RequestPopup.jsx';

/** "Accepting requests" / "Form closed": set_design_request_form_open(). */
function FormSwitch() {
  const api = useApi();
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(null); // null while loading
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api.designRequestFormInfo().then((r) => {
      if (alive && !r.error && r.data) setOpen(Boolean(r.data.open));
    });
    return () => {
      alive = false;
    };
  }, [api]);

  const flip = async () => {
    if (busy || open === null) return;
    const next = !open;
    if (!next && !(await confirm({ title: 'Close the form?', body: 'People who open the link will see that it is closed.', confirmLabel: 'Close the form', tone: 'danger' }))) return;
    setBusy(true);
    const r = await api.setDesignRequestFormOpen(next);
    setBusy(false);
    if (r.error) return toast(drError(r.error), { tone: 'danger' });
    setOpen(Boolean(r.data?.open));
    toast(r.data?.open ? 'The form is open' : 'The form is closed');
  };

  return (
    <label className={`switch dr-switch${open === false ? ' is-closed' : ''}`}>
      <input type="checkbox" role="switch" checked={Boolean(open)} disabled={open === null || busy} onChange={flip} />
      <span className="switch-track" aria-hidden="true" />
      <span className="dr-switch-label">{open === null ? 'Form' : open ? 'Accepting requests' : 'Form closed'}</span>
    </label>
  );
}

function CopyLink() {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(FORM_URL);
      toast('Link copied');
    } catch {
      toast(`Form link: ${FORM_URL}`, { duration: 8000 });
    }
  };
  return (
    <button type="button" className="btn btn-secondary btn-sm dr-copy" onClick={copy}>
      <IconLink width={15} height={15} />
      Copy form link
    </button>
  );
}

function CardsSkeleton() {
  return (
    <SkeletonRegion label="Loading design requests" className="dr-grid">
      {[0, 1, 2].map((i) => (
        <SkeletonBlock key={i} height={232} radius={18} />
      ))}
    </SkeletonRegion>
  );
}

export function DesignRequestsPage() {
  const dr = useDesignRequests();
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('open');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('deadline');

  const counts = useMemo(() => Object.fromEntries(DR_TABS.map((t) => [t.key, dr.rows.filter(t.match).length])), [dr.rows]);
  const shown = useMemo(() => {
    const match = DR_TABS.find((t) => t.key === tab)?.match ?? (() => true);
    const list = sortRequests(dr.rows.filter((r) => match(r) && matchesQuery(r, query)), sort);
    // requests that arrived while the page was open: at the top, with a soft green outline
    return [...list.filter((r) => dr.fresh.has(r.id)).reverse(), ...list.filter((r) => !dr.fresh.has(r.id))];
  }, [dr.rows, dr.fresh, tab, query, sort]);

  const openId = params.get('open');
  const openRequest = openId ? dr.rows.find((r) => r.id === openId) : null;
  const openRequestById = (id) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('open', id);
      return next;
    });
  const closeRequest = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('open');
        return next;
      },
      { replace: true },
    );

  // ?open=<id> of a request that no longer exists (deleted, or a stale notification): drop it
  useEffect(() => {
    if (openId && dr.status === 'ready' && !openRequest) closeRequest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId, dr.status, openRequest]);

  let empty = null;
  if (dr.status === 'ready' && !shown.length) {
    if (!dr.rows.length) empty = 'No design requests yet. Share the form link to get the first one.';
    else if (query.trim()) empty = `No request matches "${query.trim()}".`;
    else empty = 'Nothing here.';
  }

  return (
    <div className="dr-page">
      <PageHeader
        title="Design requests"
        menu={
          <div className="dr-tools">
            <FormSwitch />
            <CopyLink />
          </div>
        }
      />

      <div className="dr-bar">
        <div className="dr-tabs" role="tablist" aria-label="Status">
          {DR_TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`dr-tab${tab === t.key ? ' is-on' : ''}`} onClick={() => setTab(t.key)}>
              {t.label}
              <span className="dr-tab-count mono">{counts[t.key] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="dr-filters">
          <label className="search dr-search">
            <IconSearch />
            <span className="sr-only">Search design requests</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search code, title, name, division" />
          </label>
          <label className="dr-sort">
            <span className="sr-only">Sort</span>
            <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="deadline">Deadline, soonest first</option>
              <option value="newest">Newest first</option>
            </select>
          </label>
        </div>
      </div>

      {dr.status === 'error' && (
        <div className="notice notice-danger" role="alert">
          <div>
            <p>{dr.error}</p>
            <button type="button" className="link-btn" onClick={() => dr.reload()}>
              Try again
            </button>
          </div>
        </div>
      )}
      {dr.status === 'loading' && <CardsSkeleton />}
      {empty && <p className="dr-empty">{empty}</p>}
      {dr.status === 'ready' && shown.length > 0 && (
        <div className="dr-grid">
          {shown.map((r) => (
            <RequestCard key={r.id} request={r} today={today} fresh={dr.fresh.has(r.id)} onOpen={openRequestById} />
          ))}
        </div>
      )}

      {openRequest && <RequestPopup key={openRequest.id} request={openRequest} onClose={closeRequest} />}
    </div>
  );
}
