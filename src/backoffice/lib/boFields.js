// What each Backoffice section stores. The database checks the same rules again (bo_fields in 15_update_v10.sql).
//   type: day | month | time | count | number | text | choice | link
//   names: the column titles this field may have in a file, lower case; the first one that is found wins.
//   Every title of our own templates (template.js) is in here, and so are the original titles of Meta and TikTok.
export const FIELDS = {
  daily: [
    { key: 'day', type: 'day', required: true, names: ['date', 'day', 'tanggal'] },
    { key: 'views', type: 'count', names: ['views', 'video views', 'post views', 'tayangan'] },
    { key: 'reach', type: 'count', names: ['reach', 'accounts reached', 'jangkauan'] },
    { key: 'interactions', type: 'count', names: ['interactions', 'content interactions', 'interaksi'] },
    { key: 'new_followers', type: 'count', names: ['new followers', 'follows', 'difference in followers from previous day', 'net followers', 'pengikut baru'] },
    { key: 'profile_visits', type: 'count', names: ['profile visits', 'profile views', 'visits', 'kunjungan profil'] },
    { key: 'link_clicks', type: 'count', names: ['link clicks', 'klik tautan'] },
    { key: 'followers_total', type: 'count', names: ['total followers', 'followers', 'pengikut'] },
  ],
  posts: [
    { key: 'published_on', type: 'day', required: true, names: ['publish time', 'post time', 'published', 'waktu publikasi', 'waktu terbit', 'date'] }, // Meta's own "Date" column says "Lifetime",
    { key: 'published_time', type: 'time', names: ['time (wib)'] },
    { key: 'permalink', type: 'link', required: true, names: ['link', 'permalink', 'video link', 'post link', 'tautan permanen', 'tautan'] },
    { key: 'post_id', type: 'text', names: ['post id', 'video id', 'id postingan'] },
    { key: 'format', type: 'choice', required: true, names: ['format', 'post type', 'media type', 'jenis postingan'] },
    { key: 'caption', type: 'text', names: ['caption', 'description', 'video title', 'title', 'deskripsi', 'keterangan'] },
    { key: 'duration_sec', type: 'count', names: ['length (sec)', 'duration (sec)', 'durasi (detik)'] },
    { key: 'views', type: 'count', names: ['views', 'total views', 'video views', 'tayangan'] },
    { key: 'reach', type: 'count', names: ['reach', 'accounts reached', 'jangkauan'] },
    { key: 'likes', type: 'count', names: ['likes', 'total likes', 'suka'] },
    { key: 'comments', type: 'count', names: ['comments', 'total comments', 'komentar'] },
    { key: 'shares', type: 'count', names: ['shares', 'total shares', 'dibagikan', 'bagikan'] },
    { key: 'saves', type: 'count', names: ['saves', 'total saves', 'total favorites', 'favorites', 'disimpan', 'simpan'] },
    { key: 'follows', type: 'count', names: ['follows', 'new followers', 'mengikuti'] },
    { key: 'avg_watch_sec', type: 'number', names: ['average watch (sec)', 'average watch time', 'average watch time (sec)', 'avg. watch time'] },
  ],
  audience_age: [
    { key: 'month', type: 'month', required: true, names: ['month', 'bulan'] },
    { key: 'label', type: 'choice', required: true, names: ['age group', 'age', 'age range', 'usia'] },
    { key: 'percent', type: 'number', required: true, names: ['percent', 'percentage', 'distribution', 'persen'] },
  ],
  audience_gender: [
    { key: 'month', type: 'month', required: true, names: ['month', 'bulan'] },
    { key: 'label', type: 'choice', required: true, names: ['gender', 'jenis kelamin'] },
    { key: 'percent', type: 'number', required: true, names: ['percent', 'percentage', 'distribution', 'persen'] },
  ],
  audience_city: [
    { key: 'month', type: 'month', required: true, names: ['month', 'bulan'] },
    { key: 'label', type: 'text', required: true, names: ['city', 'top cities', 'towns/cities', 'kota'] },
    { key: 'percent', type: 'number', required: true, names: ['percent', 'percentage', 'distribution', 'persen'] },
  ],
  audience_country: [
    { key: 'month', type: 'month', required: true, names: ['month', 'bulan'] },
    { key: 'label', type: 'text', required: true, names: ['country', 'top countries', 'top territories', 'territory', 'negara'] },
    { key: 'percent', type: 'number', required: true, names: ['percent', 'percentage', 'distribution', 'persen'] },
  ],
  audience_note: [
    { key: 'month', type: 'month', required: true, names: ['month', 'bulan'] },
    { key: 'body', type: 'text', required: true, names: ['observation', 'text', 'catatan'] },
  ],
  ads: [
    { key: 'date_start', type: 'day', required: true, names: ['first day', 'day', 'date', 'by day', 'stat time day', 'reporting starts', 'hari', 'awal pelaporan'] },
    { key: 'date_end', type: 'day', required: true, names: ['last day', 'reporting ends', 'akhir pelaporan'] },
    { key: 'campaign', type: 'text', required: true, names: ['campaign', 'campaign name', 'nama kampanye'] },
    { key: 'campaign_id', type: 'text', names: ['campaign id', 'id kampanye'] },
    { key: 'objective', type: 'text', names: ['objective', 'advertising objective', 'campaign objective', 'tujuan'] },
    { key: 'status', type: 'choice', names: ['status', 'campaign delivery', 'delivery', 'campaign status', 'primary status', 'penayangan', 'penayangan kampanye'] },
    { key: 'budget', type: 'number', names: ['budget', 'campaign budget', 'ad set budget', 'anggaran', 'anggaran kampanye'] },
    { key: 'budget_kind', type: 'choice', names: ['budget type', 'campaign budget type', 'ad set budget type', 'budget mode', 'jenis anggaran'] },
    { key: 'ends_on', type: 'day', names: ['ends', 'end date', 'berakhir'] },
    { key: 'spend', type: 'number', required: true, names: ['spend', 'amount spent', 'cost', 'total cost', 'jumlah yang dibelanjakan'] },
    { key: 'impressions', type: 'count', names: ['impressions', 'impresi'] },
    { key: 'reach', type: 'count', names: ['reach', 'jangkauan'] },
    { key: 'clicks', type: 'count', names: ['clicks', 'link clicks', 'clicks (destination)', 'clicks (all)', 'klik tautan'] },
    { key: 'result_type', type: 'choice', names: ['result type', 'result indicator', 'results type', 'indikator hasil', 'jenis hasil'] },
    { key: 'results', type: 'count', names: ['results', 'result', 'conversions', 'hasil'] },
  ],
  targets: [
    { key: 'month', type: 'month', required: true, names: ['month', 'bulan'] },
    { key: 'views', type: 'count', names: ['views target', 'views'] },
    { key: 'new_followers', type: 'count', names: ['new followers target', 'new followers'] },
    { key: 'ad_budget', type: 'number', names: ['ad budget', 'budget'] },
    { key: 'result_type', type: 'choice', names: ['result type'] },
    { key: 'results', type: 'count', names: ['results target', 'results'] },
    { key: 'cost_per_result', type: 'number', names: ['cost per result target', 'cost per result'] },
  ],
  summary: [
    { key: 'month', type: 'month', required: true, names: ['month', 'bulan'] },
    { key: 'box', type: 'choice', required: true, names: ['box', 'kotak'] },
    { key: 'position', type: 'count', required: true, names: ['number', 'no', 'nomor'] },
    { key: 'head', type: 'text', required: true, names: ['headline', 'judul'] },
    { key: 'body', type: 'text', names: ['text', 'isi'] },
  ],
};

export const BOX_NAMES = {
  highlights: 'Key highlights',
  challenges: 'Key challenges',
  focus: 'Next month focus',
  worked: 'What worked',
  not_worked: "What didn't work",
};
export const RESULT_NAMES = { leads: 'Leads', messages: 'Messages', purchases: 'Purchases', followers: 'New followers', other: 'Other results' };
