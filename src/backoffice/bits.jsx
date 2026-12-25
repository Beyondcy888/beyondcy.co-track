// Small pieces of the Backoffice page (update v10, file 01).
import { useId, useState } from 'react';
import { brandStyle } from '../config/brandStyle.js';
import { Modal } from '../ui/Modal.jsx';
import { Spinner } from '../ui/bits.jsx';
import { IconBars, IconGlobe, IconHalves, IconList, IconMegaphone, IconImage, IconNote, IconPin, IconTarget, IconTrend, IconX } from '../ui/icons.jsx';
import { howTo, PLATFORM_NAMES, placeName } from './sections.js';

const BASE = import.meta.env.BASE_URL;
const SECTION_ICONS = {
  summary: IconList,
  daily: IconTrend,
  posts: IconImage,
  audience_age: IconBars,
  audience_gender: IconHalves,
  audience_city: IconPin,
  audience_country: IconGlobe,
  audience_note: IconNote,
  ads: IconMegaphone,
  targets: IconTarget,
};
export function SectionIcon({ section, size = 16 }) {
  const Icon = SECTION_ICONS[section] ?? IconList;
  return <Icon width={size} height={size} />;
}

/** The brand's logo, fitted into a box; its first letter when there is no logo. */
export function BrandMark({ id, name = '', box = [48, 22], className = '' }) {
  const style = brandStyle(id);
  if (!style.logo) {
    return (
      <span className={`bo-letter ${className}`} aria-hidden="true">
        {(name || '?').trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  const height = Math.min(box[1], box[0] / style.ratio);
  return <img className={`bo-logo ${className}`} src={`${BASE}${style.logo}`} alt="" width={Math.round(height * style.ratio)} height={Math.round(height)} decoding="async" />;
}

/** '**bold**' in the owner's guide → <strong> */
export function Rich({ text }) {
  return text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));
}

/** Two choices side by side: Instagram | TikTok. `dots`: which ones have data this month. */
export function TwoWay({ options, value, onChange, label, dots = null, disabled = false }) {
  const id = useId();
  return (
    <span className="bo-two" role="radiogroup" aria-label={label}>
      {options.map(([v, name]) => (
        <label key={v} className={`bo-two-opt${value === v ? ' is-on' : ''}`}>
          <input type="radio" name={id} value={v} checked={value === v} disabled={disabled} onChange={() => onChange(v)} />
          {name}
          {dots?.has(v) && (
            <>
              <span className="bo-two-dot" aria-hidden="true" />
              <span className="sr-only"> (has data this month)</span>
            </>
          )}
        </label>
      ))}
    </span>
  );
}
export const platformOptions = (platforms) => platforms.map((p) => [p, PLATFORM_NAMES[p]]);

/**
 * The dashed box files are dropped on: a real <label> around a file input, so it also works with a
 * keyboard and on a phone. onFiles(FileList)
 */
export function DropZone({ onFiles, several = false, busy = false, error = null, what }) {
  const [over, setOver] = useState(false);
  return (
    <div className="bo-drop-wrap">
      <label
        className={`bo-drop${over ? ' is-over' : ''}${busy ? ' is-busy' : ''}`}
        data-dropzone=""
        onDragEnter={() => setOver(true)}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (!over) setOver(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
        }}
      >
        <input
          type="file"
          className="sr-only"
          accept=".csv,text/csv,text/plain"
          multiple={several}
          disabled={busy}
          onChange={(e) => {
            const files = Array.from(e.target.files); // a copy: emptying the field empties its list too
            e.target.value = ''; // the same file can be chosen again
            if (files.length) onFiles(files);
          }}
        />
        {busy ? (
          <span className="bo-drop-busy">
            <Spinner label="Reading the file" /> Reading…
          </span>
        ) : (
          <span className="bo-drop-text">
            {several ? 'Drop the CSV files here or ' : 'Drop the CSV here or '}
            <span className="bo-drop-link">{error ? (several ? 'choose other files' : 'choose another file') : several ? 'choose files' : 'choose a file'}</span>
            <span className="sr-only"> for {what}</span>
          </span>
        )}
      </label>
      {error && (
        <p className="bo-drop-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** "How to export": the numbered steps of the owner's guide. */
export function HowToExport({ section, platform, onClose }) {
  const guide = howTo(section, platform);
  return (
    <Modal onClose={onClose} labelledBy="bo-how-title" className="bo-how">
      <div className="modal-head">
        <h2 id="bo-how-title" className="modal-title">
          How to export
        </h2>
        <button type="button" className="icon-btn modal-close" onClick={onClose} data-autofocus>
          <IconX />
          <span className="sr-only">Close</span>
        </button>
      </div>
      <div className="bo-how-body">
        <p className="dim">
          {placeName(section, platform)} · {guide.from}
        </p>
        <ol className="bo-steps">
          {guide.steps.map((step) => (
            <li key={step}>
              <span>
                <Rich text={step} />
              </span>
            </li>
          ))}
        </ol>
        {guide.notes?.length > 0 && (
          <ul className="bo-notes">
            {guide.notes.map((note) => (
              <li key={note}>
                <Rich text={note} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** A small red box with "Try again". */
export function Failed({ message, onRetry }) {
  return (
    <div className="notice notice-danger" role="alert">
      <div>
        <p>{message}</p>
        {onRetry && (
          <button type="button" className="link-btn" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
