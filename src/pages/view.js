// What a tracker page shows, per layout and page (02 §1–2, §4), for the viewer's brands (v7).
//   lanes: 'brands' (one lane per brand), 'people' (one per PIC), 'me' (my brands, PIC = me),
//          'brandPeople' (one brand: one lane per person who handles it, v6/v7)
// `brands` are the tracker's brands this viewer may see (Admin: all; staff: their own, v7), so
// every number, list and choice on the page covers only those.
// `staffOf(brandId)` → the active staff who handle the brand (v7): a brand with 2+ staff gets
// one lane per person, a PIC column and filter, like Behomy.

const ALL = () => true;
const NONE = () => [];

export function buildView({ role, brands, kind, brandId, isAdmin, me, staffOf = NONE }) {
  if (!role) return { redirect: '/' };
  const base = `/t/${role.id}`;
  if (!brands.length) return { redirect: '/' };
  const severalStaff = (list) => list.some((b) => staffOf(b.id).length >= 2);

  /** One brand on its own page (a single tracker, or a brand page of Lahap & Kedai Makmoer 88). */
  const oneBrand = (brand, extra) => {
    const several = severalStaff([brand]);
    return {
      title: brand.name,
      brandChoices: [brand],
      showBrand: false,
      showPic: several,
      lanes: several ? 'brandPeople' : 'brands',
      laneBrands: [brand],
      ...extra,
    };
  };

  switch (role.layout) {
    case 'single': {
      if (kind !== 'main') return { redirect: base };
      return oneBrand(brands[0], { key: 'single', crumb: null, filter: ALL });
    }

    case 'multi_brand': {
      if (kind === 'brand') {
        const brand = brands.find((b) => b.id === brandId);
        if (!brand) return { redirect: base };
        return oneBrand(brand, { key: `brand:${brand.id}`, crumb: role.name, filter: (i) => i.brand_id === brand.id });
      }
      if (kind === 'master') return { redirect: base };
      // only one of its brands (v7): no Master, just that brand's page
      if (brands.length === 1) return { redirect: `${base}/brand/${brands[0].id}` };
      return {
        key: 'master',
        title: 'Master',
        crumb: role.name,
        brandChoices: brands,
        showBrand: true,
        showPic: severalStaff(brands),
        lanes: 'brands',
        laneBrands: brands,
        filter: ALL,
      };
    }

    case 'team': {
      // update v6 (file 02): one page per brand, like Excel's brand pages, for Admin and staff.
      // The numbers are the brand's; the lanes are the people who handle it (v7).
      if (kind === 'brand') {
        const brand = brands.find((b) => b.id === brandId);
        if (!brand) return { redirect: base };
        return {
          key: `brand:${brand.id}`,
          title: brand.name,
          crumb: role.name,
          brandChoices: [brand],
          showBrand: false,
          showPic: true,
          lanes: 'brandPeople',
          laneBrands: [brand],
          filter: (i) => i.brand_id === brand.id,
        };
      }
      if (kind === 'main' && isAdmin) return { redirect: `${base}/master` }; // Admin has no lane of their own
      if (kind === 'master') {
        // Master adds up two or more brands (v7): with one, My work and that brand are enough
        if (!isAdmin && brands.length < 2) return { redirect: base };
        return {
          key: 'master',
          title: 'Master',
          crumb: role.name,
          brandChoices: brands,
          showBrand: true,
          showPic: true,
          lanes: 'people',
          laneBrands: brands,
          filter: ALL,
          extras: true,
        };
      }
      return {
        key: 'mine',
        title: 'My work',
        crumb: role.name,
        brandChoices: brands,
        showBrand: brands.length > 1,
        showPic: false,
        lanes: 'me',
        laneBrands: brands,
        filter: (i) => i.pic_id === me, // My work = items where I am the PIC, across my brands here (09 §6, v7)
        teamLine: true,
      };
    }

    default:
      return { redirect: '/' };
  }
}
