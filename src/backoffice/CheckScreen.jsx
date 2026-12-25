import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { formatDate, monthStart } from '../lib/time.js';
import { DateInput } from '../ui/DateInput.jsx';
import { Modal } from '../ui/Modal.jsx';
import { Spinner } from '../ui/bits.jsx';
import { IconAlert, IconX } from '../ui/icons.jsx';
import { BrandMark, Failed, TwoWay } from './bits.jsx';
import { RESULT_NAMES } from './lib/boFields.js';
import { changeColumns, changeName, dayText, isAccountWarning, joinAnd, plural, publishLabel, showNumber, showValue, sortWarnings, withFileLines } from './lib/boText.js';
import { accountOf, columnExamples, fieldTitle, filesLabel, mergeQuestions, notFound, prepareUpload, readUnticked, rememberUnticked } from './lib/prepare.js';
import { placeName } from './sections.js';

const METRICS = [['views', 'Views'], ['reach', 'Reach'], ['interactions', 'Interactions'], ['new_followers', 'New followers'], ['profile_visits', 'Profile visits'], ['link_clicks', 'Link clicks']];
const ORDERS = [['dmy', 'day/month'], ['mdy', 'month/day']];
const ZONES = [['America/Los_Angeles', 'Pacific time (Meta’s default)'], ['Asia/Jakarta', 'WIB']];
const FIRST = 100; // changes shown before "Show all"
const FEW_CAMPAIGNS = 12;

// ------------------------------------------------------------------ a. questions
function ColumnsQuestion({ q, file, read, choice, onChoose }) {
  const lead = useRef(read.error); // "This file doesn't look like the right one: no column for …"
  const others = useRef(notFound(q.section, read).filter((field) => !q.fields.includes(field))); // may be missing, so optional
  const columns = useMemo(() => columnExamples(file.bytes, read.headers), [file, read.headers]);
  const mapping = choice.mapping ?? {};
  const pick = (field, value) => {
    const next = { ...mapping };
    if (value === '') delete next[field];
    else next[field] = Number(value);
    onChoose({ mapping: next });
  };
  return (
    <>
      <p className="bo-q-lead">{lead.current ? `${lead.current} If it is the right file, show here which column is which.` : 'No column was found for these. Leave the ones that are not in the file.'}</p>
      <div className="bo-q-fields">
        {[...q.fields, ...others.current].map((field) => (
          <label key={field} className="bo-field">
            <span>
              Which column is <em>{fieldTitle(q.section, field)}</em>?
            </span>
            <select className="select" value={mapping[field] ?? ''} onChange={(e) => pick(field, e.target.value)}>
              <option value="">{q.fields.includes(field) ? 'Choose a column' : 'Not in this file'}</option>
              {columns.map((c) => (
                <option key={c.index} value={c.index}>
                  {[c.title, ...c.examples.map((x) => (x.length > 24 ? `${x.slice(0, 24)}…` : x))].join(' · ')}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
    </>
  );
}

function PeriodQuestion({ choice, today, onChoose }) {
  const [days, setDays] = useState({ from: choice.period?.from ?? '', to: choice.period?.to ?? '' });
  const wrong = days.from && days.to && days.to < days.from ? 'The last day is before the first day.' : days.to > today || days.from > today ? 'These days are not over yet.' : null;
  const set = (patch) => {
    const next = { ...days, ...patch };
    setDays(next);
    const fine = next.from && next.to && next.from <= next.to && next.to <= today;
    onChoose({ period: fine ? next : undefined });
    return {};
  };
  return (
    <>
      <div className="bo-q-fields">
        <label className="bo-field">
          <span>First day</span>
          <DateInput value={days.from} label="First day" onCommit={(v) => set({ from: v ?? '' })} />
        </label>
        <label className="bo-field">
          <span>Last day</span>
          <DateInput value={days.to} label="Last day" onCommit={(v) => set({ to: v ?? '' })} />
        </label>
      </div>
      {wrong && (
        <p className="field-error" role="alert">
          {wrong}
        </p>
      )}
    </>
  );
}

function Question({ q, several, file, read, choice, today, unticked, onChoose }) {
  const about = q.title || q.name;
  const title = {
    columns: 'Which column is which?',
    metric: `What does the chart “${about}” show?`,
    period: 'Which days does this file cover?',
    resultTypes: 'What do the results of these campaigns count?',
  }[q.what];
  const campaigns = (q.campaigns ?? []).filter((name) => !unticked.has(name.toLowerCase()));
  if (q.what === 'resultTypes' && !campaigns.length) return null;
  return (
    <section className="bo-q" aria-label={title}>
      <h3>{title}</h3>
      {several && q.what !== 'metric' && <p className="bo-q-file mono">{q.name}</p>}
      {q.what === 'columns' && <ColumnsQuestion q={q} file={file} read={read} choice={choice} onChoose={onChoose} />}
      {q.what === 'metric' && (
        <div className="bo-q-fields">
          <label className="bo-field">
            <span className="sr-only">{title}</span>
            <select className="select" value={choice.metric ?? ''} onChange={(e) => onChoose({ metric: e.target.value || undefined })}>
              <option value="">Choose what it shows</option>
              {METRICS.map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {q.what === 'period' && <PeriodQuestion choice={choice} today={today} onChoose={onChoose} />}
      {q.what === 'resultTypes' && (
        <div className="bo-q-fields">
          {campaigns.map((name) => (
            <label key={name} className="bo-field">
              <span className="truncate" title={name}>
                {name}
              </span>
              <select
                className="select"
                value={choice.resultTypes?.[name.toLowerCase()] ?? ''}
                onChange={(e) => {
                  const next = { ...choice.resultTypes, [name.toLowerCase()]: e.target.value };
                  if (!e.target.value) delete next[name.toLowerCase()];
                  onChoose({ resultTypes: next });
                }}
              >
                <option value="">Choose</option>
                {Object.entries(RESULT_NAMES).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ b. what was assumed
const isOrderNote = (text) => text.startsWith('Dates like');
const isZoneNote = (text) => /^(Meta writes post times|Post times are taken)/.test(text);

function Assumed({ section, files, reads, choices, picking, onChoose, onPick }) {
  const several = files.length > 1;
  const lines = reads.flatMap((read, file) => {
    const list = read.notes.map((text) => ({ text, control: isOrderNote(text) ? 'order' : isZoneNote(text) ? 'zone' : null }));
    const order = choices[file].dateOrder;
    if (order && !list.some((l) => l.control === 'order')) list.unshift({ text: `Dates like 03/04/2026 are read as ${order === 'mdy' ? 'month/day' : 'day/month'}/year.`, control: 'order' });
    const missing = notFound(section, read);
    if (missing.length && !picking.has(file)) list.push({ text: `Not found in this file: ${joinAnd(missing.map((key) => fieldTitle(section, key).toLowerCase()))}.`, control: 'columns' });
    if (read.skipped) list.push({ text: `${plural(read.skipped, 'line')} of the file ${read.skipped === 1 ? 'is' : 'are'} not used: empty, a total, or of another account.`, control: null });
    return list.map((l) => ({ ...l, file, order: order ?? (/month\/day/.test(l.text) ? 'mdy' : 'dmy') }));
  });
  if (!lines.length) return null;
  return (
    <section className="bo-assumed" aria-label="What was assumed">
      <h3>What was assumed</h3>
      <ul>
        {lines.map((l) => (
          <li key={`${l.file} ${l.control ?? l.text}`}>
            <span>
              {several && <span className="mono bo-assumed-file">{files[l.file].name}: </span>}
              {l.text}
            </span>
            {l.control === 'columns' && (
              <button type="button" className="link-btn" onClick={() => onPick(l.file)}>
                Choose columns
              </button>
            )}
            {l.control === 'order' && <TwoWay options={ORDERS} value={l.order} label="How dates are written" onChange={(v) => onChoose(l.file, { dateOrder: v })} />}
            {l.control === 'zone' && <TwoWay options={ZONES} value={choices[l.file].zone ?? 'America/Los_Angeles'} label="Time zone of the post times" onChange={(v) => onChoose(l.file, { zone: v })} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ c. whose campaigns
function Campaigns({ list, unticked, account, onToggle, onAll }) {
  const [all, setAll] = useState(false);
  const shown = all || list.length <= FEW_CAMPAIGNS ? list : list.slice(0, FEW_CAMPAIGNS);
  const off = list.filter((c) => unticked.has(c.id)).length;
  return (
    <section className="bo-campaigns" aria-label="Campaigns in this file">
      <div className="bo-row">
        <h3>Campaigns of {account.name}</h3>
        {off > 0 && <span className="dim">{off === list.length ? 'All are left out' : `${off} of ${list.length} left out`}</span>}
        <button type="button" className="link-btn bo-push" onClick={() => onAll(off > 0)}>
          {off > 0 ? 'Tick all' : 'Untick all'}
        </button>
      </div>
      <p className="dim">Untick the campaigns of other brands. This browser remembers them for next time.</p>
      <ul className="bo-ticks">
        {shown.map((c) => (
          <li key={c.id}>
            <label className="bo-tick">
              <input type="checkbox" className="bo-check" checked={!unticked.has(c.id)} onChange={() => onToggle(c.id)} />
              <span className="truncate" title={c.name}>
                {c.name}
              </span>
              <span className="mono dim">Rp {showNumber(Math.round(c.spend))}</span>
            </label>
          </li>
        ))}
      </ul>
      {shown.length < list.length && (
        <button type="button" className="link-btn" onClick={() => setAll(true)}>
          Show all {list.length} campaigns
        </button>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ d. the database's check
const COUNTERS = [['new', 'New'], ['changed', 'Changed'], ['same', 'Same'], ['removed', 'Removed']];
function Counters({ n }) {
  return (
    <dl className="bo-counters">
      {COUNTERS.map(([key, label]) => (
        <div key={key} className={`bo-counter is-${key}${n[key] ? '' : ' is-zero'}`}>
          <dt>{label}</dt>
          <dd className="mono">{showNumber(n[key] ?? 0)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Warnings({ list, lines }) {
  if (!list.length) return null;
  return (
    <ul className="bo-warnings">
      {sortWarnings(list).map((text) => (
        <li key={text} className={isAccountWarning(text) ? 'is-large' : ''}>
          <IconAlert width={16} height={16} />
          <span>{withFileLines(text, lines)}</span>
        </li>
      ))}
    </ul>
  );
}

const WHAT = { new: 'New', changed: 'Changed', removed: 'Removed' };
/** `1.250 → 1.310`; only one side for a row that is new or goes away. */
function Change({ what, field, f }) {
  if (!f) return null;
  const isText = [f.old, f.new].some((v) => typeof v === 'string');
  const show = (v, className) => (
    <span className={`${className}${isText ? ' bo-clip' : ''}`} title={typeof v === 'string' ? v : undefined}>
      {showValue(field, v)}
    </span>
  );
  if (what === 'new') return f.new == null ? null : show(f.new, 'bo-new');
  if (what === 'removed') return f.old == null ? null : show(f.old, 'bo-old');
  return (
    <span className="bo-change">
      {show(f.old, 'bo-old')}
      <span className="bo-arrow" aria-label="becomes">
        →
      </span>
      {show(f.new, 'bo-new')}
    </span>
  );
}

function Changes({ section, answer }) {
  const [all, setAll] = useState(false);
  const { changes, same } = answer;
  const total = answer.new + answer.changed + answer.removed;
  const columns = useMemo(() => changeColumns(section, changes), [section, changes]);
  const isNumber = useMemo(() => new Set(columns.filter((c) => changes.some((x) => typeof (x.fields[c.key]?.new ?? x.fields[c.key]?.old) === 'number')).map((c) => c.key)), [columns, changes]);
  const named = changes.some((c) => changeName(section, c.label));
  const rows = all ? changes : changes.slice(0, FIRST);
  return (
    <section aria-label="What changes">
      {rows.length > 0 && (
        <div className="bo-scroll" tabIndex={0} role="region" aria-label="The list of changes">
          <table className="bo-table">
            <thead>
              <tr>
                <th scope="col">What</th>
                <th scope="col">{section === 'daily' || section === 'posts' || section === 'ads' ? 'Date' : 'Month'}</th>
                {named && <th scope="col">Name</th>}
                {columns.map((c) => (
                  <th key={c.key} scope="col" className={isNumber.has(c.key) ? 'is-num' : ''}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.key}>
                  <th scope="row" className={`bo-what is-${c.what}`}>
                    {WHAT[c.what]}
                  </th>
                  <td className="bo-nowrap">{dayText(section, c.day, c.day_to)}</td>
                  {named && (
                    <td>
                      <span className="bo-clip" title={changeName(section, c.label)}>
                        {changeName(section, c.label)}
                      </span>
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} className={isNumber.has(col.key) ? 'is-num' : ''}>
                      <Change what={c.what} field={col.key} f={c.fields[col.key]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="bo-under">
        {rows.length < changes.length && (
          <button type="button" className="link-btn" onClick={() => setAll(true)}>
            Show all {showNumber(changes.length)}
          </button>
        )}
        {all && total > changes.length && <span className="dim">These are the first {showNumber(changes.length)} of {showNumber(total)} changes.</span>}
        {same > 0 && <span className="dim">{same === 1 ? '1 row stays the same' : `${showNumber(same)} rows stay the same`}</span>}
      </p>
    </section>
  );
}

/** Rows the reader or the database can't accept. list: [{ id, where, message }]; id null = not about one row. */
function Errors({ list, more, several, onLeaveOut }) {
  const ids = [...new Set(list.map((e) => e.id).filter(Boolean))];
  return (
    <section className="bo-errors" role="alert" aria-label="What must be corrected">
      <h3>{ids.length ? `${plural(ids.length, 'row')} can’t be used` : 'This can’t be published yet'}</h3>
      <div className="bo-scroll">
        <table className="bo-table">
          <thead>
            <tr>
              <th scope="col">{several ? 'Where' : 'Line'}</th>
              <th scope="col">What is wrong</th>
            </tr>
          </thead>
          <tbody>
            {list.map((e, i) => (
              <tr key={`${e.id} ${i}`}>
                <th scope="row" className="bo-nowrap mono">
                  {e.where}
                </th>
                <td className="bo-wrap">{e.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more > 0 && <p className="dim">And {showNumber(more)} more.</p>}
      {ids.length ? (
        <button type="button" className="btn btn-secondary" onClick={() => onLeaveOut(ids)}>
          Leave out {ids.length === 1 ? 'this row' : `these ${showNumber(ids.length)} rows`} and check again
        </button>
      ) : (
        <p className="dim">Correct it in the file, then drop the file again.</p>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ the screen
/**
 * "Check before publishing" (file 01 §4.2). Everything here is a preview: nothing is saved until Publish.
 *   upload  { account, section, platform, month, today, files: [{ name, bytes }], hash }
 */
export function CheckScreen({ upload, onClose, onPublished }) {
  const { account, section, platform, month, today, files, hash } = upload;
  const api = useApi();
  const several = files.length > 1;
  const place = useMemo(() => ({ section, platform, handle: account.handle, month: monthStart(month), today }), [section, platform, account, month, today]);
  const [choices, setChoices] = useState(() => files.map(() => ({})));
  const [leftOut, setLeftOut] = useState(() => new Set());
  const [unticked, setUnticked] = useState(() => (section === 'ads' ? readUnticked(account.id, platform) : new Set()));
  const prepared = useMemo(() => prepareUpload(files.map((f, i) => ({ ...f, choices: choices[i] })), place, { leftOut, unticked }), [files, choices, place, leftOut, unticked]);
  const [picking, setPicking] = useState(() => new Set()); // files whose columns the admin wants to choose
  const asked = useRef([]);
  asked.current = mergeQuestions(asked.current, prepared.questions);

  const [answer, setAnswer] = useState({ rows: null, data: null, error: null });
  const [message, setMessage] = useState(null); // { tone, text }: about publishing
  const [publishing, setPublishing] = useState(false);
  const unsure = useRef(false); // publishing failed on the way: it may have been saved after all
  const ticket = useRef(0);
  const first = useRef(true);

  const choose = (file, patch) => setChoices((list) => list.map((c, i) => (i === file ? { ...c, ...patch } : c)));
  const setTicks = (next) => {
    setUnticked(next);
    rememberUnticked(account.id, platform, next, prepared.campaigns.map((c) => c.id));
  };

  const request = useCallback(
    (p) => ({ brandId: account.id, section, platform, rows: p.rows, source: 'file', fileName: filesLabel(files), fileHash: hash, account: accountOf(p.reads) }),
    [account, section, platform, files, hash],
  );
  const check = useCallback(
    async (p) => {
      const mine = ++ticket.current;
      const r = await api.boPublish({ ...request(p), publish: false });
      if (mine !== ticket.current) return null; // something else was asked since
      const next = { rows: p, data: r.data ?? null, error: r.error ? friendlyError(r.error) : null };
      setAnswer((was) => (next.error && was.rows === p ? { ...next, data: was.data } : next));
      return next;
    },
    [api, request],
  );

  const complete = !prepared.error && !prepared.questions.length && !prepared.problems.length;
  const ready = complete && prepared.rows.length > 0;
  useEffect(() => {
    if (!ready) return undefined;
    setMessage(null);
    const timer = setTimeout(() => check(prepared), first.current ? 0 : 300);
    first.current = false;
    return () => {
      clearTimeout(timer);
      ticket.current += 1; // an answer about older rows is not shown
    };
  }, [ready, prepared, check]);

  const current = ready && answer.rows === prepared ? answer : null;
  const checking = ready && !current;
  const data = current?.data ?? null;
  const usable = Boolean(data) && (data.ok || data.reason === 'changed');
  const label = usable ? publishLabel(data) : null;
  // while a changed answer is being checked, the last comparison stays, dimmed
  const shown = usable ? data : checking && answer.data?.changes ? answer.data : null;

  const publish = async () => {
    if (publishing || !label) return;
    setPublishing(true);
    setMessage(null);
    const stop = (text, tone = 'danger') => {
      if (text) setMessage({ tone, text });
      setPublishing(false);
    };
    if (unsure.current) {
      const again = await check(prepared);
      if (!again) return stop();
      if (again.error) return stop(again.error);
      unsure.current = false;
      if (again.data.check !== data.check) return stop(publishLabel(again.data) ? 'The numbers changed in the meantime. Look at the changes again.' : 'It was saved after all: the dashboard already shows these numbers.', 'info');
    }
    const r = await api.boPublish({ ...request(prepared), publish: true, check: data.check });
    if (r.error) {
      unsure.current = true;
      return stop(friendlyError(r.error));
    }
    if (!r.data.ok) {
      setAnswer({ rows: prepared, data: r.data, error: null });
      return stop(r.data.reason === 'changed' ? r.data.message : null, 'info');
    }
    onPublished(r.data);
    return undefined;
  };

  const lines = prepared.places.map((p) => p.line);
  const errors = prepared.problems.length
    ? prepared.problems.map((p) => ({ id: p.id, where: [several && p.name, p.line != null && `Line ${p.line}`].filter(Boolean).join(', ') || '–', message: p.message }))
    : !usable && data?.errors?.length
      ? data.errors.map((e) => {
          const at = e.row == null ? null : prepared.places[e.row - 1];
          return { id: at?.id ?? null, where: !at ? '–' : at.line != null ? `Line ${at.line}` : formatDate(at.id.replace(/^day /, '')), message: withFileLines(e.message, lines) };
        })
      : null;
  const questions = [...asked.current, ...[...picking].map((file) => ({ file, name: files[file].name, what: 'columns', fields: [] }))];

  return (
    <Modal onClose={onClose} labelledBy="bo-check-title" className="bo-checkscreen" sheet dismissable={!publishing}>
      <div className="modal-head">
        <h2 id="bo-check-title" className="modal-title">
          Check before publishing
        </h2>
        <button type="button" className="icon-btn modal-close" onClick={onClose} disabled={publishing} data-autofocus>
          <IconX />
          <span className="sr-only">Close</span>
        </button>
      </div>
      <p className="bo-check-for">
        <BrandMark id={account.id} name={account.name} box={[34, 18]} />
        <span className="truncate" title={filesLabel(files)}>
          <strong>{account.name}</strong> · {placeName(section, platform)} · <span className="mono">{filesLabel(files)}</span>
        </span>
      </p>

      <div className="bo-check-body">
        {questions.map((q) => (
          <Question
            key={`${q.file} ${q.what}`}
            q={{ ...q, section }}
            several={several}
            file={files[q.file]}
            read={prepared.reads[q.file]}
            choice={choices[q.file]}
            today={today}
            unticked={unticked}
            onChoose={(patch) => choose(q.file, patch)}
          />
        ))}
        <Assumed
          section={section}
          files={files}
          reads={prepared.reads}
          choices={choices}
          picking={new Set(questions.filter((q) => q.what === 'columns').map((q) => q.file))}
          onChoose={choose}
          onPick={(file) => setPicking(new Set([...picking, file]))}
        />
        {prepared.campaigns.length > 0 && (
          <Campaigns
            list={prepared.campaigns}
            unticked={unticked}
            account={account}
            onToggle={(id) => {
              const next = new Set(unticked);
              if (!next.delete(id)) next.add(id);
              setTicks(next);
            }}
            onAll={(on) => setTicks(on ? new Set([...unticked].filter((id) => !prepared.campaigns.some((c) => c.id === id))) : new Set([...unticked, ...prepared.campaigns.map((c) => c.id)]))}
          />
        )}

        {prepared.error && (
          <p className="notice notice-danger" role="alert">
            {prepared.error}
          </p>
        )}
        {complete && !prepared.rows.length && <p className="notice">{prepared.campaigns.length && !leftOut.size ? 'Tick at least one campaign.' : 'Every row is left out, so there is nothing to publish.'}</p>}
        {current?.error && !data && <Failed message={current.error} onRetry={() => check(prepared)} />}
        {errors && <Errors list={errors} more={prepared.problems.length ? 0 : (data.error_count ?? 0) - errors.length} several={several} onLeaveOut={(ids) => setLeftOut(new Set([...leftOut, ...ids]))} />}
        {!shown && checking && (
          <p className="bo-checking">
            <Spinner label="Checking" /> Comparing with what is on the dashboard…
          </p>
        )}
        {shown && (
          <div className={`bo-result${checking ? ' is-old' : ''}`} aria-busy={checking}>
            <Warnings list={(shown.warnings ?? []).filter(isAccountWarning)} lines={lines} />
            <Counters n={shown} />
            <Warnings list={(shown.warnings ?? []).filter((w) => !isAccountWarning(w))} lines={lines} />
            <Changes section={section} answer={shown} />
          </div>
        )}
        {leftOut.size > 0 && (
          <p className="bo-under">
            <span className="dim">{leftOut.size === 1 ? '1 row of the file is' : `${showNumber(leftOut.size)} rows of the file are`} left out.</span>
            <button type="button" className="link-btn" onClick={() => setLeftOut(new Set())}>
              Use {leftOut.size === 1 ? 'it' : 'them'} again
            </button>
          </p>
        )}
      </div>

      {message && (
        <p className={`bo-check-message is-${message.tone}`} role="alert">
          {message.text}
        </p>
      )}
      <div className="modal-actions bo-check-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={publishing}>
          {usable && !label ? 'Close' : 'Cancel'}
        </button>
        <button type="button" className="btn btn-primary" onClick={publish} disabled={publishing || !label}>
          {(publishing || checking) && <Spinner label="" />}
          {publishing ? 'Publishing…' : checking ? 'Checking…' : usable ? label ?? 'Nothing new to publish' : 'Publish'}
        </button>
      </div>
    </Modal>
  );
}
