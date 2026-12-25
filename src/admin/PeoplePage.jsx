import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.js';
import { domainOf, whatTheySee } from '../backoffice/lib/rules.js';
import { brandHref, brandStyle, orderBrands } from '../config/brandStyle.js';
import { useApi } from '../data/ApiContext.js';
import { useAppData } from '../data/AppDataProvider.jsx';
import { PageHeader } from '../layout/PageHeader.jsx';
import { accessKind, accessSummary } from '../lib/access.js';
import { friendlyError } from '../lib/errors.js';
import { STAKEHOLDER } from '../lib/roles.js';
import { AvatarEditor } from '../people/AvatarEditor.jsx';
import { FadeIn, SkeletonBlock, SkeletonCircle, SkeletonLine, SkeletonRegion } from '../components/skeleton/Skeleton.jsx';
import { useConfirm } from '../ui/Confirm.jsx';
import { Popover } from '../ui/Popover.jsx';
import { useToast } from '../ui/Toast.jsx';
import { LogoMark } from '../ui/bits.jsx';
import { IconAlert, IconLock, IconX } from '../ui/icons.jsx';

const BASE = import.meta.env.BASE_URL;
const NONE = '__none';

function NameInput({ person, onSave }) {
  const [value, setValue] = useState(person.display_name);
  useEffect(() => setValue(person.display_name), [person.display_name]);
  const commit = async () => {
    const next = value.trim();
    if (next === person.display_name) return;
    if (!next) {
      setValue(person.display_name);
      return;
    }
    const ok = await onSave({ display_name: next });
    if (!ok) setValue(person.display_name);
  };
  return (
    <input
      className="input people-name"
      value={value}
      aria-label={`Display name for ${person.email}`}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        if (e.key === 'Escape') {
          setValue(person.display_name);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

/** The group's small logos: the tracker's brands (from brandStyle), the Beyondcy mark for Admin. */
function GroupLogos({ group }) {
  if (group.kind === 'admin') return <LogoMark height={18} className="pg-logo-mark" />;
  const logos = (group.brands ?? []).map((b) => ({ b, style: brandStyle(b.id) })).filter((x) => x.style.logo);
  if (!logos.length) return null;
  return (
    <span className="pg-logos" aria-hidden="true">
      {logos.slice(0, 5).map(({ b, style }) => (
        <img key={b.id} src={`${BASE}${style.logo}`} alt="" title={b.name} decoding="async" style={{ '--ratio': style.ratio }} />
      ))}
    </span>
  );
}

function BrandLogo({ brandId }) {
  const style = brandStyle(brandId);
  if (!style.logo) return <span className="people-chip-dot" style={{ '--brand': style.glow }} aria-hidden="true" />;
  return <img className="people-chip-logo" src={`${BASE}${style.logo}`} alt="" decoding="async" style={{ '--ratio': style.ratio }} />;
}

/** Which of this tracker's brands the person has (v7 §6: a person appears under every tracker they work in). */
function BrandChips({ person, brands }) {
  const have = brands.filter((b) => person.brand_ids?.includes(b.id));
  // the whole of a tracker with 3+ brands (Behomy): one chip instead of a stack of five
  if (brands.length >= 3 && have.length === brands.length) {
    return (
      <ul className="people-chips" aria-label={`${person.display_name}'s brands here`}>
        <li className="people-chip" title={have.map((b) => b.name).join(', ')}>
          All {brands.length} brands
        </li>
      </ul>
    );
  }
  return (
    <ul className="people-chips" aria-label={`${person.display_name}'s brands here`}>
      {have.map((b) => (
        <li key={b.id} className="people-chip">
          <BrandLogo brandId={b.id} />
          {b.name}
        </li>
      ))}
    </ul>
  );
}

function PeopleSkeleton() {
  return (
    <SkeletonRegion label="Loading people" className="people-sk">
      {[3, 1, 3].map((rows, g) => (
        <div key={g} className="pg pg--sk">
          <div className="pg-head">
            <SkeletonLine width={140} size="lg" />
            <SkeletonLine width={64} size="sm" />
          </div>
          <div className="pg-sk-rows">
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="pg-sk-row">
                <SkeletonCircle size={36} />
                <SkeletonBlock width={180} height={36} radius={10} />
                <SkeletonLine width={170} size="sm" />
                <SkeletonBlock width={190} height={36} radius={10} />
                <SkeletonBlock width={56} height={22} radius={999} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}

// ------------------------------------------------------------------ the Access dropdown (v7 §6)
const OPTION_NOTE = {
  admin: 'Every tracker, People, Targets. Admins have no brands.',
  stakeholder: 'The Beyond 360° Dashboard only.',
  none: 'Signs in, sees nothing yet.',
};

/**
 * Which accounts someone sees on the dashboard as a stakeholder (update v10, file 06 §3): the rules of
 * Backoffice → Access decide, from the part of the email after the @. Nothing while the rules aren't known.
 */
function StakeholderNote({ email, access, brands }) {
  if (!access) return null;
  const sees = whatTheySee(access, email, brands);
  if (sees?.names) {
    return (
      <p className="access-sees">
        Will see: {sees.names} (rule <span className="mono">{sees.rule}</span>)
      </p>
    );
  }
  return (
    <p className="access-sees is-warn">
      Will see nothing: no rule for <span className="mono">{domainOf(email)}</span> yet. Add it in <Link to="/admin/backoffice?tab=access">Backoffice → Access</Link>.
    </p>
  );
}

/** The same in the table: "Dashboard: Behomy, Behomy Group" · "Dashboard: every account" · "Dashboard: nothing yet" */
function DashboardScope({ email, access, brands }) {
  if (!access) return <span className="dim people-scope">Dashboard only</span>;
  const names = whatTheySee(access, email, brands)?.names;
  return <span className={`people-scope ${names ? 'dim' : 'is-warn'}`}>Dashboard: {names || 'nothing yet'}</span>;
}

/**
 * Opened, the dropdown shows: ○ Admin · ○ Stakeholder · ● Staff with brand checkboxes per
 * tracker ("select all" where a tracker has several brands; the one-brand trackers under "Others") ·
 * ○ No access, then Cancel / Save. Ticking a brand selects Staff; Admin, Stakeholder or No
 * access clear the brands.
 */
function AccessPanel({ person, draft, setDraft, error, busy, access, brands: accounts, onCancel, onSave }) {
  const app = useAppData();
  const id = useId();
  const chosen = new Set(draft.brands);
  // trackers with several brands first (most brands first), then the one-brand trackers in one row
  const multi = app.trackers.filter((t) => app.brandsForRole(t.id).length > 1).sort((a, b) => app.brandsForRole(b.id).length - app.brandsForRole(a.id).length || a.sort_order - b.sort_order);
  const singles = app.trackers.filter((t) => app.brandsForRole(t.id).length === 1).map((t) => app.brandsForRole(t.id)[0]);

  const pick = (access) => setDraft((d) => ({ access, brands: access === 'staff' ? d.brands : [] }));
  const toggle = (brandId, on) =>
    setDraft((d) => {
      const brands = on ? [...new Set([...d.brands, brandId])] : d.brands.filter((b) => b !== brandId);
      return { access: 'staff', brands };
    });
  const setAll = (brands, on) =>
    setDraft((d) => {
      const ids = brands.map((b) => b.id);
      const next = on ? [...new Set([...d.brands, ...ids])] : d.brands.filter((b) => !ids.includes(b));
      return { access: 'staff', brands: next };
    });

  const brandBox = (b) => (
    <label key={b.id} className={`access-brand${chosen.has(b.id) ? ' is-on' : ''}`}>
      <input type="checkbox" checked={chosen.has(b.id)} onChange={(e) => toggle(b.id, e.target.checked)} />
      <BrandLogo brandId={b.id} />
      <span>{b.name}</span>
    </label>
  );

  const radio = (value, label) => (
    <label className={`access-opt${draft.access === value ? ' is-on' : ''}`}>
      <input type="radio" name={`${id}-access`} value={value} checked={draft.access === value} onChange={() => pick(value)} />
      <span className="access-opt-text">
        <span className="access-opt-label">{label}</span>
        {OPTION_NOTE[value] && <span className="access-opt-note">{OPTION_NOTE[value]}</span>}
      </span>
    </label>
  );

  return (
    <form
      className="access-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <p className="popover-title">Access for {person.display_name}</p>
      <div className="access-opts" role="radiogroup" aria-label={`Access for ${person.display_name}`}>
        {radio('admin', 'Admin')}
        {radio('stakeholder', 'Stakeholder')}
        {draft.access === 'stakeholder' && <StakeholderNote email={person.email} access={access} brands={accounts} />}
        <div className={`access-staff${draft.access === 'staff' ? ' is-on' : ''}`}>
          {radio('staff', 'Staff - choose brands:')}
          <div className="access-brands" role="group" aria-label="Brands">
            {multi.map((t) => {
              const brands = app.brandsForRole(t.id);
              const n = brands.filter((b) => chosen.has(b.id)).length;
              return (
                <div key={t.id} className="access-group">
                  <div className="access-group-head">
                    <span className="access-group-name">{t.name}</span>
                    <label className="access-all">
                      <input
                        type="checkbox"
                        checked={n === brands.length}
                        ref={(el) => {
                          if (el) el.indeterminate = n > 0 && n < brands.length;
                        }}
                        onChange={(e) => setAll(brands, e.target.checked)}
                      />
                      Select all
                    </label>
                  </div>
                  <div className="access-brand-list">{brands.map(brandBox)}</div>
                </div>
              );
            })}
            {/* the one-brand trackers (Beefix, Homy8, ARKI, Athero, Everue, Beyondcy) are not part of any group */}
            {singles.length > 0 && (
              <div className="access-group access-group--singles">
                <div className="access-group-head">
                  <span className="access-group-name">Others</span>
                </div>
                <div className="access-brand-list">{singles.map(brandBox)}</div>
              </div>
            )}
          </div>
        </div>
        {radio('none', 'No access')}
      </div>
      {error && (
        <p className="field-error access-error" role="alert">
          {error}
        </p>
      )}
      <div className="access-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}

/**
 * One person's Access control: still ONE dropdown (v7 §6). Closed, it shows a summary
 * ("Admin", "Stakeholder", "No access", "Beefix, Homy8", "Behomy (all 5)"). Your own row is locked.
 * `check(person, draft)` → a warning to confirm first, or null; `commit(person, draft)` → null or an error.
 */
function AccessControl({ person, self, summary, access, brands, check, commit }) {
  const app = useAppData();
  const confirm = useConfirm();
  const buttonRef = useRef(null);
  const busyRef = useRef(false);
  const [anchor, setAnchor] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const kind = accessKind(person, app.rolesById);

  const open = () => {
    setDraft({ access: kind, brands: person.brand_ids ?? [] });
    setError(null);
    setAnchor(buttonRef.current);
  };
  const close = useCallback(() => {
    if (!busyRef.current) setAnchor(null);
  }, []);
  const working = (on) => {
    busyRef.current = on;
    setBusy(on);
  };

  async function save() {
    setError(null);
    working(true);
    const warning = await check(person, draft);
    if (warning) {
      // the confirm dialog is modal: the panel steps aside and comes back if the answer is no
      setAnchor(null);
      const ok = await confirm(warning);
      if (!ok) {
        working(false);
        setAnchor(buttonRef.current);
        return;
      }
    }
    const err = await commit(person, draft, warning);
    working(false);
    if (err) {
      setError(err);
      setAnchor(buttonRef.current);
    } else setAnchor(null);
  }

  if (self) {
    return (
      <div className="people-access-wrap">
        <button
          type="button"
          className="select people-access"
          disabled
          title="You can't change your own access"
          aria-label={`Your access: ${summary}. You can't change your own access.`}
        >
          <IconLock width={14} height={14} />
          <span className="truncate">{summary}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="people-access-wrap">
      <button
        ref={buttonRef}
        type="button"
        className={`select people-access${kind === 'none' ? ' needs-role' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        aria-label={`Access for ${person.display_name}: ${summary}`}
        title={summary}
        onClick={() => (anchor ? close() : open())}
      >
        <span className="truncate">{summary}</span>
      </button>
      {anchor && draft && (
        <Popover anchor={anchor} onClose={close} label={`Access for ${person.display_name}`} width={460} className="access-pop">
          <AccessPanel person={person} draft={draft} setDraft={setDraft} error={error} busy={busy} access={access} brands={brands} onCancel={close} onSave={save} />
        </Popover>
      )}
    </div>
  );
}

/** "3 unfinished Homy8 items", "3 unfinished Homy8 items and 1 Corvel item" */
function unfinishedText(groups) {
  const parts = groups.map((g, i) => `${g.count}${i === 0 ? ' unfinished' : ''} ${g.brandName} ${g.count === 1 ? 'item' : 'items'}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
}

/**
 * /admin/people (update v4 file 07; access by brand since update v7 file 01 §6): Admin · one
 * group per tracker (a person appears under every tracker they work in, with chips for which of
 * its brands they have) · Stakeholders · No access (highlighted when someone is waiting).
 * Rows: photo (with the photo menu), display name, email, brands here, Access, active.
 * Access is one dropdown; Save goes through set_person_access() and is logged in Activity Logs.
 */
export function PeoplePage() {
  const api = useApi();
  const app = useAppData();
  const { profile, reloadProfile } = useAuth();
  const confirm = useConfirm();
  const toast = useToast();
  const [people, setPeople] = useState(null);
  const [error, setError] = useState(null);
  const [access, setAccess] = useState(null); // who sees which account on the dashboard (v10); null: not known
  const accounts = useMemo(() => orderBrands(app.brands), [app.brands]);
  const [reassign, setReassign] = useState([]); // [{ personId, name, groups: [{ brandId, brandName, roleId, count }] }]

  const load = useCallback(async () => {
    const [p, m] = await Promise.all([api.listPeople(), api.listBrandMembers()]);
    const failed = p.error || m.error;
    if (failed) {
      setError(friendlyError(failed));
      return;
    }
    const brandsOf = new Map();
    for (const row of m.data ?? []) {
      if (!brandsOf.has(row.profile_id)) brandsOf.set(row.profile_id, []);
      brandsOf.get(row.profile_id).push(row.brand_id);
    }
    setPeople((p.data ?? []).map((person) => ({ ...person, brand_ids: (brandsOf.get(person.id) ?? []).sort() })));
    setError(null);
  }, [api]);

  useEffect(() => {
    load();
  }, [load]);

  // only for the words beside a stakeholder: without an answer the page works as before
  useEffect(() => {
    let on = true;
    api.boAccess().then((r) => on && !r.error && setAccess(r.data));
    return () => {
      on = false;
    };
  }, [api]);

  // someone else's access changed (another admin, live): read the page again
  const { accessVersion } = app;
  const peopleSig = app.people.map((p) => `${p.id}:${p.role_id}:${(p.brand_ids ?? []).join('+')}`).join('|');
  const firstSig = useRef(peopleSig);
  useEffect(() => {
    if (firstSig.current === peopleSig) return;
    firstSig.current = peopleSig;
    load();
  }, [peopleSig, accessVersion, load]);

  /** Name and Active (the database logs both). */
  async function save(person, patch) {
    const self = person.id === profile?.id;
    if (self && patch.is_active === false) {
      const ok = await confirm({
        title: 'Deactivate your own account?',
        body: 'You will be locked out right away, and only another Admin could turn it back on.',
        confirmLabel: 'Deactivate me',
        tone: 'danger',
      });
      if (!ok) return false;
    }
    const r = await api.updatePerson(person.id, patch);
    if (r.error) {
      toast(friendlyError(r.error), { tone: 'danger', duration: 6000 });
      return false;
    }
    setPeople((list) => list.map((p) => (p.id === person.id ? { ...r.data, brand_ids: p.brand_ids } : p)));
    toast(`Saved ${r.data.display_name}`);
    app.reloadPeople();
    if (self) reloadProfile();
    return true;
  }

  /**
   * Before saving: removing a brand from someone who is still PIC of unfinished content in it
   * (anything not Uploaded) → a warning first (v7 §6). Returns the confirm options, or null.
   */
  async function checkAccess(person, draft) {
    // Staff without a brand: the database refuses it ("Choose at least one brand…"), no warning first
    if (draft.access === 'staff' && draft.brands.length === 0) return null;
    const next = draft.access === 'staff' ? draft.brands : [];
    const removed = (person.brand_ids ?? []).filter((b) => !next.includes(b));
    if (!removed.length) return null;
    const r = await api.listUnfinishedFor(person.id, removed);
    if (r.error || !r.data?.length) return null;
    const counts = new Map();
    for (const item of r.data) counts.set(item.brand_id, (counts.get(item.brand_id) ?? 0) + 1);
    const groups = [...counts.entries()].map(([brandId, count]) => ({
      brandId,
      count,
      brandName: app.brandsById[brandId]?.name ?? brandId,
      roleId: app.roleOfBrand[brandId],
    }));
    const name = person.display_name;
    return {
      title: `${name} still has unfinished content`,
      body: `${name} is PIC of ${unfinishedText(groups)}. ${name} won't see ${r.data.length === 1 ? 'it' : 'them'} anymore. Reassign ${r.data.length === 1 ? 'it' : 'them'} after saving.`,
      confirmLabel: 'Save anyway',
      tone: 'danger',
      groups,
    };
  }

  /** Save through set_person_access(); the database's own words on refusal. */
  async function commitAccess(person, draft, warning) {
    const r = await api.setPersonAccess(person.id, draft.access, draft.brands);
    if (r.error) return friendlyError(r.error);
    toast(`Saved ${person.display_name}'s access`);
    if (warning?.groups?.length) {
      setReassign((list) => [...list.filter((x) => x.personId !== person.id), { personId: person.id, name: person.display_name, groups: warning.groups }]);
    }
    await load();
    app.reloadPeople();
    return null;
  }

  // Admin · each tracker (roles.sort_order) · Stakeholders · No access (always last)
  const groups = useMemo(() => {
    if (!people) return [];
    const sortPeople = (list) =>
      [...list].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.display_name.localeCompare(b.display_name));
    const kindOf = (p) => accessKind(p, app.rolesById);
    return [
      { key: 'admin', kind: 'admin', name: 'Admin', people: sortPeople(people.filter((p) => kindOf(p) === 'admin')) },
      ...app.trackers.map((t) => ({
        key: t.id,
        kind: 'tracker',
        role: t,
        name: t.name,
        brands: app.brandsForRole(t.id),
        people: sortPeople(people.filter((p) => kindOf(p) === 'staff' && app.worksIn(p, t.id))),
      })),
      { key: STAKEHOLDER, kind: 'stakeholder', name: 'Stakeholders', people: sortPeople(people.filter((p) => kindOf(p) === 'stakeholder')) },
      { key: NONE, kind: 'none', name: 'No access', people: sortPeople(people.filter((p) => kindOf(p) === 'none')) },
    ];
  }, [people, app]);

  const waiting = groups.find((g) => g.key === NONE)?.people.length ?? 0;

  return (
    <div className="people-page">
      <PageHeader title="People" />

      {error && (
        <div className="notice notice-danger" role="alert">
          {error}
        </div>
      )}
      {!people && !error && <PeopleSkeleton />}

      {reassign.length > 0 && (
        <div className="notice people-reassign" role="status">
          <IconAlert width={18} height={18} />
          <div className="people-reassign-text">
            {reassign.map((r) => (
              <p key={r.personId}>
                {r.name} is still PIC of{' '}
                {r.groups.map((g, i) => (
                  <span key={g.brandId}>
                    {i > 0 && (i === r.groups.length - 1 ? ' and ' : ', ')}
                    <Link to={`${brandHref(g.brandId, app.rolesById[g.roleId]) ?? '/'}?pic=${encodeURIComponent(r.personId)}`}>
                      {g.count} unfinished {g.brandName} {g.count === 1 ? 'item' : 'items'}
                    </Link>
                  </span>
                ))}
                . Reassign them in the drawer (PIC).
              </p>
            ))}
          </div>
          <button type="button" className="icon-btn people-reassign-x" onClick={() => setReassign([])} title="Dismiss">
            <IconX width={16} height={16} />
            <span className="sr-only">Dismiss</span>
          </button>
        </div>
      )}

      {people && (
        <FadeIn className="people-groups">
          {groups.map((group) => {
            const isNone = group.kind === 'none';
            if (isNone && group.people.length === 0) return null;
            const inactive = group.people.filter((p) => !p.is_active).length;
            const headId = `pg-${group.key}`;
            return (
              <section key={group.key} className={`pg${isNone ? ' pg--norole' : ''}`} aria-labelledby={headId}>
                <header className="pg-head">
                  <h2 id={headId} className="pg-name">
                    {isNone && <IconAlert width={16} height={16} />}
                    {group.name}
                  </h2>
                  <GroupLogos group={group} />
                  <p className="pg-count">
                    {isNone
                      ? `${waiting === 1 ? '1 person needs' : `${waiting} people need`} access`
                      : `${group.people.length} ${group.people.length === 1 ? 'person' : 'people'}${inactive ? ` · ${inactive} inactive` : ''}`}
                  </p>
                </header>
                {group.people.length === 0 ? (
                  <p className="pg-empty">
                    {group.kind === 'stakeholder'
                      ? "No stakeholders yet. Choose Stakeholder in someone's Access menu: they sign in to the Beyond 360° Dashboard."
                      : `Nobody handles ${group.brands?.length > 1 ? "this tracker's brands" : group.name} yet. Tick a brand in someone's Access menu.`}
                  </p>
                ) : (
                  <div className="table-wrap people-wrap">
                    <table className="table people-table">
                      <colgroup>
                        <col style={{ width: 270 }} />
                        <col style={{ width: 230 }} />
                        <col style={{ width: 230 }} />
                        <col style={{ width: 230 }} />
                        <col style={{ width: 110 }} />
                      </colgroup>
                      <thead className="sr-only-head">
                        <tr>
                          <th scope="col">Display name</th>
                          <th scope="col">Email</th>
                          <th scope="col">Brands here</th>
                          <th scope="col">Access</th>
                          <th scope="col">Active</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.people.map((person) => (
                          <tr key={person.id} className={person.is_active ? '' : 'is-inactive'}>
                            <td>
                              <div className="people-who">
                                <AvatarEditor personId={person.id} size={36} />
                                <NameInput person={person} onSave={(patch) => save(person, patch)} />
                                {!person.is_active && <span className="badge people-inactive">Inactive</span>}
                              </div>
                            </td>
                            <td>
                              <span className="cell-text dim" title={person.email}>
                                {person.email}
                              </span>
                              {person.id === profile?.id && <span className="badge people-you">You</span>}
                            </td>
                            <td>
                              {group.kind === 'tracker' ? (
                                <BrandChips person={person} brands={group.brands} />
                              ) : group.kind === 'stakeholder' ? (
                                <DashboardScope email={person.email} access={access} brands={accounts} />
                              ) : (
                                <span className="dim people-scope">{group.kind === 'admin' ? 'Every brand' : '—'}</span>
                              )}
                            </td>
                            <td>
                              <AccessControl
                                person={person}
                                self={person.id === profile?.id}
                                summary={accessSummary(person, app)}
                                access={access}
                                brands={accounts}
                                check={checkAccess}
                                commit={commitAccess}
                              />
                            </td>
                            <td>
                              <label className="switch">
                                <input type="checkbox" checked={person.is_active} onChange={(e) => save(person, { is_active: e.target.checked })} />
                                <span className="switch-track" aria-hidden="true" />
                                <span className="sr-only">Active: {person.display_name}</span>
                                <span aria-hidden="true">{person.is_active ? 'On' : 'Off'}</span>
                              </label>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </FadeIn>
      )}
    </div>
  );
}
