// Backoffice (update v10, file 01): admins feed the numbers the dashboard shows.
//   choose the account → find the card of the section → drop its CSV → look at what changes → Publish
// The address says what is on screen: ?tab= &account= &month= (and &edit= for "Edit by hand").
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../data/ApiContext.js';
import { PageMonthProvider, useMonth } from '../data/MonthContext.jsx';
import { useToday } from '../data/useNow.js';
import { orderBrands } from '../config/brandStyle.js';
import { PageHeader } from '../layout/PageHeader.jsx';
import { friendlyError } from '../lib/errors.js';
import { monthEnd, monthStart } from '../lib/time.js';
import { useToast } from '../ui/Toast.jsx';
import { AccessTab } from './AccessTab.jsx';
import { Failed } from './bits.jsx';
import { CheckScreen } from './CheckScreen.jsx';
import { DataTab, readEdit } from './DataTab.jsx';
import { HistoryTab } from './HistoryTab.jsx';
import { download, UnsavedProvider, useAsk, useFileDrag, useLeaveGuard, useTakeBack } from './hooks.js';
import { buildTemplate } from './lib/template.js';
import { TargetsTab } from './TargetsTab.jsx';
import { usePublishedToast, useUpload } from './useUpload.js';

const TABS = [['data', 'Data'], ['targets', 'Targets'], ['access', 'Access'], ['history', 'History']];
/** Only on the Data tab / only on the History tab: not taken along to another tab. */
const OWN = ['edit', 'of', 'section', 'platform'];

const withParams = (search, changes) => {
  const next = new URLSearchParams(search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next.toString();
};

export function BackofficePage() {
  const [params, setParams] = useSearchParams();
  const { unsaved, mayLeave } = useLeaveGuard();

  // The page follows the address (tabs, Back, a shared link). With something typed and not saved it asks first,
  // and puts the address back when the answer is "Cancel".
  const asked = params.toString();
  const [view, setView] = useState(asked);
  const viewNow = useRef(view);
  viewNow.current = view;
  useLayoutEffect(() => {
    if (asked === viewNow.current) return undefined;
    if (!unsaved.current) {
      setView(asked);
      return undefined;
    }
    let alive = true;
    mayLeave().then((ok) => {
      if (!alive) return;
      if (ok) setView(asked);
      else setParams(viewNow.current, { replace: true });
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const change = useRef(setParams);
  change.current = setParams;
  const go = useCallback((changes, { replace = false } = {}) => change.current(withParams(viewNow.current, changes), { replace }), []);
  const setMonth = useCallback((month) => go({ month }, { replace: true }), [go]);
  const query = useMemo(() => new URLSearchParams(view), [view]);

  return (
    <UnsavedProvider value={unsaved}>
      <PageMonthProvider asked={query.get('month')} onChange={setMonth}>
        <Backoffice query={query} go={go} unsaved={unsaved} />
      </PageMonthProvider>
    </UnsavedProvider>
  );
}

function Backoffice({ query, go, unsaved }) {
  const api = useApi();
  const toast = useToast();
  const today = useToday();
  const { month } = useMonth();
  const tab = TABS.some(([id]) => id === query.get('tab')) ? query.get('tab') : 'data';
  const edit = tab === 'data' ? readEdit(query.get('edit')) : null;

  const [version, setVersion] = useState(0); // goes up when numbers changed: everything on screen asks again
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const all = useAsk(`accounts ${month} ${version}`, () => api.boAccounts(month), { scope: 'accounts' });
  const accounts = useMemo(() => all.data && orderBrands(all.data.map((a, i) => ({ ...a, sort_order: i }))), [all.data]);
  const account = accounts?.find((a) => a.id === query.get('account')) ?? null;

  const upload = useUpload({ month, today, resetKey: `${tab} ${account?.id} ${month}` });
  const { takeBack, busy: undoing } = useTakeBack(refresh);
  const published = usePublishedToast(takeBack);
  const dragging = useFileDrag(() => {
    if (document.querySelector('dialog[open]')) return; // the check screen is open: one file at a time
    if (tab === 'targets') toast('Choose the account on the left, then drop the file on its card.');
    else if (tab !== 'data') toast('Files go on the cards of the Data tab.');
    else if (edit && account) toast('Press Back first, then drop the file on the card it belongs to.');
    else toast(account ? 'Drop the file on the card it belongs to.' : 'Choose an account first.');
  });

  const [templateBusy, setTemplateBusy] = useState(false);
  const onTemplate = useCallback(
    async (brand, section, platform) => {
      setTemplateBusy(true);
      const r = await api.boRows({ brandId: brand.id, section, platform, from: monthStart(month), to: monthEnd(month) });
      setTemplateBusy(false);
      if (r.error) {
        toast(friendlyError(r.error), { tone: 'danger', duration: 6000 });
        return;
      }
      const { name, text } = buildTemplate({ section, platform, handle: brand.handle, month: monthStart(month), today }, r.data.map((x) => x.data));
      download(name, text);
    },
    [api, month, today, toast],
  );

  const closeEditor = useCallback(() => go({ edit: null }, { replace: true }), [go]);
  const onSaved = useCallback(
    (what) => {
      unsaved.current = false;
      closeEditor();
      refresh();
      published({ ...what, today, manual: true });
    },
    [closeEditor, published, refresh, today, unsaved],
  );

  const editing = Boolean(edit && account); // the editor gets the room: no greeting and no tabs above it
  return (
    <div className={`bo-page${dragging ? ' is-dragging' : ''}${editing ? ' is-editing' : ''}`}>
      <PageHeader title="Backoffice" showMonth={tab === 'data' || tab === 'targets'} />
      {!editing && (
        <nav className="bo-tabs" aria-label="Backoffice">
          {TABS.map(([id, name]) => (
            <Link key={id} to={`?${withParams(query, { ...Object.fromEntries(OWN.map((k) => [k, null])), tab: id === 'data' ? null : id })}`} aria-current={tab === id ? 'page' : undefined}>
              {name}
            </Link>
          ))}
        </nav>
      )}

      {all.error && !accounts ? (
        <Failed message={all.error} onRetry={all.reload} />
      ) : (
        <>
          {tab === 'data' && (
            <DataTab
              accounts={accounts}
              account={account}
              month={month}
              today={today}
              edit={edit}
              upload={upload}
              version={version}
              go={go}
              onSaved={onSaved}
              onEditorClose={closeEditor}
              onTemplate={onTemplate}
              templateBusy={templateBusy}
              takeBack={takeBack}
              undoing={undoing}
            />
          )}
          {tab === 'targets' && <TargetsTab accounts={accounts} month={month} today={today} upload={upload} onTemplate={onTemplate} templateBusy={templateBusy} version={version} onLeft={refresh} />}
          {tab === 'access' && <AccessTab accounts={accounts} />}
          {tab === 'history' && (
            <HistoryTab
              accounts={accounts}
              today={today}
              filter={{ of: query.get('of') ?? '', section: query.get('section') ?? '', platform: query.get('platform') ?? '' }}
              onFilter={(changes) => go(changes, { replace: true })}
              version={version}
              takeBack={takeBack}
              busy={undoing}
            />
          )}
        </>
      )}

      {upload.open && (
        <CheckScreen
          upload={upload.open}
          onClose={upload.close}
          onPublished={(answer) => {
            const { account: brand, section, platform } = upload.open;
            upload.close();
            refresh();
            published({ account: brand, section, platform, today, answer });
          }}
        />
      )}
    </div>
  );
}
