import { useCallback, useMemo, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { AccountPicker, ChosenAccount } from './AccountPicker.jsx';
import { Failed, HowToExport } from './bits.jsx';
import { EditTable } from './EditTable.jsx';
import { RecentUploads } from './HistoryTab.jsx';
import { uploadOf, useAsk } from './hooks.js';
import { SectionCard } from './SectionCard.jsx';
import { NoteEditor, SummaryEditor } from './SummaryEditor.jsx';
import { GROUPS, SECTIONS } from './sections.js';

/** 'posts.instagram' in the address → { section, platform }, or null when it isn't a section. */
export function readEdit(text) {
  const [section, platform = ''] = String(text ?? '').split('.');
  const known = section !== 'targets' && Object.hasOwn(SECTIONS, section) && (SECTIONS[section].platforms.length ? SECTIONS[section].platforms.includes(platform) : platform === '');
  return known ? { section, platform } : null;
}

const EDITORS = { summary: SummaryEditor, audience_note: NoteEditor };

/** Choose the account → find the card of the section → drop its CSV (file 01 §3). */
export function DataTab({ accounts, account, month, today, edit, upload, version, go, onSaved, onEditorClose, onTemplate, templateBusy, takeBack, undoing }) {
  const api = useApi();
  const [changing, setChanging] = useState(false); // "Change account": the folders are back
  const [how, setHow] = useState(null);
  const status = useAsk(account ? `status ${account.id} ${month} ${version}` : null, () => api.boStatus(account.id, month), { scope: `${account?.id} ${month}` });
  const recent = useAsk(account ? `recent ${account.id} ${version}` : null, () => api.boHistory(account.id, null, 8), { scope: account?.id });
  const current = useMemo(() => (status.data ? new Map(status.data.map((s) => [`${s.section}|${s.platform}`, s])) : null), [status.data]);

  const act = useCallback(
    (what, section, platform) => {
      if (what === 'template') onTemplate(account, section, platform);
      if (what === 'edit') go({ edit: [section, platform].filter(Boolean).join('.') });
      if (what === 'how') setHow({ section, platform });
      if (what === 'undo') takeBack(uploadOf({ ...current.get(`${section}|${platform}`).last, section, platform }));
      if (what === 'uploads') go({ tab: 'history', of: account.id, section, platform });
    },
    [account, current, go, onTemplate, takeBack],
  );

  if (!account || changing) {
    return (
      <>
        <AccountPicker
          accounts={accounts}
          current={account?.id ?? null}
          onPick={(id) => {
            setChanging(false);
            go({ account: id });
          }}
        />
        {!account && <p className="dim bo-lead">Choose an account first. Then every part of its dashboard has a card to drop a file on.</p>}
        {account && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setChanging(false)}>
            Stay with {account.name}
          </button>
        )}
      </>
    );
  }

  if (edit) {
    const Editor = EDITORS[edit.section] ?? EditTable;
    return <Editor key={`${account.id} ${month} ${edit.section} ${edit.platform}`} account={account} month={month} today={today} section={edit.section} platform={edit.platform} onBack={onEditorClose} onSaved={(answer) => onSaved({ account, ...edit, answer })} />;
  }

  return (
    <>
      <ChosenAccount account={account} onChange={() => setChanging(true)} />
      <div className="bo-layout">
        <div className="bo-groups">
          {status.error && !current && <Failed message={status.error} onRetry={status.reload} />}
          {GROUPS.map((g) => (
            <section key={g.title} aria-labelledby={`bo-${g.sections[0]}`}>
              <h2 id={`bo-${g.sections[0]}`} className="bo-h2">
                {g.title}
              </h2>
              {g.note && <p className="dim bo-group-note">{g.note}</p>}
              <div className="bo-cards">
                {g.sections.map((section) => (
                  <SectionCard
                    key={`${account.id} ${section}`}
                    section={section}
                    account={account}
                    month={month}
                    today={today}
                    status={current}
                    upload={upload.stateOf}
                    onFiles={(s, platform, files) => upload.take(s, platform, files, account)}
                    onAction={act}
                    templateBusy={templateBusy}
                    undoing={Boolean(undoing)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
        <RecentUploads account={account} recent={recent} today={today} takeBack={takeBack} busy={undoing} onAll={() => go({ tab: 'history', of: account.id, section: null, platform: null })} />
      </div>
      {how && <HowToExport {...how} onClose={() => setHow(null)} />}
    </>
  );
}
