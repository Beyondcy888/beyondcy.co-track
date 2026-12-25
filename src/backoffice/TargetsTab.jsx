import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { monthEnd, monthName, monthStart, shiftMonth } from '../lib/time.js';
import { SkeletonBlock, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { useConfirm } from '../ui/Confirm.jsx';
import { useToast } from '../ui/Toast.jsx';
import { Spinner } from '../ui/bits.jsx';
import { IconCheck } from '../ui/icons.jsx';
import { BrandMark, DropZone, Failed, SectionIcon } from './bits.jsx';
import { useAsk, useUnsaved } from './hooks.js';
import { RESULT_NAMES } from './lib/boFields.js';
import { plural } from './lib/boText.js';
import { hasContent, readCell, showCell, typedCell } from './lib/editRows.js';
import { columnsOf } from './lib/template.js';

const COLUMNS = columnsOf('targets').filter((c) => c.key !== 'month');
const TITLES = { views: 'Views', new_followers: 'New followers', ad_budget: 'Ad budget (Rp)', result_type: 'Results: type', results: 'Results: number', cost_per_result: 'Cost per result (Rp)' };
const draftOf = (data) => Object.fromEntries(COLUMNS.map((c) => [c.key, typedCell(c, data?.[c.key])]));
const sameDraft = (a, b) => COLUMNS.every((c) => a[c.key] === b[c.key]);

/** One account. It is saved when the row is left (or with Enter); Esc puts the old numbers back. */
function TargetsRow({ account, stored, month, today, onSaved, onUnsaved }) {
  const api = useApi();
  const [draft, setDraft] = useState(() => draftOf(stored));
  const [typing, setTyping] = useState(null); // the field with the cursor
  const [state, setState] = useState(null); // 'saving' | 'saved'
  const [errors, setErrors] = useState([]); // [{ field, message }]
  const timer = useRef(null);
  const busy = useRef(false);
  const clean = useMemo(() => draftOf(stored), [stored]);
  const dirty = !sameDraft(draft, clean);
  const left = useRef(false); // the row was left while it was still being saved

  // a saved or copied target shows up, unless someone is typing here
  useEffect(() => setDraft((d) => (busy.current ? d : clean)), [clean]);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    onUnsaved(account.id, errors.length > 0 && dirty);
    return () => onUnsaved(account.id, false);
  }, [errors, dirty, account.id, onUnsaved]);

  const save = async () => {
    if (!dirty) return;
    if (busy.current) {
      left.current = true;
      return;
    }
    const row = { month: monthStart(month) };
    const bad = [];
    for (const c of COLUMNS) {
      const { value, error } = readCell(c, draft[c.key], today);
      if (error) bad.push({ field: c.key, message: `${TITLES[c.key]}: ${error}` });
      else if (value != null) row[c.key] = value;
    }
    setErrors(bad);
    if (bad.length) return;
    const empty = !hasContent('targets', row);
    if (empty && !stored) {
      if (!row.result_type) setDraft(clean); // only spaces were typed; a chosen type alone waits for its number
      return;
    }
    busy.current = true;
    setState('saving');
    const r = await api.boPublish({ brandId: account.id, section: 'targets', platform: '', rows: [empty ? { ...stored, _delete: true } : row], publish: true, source: 'manual' });
    busy.current = false;
    if (r.error || !r.data.ok) {
      setState(null);
      setErrors(r.error ? [{ field: null, message: friendlyError(r.error) }] : r.data.errors);
      return;
    }
    setState('saved');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(null), 2500);
    onSaved(account.id, empty ? null : row);
  };
  // typed on while the last save was under way: save again once that is done
  useEffect(() => {
    if (state !== 'saving' && left.current) {
      left.current = false;
      save();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const set = (key, value) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setErrors([]);
  };
  const shown = (c) => {
    if (typing === c.key) return draft[c.key];
    const { value, error } = readCell(c, draft[c.key], today);
    return error ? draft[c.key] : showCell(c, value);
  };
  const invalid = (key) => (errors.some((e) => e.field === key) ? 'true' : undefined);
  const errorId = `bo-target-${account.id}`;

  return (
    <>
      <tr
        className={dirty ? 'is-dirty' : ''}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && save()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
            e.preventDefault();
            save();
          } else if (e.key === 'Escape' && dirty) {
            e.preventDefault();
            setDraft(clean);
            setErrors([]);
          }
        }}
      >
        <th scope="row" className="bo-target-who">
          <span className="bo-who">
            <span className="bo-tile">
              <BrandMark id={account.id} name={account.name} box={[30, 18]} />
            </span>
            <span className="truncate">{account.name}</span>
            <span className="bo-target-state" aria-live="polite">
              {state === 'saving' && <Spinner label="Saving" />}
              {state === 'saved' && !dirty && (
                <>
                  <IconCheck width={14} height={14} />
                  <span className="sr-only">Saved</span>
                </>
              )}
            </span>
          </span>
        </th>
        {COLUMNS.map((c) => (
          <td key={c.key} className={c.key === 'ad_budget' ? 'is-money' : undefined}>
            {c.type === 'choice' ? (
              <select className="bo-target-input" value={draft[c.key]} aria-label={`${account.name}: ${TITLES[c.key]}`} aria-invalid={invalid(c.key)} aria-describedby={errors.length ? errorId : undefined} onChange={(e) => set(c.key, e.target.value)}>
                <option value="">–</option>
                {Object.entries(RESULT_NAMES).map(([v, name]) => (
                  <option key={v} value={v}>
                    {name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="bo-target-input mono"
                inputMode="decimal"
                autoComplete="off"
                value={shown(c)}
                placeholder="–"
                aria-label={`${account.name}: ${TITLES[c.key]}`}
                aria-invalid={invalid(c.key)}
                aria-describedby={errors.length ? errorId : undefined}
                onFocus={(e) => {
                  setTyping(c.key);
                  const el = e.target;
                  requestAnimationFrame(() => el === document.activeElement && el.select());
                }}
                onBlur={() => setTyping(null)}
                onChange={(e) => set(c.key, e.target.value)}
              />
            )}
          </td>
        ))}
      </tr>
      {errors.length > 0 && (
        <tr className="bo-row-error">
          <td colSpan={COLUMNS.length + 1}>
            <p id={errorId} role="alert">
              {account.name}: {errors.map((e) => e.message).join(' ')}
            </p>
          </td>
        </tr>
      )}
    </>
  );
}

/** What the dashboard compares the numbers with: one row per account for the chosen month (file 01 §5). */
export function TargetsTab({ accounts, month, today, upload, onTemplate, templateBusy, version, onLeft }) {
  const api = useApi();
  const confirm = useConfirm();
  const toast = useToast();
  const previous = shiftMonth(month, -1);
  const [picked, setPicked] = useState('');
  const [copying, setCopying] = useState(false);
  const failed = useRef(new Set());
  const [unsaved, setUnsaved] = useState(false);
  useUnsaved(unsaved);
  const onUnsaved = useCallback((id, yes) => {
    if (yes) failed.current.add(id);
    else failed.current.delete(id);
    setUnsaved(failed.current.size > 0);
  }, []);

  // the folders on the Data tab say when an account was last fed: they ask again after something was saved here
  const changed = useRef(false);
  useEffect(
    () => () => {
      if (changed.current) onLeft();
    },
    [onLeft],
  );

  const both = useAsk(accounts ? `targets ${month} ${version}` : null, async () => {
    const answers = await Promise.all(accounts.map((a) => api.boRows({ brandId: a.id, section: 'targets', platform: '', from: monthStart(previous), to: monthEnd(month) })));
    const wrong = answers.find((r) => r.error);
    if (wrong) return { error: wrong.error };
    const of = (m) => Object.fromEntries(accounts.map((a, i) => [a.id, answers[i].data.find((r) => r.day.slice(0, 7) === m)?.data ?? null]));
    return { data: { now: of(month), before: of(previous) } };
  }, { scope: month });
  const [saved, setSaved] = useState({}); // account id → what was saved here since the rows were read
  useEffect(() => setSaved({}), [both.data]);
  const now = useMemo(() => (both.data ? { ...both.data.now, ...saved } : null), [both.data, saved]);
  const onSaved = useCallback((id, row) => {
    changed.current = true;
    setSaved((s) => ({ ...s, [id]: row }));
  }, []);

  const account = accounts?.find((a) => a.id === picked) ?? null;
  const { busy, error } = upload.stateOf('targets', '');
  const candidates = now ? accounts.filter((a) => !now[a.id] && both.data.before[a.id]) : [];

  const copy = async () => {
    const from = monthName(previous);
    if (!candidates.length) {
      toast(`Nothing to copy: no empty row had targets in ${from}.`);
      return;
    }
    const ok = await confirm({
      title: `Copy ${plural(candidates.length, 'target')} from ${from}?`,
      body: `Only accounts without targets in ${monthName(month)} get ${from}’s. The others stay as they are.`,
      confirmLabel: `Copy ${plural(candidates.length, 'target')}`,
    });
    if (!ok) return;
    setCopying(true);
    const answers = await Promise.all(
      candidates.map((a) => api.boPublish({ brandId: a.id, section: 'targets', platform: '', rows: [{ ...both.data.before[a.id], month: monthStart(month) }], publish: true, source: 'manual' })),
    );
    setCopying(false);
    const done = candidates.filter((a, i) => answers[i].data?.ok);
    setSaved((s) => ({ ...s, ...Object.fromEntries(done.map((a) => [a.id, { ...both.data.before[a.id], month: monthStart(month) }])) }));
    changed.current = true;
    const wrong = answers.find((r) => r.error || !r.data.ok);
    if (wrong) toast(`${done.length ? `Copied ${done.length} of ${candidates.length}. ` : ''}${wrong.error ? friendlyError(wrong.error) : wrong.data.errors[0]?.message ?? ''}`, { tone: 'danger', duration: 7000 });
    else toast(`Copied ${plural(done.length, 'target')} from ${from}`);
  };

  return (
    <div className="bo-two-columns bo-two-columns--targets">
      <aside className="bo-side">
        <div className="bo-card" aria-label="Targets from a file">
          <span className="bo-square" aria-hidden="true">
            <SectionIcon section="targets" />
          </span>
          <h2 className="bo-card-title">Targets from a file</h2>
          <p className="bo-card-line">One file per account. Choose the account, download its template, fill in the line and drop it back.</p>
          <label className="bo-field">
            <span>Account</span>
            <select className="select" value={picked} onChange={(e) => {
                setPicked(e.target.value);
                upload.clear(); // a message about the other account's file
              }} disabled={busy}>
              <option value="">Choose an account</option>
              {accounts?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          {account && <DropZone busy={busy} error={error} what={`the targets of ${account.name}`} onFiles={(files) => upload.take('targets', '', files, account)} />}
          <div className="bo-card-actions">
            <button type="button" className="btn btn-secondary btn-sm" disabled={!account || templateBusy} onClick={() => onTemplate(account, 'targets', '')}>
              Template
            </button>
          </div>
        </div>
      </aside>
      <section aria-labelledby="bo-targets-title">
        <div className="bo-row bo-table-head">
          <h2 id="bo-targets-title" className="bo-h2">
            What the dashboard compares the numbers with
          </h2>
          <button type="button" className="btn btn-secondary btn-sm bo-push" onClick={copy} disabled={!now || copying}>
            {copying && <Spinner label="" />}
            Copy from {monthName(previous)}
          </button>
        </div>
        <p className="dim bo-lead">
          Content published uses the targets of the <Link to={`/admin/targets?month=${month}`}>Targets page</Link>. An empty cell means no target. A row is saved when you leave it.
        </p>
        {both.error && !now ? (
          <Failed message={both.error} onRetry={both.reload} />
        ) : !now ? (
          <SkeletonRegion label="Loading the targets">
            <SkeletonBlock height={420} radius={14} />
          </SkeletonRegion>
        ) : (
          <div className="bo-tablebox">
            <div className="bo-scroll">
              <table className="bo-table bo-targets">
                <thead>
                  <tr>
                    <th scope="col">Account</th>
                    {COLUMNS.map((c) => (
                      <th key={c.key} scope="col">
                        {TITLES[c.key]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <TargetsRow key={`${a.id} ${month}`} account={a} stored={now[a.id]} month={month} today={today} onSaved={onSaved} onUnsaved={onUnsaved} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
