import { Fragment, useEffect, useRef, useState } from 'react';
import { useNow } from '../data/useNow.js';
import { prefersReducedMotion } from '../lib/motion.js';
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { BrandMark } from './bits.jsx';
import { agoText } from './lib/boText.js';

/** A folder with the brand's logo on its front; the front tilts open when it is chosen. */
function Folder({ id, name }) {
  return (
    <span className="bo-folder" aria-hidden="true">
      <svg className="bo-folder-back" viewBox="0 0 72 56" width="72" height="56" focusable="false">
        <path d="M.5 9.5a6 6 0 0 1 6-6h17c4.6 0 5 5.5 9.6 5.5h32.4a6 6 0 0 1 6 6v34.5a6 6 0 0 1-6 6h-59a6 6 0 0 1-6-6z" />
      </svg>
      <span className="bo-folder-front">
        <BrandMark id={id} name={name} />
      </span>
    </span>
  );
}

/** '@artisanerie_indonesia' may go on to a second line, but after a dot or an underscore, not inside a word. */
function Handle({ handle }) {
  const parts = `@${handle}`.match(/[^._]+[._]*|[._]+/g);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      <wbr />
    </Fragment>
  ));
}

/** The first thing on the Data tab: one folder per account (file 01 §3.1). */
export function AccountPicker({ accounts, current, onPick }) {
  const now = useNow(60000);
  const [opening, setOpening] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const pick = (id) => {
    if (opening) return;
    if (id === current || prefersReducedMotion()) {
      onPick(id);
      return;
    }
    setOpening(id); // the folder opens first
    timer.current = setTimeout(() => onPick(id), 260);
  };
  const open = opening ?? current;
  return (
    <section className="bo-picker" aria-labelledby="bo-picker-title">
      <h2 id="bo-picker-title" className="bo-h2">
        Which account?
      </h2>
      {accounts ? (
        <ul className="bo-folders">
          {accounts.map((a) => {
            const ago = agoText(a.last_at, now);
            return (
              <li key={a.id}>
                <button type="button" className={`bo-account${open === a.id ? ' is-open' : ''}`} aria-pressed={open === a.id} onClick={() => pick(a.id)}>
                  <Folder id={a.id} name={a.name} />
                  <span className="bo-account-name truncate">{a.name}</span>
                  <span className="bo-account-handle truncate">{a.handle ? <Handle handle={a.handle} /> : ' '}</span>
                  <span className={`bo-ago is-${ago.tone}`}>{ago.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <SkeletonRegion label="Loading the accounts">
          <div className="bo-folders">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="bo-account">
                <SkeletonBlock width={72} height={56} radius={8} />
                <SkeletonLine width={70} size="sm" />
                <SkeletonLine width={54} size="xs" />
              </div>
            ))}
          </div>
        </SkeletonRegion>
      )}
    </section>
  );
}

/** After choosing: `[logo] Beefix @beefix.id  Change account`. */
export function ChosenAccount({ account, onChange }) {
  return (
    <div className="bo-chosen">
      <span className="bo-chosen-tile">
        <BrandMark id={account.id} name={account.name} box={[34, 20]} />
      </span>
      <strong className="truncate">{account.name}</strong>
      {account.handle && <span className="dim truncate">@{account.handle}</span>}
      <button type="button" className="btn btn-secondary btn-sm" onClick={onChange}>
        Change account
      </button>
    </div>
  );
}
