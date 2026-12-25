import { useCallback, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { SkeletonLine } from '../components/skeleton/Skeleton.jsx';
import { monthEnd, monthStart } from '../lib/time.js';
import { IconMore } from '../ui/icons.jsx';
import { Popover } from '../ui/Popover.jsx';
import { DropZone, platformOptions, SectionIcon, TwoWay } from './bits.jsx';
import { useAsk } from './hooks.js';
import { countAds, statusText, updatedText } from './lib/boText.js';
import { placeName, SECTIONS } from './sections.js';

/** The file the last upload came from, and who sent it when; the full text on hover when it is cut off. */
function Updated({ last, today }) {
  const text = updatedText(last, today);
  return (
    <p className="bo-card-updated" title={text}>
      {text}
    </p>
  );
}

/**
 * One section of the dashboard (file 01 §3.2): what it feeds, what is there this month, and the drop zone.
 *   status    Map 'section|platform' → row of boStatus(), or null while loading
 *   upload    { busy, error } of the file being read for this section and platform
 *   onAction  (what, section, platform): 'template' | 'edit' | 'how' | 'undo' | 'uploads'
 */
export function SectionCard({ section, account, month, today, status, upload, onFiles, onAction, templateBusy, undoing }) {
  const api = useApi();
  const { title, line, platforms, several } = SECTIONS[section];
  const [platform, setPlatform] = useState(platforms[0] ?? '');
  const [menu, setMenu] = useState(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const here = status?.get(`${section}|${platform}`) ?? null;
  const filled = new Set(platforms.filter((p) => status?.get(`${section}|${p}`)?.rows > 0));

  // "Dec: 6 campaigns, 25 days" is counted from the rows themselves
  const counted = section === 'ads' && here?.rows > 0;
  const ads = useAsk(counted ? `${account.id} ${platform} ${month} ${here.last?.id} ${here.rows}` : null, () => api.boRows({ brandId: account.id, section, platform, from: monthStart(month), to: monthEnd(month) }));
  const adsCount = counted && ads.data ? countAds(ads.data.map((r) => r.data), month) : null;
  const waiting = !status || (counted && ads.loading);
  const { busy, error } = upload(section, platform);
  const act = (what) => () => {
    setMenu(null);
    onAction(what, section, platform);
  };

  return (
    <article className="bo-card" aria-label={placeName(section, platform)}>
      <div className="bo-card-top">
        <span className="bo-square" aria-hidden="true">
          <SectionIcon section={section} />
        </span>
        {platforms.length > 0 && <TwoWay options={platformOptions(platforms)} value={platform} onChange={setPlatform} label={`${title}: platform`} dots={filled} disabled={busy} />}
      </div>
      <h3 className="bo-card-title">{title}</h3>
      <p className="bo-card-line">{line}</p>
      <div className="bo-card-status" aria-live="polite">
        {waiting ? (
          <span className="sk-region" aria-hidden="true">
            <SkeletonLine width="62%" size="md" />
          </span>
        ) : (
          <>
            <p className={`bo-count mono${here?.rows ? '' : ' is-none'}`}>{statusText(section, here?.rows ?? 0, month, today, adsCount)}</p>
            {here?.last && <Updated last={here.last} today={today} />}
          </>
        )}
      </div>
      <DropZone several={several} busy={busy} error={error} what={placeName(section, platform)} onFiles={(files) => onFiles(section, platform, files)} />
      <div className="bo-card-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={act('template')} disabled={templateBusy}>
          Template
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={act('edit')}>
          Edit by hand
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={act('how')}>
          How to export
        </button>
        <button type="button" className="icon-btn bo-more" aria-label={`More for ${placeName(section, platform)}`} aria-haspopup="menu" aria-expanded={Boolean(menu)} onClick={(e) => setMenu(menu ? null : e.currentTarget)}>
          <IconMore />
        </button>
      </div>
      {menu && (
        <Popover anchor={menu} onClose={closeMenu} label={placeName(section, platform)} width={220} align="end" role="menu">
          {here?.last?.can_undo && (
            <button type="button" role="menuitem" className="menu-item" onClick={act('undo')} disabled={undoing}>
              Undo last upload
            </button>
          )}
          <button type="button" role="menuitem" className="menu-item" onClick={act('uploads')}>
            Uploads of this section
          </button>
        </Popover>
      )}
    </article>
  );
}
