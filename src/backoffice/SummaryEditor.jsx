import { useEffect, useMemo, useRef, useState } from 'react';
import { DndContext, MouseSensor, TouchSensor, closestCenter, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { useApi } from '../data/ApiContext.js';
import { monthEnd, monthStart } from '../lib/time.js';
import { IconGrip, IconPlus, IconTrash } from '../ui/icons.jsx';
import { EditorPanel, useSaveByHand } from './Editor.jsx';
import { useAsk } from './hooks.js';
import { showNumber } from './lib/boText.js';
import { errorsByLine } from './lib/editRows.js';
import { BOXES, boxesOf, boxesText, MAX_POINTS, movePoint, newPoint, pointsToRows } from './lib/summaryBoxes.js';

const HINT = 'Drag this handle to change the order, or use the up and down arrow keys.';

/** One point of a box: a handle to drag it, the headline, the text. */
function Point({ point, index, count, errors, onChange, onMove, onRemove, autoFocus }) {
  const drag = useDraggable({ id: point.id });
  const drop = useDroppable({ id: point.id });
  const invalid = (field) => (errors?.some((e) => e.field === field || e.field == null) ? 'true' : undefined);
  const name = point.head.trim() || `Point ${index + 1}`;
  const errorId = errors?.length ? `${point.id}-error` : undefined;
  return (
    <li
      ref={drop.setNodeRef}
      className={`bo-point${drag.isDragging ? ' is-dragged' : ''}${drop.isOver && drop.active?.id !== point.id ? ' is-target' : ''}`}
    >
      <div
        className="bo-point-inner"
        ref={drag.setNodeRef}
        style={drag.transform ? { transform: `translate3d(0, ${drag.transform.y}px, 0)` } : undefined}
      >
        <button
          type="button"
          className="bo-grip"
          {...drag.attributes}
          {...drag.listeners}
          aria-label={`Move “${name}”, ${index + 1} of ${count}`}
          onKeyDown={(e) => {
            const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
            if (!step) return;
            e.preventDefault();
            onMove(point.id, index + step);
          }}
        >
          <IconGrip width={16} height={16} />
        </button>
        <div className="bo-point-fields">
          <input
            className="input"
            value={point.head}
            maxLength={160}
            placeholder="Headline"
            aria-label={`Headline ${index + 1}`}
            aria-invalid={invalid('head')}
            aria-describedby={errorId}
            autoFocus={autoFocus}
            onChange={(e) => onChange(point.id, { head: e.target.value })}
          />
          <textarea
            className="textarea"
            rows={2}
            value={point.body}
            maxLength={1000}
            placeholder="Text"
            aria-label={`Text ${index + 1}`}
            aria-invalid={invalid('body')}
            aria-describedby={errorId}
            onChange={(e) => onChange(point.id, { body: e.target.value })}
          />
          {errorId && (
            <p id={errorId} className="field-error" role="alert">
              {errors.map((e) => e.message).join(' ')}
            </p>
          )}
        </div>
        <button type="button" className="icon-btn bo-point-x" aria-label={`Remove “${name}”`} onClick={() => onRemove(point.id)}>
          <IconTrash width={16} height={16} />
        </button>
      </div>
    </li>
  );
}

function Box({ box, points, errors, fresh, onPoints }) {
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }));
  const list = useRef(null);
  const move = (id, to) => {
    onPoints(movePoint(points, id, to));
    // the handle keeps the keyboard after the point moved
    requestAnimationFrame(() => list.current?.querySelectorAll('.bo-grip')[Math.min(Math.max(to, 0), points.length - 1)]?.focus());
  };
  return (
    <section className="bo-box" aria-label={box.title}>
      <h3>
        <span className="bo-dot" style={{ background: box.dot }} aria-hidden="true" /> {box.title}
      </h3>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        accessibility={{ screenReaderInstructions: { draggable: HINT } }}
        onDragEnd={({ active, over }) => over && onPoints(movePoint(points, active.id, over.id))}
      >
        <ul ref={list}>
          {points.map((p, i) => (
            <Point
              key={p.id}
              point={p}
              index={i}
              count={points.length}
              errors={errors.get(p.id)}
              autoFocus={fresh === p.id}
              onChange={(id, patch) => onPoints(points.map((x) => (x.id === id ? { ...x, ...patch } : x)))}
              onMove={move}
              onRemove={(id) => onPoints(points.filter((x) => x.id !== id))}
            />
          ))}
        </ul>
      </DndContext>
      {points.length < MAX_POINTS ? (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => onPoints([...points, newPoint()], true)}>
          <IconPlus width={16} height={16} /> Add a point
        </button>
      ) : (
        <p className="dim">A box has at most {MAX_POINTS} points.</p>
      )}
    </section>
  );
}

const useStored = ({ account, section, month }) => {
  const api = useApi();
  return useAsk(`${account.id} ${section} ${month}`, () => api.boRows({ brandId: account.id, section, platform: '', from: monthStart(month), to: monthEnd(month) }));
};

/** The five boxes as the dashboard shows them, each with up to 10 points. */
export function SummaryEditor({ account, section, platform, month, onBack, onSaved }) {
  const stored = useStored({ account, section, month });
  const [boxes, setBoxes] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [wrong, setWrong] = useState({ byLine: new Map(), message: null });
  const { save, saving } = useSaveByHand({ account, section, platform, onSaved });
  useEffect(() => {
    if (stored.data) setBoxes((was) => was ?? boxesOf(stored.data));
  }, [stored.data]);
  const before = useMemo(() => (stored.data ? boxesText(boxesOf(stored.data)) : null), [stored.data]);
  const dirty = boxes != null && boxesText(boxes) !== before;

  const onSave = async () => {
    const { rows, ids } = pointsToRows(boxes, monthStart(month), stored.data);
    const failed = await save(rows);
    if (!failed) return;
    const { byLine, general } = errorsByLine(failed.errors, ids);
    setWrong({ byLine, message: [failed.message, ...general, byLine.size > 0 && 'Nothing is saved yet. Correct the red fields first.'].filter(Boolean).join(' ') });
  };

  return (
    <EditorPanel account={account} section={section} platform={platform} month={month} state={{ ...stored, data: boxes }} dirty={dirty} saving={saving} message={wrong.message} onSave={onSave} onBack={onBack} bar={<span className="dim">{dirty ? 'Not saved yet' : 'Nothing changed yet'}</span>}>
      <div className="bo-boxes">
        {boxes &&
          BOXES.map((box) => (
            <Box
              key={box.id}
              box={box}
              points={boxes[box.id]}
              errors={wrong.byLine}
              fresh={fresh}
              onPoints={(points, added = false) => {
                setBoxes((all) => ({ ...all, [box.id]: points }));
                setFresh(added ? points[points.length - 1].id : null);
                setWrong((w) => (w.message || w.byLine.size ? { byLine: new Map(), message: null } : w));
              }}
            />
          ))}
      </div>
    </EditorPanel>
  );
}

const MAX_NOTE = 3000;
/** The audience observation: one text. */
export function NoteEditor({ account, section, platform, month, onBack, onSaved }) {
  const stored = useStored({ account, section, month });
  const [text, setText] = useState(null);
  const [message, setMessage] = useState(null);
  const { save, saving } = useSaveByHand({ account, section, platform, onSaved });
  const before = stored.data?.[0]?.data.body ?? '';
  useEffect(() => {
    if (stored.data) setText((was) => was ?? stored.data[0]?.data.body ?? '');
  }, [stored.data]);
  const dirty = text != null && text.trim() !== before;

  const onSave = async () => {
    const body = text.trim();
    const failed = await save([body ? { month: monthStart(month), body } : { ...stored.data[0].data, _delete: true }]);
    if (failed) setMessage([failed.message, ...failed.errors.map((e) => e.message)].filter(Boolean).join(' '));
  };

  return (
    <EditorPanel account={account} section={section} platform={platform} month={month} state={{ ...stored, data: text }} dirty={dirty} saving={saving} message={message} onSave={onSave} onBack={onBack} bar={<span className="dim">{dirty ? 'Not saved yet' : 'Nothing changed yet'}</span>}>
      <div className="bo-note">
        <label className="sr-only" htmlFor="bo-note-text">
          Audience observation
        </label>
        <textarea
          id="bo-note-text"
          className="textarea"
          rows={9}
          maxLength={MAX_NOTE}
          value={text ?? ''}
          placeholder="What stands out in the audience numbers this month?"
          onChange={(e) => {
            setText(e.target.value);
            setMessage(null);
          }}
        />
        <p className="bo-note-count mono" aria-live="off">
          {showNumber((text ?? '').length)} / {showNumber(MAX_NOTE)}
        </p>
      </div>
    </EditorPanel>
  );
}
