import { useCallback, useEffect, useRef, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { SkeletonBlock, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { Spinner } from '../ui/bits.jsx';
import { BrandMark, Failed } from './bits.jsx';
import { uploadOf } from './hooks.js';
import { countsText, dayAndTime, showNumber } from './lib/boText.js';
import { PLATFORM_NAMES, placeName, SECTIONS, sectionTitle } from './sections.js';

const PART = 50;

/** What can still be done with an upload: Undo, "Undone by Anne" or "Too old to undo". */
export function UploadState({ upload, onUndo, busy, blocked = 'Too old to undo' }) {
  if (upload.undone_at) return <span className="dim">Undone{upload.undone_by_name ? ` by ${upload.undone_by_name}` : ''}</span>;
  if (!upload.can_undo) return <span className="dim">{blocked}</span>;
  return (
    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onUndo(uploadOf(upload))} disabled={Boolean(busy)}>
      {busy === upload.id && <Spinner label="" />}
      Undo
    </button>
  );
}

/**
 * Only the newest upload of a place can be taken back, then the one before it, up to 10. The list says which is
 * which: with a newer upload of the same place still standing, this one isn't too old, it is just not its turn yet.
 */
function waiting(list, upload) {
  const newer = list.filter((u) => !u.undone_at && u.brand_id === upload.brand_id && u.section === upload.section && u.platform === upload.platform && u.created_at > upload.created_at).length;
  return newer > 0 && newer < 10;
}

/** Every upload of every account, newest first (file 01 §7). The filters are in the address. */
export function HistoryTab({ accounts, today, filter, onFilter, version, takeBack, busy }) {
  const api = useApi();
  const { of = '', section = '', platform = '' } = filter;
  const [state, setState] = useState({ list: null, more: false, error: null, loading: true });
  const ticket = useRef(0);
  const length = useRef(0);
  length.current = state.list?.length ?? 0;
  // the database filters by account; the section is filtered here, so ask for more at a time then
  const size = section ? 200 : PART;

  const load = useCallback(
    async (before = null) => {
      const mine = ++ticket.current;
      const limit = before ? size : Math.min(200, Math.max(size, length.current)); // after an undo: as many as were on screen
      setState((s) => ({ ...s, loading: true, error: null }));
      const r = await api.boHistory(of || null, before, limit);
      if (mine !== ticket.current) return;
      if (r.error) {
        setState((s) => ({ ...s, loading: false, error: friendlyError(r.error) }));
        return;
      }
      setState((s) => ({ list: before ? [...(s.list ?? []), ...r.data] : r.data, more: r.data.length === limit, error: null, loading: false }));
    },
    [api, of, size],
  );
  useEffect(() => {
    load();
    return () => {
      ticket.current += 1;
    };
  }, [load, version]);

  const names = Object.fromEntries((accounts ?? []).map((a) => [a.id, a.name]));
  const list = state.list?.filter((u) => (!section || u.section === section) && (!platform || u.platform === platform)) ?? null;
  const filtered = of || section;

  return (
    <section aria-label="Every upload">
      <div className="bo-tablebox">
        <div className="bo-tabletop">
          <label className="sr-only" htmlFor="bo-of">
            Account
          </label>
          <select id="bo-of" className={`select filter-select${of ? ' is-set' : ''}`} value={of} onChange={(e) => onFilter({ of: e.target.value })}>
            <option value="">All accounts</option>
            {accounts?.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="bo-section">
            Section
          </label>
          <select id="bo-section" className={`select filter-select${section ? ' is-set' : ''}`} value={section ? `${section}.${platform}` : ''} onChange={(e) => onFilter(e.target.value ? { section: e.target.value.split('.')[0], platform: e.target.value.split('.')[1] } : { section: '', platform: '' })}>
            <option value="">All sections</option>
            {Object.entries(SECTIONS).flatMap(([id, s]) =>
              s.platforms.length
                ? [
                    <option key={id} value={`${id}.`}>
                      {s.title}
                    </option>,
                    ...s.platforms.map((p) => (
                      <option key={`${id} ${p}`} value={`${id}.${p}`}>
                        {s.title} · {PLATFORM_NAMES[p]}
                      </option>
                    )),
                  ]
                : [
                    <option key={id} value={`${id}.`}>
                      {s.title}
                    </option>,
                  ],
            )}
          </select>
          {filtered && (
            <button type="button" className="link-btn" onClick={() => onFilter({ of: '', section: '', platform: '' })}>
              Show everything
            </button>
          )}
          {state.loading && state.list && <Spinner label="Loading" />}
        </div>
        {state.error && !list ? (
          <Failed message={state.error} onRetry={() => load()} />
        ) : !list ? (
          <SkeletonRegion label="Loading the uploads">
            <SkeletonBlock height={420} radius={0} />
          </SkeletonRegion>
        ) : (
          <div className="bo-scroll">
            <table className="bo-table bo-history">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Who</th>
                  <th scope="col">Account</th>
                  <th scope="col">Section</th>
                  <th scope="col">Platform</th>
                  <th scope="col" className="bo-filecell">
                    File
                  </th>
                  <th scope="col" className="is-num">
                    New
                  </th>
                  <th scope="col" className="is-num">
                    Changed
                  </th>
                  <th scope="col" className="is-num">
                    Removed
                  </th>
                  <th scope="col" className="bo-statecell">
                    State
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((u) => (
                  <tr key={u.id} className={u.undone_at ? 'is-undone' : ''}>
                    <th scope="row" className="bo-nowrap mono">
                      {dayAndTime(u.created_at, today)}
                    </th>
                    <td className="bo-nowrap">{u.created_by_name ?? '–'}</td>
                    <td className="bo-nowrap">
                      <span className="bo-who">
                        <BrandMark id={u.brand_id} name={names[u.brand_id]} box={[28, 16]} />
                        {names[u.brand_id] ?? u.brand_id}
                      </span>
                    </td>
                    <td className="bo-nowrap">{sectionTitle(u.section)}</td>
                    <td className={`bo-nowrap${u.platform ? '' : ' dim'}`}>{u.platform ? PLATFORM_NAMES[u.platform] : '–'}</td>
                    <td className="bo-filecell" title={u.file_name ?? undefined}>
                      {u.source === 'manual' ? <span className="dim">Typed by hand</span> : u.file_name ?? 'A file'}
                    </td>
                    {[u.n_new, u.n_changed, u.n_removed].map((n, i) => (
                      <td key={i} className={`is-num${n ? '' : ' dim'}`}>
                        {showNumber(n)}
                      </td>
                    ))}
                    <td className="bo-statecell">
                      <UploadState upload={u} onUndo={takeBack} busy={busy} blocked={waiting(state.list, u) ? 'Undo the newer one first' : 'Too old to undo'} />
                    </td>
                  </tr>
                ))}
                {!list.length && (
                  <tr>
                    <td colSpan={10} className="bo-none">
                      {filtered ? 'No uploads here yet.' : 'Nothing has been uploaded yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        {list && state.error && <Failed message={state.error} onRetry={() => load(state.list[state.list.length - 1]?.created_at ?? null)} />}
        {list && state.more && (
          <div className="bo-tablefoot">
            <button type="button" className="btn btn-ghost btn-sm" disabled={state.loading} onClick={() => load(state.list[state.list.length - 1].created_at)}>
              Show more
            </button>
            {section && <span className="dim">Looked through the last {showNumber(state.list.length)} uploads.</span>}
          </div>
        )}
      </div>
    </section>
  );
}

/** The last 8 uploads of the chosen account, beside the cards (file 01 §3.3). */
export function RecentUploads({ account, recent, today, takeBack, busy, onAll }) {
  return (
    <aside className="bo-recent" aria-labelledby="bo-recent-title">
      <div className="bo-row">
        <h2 id="bo-recent-title" className="bo-h2">
          Recent uploads
        </h2>
        <button type="button" className="link-btn bo-push" onClick={onAll}>
          All
        </button>
      </div>
      {recent.error && !recent.data ? (
        <Failed message={recent.error} onRetry={recent.reload} />
      ) : !recent.data ? (
        <SkeletonRegion label="Loading the uploads">
          <SkeletonBlock height={260} radius={14} />
        </SkeletonRegion>
      ) : recent.data.length ? (
        <ul>
          {recent.data.map((u) => (
            <li key={u.id} className={u.undone_at ? 'is-undone' : ''}>
              <p className="bo-recent-place">{u.section === 'daily' || u.platform ? placeName(u.section, u.platform) : sectionTitle(u.section)}</p>
              <p className="bo-recent-file mono" title={u.file_name ?? undefined}>
                {u.source === 'manual' ? 'Typed by hand' : u.file_name ?? 'A file'}
              </p>
              <div className="bo-recent-more">
                <p className="dim">
                  {countsText({ new: u.n_new, changed: u.n_changed, removed: u.n_removed })}
                  <br />
                  {[u.created_by_name, dayAndTime(u.created_at, today)].filter(Boolean).join(' · ')}
                </p>
                {(u.can_undo || u.undone_at) && <UploadState upload={u} onUndo={takeBack} busy={busy} />}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="dim bo-recent-none">Nothing uploaded for {account.name} yet.</p>
      )}
    </aside>
  );
}
