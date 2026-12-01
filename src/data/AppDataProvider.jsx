import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useApi } from './ApiContext.js';
import { useAuth } from '../auth/AuthContext.js';
import { handlesBrand, peopleOfBrands, staffOfBrand } from '../lib/access.js';
import { friendlyError } from '../lib/errors.js';
import { canBeAssigned, isStaff, isTrackerRole } from '../lib/roles.js';

const AppDataContext = createContext(null);
const EMPTY = [];
const URL_TTL = 3600 * 1000; // signed photo URLs last an hour
const REFRESH_EARLY = 5 * 60 * 1000; // …and are renewed five minutes before that
const FOCUS_THROTTLE = 30 * 1000;
const ACCESS_DEBOUNCE = 400; // set_person_access deletes and inserts rows: one refresh for the lot

const photoKey = (p) => `${p.avatar_path}|${p.avatar_updated_at ?? ''}`;
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Setup data every page needs, loaded once after sign-in:
 * roles (trackers), brands, which brands belong to which tracker, Homy8 pillars,
 * the people directory: everyone's name, tracker, brands and photo (the `people` view, no emails),
 * and (update v7) the signed-in person's own brands, which decide what they see.
 *
 * Photos (update v3, file 03) live in a private bucket, so each needs a signed URL.
 * They are fetched in ONE batch, cached by path + "updated at", renewed before they expire,
 * and refreshed with the directory when the tab regains focus or a photo changes.
 *
 * Live brand changes (v7 §1): brand_members is subscribed. When Admin changes YOUR brands, your
 * brands, profile and the directory are re-read and `accessVersion` goes up (the shell then says
 * "Your brands were updated." and leaves a page that is no longer yours). When someone else's
 * change arrives, the directory is re-read (PIC lists, lanes).
 */
export function AppDataProvider({ children }) {
  const api = useApi();
  const { profile, reloadProfile } = useAuth();
  const profileId = profile?.id ?? null;
  const [state, setState] = useState({
    status: 'loading',
    error: null,
    roles: [],
    brands: [],
    roleBrands: [],
    pillars: [],
    people: [],
    myBrandIds: [],
    accessVersion: 0,
  });
  const myBrandsRef = useRef([]);
  const [photoUrls, setPhotoUrls] = useState({}); // person id → signed URL
  const urlCache = useRef(new Map()); // photoKey → { url, expires }
  const renewTimer = useRef(null);
  const lastPeopleLoad = useRef(0);
  const peopleRef = useRef([]);

  /** Sign any photo that has no (fresh) URL yet, then publish id → url. */
  const signPhotos = useCallback(
    async (people) => {
      const now = Date.now();
      const withPhoto = people.filter((p) => p.avatar_path);
      const stale = withPhoto.filter((p) => {
        const hit = urlCache.current.get(photoKey(p));
        return !hit || hit.expires - REFRESH_EARLY <= now;
      });
      if (stale.length) {
        const { data } = await api.avatarUrls([...new Set(stale.map((p) => p.avatar_path))]);
        if (data) {
          const expires = Date.now() + URL_TTL;
          for (const p of stale) if (data[p.avatar_path]) urlCache.current.set(photoKey(p), { url: data[p.avatar_path], expires });
        }
      }
      const next = {};
      let soonest = Infinity;
      for (const p of withPhoto) {
        const hit = urlCache.current.get(photoKey(p));
        if (!hit) continue;
        next[p.id] = hit.url;
        soonest = Math.min(soonest, hit.expires);
      }
      setPhotoUrls((prev) => {
        const a = Object.keys(prev);
        const same = a.length === Object.keys(next).length && a.every((id) => prev[id] === next[id]);
        return same ? prev : next;
      });
      clearTimeout(renewTimer.current);
      if (soonest !== Infinity) {
        renewTimer.current = setTimeout(() => signPhotos(peopleRef.current), Math.max(soonest - REFRESH_EARLY - Date.now(), 30000));
      }
    },
    [api],
  );

  const load = useCallback(async () => {
    const results = await Promise.all([
      api.listRoles(),
      api.listBrands(),
      api.listRoleBrands(),
      api.listPillars(),
      api.listProfiles(),
      profileId ? api.listMyBrands(profileId) : Promise.resolve({ data: [], error: null }),
    ]);
    const failed = results.find((r) => r.error);
    if (failed) {
      setState((s) => ({ ...s, status: 'error', error: friendlyError(failed.error) }));
      return;
    }
    const [roles, brands, roleBrands, pillars, people, myBrandIds] = results.map((r) => r.data ?? []);
    lastPeopleLoad.current = Date.now();
    peopleRef.current = people;
    myBrandsRef.current = myBrandIds;
    setState((s) => ({ status: 'ready', error: null, roles, brands, roleBrands, pillars, people, myBrandIds, accessVersion: s.accessVersion }));
    signPhotos(people);
  }, [api, signPhotos, profileId]);

  /** Re-read the directory (after a name, access or photo change, and when the tab comes back). */
  const reloadPeople = useCallback(async () => {
    lastPeopleLoad.current = Date.now();
    const { data, error } = await api.listProfiles();
    if (error || !data) return;
    peopleRef.current = data;
    setState((s) => ({ ...s, people: data }));
    await signPhotos(data);
  }, [api, signPhotos]);

  /**
   * Re-read my own brands (v7 §1). When they changed: my profile too (Admin may have made me an
   * admin, a stakeholder or "no access") and `accessVersion` goes up.
   */
  const reloadMyBrands = useCallback(async () => {
    if (!profileId) return;
    const { data, error } = await api.listMyBrands(profileId);
    if (error || !data) return;
    if (sameSet(data, myBrandsRef.current)) return;
    myBrandsRef.current = data;
    setState((s) => ({ ...s, myBrandIds: data, accessVersion: s.accessVersion + 1 }));
    reloadProfile();
  }, [api, profileId, reloadProfile]);

  useEffect(() => {
    load();
    return () => clearTimeout(renewTimer.current);
  }, [load]);

  // live brand changes: mine → my access; anyone's → the directory (brand_ids in PIC lists, lanes)
  useEffect(() => {
    if (!profileId) return undefined;
    let timer = null;
    let mine = false;
    const unsubscribe = api.subscribeBrandMembers((_event, row) => {
      if (!row?.profile_id || row.profile_id === profileId) mine = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const refreshMine = mine;
        mine = false;
        reloadPeople();
        if (refreshMine) reloadMyBrands();
      }, ACCESS_DEBOUNCE);
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [api, profileId, reloadPeople, reloadMyBrands]);

  // a view can't be subscribed to: refresh names, photos and brands when the tab regains focus
  useEffect(() => {
    const onBack = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastPeopleLoad.current < FOCUS_THROTTLE) return;
      reloadPeople();
      reloadMyBrands(); // in case a live update was missed
    };
    window.addEventListener('focus', onBack);
    document.addEventListener('visibilitychange', onBack);
    return () => {
      window.removeEventListener('focus', onBack);
      document.removeEventListener('visibilitychange', onBack);
    };
  }, [reloadPeople, reloadMyBrands]);

  const isAdmin = Boolean(profile?.role?.is_admin);

  const value = useMemo(() => {
    const rolesById = Object.fromEntries(state.roles.map((r) => [r.id, r]));
    const brandsById = Object.fromEntries(state.brands.map((b) => [b.id, b]));
    const brandsByRole = {};
    for (const { role_id, brand_id } of state.roleBrands) {
      if (!brandsById[brand_id]) continue;
      (brandsByRole[role_id] ??= []).push(brandsById[brand_id]);
    }
    for (const list of Object.values(brandsByRole)) list.sort((a, b) => a.sort_order - b.sort_order);
    const pillarsByBrand = {};
    for (const p of [...state.pillars].sort((a, b) => a.sort_order - b.sort_order)) {
      (pillarsByBrand[p.brand_id] ??= []).push(p.name);
    }
    const peopleById = Object.fromEntries(state.people.map((p) => [p.id, p]));
    // tracker roles only: the Stakeholder role (no layout, v5) is never a tracker
    const trackers = state.roles.filter(isTrackerRole).sort((a, b) => a.sort_order - b.sort_order);
    // brand id → the tracker (role) it belongs to
    const roleOfBrand = Object.fromEntries(state.roleBrands.map((rb) => [rb.brand_id, rb.role_id]));

    // ---------------------------------------------------------------- brand access (v7)
    const mine = new Set(state.myBrandIds);
    const canSeeBrand = (brandId) => isAdmin || mine.has(brandId);
    /** A tracker's brands this viewer may see: all for Admin, their own for staff. */
    const visibleBrandsForRole = (roleId) => {
      const list = brandsByRole[roleId] ?? EMPTY;
      return isAdmin ? list : list.filter((b) => mine.has(b.id));
    };
    /** Trackers with at least one of my brands, by roles.sort_order (Admin: all). */
    const myTrackers = isAdmin ? trackers : trackers.filter((t) => (brandsByRole[t.id] ?? EMPTY).some((b) => mine.has(b.id)));
    const staffByBrand = {};
    for (const b of state.brands) staffByBrand[b.id] = staffOfBrand(state.people, b.id, rolesById);
    /** Does this person work in this tracker (handle at least one of its brands)? */
    const worksIn = (person, roleId) => Boolean(person?.brand_ids?.some((b) => roleOfBrand[b] === roleId));

    return {
      ...state,
      rolesById,
      brandsById,
      brandsForRole: (roleId) => brandsByRole[roleId] ?? EMPTY,
      pillarsByBrand,
      peopleById,
      trackers,
      /** staff: not admin or stakeholder, with at least one brand (v7) */
      isStaff: (person) => isStaff(person, rolesById),
      /** who may be assigned to a project: active staff and active admins (v5, v7) */
      canBeAssigned: (person) => canBeAssigned(person, rolesById),
      roleOfBrand,
      photoUrls,
      reload: load,
      reloadPeople,
      reloadMyBrands,
      // v7
      isAdmin,
      canSeeBrand,
      visibleBrandsForRole,
      myTrackers,
      /** active staff who handle a brand, by name: its PIC choices */
      staffOf: (brandId) => staffByBrand[brandId] ?? EMPTY,
      handlesBrand,
      /** staff (active or not) who handle any of these brands, by name */
      peopleOfBrands: (brandIds) => peopleOfBrands(state.people, brandIds, rolesById),
      worksIn,
      /** the trackers a person works in, by roles.sort_order */
      trackersOf: (person) => trackers.filter((t) => worksIn(person, t.id)),
    };
  }, [state, photoUrls, load, reloadPeople, reloadMyBrands, isAdmin]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}

/** The directory where it exists, else null (the letter avatar also works on bare screens). */
export function useAppDataOptional() {
  return useContext(AppDataContext);
}
