// Design Request wording and rules (update v8, file 03).
import { describe, expect, it } from 'vitest';
import { deadlineText, initialOf, linkParts, matchesQuery, projectPrefill, sizeText, sortRequests, stampWIB, typeLabel, urgencyOf } from './drText.js';

const req = (extra = {}) => ({
  id: 'r1', code: 'DR-0042', requester_name: 'Rani Wijaya', division: 'Marketing', design_type: 'poster', design_type_other: null,
  title: 'Poster promo akhir tahun', detail: 'Tujuan: promo.', size_unit: 'cm', size_length: 29.7, size_width: 42, size_height: null,
  reference_links: [], deadline: '2026-12-19', status: 'new', created_at: '2026-12-11T07:32:00Z', ...extra,
});

describe('design request text', () => {
  it('type labels in English, "lainnya" shows the requester\'s own words', () => {
    expect(typeLabel(req())).toBe('Poster');
    expect(typeLabel(req({ design_type: 'kartu_nama' }))).toBe('Business card');
    expect(typeLabel(req({ design_type: 'lainnya', design_type_other: 'Stiker kaca' }))).toBe('Stiker kaca');
  });

  it('sizes: "29.7 × 42 cm" and "2 × 1.5 × 0.8 m"', () => {
    expect(sizeText(req())).toBe('29.7 × 42 cm');
    expect(sizeText(req({ size_unit: 'm', size_length: '2.00', size_width: '1.50', size_height: '0.80' }))).toBe('2 × 1.5 × 0.8 m');
  });

  it('urgency from the deadline in Jakarta days', () => {
    const today = '2026-12-11';
    expect(urgencyOf(req({ deadline: '2026-12-10' }), today).key).toBe('overdue');
    expect(urgencyOf(req({ deadline: '2026-12-11' }), today).key).toBe('urgent');
    expect(urgencyOf(req({ deadline: '2026-12-14' }), today).key).toBe('urgent');
    expect(urgencyOf(req({ deadline: '2026-12-15' }), today).key).toBe('soon');
    expect(urgencyOf(req({ deadline: '2026-12-18' }), today).key).toBe('soon');
    expect(urgencyOf(req({ deadline: '2026-12-19' }), today).key).toBe('normal');
    expect(urgencyOf(req({ deadline: '2026-12-01', status: 'done' }), today).key).toBe('done');
    expect(urgencyOf(req({ deadline: '2026-12-01', status: 'rejected' }), today).key).toBe('rejected');
  });

  it('deadline sentence', () => {
    expect(deadlineText(req(), '2026-12-11')).toBe('Sat, 19 Dec 2026 · in 8 days');
    expect(deadlineText(req({ deadline: '2026-12-08' }), '2026-12-11')).toBe('Tue, 8 Dec 2026 · 3 days overdue');
    expect(deadlineText(req({ deadline: '2026-12-11' }), '2026-12-11')).toBe('Fri, 11 Dec 2026 · today');
  });

  it('sent time in WIB', () => {
    expect(stampWIB('2026-12-11T07:32:00Z')).toBe('11 Dec 2026, 14:32 WIB');
  });

  it('links: site name + rest; anything that is not plain https is not a link', () => {
    expect(linkParts('https://www.pinterest.com/pin/1/')).toEqual({ href: 'https://www.pinterest.com/pin/1/', host: 'pinterest.com', rest: '/pin/1/' });
    expect(linkParts('https://drive.google.com')).toMatchObject({ host: 'drive.google.com', rest: '' });
    expect(linkParts('javascript:alert(1)')).toBeNull();
    expect(linkParts('http://example.com')).toBeNull();
    expect(linkParts('https://user@example.com/')).toBeNull();
  });

  it('search and sort', () => {
    expect(matchesQuery(req(), 'dr-0042')).toBe(true);
    expect(matchesQuery(req(), 'market')).toBe(true);
    expect(matchesQuery(req(), 'zzz')).toBe(false);
    const list = [req({ id: 'a', deadline: '2026-12-20', created_at: '2026-12-01' }), req({ id: 'b', deadline: '2026-12-13', created_at: '2026-12-05' })];
    expect(sortRequests(list, 'deadline').map((r) => r.id)).toEqual(['b', 'a']);
    expect(sortRequests(list, 'newest').map((r) => r.id)).toEqual(['b', 'a']);
  });

  it('initials and the project prefill', () => {
    expect(initialOf(' rani')).toBe('R');
    const p = projectPrefill(req({ reference_links: ['https://a.com/x'], deadline: '2026-12-01' }), '2026-12-11');
    expect(p.name).toBe('Poster promo akhir tahun');
    expect(p.dueDate).toBe('2026-12-11');
    expect(p.description.split('\n')[0]).toBe('Design request DR-0042 from Rani Wijaya (Marketing).');
    expect(p.description).toContain('Size: 29.7 × 42 cm (flat)');
    expect(p.description.endsWith('References:\nhttps://a.com/x')).toBe(true);
  });
});
