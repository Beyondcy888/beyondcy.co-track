// Who sees which account on the dashboard (update v10, file 06). Pure functions over the answer of boAccess():
//   { rules: [{ rule, all_brands, brands: [id], people: [{ id, name, email, is_active }] }], without_rule: [person] }
// A rule is the part after the @ ("beefix.co") or one full address, which wins over the rule of its domain.
// The database decides; this only says beforehand what a change will do.
import { joinAnd, plural } from './boText.js';

/** Anyone can have an address there, so the database refuses these as a domain. */
const FREE_MAIL = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.id', 'ymail.com', 'rocketmail.com', 'outlook.com', 'outlook.co.id', 'hotmail.com', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.com', 'zoho.com', 'yandex.com',
]);
const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const NAME = /^[a-z0-9._%+-]{1,64}$/;

const tidy = (text) => String(text ?? '').trim().toLowerCase();
export const domainOf = (email) => tidy(email).split('@').pop();

/** What was typed or pasted → { address, domain, free }; both null while it isn't a domain or an address yet. */
export function readRule(text) {
  const s = tidy(text).replace(/^mailto:/, '').replace(/^@/, '');
  const at = s.lastIndexOf('@');
  const domain = at < 0 ? s : s.slice(at + 1);
  if (!DOMAIN.test(domain) || (at >= 0 && !NAME.test(s.slice(0, at)))) return { address: null, domain: null, free: false };
  return { address: at > 0 ? s : null, domain, free: FREE_MAIL.has(domain) };
}

/** The rule that applies to this email, or null. */
export function ruleOf(rules, email) {
  const e = tidy(email);
  return rules.find((r) => r.rule === e) ?? rules.find((r) => r.rule === domainOf(e)) ?? null;
}

const everyone = (access) => [...access.rules.flatMap((r) => r.people), ...access.without_rule];
const setOf = (rule, allIds) => (!rule ? [] : rule.all_brands ? allIds : allIds.filter((id) => rule.brands.includes(id)));

/** The people a rule for this domain or address would cover today. */
export function coveredBy(access, rule) {
  const rules = [...access.rules.filter((r) => r.rule !== rule), { rule }];
  return everyone(access).filter((p) => ruleOf(rules, p.email)?.rule === rule);
}

/** 'Behomy and Behomy Group' / 'every account'. `brands`: [{ id, name }] in the order they are shown. */
export function accountNames(ids, brands) {
  if (brands.length && ids.length === brands.length) return 'every account';
  return joinAnd(brands.filter((b) => ids.includes(b.id)).map((b) => b.name));
}

/** Sentences for the difference between two sets of rules; people with the same change share one. */
function differences(access, after, brands) {
  const allIds = brands.map((b) => b.id);
  const groups = new Map();
  for (const p of everyone(access)) {
    const was = ruleOf(access.rules, p.email);
    const next = ruleOf(after, p.email);
    const old = setOf(was, allIds);
    const now = setOf(next, allIds);
    const gains = now.filter((id) => !old.includes(id));
    const loses = old.filter((id) => !now.includes(id));
    if (!gains.length && !loses.length) continue;
    let text;
    if (!now.length) text = 'will see an empty dashboard';
    else if (!old.length || now.length === allIds.length) text = `will see ${accountNames(now, brands)}`;
    else if (!loses.length) text = `will also see ${accountNames(gains, brands)}`;
    else if (!gains.length) text = `will no longer see ${accountNames(loses, brands)}`;
    else text = `will also see ${accountNames(gains, brands)}, and no longer ${accountNames(loses, brands)}`;
    groups.set(text, { text, bad: loses.length > 0, people: [...(groups.get(text)?.people ?? []), p] });
  }
  return [...groups.values()].map((g) => ({ ...g, sentence: `${g.people.length > 4 ? plural(g.people.length, 'person', 'people') : joinAnd(g.people.map((p) => p.name))} ${g.text}.` }));
}

/** Before saving a rule: who gains and who loses what. `next`: { rule, all, brandIds } */
export function previewRule(access, next, brands, replaces = next.rule) {
  const rule = { rule: next.rule, all_brands: next.all, brands: next.brandIds, people: [] };
  return differences(access, [...access.rules.filter((r) => r.rule !== next.rule && r.rule !== replaces), rule], brands);
}

/** Before removing one: '3 people will see an empty dashboard.', and who falls back to the rule of their domain. */
export function previewRemove(access, rule, brands) {
  const after = access.rules.filter((r) => r.rule !== rule);
  const list = differences(access, after, brands);
  const empty = list.find((g) => g.text === 'will see an empty dashboard');
  const rest = list.filter((g) => g !== empty).map((g) => g.sentence);
  const parts = empty ? [`${plural(empty.people.length, 'person', 'people')} will see an empty dashboard.`, ...rest] : rest;
  return parts.length ? parts.join(' ') : 'Nobody has this address today, so nothing changes for anyone.';
}

/** For the People page: what a stakeholder with this email sees → { names, all, rule } or null (nothing yet). */
export function whatTheySee(access, email, brands) {
  const rule = ruleOf(access.rules, email);
  if (!rule) return null;
  const ids = setOf(rule, brands.map((b) => b.id));
  return { rule: rule.rule, all: rule.all_brands, names: rule.all_brands ? 'every account' : brands.filter((b) => ids.includes(b.id)).map((b) => b.name).join(', ') };
}
