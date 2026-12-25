// What makes a row "the same row" (update v10): the same rules as bo_place in the database.
// "Edit by hand" needs it to see that a changed link or date is another row, not a change of this one.

/** The code of a post, taken from its link; null when it isn't a link to a post on that platform. */
export function postCode(platform, link) {
  const s = String(link ?? '');
  if (platform === 'instagram') {
    const story = s.match(/^https?:\/\/(?:www\.|m\.)?instagram\.com\/stories\/[\w.]+\/(\d{5,30})(?:[/?#]|$)/)?.[1];
    return s.match(/^https?:\/\/(?:www\.|m\.)?instagram\.com\/(?:[\w.]+\/)?(?:p|reel|reels|tv)\/([\w-]{5,40})(?:[/?#]|$)/)?.[1] ?? (story ? `story-${story}` : null);
  }
  if (platform !== 'tiktok') return null;
  return (
    s.match(/^https?:\/\/(?:www\.|m\.)?tiktok\.com\/@[^/?#]+\/(?:video|photo)\/(\d{8,30})(?:[/?#]|$)/)?.[1] ??
    s.match(/^https?:\/\/(?:vt|vm)\.tiktok\.com\/([A-Za-z0-9]{5,20})(?:[/?#]|$)/)?.[1] ??
    s.match(/^https?:\/\/(?:www\.)?tiktok\.com\/t\/([A-Za-z0-9]{5,20})(?:[/?#]|$)/)?.[1] ??
    null
  );
}

/** The key the database gives this row, or null while something it needs is missing. */
export function rowKey(section, platform, row) {
  if (section === 'posts') return postCode(platform, row.permalink);
  if (section === 'daily') return row.day ?? null;
  if (section === 'ads') return row.date_start && row.date_end && row.campaign ? `${row.date_start}|${row.date_end}|${row.campaign_id ? `#${row.campaign_id}` : row.campaign.toLowerCase()}` : null;
  if (section === 'summary') return row.month && row.box && row.position ? `${row.month}|${row.box}|${String(row.position).padStart(2, '0')}` : null;
  if (/^audience_(age|gender|city|country)$/.test(section)) return row.month && row.label ? `${row.month}|${row.label.toLowerCase()}` : null;
  return row.month ?? null;
}
