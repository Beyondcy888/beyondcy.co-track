import { useId, useMemo, useState } from 'react';
import { useApi } from '../data/ApiContext.js';
import { friendlyError } from '../lib/errors.js';
import { Avatar } from '../people/Avatar.jsx';
import { SkeletonBlock, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { useConfirm } from '../ui/Confirm.jsx';
import { Modal } from '../ui/Modal.jsx';
import { useToast } from '../ui/Toast.jsx';
import { Spinner } from '../ui/bits.jsx';
import { IconAlert, IconPlus, IconX } from '../ui/icons.jsx';
import { BrandMark, Failed } from './bits.jsx';
import { useAsk } from './hooks.js';
import { plural } from './lib/boText.js';
import { domainOf, previewRemove, previewRule, readRule } from './lib/rules.js';

function Logos({ rule, accounts }) {
  if (rule.all_brands) return <span className="bo-every">Every account</span>;
  return (
    <span className="bo-logos">
      {accounts
        .filter((a) => rule.brands.includes(a.id))
        .map((a) => (
          <span key={a.id} className="bo-tile" title={a.name}>
            <BrandMark id={a.id} name={a.name} box={[30, 18]} />
            <span className="sr-only">{a.name}</span>
          </span>
        ))}
    </span>
  );
}

/**
 * Add or change a rule. `start`: { rule, all, brandIds, edit } (edit = the rule exists, its name stays).
 * Before saving it says who gains and who loses what; the database checks everything again.
 */
function RuleForm({ start, access, accounts, onClose, onSaved }) {
  const api = useApi();
  const id = useId();
  const [text, setText] = useState(start.rule);
  const [only, setOnly] = useState(false); // a pasted address: only this person
  const [all, setAll] = useState(start.all);
  const [picked, setPicked] = useState(() => new Set(start.brandIds));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const read = useMemo(() => readRule(text), [text]);
  const both = !start.edit && read.address && !read.free; // "everyone at" or "only this address"
  const rule = start.edit ? start.rule : read.address && (only || read.free) ? read.address : read.free ? null : read.domain;
  const taken = !start.edit && rule ? access.rules.find((r) => r.rule === rule) : null;
  const ids = accounts.filter((a) => picked.has(a.id)).map((a) => a.id);
  const complete = Boolean(rule) && (all || ids.length > 0);
  const effects = complete ? previewRule(access, { rule, all, brandIds: ids }, accounts) : [];

  const save = async (e) => {
    e.preventDefault();
    if (!complete || saving) return;
    setSaving(true);
    setError(null);
    const r = await api.boSetAccess({ rule, all, brandIds: all ? [] : ids });
    setSaving(false);
    if (r.error) setError(friendlyError(r.error));
    else onSaved(r.data, rule);
  };

  return (
    <Modal onClose={onClose} labelledBy={`${id}-title`} className="bo-rule-form" sheet dismissable={!saving}>
      <form onSubmit={save}>
        <div className="modal-head">
          <h2 id={`${id}-title`} className="modal-title">
            {start.edit ? 'Change a rule' : 'Add a rule'}
          </h2>
          <button type="button" className="icon-btn modal-close" onClick={onClose} disabled={saving}>
            <IconX />
            <span className="sr-only">Close</span>
          </button>
        </div>
        <div className="bo-rule-body">
          {start.edit ? (
            <p className="bo-rule-name mono">{start.rule}</p>
          ) : (
            <label className="bo-field">
              <span>Email domain or full address</span>
              <input
                className="input mono"
                value={text}
                placeholder="beefix.co"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={254}
                data-autofocus
                aria-describedby={`${id}-hint`}
                onChange={(e) => {
                  setText(e.target.value);
                  setError(null);
                }}
              />
            </label>
          )}
          {both && (
            <div className="bo-choice" role="radiogroup" aria-label="Who is this rule for?">
              <label>
                <input type="radio" name={`${id}-who`} checked={!only} onChange={() => setOnly(false)} /> Everyone at {read.domain}
              </label>
              <label>
                <input type="radio" name={`${id}-who`} checked={only} onChange={() => setOnly(true)} /> Only {read.address}
              </label>
            </div>
          )}
          {!start.edit && (
            <p id={`${id}-hint`} className={`bo-rule-hint${read.free && !read.address ? ' is-warn' : ' dim'}`}>
              {read.free
                ? read.address
                  ? `Anyone can have an address at ${read.domain}, so this rule is for this one address.`
                  : `Anyone can have an address at ${read.domain}. Type the full email address instead.`
                : taken
                  ? 'This rule exists already. Saving replaces its accounts.'
                  : 'The part after the @, like beefix.co, or one full email address. A full address wins over the rule of its domain.'}
            </p>
          )}
          <fieldset className="bo-rule-accounts" disabled={saving}>
            <legend>Which accounts?</legend>
            <label className="switch">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              <span className="switch-track" aria-hidden="true" />
              Every account, also the ones added later
            </label>
            {!all && (
              <ul className="bo-ticks">
                {accounts.map((a) => (
                  <li key={a.id}>
                    <label className="bo-tick">
                      <input
                        type="checkbox"
                        className="bo-check"
                        checked={picked.has(a.id)}
                        onChange={() => {
                          const next = new Set(picked);
                          if (!next.delete(a.id)) next.add(a.id);
                          setPicked(next);
                          setError(null);
                        }}
                      />
                      <BrandMark id={a.id} name={a.name} box={[30, 18]} />
                      <span className="truncate">{a.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </fieldset>
          <div className="bo-effects" aria-live="polite">
            {complete &&
              (effects.length ? (
                effects.map((x) => (
                  <p key={x.text} className={x.bad ? 'is-warn' : ''}>
                    {x.sentence}
                  </p>
                ))
              ) : (
                <p className="dim">Nothing changes for the people who are stakeholders today.</p>
              ))}
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!complete || saving}>
            {saving && <Spinner label="" />}
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function People({ list }) {
  return (
    <ul className="bo-people">
      {list.map((p) => (
        <li key={p.id} className={p.is_active ? '' : 'is-off'}>
          <Avatar id={p.id} name={p.name} size={28} />
          <span className="truncate">
            {p.name}
            {!p.is_active && <span className="dim"> (paused)</span>}
          </span>
          <span className="mono dim truncate">{p.email}</span>
        </li>
      ))}
    </ul>
  );
}

/** Who sees which account on the dashboard (file 06 §2). The database decides; this page sets its rules. */
export function AccessTab({ accounts }) {
  const api = useApi();
  const confirm = useConfirm();
  const toast = useToast();
  const asked = useAsk('access', () => api.boAccess());
  const [answer, setAnswer] = useState(null); // the newest list, from a save here
  const access = answer ?? asked.data;
  const [form, setForm] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [removing, setRemoving] = useState(null);

  if (asked.error && !access) return <Failed message={asked.error} onRetry={asked.reload} />;
  if (!access || !accounts) {
    return (
      <SkeletonRegion label="Loading the rules" className="bo-two-columns-sk">
        <SkeletonBlock height={360} radius={14} />
      </SkeletonRegion>
    );
  }
  const rule = access.rules.find((r) => r.rule === chosen) ?? access.rules[0] ?? null;
  const orphans = access.without_rule;
  const domains = [...new Set(orphans.map((p) => domainOf(p.email)))];

  const remove = async (r) => {
    const ok = await confirm({ title: `Remove the rule ${r.rule}?`, body: previewRemove(access, r.rule, accounts), confirmLabel: 'Remove rule', tone: 'danger' });
    if (!ok) return;
    setRemoving(r.rule);
    const res = await api.boDeleteAccess(r.rule);
    setRemoving(null);
    if (res.error) {
      toast(friendlyError(res.error), { tone: 'danger', duration: 6000 });
      asked.reload();
      return;
    }
    setAnswer(res.data);
    toast(`Removed the rule ${r.rule}`);
  };
  const add = (text = '') => setForm({ rule: text, all: false, brandIds: [], edit: false });

  return (
    <>
      {orphans.length > 0 && (
        <section className="bo-orphans" aria-label="Stakeholders without a rule">
          <IconAlert width={18} height={18} />
          <div>
            <p>
              <strong>{orphans.length === 1 ? '1 stakeholder sees' : `${orphans.length} stakeholders see`} nothing yet</strong>
            </p>
            <ul>
              {domains.map((domain) => {
                const people = orphans.filter((p) => domainOf(p.email) === domain);
                const free = readRule(domain).free;
                // at a free mail address each person needs a rule of their own
                return (free ? people.map((p) => [p]) : [people]).map((group) => (
                  <li key={group[0].id}>
                    <span className="mono">{group.map((p) => p.email).join(', ')}</span>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => add(free ? group[0].email : domain)}>
                      Add a rule
                    </button>
                  </li>
                ));
              })}
            </ul>
          </div>
        </section>
      )}
      <div className="bo-two-columns">
        <section className="bo-side" aria-labelledby="bo-rules-title">
          <div className="bo-row">
            <h2 id="bo-rules-title" className="bo-h2">
              Rules
            </h2>
            <button type="button" className="btn btn-secondary btn-sm bo-push" onClick={() => add()}>
              <IconPlus width={16} height={16} /> Add a rule
            </button>
          </div>
          <ul className="bo-rules">
            {access.rules.map((r) => (
              <li key={r.rule} className={`bo-rule${rule === r ? ' is-on' : ''}`}>
                <button type="button" className="bo-rule-pick" aria-pressed={rule === r} onClick={() => setChosen(r.rule)}>
                  <span className="bo-rule-name mono">{r.rule}</span>
                  <Logos rule={r} accounts={accounts} />
                  <span className="dim">{plural(r.people.length, 'person', 'people')}</span>
                </button>
                <span className="bo-rule-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ rule: r.rule, all: r.all_brands, brandIds: r.brands, edit: true })}>
                    Edit
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(r)} disabled={Boolean(removing)}>
                    {removing === r.rule && <Spinner label="" />}
                    Remove
                  </button>
                </span>
              </li>
            ))}
            {!access.rules.length && <li className="dim bo-recent-none">No rules yet, so stakeholders see an empty dashboard.</li>}
          </ul>
        </section>
        <section aria-labelledby="bo-people-title">
          <h2 id="bo-people-title" className="bo-h2">
            {!rule ? (
              'People'
            ) : (
              <>
                {rule.rule.includes('@') ? 'Only' : 'People at'} <span className="mono">{rule.rule}</span>
              </>
            )}
          </h2>
          <p className="dim bo-lead">Admins see everything. Someone else needs two things: the Stakeholder access on the People page, and a rule for their email.</p>
          {rule &&
            (rule.people.length ? (
              <div className="bo-tablebox">
                <People list={rule.people} />
              </div>
            ) : (
              <p className="notice">Nobody with this address is a stakeholder yet.</p>
            ))}
        </section>
      </div>
      {form && (
        <RuleForm
          start={form}
          access={access}
          accounts={accounts}
          onClose={() => setForm(null)}
          onSaved={(data, name) => {
            setAnswer(data);
            setChosen(name);
            setForm(null);
            toast(`Saved the rule ${name}`);
          }}
        />
      )}
    </>
  );
}
