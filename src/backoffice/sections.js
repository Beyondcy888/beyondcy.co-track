// The Backoffice's cards (update v10, files 01 and 02): what each one is called, what it feeds on the
// dashboard, and how to get its file. The words of the export steps are the owner's guide; **bold** is bold.

export const PLATFORM_NAMES = { instagram: 'Instagram', tiktok: 'TikTok', meta: 'Meta' };

/**
 * page: the dashboard's page this section shows on ('' = Overview)
 * unit: what one row is, for "14 posts disappear"
 * several: accepts more than one file at once · list: a new list replaces the month's old one
 */
export const SECTIONS = {
  summary: { title: 'Executive summary', line: 'The five boxes on the Overview: highlights, challenges, focus, what worked.', platforms: [], page: '', unit: 'line', list: true },
  daily: { title: 'Account results', line: 'Views, reach, followers and visits per day.', platforms: ['instagram', 'tiktok'], page: 'content', unit: 'day', several: true },
  posts: { title: 'Posts', line: 'Likes, comments, shares and saves, the best posts, formats and days.', platforms: ['instagram', 'tiktok'], page: 'content', unit: 'post' },
  audience_age: { title: 'Age groups', line: 'How old the followers are, in percent.', platforms: ['instagram', 'tiktok'], page: 'audience', unit: 'line', list: true },
  audience_gender: { title: 'Gender', line: 'Women, men and other, in percent.', platforms: ['instagram', 'tiktok'], page: 'audience', unit: 'line', list: true },
  audience_city: { title: 'Top cities', line: 'Where the followers live: up to 10 cities.', platforms: ['instagram', 'tiktok'], page: 'audience', unit: 'line', list: true },
  audience_country: { title: 'Top countries', line: 'Up to 10 countries, in percent.', platforms: ['instagram', 'tiktok'], page: 'audience', unit: 'line', list: true },
  audience_note: { title: 'Audience observation', line: 'The text beside the audience numbers.', platforms: [], page: 'audience', unit: 'line' },
  ads: { title: 'Campaigns', line: 'Spend, results and cost per result of every campaign.', platforms: ['meta', 'tiktok'], page: 'ads', unit: 'row' },
  targets: { title: 'Targets', line: 'What the dashboard compares the numbers with.', platforms: [], page: '', unit: 'month' },
};

/** Four headings with the names of the dashboard's own pages. Targets have their own tab. */
export const GROUPS = [
  { title: 'Overview', sections: ['summary'] },
  { title: 'Content Performance', note: 'Content published comes from the tracker by itself.', sections: ['daily', 'posts'] },
  { title: 'Audience', sections: ['audience_age', 'audience_gender', 'audience_city', 'audience_country', 'audience_note'] },
  { title: 'Paid Ads', sections: ['ads'] },
];

export const sectionTitle = (section) => SECTIONS[section]?.title ?? String(section ?? '');
/** 'Posts · Instagram', 'Executive summary' */
export const placeName = (section, platform) => [sectionTitle(section), PLATFORM_NAMES[platform]].filter(Boolean).join(' · ');

// ------------------------------------------------------------------ how to export
const AUDIENCE_NOTES = {
  audience_age: [
    'Age groups: 13-17, 18-24, 25-34, 35-44, 45-54, 55-64, 65+. The dashboard shows the last two together as 55+.',
    'Instagram shows age split into men and women: type the two added together.',
    'The age groups should add up to about 100%.',
  ],
  audience_gender: ['The lines should add up to about 100%.'],
  audience_city: ['Cities are the top 10, so they add up to less than 100%.'],
  audience_country: ['Countries are the top 10, so they add up to less than 100%.'],
};
const typeItInstagram = (section) => ({
  from: 'Instagram',
  steps: [
    'Instagram shows these under **Insights → Audience**, but there is no dependable export.',
    'So: press **Template** (or **Edit by hand**), look at the screen and type the percentages. It is about 25 numbers for the four audience cards, once a month.',
  ],
  notes: AUDIENCE_NOTES[section],
});
const typeItTikTok = (section) => ({
  from: 'TikTok Studio',
  steps: ['Open **Analytics → Followers** in TikTok Studio.', 'There is no file for this one: press **Template** (or **Edit by hand**), look at the screen and type the percentages.'],
  notes: AUDIENCE_NOTES[section],
});

export const HOW_TO = {
  'daily/instagram': {
    from: 'Meta Business Suite',
    steps: [
      'On a computer, open **business.facebook.com** and choose the right account at the top left.',
      'Open **Insights**, then **Results**. (In some accounts the same charts are under **Overview**.)',
      'Choose the dates at the top right, for example 1 December until yesterday.',
      'On each chart, click its small **export** button and choose **CSV**: Views, Reach, Content interactions, Follows, Visits, Link clicks.',
      'Drop **all these files together** on the card.',
    ],
    notes: [
      'Excel shows such a file as strange characters; that is normal, and there is no need to open it.',
      '**Total followers** is not in these files. Type it once a week with **Edit by hand** (the number on the Instagram profile), in the row of that day. Without it, the dashboard can’t show “Total followers” and can’t combine Instagram and TikTok audiences.',
    ],
  },
  'daily/tiktok': {
    from: 'TikTok Studio',
    steps: [
      'On a computer, open **tiktok.com/tiktokstudio**, then **Analytics**.',
      'Choose the dates (at most 60 days at once).',
      '**Overview** → **Download data** → **CSV**. **Followers** → **Download data** → **CSV**.',
      'Drop both files together on the card.',
    ],
    notes: ['If the titles aren’t in English, add **?lang=en** to the address and export again.', 'TikTok gives no reach.'],
  },
  'posts/instagram': {
    from: 'Meta Business Suite',
    steps: [
      '**Insights** → **Content**, then **Export data** at the top.',
      'Choose Instagram, the account, the dates (at most about 90 days at once), **Data view: Lifetime**, **Content level: Post**.',
      '**Generate**, wait until it is ready (this can take some minutes), then **Download**.',
      'Drop the file on the card.',
    ],
    notes: [
      'Posts keep collecting views, so export the **last 4 weeks** of posts every week. Posts that are already there are updated, never doubled.',
      'Don’t open and save this file in Excel first: Excel damages the long Post IDs. (The link is then used instead, so nothing breaks.)',
      'The time in this file is Pacific time (US), not WIB. It is changed to WIB, which moves some posts to the next day. When many days differ from the tracker, switch the time zone on the check screen.',
    ],
  },
  'posts/tiktok': {
    from: 'TikTok Studio',
    steps: ['**Analytics** → **Content** → **Download data** → **CSV**.', 'Drop the file on the card.'],
    notes: ['TikTok gives no saves and no reach.', 'Posts keep collecting views, so export the **last 4 weeks** of posts every week.'],
  },
  'audience_age/instagram': typeItInstagram('audience_age'),
  'audience_age/tiktok': typeItTikTok('audience_age'),
  'audience_gender/instagram': typeItInstagram('audience_gender'),
  'audience_gender/tiktok': {
    from: 'TikTok Studio',
    steps: ['**Analytics → Followers → Download data** gives a Gender file and a Top territories file.', 'Drop the **Gender** file on this card.'],
    notes: AUDIENCE_NOTES.audience_gender,
  },
  'audience_city/instagram': typeItInstagram('audience_city'),
  'audience_city/tiktok': typeItTikTok('audience_city'),
  'audience_country/instagram': typeItInstagram('audience_country'),
  'audience_country/tiktok': {
    from: 'TikTok Studio',
    steps: ['**Analytics → Followers → Download data** gives a Gender file and a Top territories file.', 'Drop the **Top territories** file on this card.'],
    notes: AUDIENCE_NOTES.audience_country,
  },
  'audience_note/': {
    from: 'Typed once a month',
    steps: ['Press **Edit by hand** and type the text, or press **Template**, type it in the second column and drop the file back.'],
    notes: ['A new text replaces the one of that month.'],
  },
  'ads/meta': {
    from: 'Meta Ads Manager',
    steps: [
      'Open **Ads Manager** → **Campaigns** (not Ad sets, not Ads).',
      'Choose the dates.',
      '**Breakdown** → **By time** → **Day**. This is what fills the weekly chart and lets the dashboard show any period.',
      'Check that these columns are there (**Columns → Customise columns**): Results, Amount spent, Impressions, Reach, Link clicks, Objective, Budget, Ends, Delivery.',
      '**Reports** (or the export icon) → **Export table data** → **CSV**.',
      'Drop the file on the card.',
    ],
    notes: ['When one ad account runs campaigns for several brands, untick the other brands’ campaigns on the check screen.', 'A totals line is ignored.'],
  },
  'ads/tiktok': {
    from: 'TikTok Ads Manager',
    steps: ['**TikTok Ads Manager** → **Campaign**, breakdown by **day**, **Export** → CSV.', 'Drop the file on the card.'],
    notes: ['TikTok doesn’t say what a result is, so the check screen asks once per campaign.'],
  },
  'targets/': {
    from: 'Typed once a month',
    steps: ['Type them in the table, or press **Template**, fill in the line and drop the file back.'],
    notes: ['Empty = no target; the dashboard then leaves the target line out.', 'With a period of several months, a target is shown only when **every** month has one.'],
  },
  'summary/': {
    from: 'Typed once a month',
    steps: ['Press **Edit by hand** and type the points, or press **Template**: the boxes are already in the file, five lines each.', 'In the file, **Headline** is the bold part, for example “Followers keep growing.” and **Text** the sentence after it.', 'Save it as CSV and drop it back on the card.'],
    notes: ['Empty lines are skipped.', 'A new file replaces the summary of that month.'],
  },
};
export const howTo = (section, platform) => HOW_TO[`${section}/${platform ?? ''}`];
