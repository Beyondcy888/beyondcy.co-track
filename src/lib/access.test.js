// Update v7 (file 01): brand-level access rules that every screen relies on.
import { beforeEach, describe, expect, it } from 'vitest';
import { accessKind, accessSummary, peopleOfBrands, staffOfBrand } from './access.js';
import { canBeAssigned, isStaff } from './roles.js';
import { landingPath, pathAllowed, trackerPages, writeLastPage } from '../layout/nav.js';
import { buildView } from '../pages/view.js';

const roles = [
  { id: 'admin', name: 'Admin', is_admin: true, layout: null, sort_order: 0 },
  { id: 'lahap_makmoer', name: 'Lahap & Kedai Makmoer 88', is_admin: false, layout: 'multi_brand', sort_order: 10 },
  { id: 'beefix', name: 'Beefix', is_admin: false, layout: 'single', sort_order: 20 },
  { id: 'homy8', name: 'Homy8', is_admin: false, layout: 'single', sort_order: 30 },
  { id: 'behomy', name: 'Behomy', is_admin: false, layout: 'team', sort_order: 40 },
  { id: 'arki', name: 'ARKI', is_admin: false, layout: 'single', sort_order: 50 },
  { id: 'stakeholder', name: 'Stakeholder', is_admin: false, layout: null, sort_order: 90 },
];
const rolesById = Object.fromEntries(roles.map((r) => [r.id, r]));
const trackers = roles.filter((r) => r.layout);
const B = (id, name) => ({ id, name });
const brandsByRole = {
  lahap_makmoer: [B('lahap', 'Lahap'), B('kedai_makmoer_88', 'Kedai Makmoer 88')],
  beefix: [B('beefix', 'Beefix')],
  homy8: [B('homy8', 'Homy8')],
  behomy: [B('behomy', 'Behomy'), B('behomy_group', 'Behomy Group'), B('corvel', 'Corvel'), B('hoteru', 'Hoteru'), B('purnava', 'Purnava')],
  arki: [B('arki', 'ARKI')],
};
const brandsForRole = (id) => brandsByRole[id] ?? [];
const ctx = { rolesById, trackers, brandsForRole };

const P = (id, role_id, brand_ids, is_active = true) => ({ id, display_name: id, role_id, brand_ids, is_active });
const dika = P('Dika', 'beefix', ['beefix', 'homy8']);
const zaki = P('Zaki', 'homy8', ['arki', 'homy8']);
const ilyas = P('Ilyas', 'behomy', ['corvel']);
const arum = P('Arum', 'behomy', ['behomy', 'behomy_group', 'corvel', 'hoteru', 'purnava']);
const bagas = P('Bagas', 'beefix', ['beefix'], false);
const admin = P('Admin', 'admin', []);
const client = P('Nadia', 'stakeholder', []);
const fresh = P('rina', null, []);
const people = [dika, zaki, ilyas, arum, bagas, admin, client, fresh];

describe('who is staff (v7: brands decide)', () => {
  it('staff have at least one brand; admins, stakeholders and new accounts are not staff', () => {
    expect(isStaff(dika, rolesById)).toBe(true);
    expect(isStaff(admin, rolesById)).toBe(false);
    expect(isStaff(client, rolesById)).toBe(false);
    expect(isStaff(fresh, rolesById)).toBe(false);
    // a tracker role without a single brand is not staff any more
    expect(isStaff(P('x', 'beefix', []), rolesById)).toBe(false);
  });
  it('project assignees: active staff and admins', () => {
    expect(canBeAssigned(dika, rolesById)).toBe(true);
    expect(canBeAssigned(admin, rolesById)).toBe(true);
    expect(canBeAssigned(bagas, rolesById)).toBe(false);
    expect(canBeAssigned(client, rolesById)).toBe(false);
  });
  it('the PIC list of a brand = its active staff, by name', () => {
    expect(staffOfBrand(people, 'homy8', rolesById).map((p) => p.id)).toEqual(['Dika', 'Zaki']);
    expect(staffOfBrand(people, 'beefix', rolesById).map((p) => p.id)).toEqual(['Dika']); // Bagas is inactive
    expect(staffOfBrand(people, 'corvel', rolesById).map((p) => p.id)).toEqual(['Arum', 'Ilyas']);
    expect(peopleOfBrands(people, ['beefix'], rolesById).map((p) => p.id)).toEqual(['Bagas', 'Dika']);
  });
});

describe('the People dropdown', () => {
  it('summary when closed', () => {
    expect(accessSummary(dika, ctx)).toBe('Beefix, Homy8');
    expect(accessSummary(arum, ctx)).toBe('Behomy (all 5)');
    expect(accessSummary(ilyas, ctx)).toBe('Corvel');
    expect(accessSummary(zaki, ctx)).toBe('Homy8, ARKI');
    expect(accessSummary(P('Excel', 'lahap_makmoer', ['lahap', 'kedai_makmoer_88']), ctx)).toBe('Lahap, Kedai Makmoer 88');
    expect(accessSummary(admin, ctx)).toBe('Admin');
    expect(accessSummary(client, ctx)).toBe('Stakeholder');
    expect(accessSummary(fresh, ctx)).toBe('No access');
  });
  it('what is selected when it opens', () => {
    expect([dika, admin, client, fresh].map((p) => accessKind(p, rolesById))).toEqual(['staff', 'admin', 'stakeholder', 'none']);
  });
});

describe('sidebar pages per viewer (v7 §2)', () => {
  const lm = rolesById.lahap_makmoer;
  const behomy = rolesById.behomy;
  const labels = (pages) => pages.map((p) => p.label);
  it('Lahap & Kedai Makmoer 88: both brands → Master + both; one brand → just that page', () => {
    expect(labels(trackerPages(lm, brandsByRole.lahap_makmoer, false))).toEqual(['Master', 'Lahap', 'Kedai Makmoer 88']);
    expect(trackerPages(lm, [B('lahap', 'Lahap')], false)).toEqual([expect.objectContaining({ to: '/t/lahap_makmoer/brand/lahap', label: 'Lahap' })]);
  });
  it('Behomy: 2+ brands → My work · Master · brands; only Corvel → My work · Corvel; Admin → Master · brands', () => {
    expect(labels(trackerPages(behomy, [B('corvel', 'Corvel'), B('hoteru', 'Hoteru')], false))).toEqual(['My work', 'Master', 'Corvel', 'Hoteru']);
    expect(labels(trackerPages(behomy, [B('corvel', 'Corvel')], false))).toEqual(['My work', 'Corvel']);
    expect(labels(trackerPages(behomy, brandsByRole.behomy, true))).toEqual(['Master', 'Behomy', 'Behomy Group', 'Corvel', 'Hoteru', 'Purnava']);
  });
  it('no brands in a tracker → no pages', () => {
    expect(trackerPages(behomy, [], false)).toEqual([]);
  });
});

describe('landing after login (v7 §2)', () => {
  const store = new Map();
  beforeEach(() => {
    store.clear();
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    };
  });
  const ilyasCtx = { trackers: [rolesById.behomy], visibleBrandsForRole: () => [B('corvel', 'Corvel')], isAdmin: false };
  const dikaCtx = {
    trackers: [rolesById.beefix, rolesById.homy8],
    visibleBrandsForRole: (id) => brandsByRole[id] ?? [],
    isAdmin: false,
  };
  it('the first page of the first tracker when nothing was used yet', () => {
    expect(landingPath('Dika', dikaCtx)).toBe('/t/beefix');
    expect(landingPath('Ilyas', ilyasCtx)).toBe('/t/behomy');
  });
  it('the last page used, when it is still theirs', () => {
    writeLastPage('Dika', '/t/homy8');
    expect(landingPath('Dika', dikaCtx)).toBe('/t/homy8');
    writeLastPage('Ilyas', '/t/behomy/brand/hoteru'); // no longer theirs
    expect(landingPath('Ilyas', ilyasCtx)).toBe('/t/behomy');
    expect(pathAllowed('/t/behomy/brand/corvel', ilyasCtx)).toBe(true);
    expect(pathAllowed('/t/behomy/master', ilyasCtx)).toBe(false);
    expect(pathAllowed('/t/homy8', ilyasCtx)).toBe(false);
  });
});

describe('page views (v7 §3)', () => {
  const staffOf = (brandId) => people.filter((p) => p.is_active && isStaff(p, rolesById) && p.brand_ids.includes(brandId));
  it('a brand with 2+ staff gets one lane per person and a PIC column', () => {
    const homy8 = buildView({ role: rolesById.homy8, brands: brandsByRole.homy8, kind: 'main', isAdmin: false, me: 'Zaki', staffOf });
    expect(homy8).toMatchObject({ lanes: 'brandPeople', showPic: true });
    const beefix = buildView({ role: rolesById.beefix, brands: brandsByRole.beefix, kind: 'main', isAdmin: false, me: 'Dika', staffOf });
    expect(beefix).toMatchObject({ lanes: 'brands', showPic: false });
  });
  it('one brand of a multi-brand tracker: the tracker sends you to that brand page', () => {
    const v = buildView({ role: rolesById.lahap_makmoer, brands: [B('lahap', 'Lahap')], kind: 'main', isAdmin: false, me: 'x', staffOf });
    expect(v.redirect).toBe('/t/lahap_makmoer/brand/lahap');
  });
  it('Behomy with only Corvel: no Master; My work covers Corvel', () => {
    const corvel = [B('corvel', 'Corvel')];
    expect(buildView({ role: rolesById.behomy, brands: corvel, kind: 'master', isAdmin: false, me: 'Ilyas', staffOf }).redirect).toBe('/t/behomy');
    const mine = buildView({ role: rolesById.behomy, brands: corvel, kind: 'main', isAdmin: false, me: 'Ilyas', staffOf });
    expect(mine).toMatchObject({ key: 'mine', showBrand: false, brandChoices: corvel });
    expect(buildView({ role: rolesById.behomy, brands: corvel, kind: 'brand', brandId: 'hoteru', isAdmin: false, me: 'Ilyas', staffOf }).redirect).toBe('/t/behomy');
  });
  it('Admin sees every brand as before', () => {
    const v = buildView({ role: rolesById.behomy, brands: brandsByRole.behomy, kind: 'master', isAdmin: true, me: 'Admin', staffOf });
    expect(v.brandChoices).toHaveLength(5);
    expect(v.lanes).toBe('people');
  });
});
