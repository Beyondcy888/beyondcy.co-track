import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { monthEnd, monthStart } from '../lib/time.js';
import { IconPlus, IconSearch } from '../ui/icons.jsx';
import { EditorPanel, useSaveByHand } from './Editor.jsx';
import { useAsk } from './hooks.js';
import { choicesOf, plural, showNumber } from './lib/boText.js';
import { cellChanged, errorsByLine, FIXED, isChanged, isReadOnly, makeLines, newLine, rowsToSave, showCell, typedCell, withCell } from './lib/editRows.js';
import { columnsOf } from './lib/template.js';
import { SECTIONS } from './sections.js';

const PART = 200; // lines drawn before "Show more"
const isLong = (column) => column.key === 'caption';
const kindOf = (column) => (column.type === 'count' || column.type === 'number' ? 'num' : isLong(column) ? 'long' : column.type);

/** The one cell that is being typed in. Enter goes down, Tab right, Esc puts the old value back. */
function CellInput({ column, line, seed, label, invalid, describedBy, onType, onMove, onStop }) {
  const start = line.text[column.key]?.typed ?? typedCell(column, line.data[column.key]);
  const [text, setText] = useState(seed ?? start);
  const ref = useRef(null);
  const done = useRef(false);
  const long = isLong(column);

  useEffect(() => {
    const el = ref.current;
    el.focus();
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (seed == null) el.select?.();
    // once, when the cell opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commit = (value = text) => {
    if (done.current) return;
    done.current = true;
    if (value !== start) onType(line.id, column, value);
  };
  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault(); // the panel stays open
      done.current = true;
      onStop(line.id, column.key);
    } else if (e.key === 'Enter' && !(long && e.shiftKey)) {
      e.preventDefault();
      commit();
      if (!onMove(line.id, column.key, e.shiftKey ? -1 : 1, 0)) onStop(line.id, column.key);
    } else if (e.key === 'Tab') {
      commit();
      if (onMove(line.id, column.key, 0, e.shiftKey ? -1 : 1)) e.preventDefault();
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !long && column.type !== 'choice') {
      e.preventDefault();
      commit();
      if (!onMove(line.id, column.key, e.key === 'ArrowUp' ? -1 : 1, 0)) onStop(line.id, column.key);
    }
  };
  const shared = {
    ref,
    'aria-label': label,
    'aria-invalid': invalid ? 'true' : undefined,
    'aria-describedby': describedBy,
    onKeyDown,
    onBlur: () => {
      commit();
      onStop(line.id, column.key, false);
    },
  };

  if (column.type === 'choice') {
    const choices = choicesOf(column.key) ?? {};
    return (
      <select
        {...shared}
        className="bo-cell-input"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onType(line.id, column, e.target.value);
        }}
        onBlur={() => onStop(line.id, column.key, false)}
      >
        <option value="">–</option>
        {Object.entries(choices).map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    );
  }
  if (long) return <textarea {...shared} className="bo-cell-input bo-cell-long" value={text} maxLength={5000} onChange={(e) => setText(e.target.value)} />;
  return <input {...shared} className="bo-cell-input" value={text} inputMode={kindOf(column) === 'num' ? 'decimal' : undefined} autoComplete="off" onChange={(e) => setText(e.target.value)} />;
}

const NONE = [];
const Row = memo(function Row({ line, columns, section, cursor, isFirst, picked, errors = NONE, actions }) {
  const name = showCell(columns[0], line.data[columns[0].key]) || 'New row';
  const wrong = [...Object.values(line.text).map((t) => t.error), ...errors.map((e) => e.message)];
  const bad = new Set([...Object.keys(line.text), ...errors.map((e) => e.field)]);
  const tabAt = cursor?.key ?? (isFirst ? columns.find((c) => !isReadOnly(section, c.key))?.key : null);
  // the keyboard follows the cursor, once per step (not each time the row is drawn again)
  const here = useRef(null);
  useEffect(() => {
    if (cursor?.focus && !cursor.typing) here.current?.focus();
  }, [cursor]);
  return (
    <>
      <tr className={`${line.gone ? 'is-gone' : ''}${picked ? ' is-picked' : ''}`}>
        <td className="bo-tickcell">
          <input type="checkbox" className="bo-check" checked={picked} aria-label={`Select ${name}`} onChange={() => actions.pick(line.id)} />
        </td>
        {columns.map((column, i) => {
          const { key } = column;
          const Tag = i === 0 ? 'th' : 'td';
          const label = `${name}: ${column.title}`;
          const invalid = bad.has(key);
          const className = `bo-c-${kindOf(column)}${cellChanged(line, key) && !line.gone ? ' is-changed' : ''}${invalid ? ' is-bad' : ''}`;
          const typed = line.text[key]?.typed;
          const text = typed ?? showCell(column, line.data[key]);
          const scope = i === 0 ? { scope: 'row' } : {};
          if (line.gone || isReadOnly(section, key)) {
            return (
              <Tag key={key} {...scope} className={`${className} is-fixed`}>
                <span className="bo-cell-text">{text}</span>
              </Tag>
            );
          }
          const active = cursor?.key === key;
          return (
            <Tag key={key} {...scope} className={className}>
              {active && cursor.typing ? (
                <CellInput column={column} line={line} seed={cursor.seed} label={label} invalid={invalid} describedBy={wrong.length ? `${line.id}-error` : undefined} onType={actions.type} onMove={actions.move} onStop={actions.stop} />
              ) : (
                <button
                  type="button"
                  className="bo-cell"
                  tabIndex={tabAt === key ? 0 : -1}
                  ref={active ? here : undefined}
                  aria-label={`${label}: ${text || 'empty'}`}
                  title={text.length > 24 ? text : undefined}
                  onClick={() => actions.open(line.id, key)}
                  onKeyDown={(e) => actions.key(e, line.id, key)}
                >
                  <span className="bo-cell-text">{text.split('\n')[0]}</span>
                </button>
              )}
            </Tag>
          );
        })}
      </tr>
      {wrong.length > 0 && !line.gone && (
        <tr className="bo-row-error">
          <td colSpan={columns.length + 1}>
            <p id={`${line.id}-error`} role="alert">
              {wrong.join(' ')}
            </p>
          </td>
        </tr>
      )}
    </>
  );
});

/** Edit by hand (file 01 §4.3): one line per day, post, campaign, … and one column per field of the template. */
export function EditTable({ account, section, platform, month, today, onBack, onSaved }) {
  const api = useApi();
  const place = useMemo(() => ({ section, platform, month: monthStart(month), today }), [section, platform, month, today]);
  const columns = useMemo(() => columnsOf(section), [section]);
  const typable = useMemo(() => columns.filter((c) => !isReadOnly(section, c.key)).map((c) => c.key), [columns, section]);
  const stored = useAsk(`${account.id} ${section} ${platform} ${month}`, () => api.boRows({ brandId: account.id, section, platform, from: monthStart(month), to: monthEnd(month) }));
  const [lines, setLines] = useState(null);
  const [cursor, setCursor] = useState(null); // { id, key, typing, seed, focus }
  const [picked, setPicked] = useState(() => new Set());
  const [query, setQuery] = useState('');
  const [part, setPart] = useState(PART);
  const [wrong, setWrong] = useState({ byLine: new Map(), message: null });
  const { save, saving } = useSaveByHand({ account, section, platform, onSaved });

  // the rows are read once; what is typed is never replaced by a later answer
  useEffect(() => {
    if (stored.data) setLines((was) => was ?? makeLines(place, stored.data));
  }, [stored.data, place]);

  const changed = useMemo(() => (lines ?? []).filter(isChanged), [lines]);
  const q = query.trim().toLowerCase();
  const matching = useMemo(
    () => (lines ?? []).filter((l) => !q || isChanged(l) || columns.some((c) => showCell(c, l.data[c.key]).toLowerCase().includes(q))),
    [lines, q, columns],
  );
  const shown = matching.length > part ? matching.slice(0, part) : matching;
  const now = useRef({});
  now.current = { shown, typable, today };

  const actions = useMemo(() => {
    const go = (id, key, dRow, dCol, typing) => {
      const { shown: list, typable: cols } = now.current;
      let row = list.findIndex((l) => l.id === id);
      let col = cols.indexOf(key) + dCol;
      if (col >= cols.length) [row, col] = [row + 1, 0];
      if (col < 0) [row, col] = [row - 1, cols.length - 1];
      row += dRow;
      while (list[row]?.gone) row += dRow || Math.sign(dCol) || 1;
      if (!list[row]) return false;
      setCursor({ id: list[row].id, key: cols[col], typing, focus: true });
      return true;
    };
    return {
      open: (id, key) => setCursor({ id, key, typing: true }),
      move: (id, key, dRow, dCol) => go(id, key, dRow, dCol, true),
      /** typing ended here; `focus`: the keyboard stays on this cell */
      stop: (id, key, focus = true) => setCursor((c) => (c?.id === id && c.key === key ? { id, key, typing: false, focus } : c)),
      type: (id, column, text) => {
        setLines((list) => list.map((l) => (l.id === id ? withCell(l, column, text, now.current.today) : l)));
        setWrong((w) => {
          if (!w.byLine.has(id) && !w.message) return w;
          const byLine = new Map(w.byLine);
          byLine.delete(id);
          return { byLine, message: null };
        });
      },
      pick: (id) =>
        setPicked((p) => {
          const next = new Set(p);
          if (!next.delete(id)) next.add(id);
          return next;
        }),
      /** on a cell that isn't typed in: arrows walk, a letter or number starts typing over it */
      key: (e, id, key) => {
        const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (step) {
          e.preventDefault();
          go(id, key, step[0], step[1], false);
        } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          setCursor({ id, key, typing: true, seed: choicesOf(key) ? undefined : e.key });
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          const column = columnsOf(section).find((c) => c.key === key);
          setLines((list) => list.map((l) => (l.id === id ? withCell(l, column, '', now.current.today) : l)));
        }
      },
    };
  }, [section]);

  const add = useCallback(() => {
    const line = newLine(place);
    setLines((list) => [...list, line]);
    setQuery('');
    setPart((n) => Math.max(n, (now.current.shown.length ?? 0) + PART));
    setCursor({ id: line.id, key: typable[0], typing: true });
  }, [place, typable]);

  const remove = () => {
    setLines((list) =>
      list.flatMap((l) => {
        if (!picked.has(l.id)) return [l];
        if (FIXED.includes(section)) return [columns.filter((c) => !isReadOnly(section, c.key)).reduce((line, c) => withCell(line, c, '', today), l)]; // the day stays, its numbers go
        return l.old ? [{ ...l, gone: true, text: {} }] : [];
      }),
    );
    setPicked(new Set());
  };

  const onSave = async () => {
    const unread = lines.filter((l) => Object.keys(l.text).length);
    if (unread.length) {
      setWrong((w) => ({ ...w, message: `${plural(unread.length, 'row')} can’t be read yet. Correct the red ${unread.length === 1 ? 'cell' : 'cells'} first.` }));
      setCursor({ id: unread[0].id, key: Object.keys(unread[0].text)[0], typing: true });
      return;
    }
    const { rows, ids } = rowsToSave(section, platform, lines);
    if (!rows.length) {
      setWrong((w) => ({ ...w, message: 'There is nothing to save yet: the new row is still empty.' }));
      return;
    }
    const failed = await save(rows);
    if (!failed) return;
    const { byLine, general } = errorsByLine(failed.errors, ids);
    setWrong({ byLine, message: [failed.message, ...general, byLine.size > 0 && `Nothing is saved yet. Correct the red ${byLine.size === 1 ? 'row' : 'rows'} first.`].filter(Boolean).join(' ') });
  };

  const state = { ...stored, data: lines };
  const all = shown.length > 0 && shown.every((l) => picked.has(l.id));
  const gone = (lines ?? []).filter((l) => l.gone);

  return (
    <EditorPanel
      account={account}
      section={section}
      platform={platform}
      month={month}
      state={state}
      dirty={changed.length > 0}
      saving={saving}
      message={wrong.message}
      onSave={onSave}
      onBack={onBack}
      bar={
        picked.size > 0 ? (
          <>
            <button type="button" className="btn btn-danger" onClick={remove}>
              Delete {plural(picked.size, 'row')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPicked(new Set())}>
              Untick
            </button>
          </>
        ) : (
          <>
            <span className="dim">{changed.length ? `${plural(changed.length, 'row')} changed` : 'Nothing changed yet'}</span>
            {gone.length > 0 && (
              <button type="button" className="link-btn" onClick={() => setLines((list) => list.map((l) => (l.gone ? { ...l, gone: false } : l)))}>
                Keep the deleted {gone.length === 1 ? 'row' : 'rows'}
              </button>
            )}
          </>
        )
      }
    >
      <div className="bo-tablebox">
        <div className="bo-tabletop">
          <label className="search">
            <IconSearch width={16} height={16} />
            <span className="sr-only">Search the rows</span>
            <input type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <span className="dim mono">
            {q ? `${showNumber(matching.length)} of ` : ''}
            {plural(lines?.length ?? 0, SECTIONS[section].unit)}
          </span>
        </div>
        <div className="bo-scroll bo-scroll--tall">
          <table className="bo-table bo-edit">
            <thead>
              <tr>
                <th scope="col" className="bo-tickcell">
                  <input type="checkbox" className="bo-check" checked={all} aria-label="Select all rows" disabled={!shown.length} onChange={() => setPicked(all ? new Set() : new Set(shown.map((l) => l.id)))} />
                </th>
                {columns.map((c) => (
                  <th key={c.key} scope="col" className={`bo-c-${kindOf(c)}`}>
                    {c.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((line, i) => (
                <Row
                  key={line.id}
                  line={line}
                  columns={columns}
                  section={section}
                  cursor={cursor?.id === line.id ? cursor : null}
                  isFirst={i === 0 && !cursor}
                  picked={picked.has(line.id)}
                  errors={wrong.byLine.get(line.id)}
                  actions={actions}
                />
              ))}
              {!shown.length && (
                <tr>
                  <td colSpan={columns.length + 1} className="bo-none">
                    {q ? `Nothing matches “${query.trim()}”.` : 'Nothing here yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="bo-tablefoot">
          {!FIXED.includes(section) && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={add}>
              <IconPlus width={16} height={16} /> Add a row
            </button>
          )}
          {matching.length > shown.length && (
            <button type="button" className="link-btn" onClick={() => setPart(part + PART)}>
              Show {showNumber(Math.min(PART, matching.length - shown.length))} more
            </button>
          )}
          <span className="dim bo-hint">Click a cell to type. Enter goes down, Tab goes right, Esc puts the old value back.</span>
        </div>
      </div>
    </EditorPanel>
  );
}
