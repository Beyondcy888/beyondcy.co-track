import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BRANDS } from '../dev/mock/store.js';
import { BRAND_ORDER, BRAND_STYLE, BRAND_TOP_ROW, orderBrands } from './brandStyle.js';

describe('brands (update v11)', () => {
  it('sixteen in the owner\'s order, eight on top and eight below', () => {
    expect(BRAND_ORDER.slice(0, BRAND_TOP_ROW)).toEqual(['behomy', 'behomy_group', 'purnava', 'hoteru', 'corvel', 'homy8', 'beefix', 'kedai_makmoer_88']);
    expect(BRAND_ORDER.slice(BRAND_TOP_ROW)).toEqual(['lahap', 'arki', 'athero', 'everue', 'beyondcy', 'artisanerie', 'gihon', 'sheriff_ranch']);
  });
  it('every brand has its own style, and its logo file is there', () => {
    for (const id of BRAND_ORDER) {
      const style = BRAND_STYLE[id];
      expect(style, id).toBeTruthy();
      for (const file of [style.logo, style.ghost].filter(Boolean)) expect(existsSync(fileURLToPath(new URL(`../../public/${file}`, import.meta.url))), file).toBe(true);
    }
  });
  it('the sample data knows the same brands', () => {
    const ids = BRANDS.map((b) => b.id);
    expect([...ids].sort()).toEqual([...BRAND_ORDER].sort());
    expect(orderBrands(ids.map((id) => ({ id, sort_order: 0 }))).map((b) => b.id)).toEqual(BRAND_ORDER);
  });
});
