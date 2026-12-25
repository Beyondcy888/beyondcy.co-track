// From a dropped file to the check screen, and what is said after publishing (update v10, file 01 §4).
import { useCallback, useEffect, useRef, useState } from 'react';
import { monthStart } from '../lib/time.js';
import { siteLink } from '../siteLinks.js';
import { useToast } from '../ui/Toast.jsx';
import { dashboardPath } from './lib/boText.js';
import { fileCode, prepareUpload, readUnticked } from './lib/prepare.js';
import { MAX_BYTES } from './lib/readFile.js';
import { SECTIONS } from './sections.js';

const QUIET = { busy: false, error: null };

/**
 * One file (or one drop of files) at a time: while one is read or checked, another drop is ignored.
 *   take(section, platform, FileList, account)  reads it in the browser; nothing is sent yet
 *   stateOf(section, platform)                  { busy, error } for its card
 *   open                                        what the check screen shows, or null
 *   clear()                                     forgets the message of the last file
 */
export function useUpload({ month, today, resetKey }) {
  const [card, setCard] = useState(null);
  const [open, setOpen] = useState(null);
  const working = useRef(false);

  // another account or month: an old message says nothing about these cards
  useEffect(() => setCard((c) => (c?.busy ? c : null)), [resetKey]);

  const take = useCallback(
    async (section, platform, list, account) => {
      if (working.current) return;
      working.current = true;
      const id = `${section}|${platform}`;
      const stop = (error) => {
        working.current = false;
        setCard({ id, busy: false, error });
      };
      const dropped = Array.from(list);
      setCard({ id, busy: true, error: null });
      if (dropped.length > 1 && !SECTIONS[section].several) return stop('Drop one file at a time here.');
      const tooBig = dropped.find((f) => f.size > MAX_BYTES);
      if (tooBig) return stop(`${dropped.length > 1 ? `${tooBig.name}: ` : ''}This file is bigger than 10 MB. Export a shorter period.`);
      let files;
      let hash;
      try {
        files = await Promise.all(dropped.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
        hash = await fileCode(files.map((f) => f.bytes));
      } catch {
        return stop('This can’t be read. Drop a CSV file, not a folder.'); // a folder, or a file that is gone
      }
      const place = { section, platform, handle: account.handle, month: monthStart(month), today };
      let error;
      try {
        ({ error } = prepareUpload(files, place, { unticked: section === 'ads' ? readUnticked(account.id, platform) : new Set() }));
      } catch {
        error = 'This file can’t be read. Export it again as CSV.';
      }
      if (error) return stop(error);
      setCard(null);
      setOpen({ account, section, platform, month, today, files, hash });
      return undefined;
    },
    [month, today],
  );
  const close = useCallback(() => {
    working.current = false;
    setOpen(null);
  }, []);
  const clear = useCallback(() => setCard(null), []);
  const stateOf = useCallback((section, platform) => (card?.id === `${section}|${platform}` ? card : QUIET), [card]);
  return { take, stateOf, open, close, clear };
}

/**
 * The toast after publishing: "Published for Beefix. The dashboard shows it now." with Undo and a link to the
 * page of the dashboard that shows it. answer: what boPublish() returned.
 */
export function usePublishedToast(takeBack) {
  const toast = useToast();
  return useCallback(
    ({ account, section, platform, today, answer, manual = false }) => {
      const warnings = manual ? answer.warnings ?? [] : []; // the check screen has shown them already
      toast([`${manual ? 'Saved' : 'Published'} for ${account.name}. The dashboard shows it now.`, ...warnings].join(' '), {
        duration: warnings.length ? 14000 : 9000,
        action: [
          { label: 'Undo', onClick: () => takeBack({ id: answer.upload_id, section, platform, new: answer.new, changed: answer.changed, removed: answer.removed }, { ask: false }) },
          { label: 'See it on the dashboard', href: siteLink('dash', dashboardPath(section, account.id, { from: answer.day_from, to: answer.day_to, today })) },
        ],
      });
    },
    [toast, takeBack],
  );
}
