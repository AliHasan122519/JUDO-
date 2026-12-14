import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, pickTop, computeRivals, DEFAULT_CFG } from '../supabase/functions/youtube-sync/score.js';
import { runSync, QuotaError } from '../supabase/functions/youtube-sync/core.js';

const T = {
  og: { id: 'o-goshi', ro: 'O-goshi', kanji: '大腰', en: ['major hip throw'], ar: ['أوغوشي', 'الورك الكبير'] },
  kg: { id: 'kesa-gatame', ro: 'Kesa-gatame', kanji: '袈裟固', en: ['scarf hold'], ar: ['كيسا غاتامي'] },
  kkg: { id: 'kuzure-kesa-gatame', ro: 'Kuzure-kesa-gatame', kanji: '崩袈裟固', en: ['broken scarf hold'], ar: ['كوزوري كيسا غاتامي'] },
  um: { id: 'uchi-mata', ro: 'Uchi-mata', kanji: '内股', en: ['inner thigh throw'], ar: ['أوتشي ماتا'] },
};
const NOW = new Date('2026-12-14T03:00:00Z');
const vid = (id, title, o = {}) => ({
  id, snippet: { title, description: o.desc || '', channelId: o.ch || 'ch_' + id, channelTitle: 'C', thumbnails: { medium: { url: 'u' } }, liveBroadcastContent: 'none', publishedAt: '2024-01-01T00:00:00Z' },
  contentDetails: { duration: o.dur || 'PT4M30S', definition: 'hd', caption: 'true', regionRestriction: o.rr },
  statistics: { viewCount: String(o.views ?? 120000), likeCount: String(o.likes ?? 4000) },
  status: { embeddable: o.emb ?? true, privacyStatus: o.priv || 'public', uploadStatus: 'processed' },
});

test('good tutorial is accepted with a high score', () => {
  const r = evaluate(T.og, vid('a', 'O-goshi (大腰) tutorial for beginners - Judo basics'));
  assert.equal(r.excluded, null); assert.ok(r.score >= 75, 'score ' + r.score);
});
test('exclusions: not embeddable, private, live, short, long, region', () => {
  assert.equal(evaluate(T.og, vid('a', 'O-goshi tutorial', { emb: false })).excluded, 'not_embeddable');
  assert.equal(evaluate(T.og, vid('a', 'O-goshi tutorial', { priv: 'private' })).excluded, 'not_public');
  assert.equal(evaluate(T.og, vid('a', 'O-goshi tutorial', { dur: 'PT30S' })).excluded, 'too_short');
  assert.equal(evaluate(T.og, vid('a', 'O-goshi tutorial', { dur: 'PT2H' })).excluded, 'too_long');
  assert.equal(evaluate(T.og, vid('a', 'O-goshi tutorial', { rr: { blocked: ['SA'] } })).excluded, 'region_blocked');
  const live = vid('a', 'O-goshi tutorial'); live.snippet.liveBroadcastContent = 'live';
  assert.equal(evaluate(T.og, live).excluded, 'live');
});
test('unrelated or competition content is rejected', () => {
  assert.equal(evaluate(T.og, vid('a', 'Uchi mata tutorial for beginners')).excluded, 'no_name_match');
  const h = evaluate(T.og, vid('a', 'O-goshi highlights compilation ippon world championships'));
  assert.ok(h.excluded, 'should be rejected'); 
  assert.ok(evaluate(T.og, vid('a', 'Funny dog compilation')).excluded);
});
test('a longer technique is not mistaken for the shorter one', () => {
  const rivals = computeRivals(Object.values(T));
  assert.ok(rivals['kesa-gatame'].some((r) => r.id === 'kuzure-kesa-gatame'));
  const r = evaluate(T.kg, vid('a', 'Kuzure kesa gatame tutorial'), DEFAULT_CFG, rivals['kesa-gatame']);
  assert.ok(r.excluded, 'rival confusion must be rejected');
  assert.equal(evaluate(T.kg, vid('b', 'Kesa gatame tutorial for beginners'), DEFAULT_CFG, rivals['kesa-gatame']).excluded, null);
});
test('Arabic and Japanese titles match', () => {
  assert.equal(evaluate(T.og, vid('a', 'شرح حركة الورك الكبير للمبتدئين في الجودو')).excluded, null);
  assert.equal(evaluate(T.og, vid('a', '大腰 柔道 解説 初心者向け やり方')).excluded, null);
});
test('pickTop caps per channel and picks N best', () => {
  const items = [...'abcdefg'].map((c, i) => ({ video_id: c, channel_id: i < 4 ? 'same' : 'x' + i, score: 90 - i }));
  const { picked } = pickTop(items, DEFAULT_CFG);
  assert.equal(picked.length, 5); assert.equal(picked.filter((p) => p.channel_id === 'same').length, 2);
});

// ---------- engine with in-memory repo + mocked YouTube ----------
function memRepo(techniques) {
  const s = { techniques: techniques.map((t) => ({ ...t, last_searched_at: null })), links: [], videos: new Map(), runs: [], sweeps: [] };
  return { s,
    listTechniques: async () => s.techniques.map((t) => ({ ...t })),
    listLinks: async () => s.links.map((l) => ({ ...l })),
    upsertVideos: async (rows) => rows.forEach((r) => s.videos.set(r.video_id, r)),
    upsertLinks: async (rows) => rows.forEach((r) => { const i = s.links.findIndex((l) => l.technique_id === r.technique_id && l.video_id === r.video_id); if (i >= 0) s.links[i] = r; else s.links.push(r); }),
    setSearched: async (ids, iso) => s.techniques.forEach((t) => { if (ids.includes(t.id)) t.last_searched_at = iso; }),
    purgeStaleVideos: async () => {},
    unitsUsedSince: async (iso) => s.runs.filter((r) => r.finished_at >= iso).reduce((a, r) => a + r.units, 0),
    lastValidatedAt: async () => (s.runs.filter((r) => r.validated_pass).map((r) => r.finished_at).sort().pop() || null),
    listSweeps: async () => s.sweeps, markSwept: async (ids, iso) => ids.forEach((c) => s.sweeps.push({ channel_id: c, swept_at: iso })),
    recordRun: async (f) => s.runs.push(f) };
}
function mockYT(catalog, searches) {
  const calls = { search: 0, videos: 0 };
  return { calls, catalog,
    search: async (q) => { calls.search++; const k = Object.keys(searches).find((x) => q.includes(x)); return k ? searches[k] : []; },
    videos: async (ids) => { calls.videos++; return ids.map((i) => catalog[i]).filter(Boolean); } };
}
const active = (repo, t) => repo.s.links.filter((l) => l.technique_id === t && l.state === 'active').sort((a, b) => a.rank - b.rank);

function world() {
  const catalog = {};
  const ids = [];
  for (let i = 1; i <= 8; i++) { const id = 'og' + i; ids.push(id); catalog[id] = vid(id, `O-goshi tutorial part ${i} judo technique`, { views: 100000 - i * 5000, ch: 'chan' + i }); }
  catalog.bad1 = vid('bad1', 'Uchi mata tutorial'); catalog.bad2 = vid('bad2', 'O-goshi highlights compilation fight', {});
  return { catalog, ids: [...ids, 'bad1', 'bad2'] };
}

test('engine: discovers, ranks top 5, rejects unrelated; techniques without videos stay empty', async () => {
  const { catalog, ids } = world(); const yt = mockYT(catalog, { 'O-goshi': ids, 'اوغوشي': [] });
  const repo = memRepo([T.og, T.um]);
  const st = await runSync({ repo, yt, now: NOW });
  assert.equal(st.status, 'ok');
  assert.equal(active(repo, 'o-goshi').length, 5);
  assert.deepEqual(active(repo, 'o-goshi').map((l) => l.rank), [1, 2, 3, 4, 5]);
  assert.equal(active(repo, 'uchi-mata').length, 0, 'no trustworthy video => nothing shown');
  assert.ok(repo.s.links.find((l) => l.video_id === 'bad1' && l.technique_id === 'o-goshi').state === 'rejected');
  assert.ok(!repo.s.links.some((l) => l.state === 'active' && ['bad1', 'bad2'].includes(l.video_id)));
  // reasons/ids stored => no repeated search within cooldown
  const before = yt.calls.search;
  await runSync({ repo, yt, now: new Date(NOW.getTime() + 3600e3) });
  assert.equal(yt.calls.search, before, 'no repeated searches inside cooldown / validation window');
});

test('engine: dead or non-embeddable videos are replaced from stored candidates without a new search', async () => {
  const { catalog, ids } = world(); const yt = mockYT(catalog, { 'O-goshi': ids });
  const repo = memRepo([T.og]);
  await runSync({ repo, yt, now: NOW });
  const first = active(repo, 'o-goshi').map((l) => l.video_id);
  delete catalog[first[0]];                       // deleted from YouTube
  catalog[first[1]].status.embeddable = false;     // owner disabled embedding
  const s0 = yt.calls.search;
  const st = await runSync({ repo, yt, now: new Date(NOW.getTime() + 25 * 3600e3) });
  const now = active(repo, 'o-goshi').map((l) => l.video_id);
  assert.equal(now.length, 5); assert.ok(!now.includes(first[0]) && !now.includes(first[1]));
  assert.equal(st.invalidated, 2); assert.ok(st.promoted >= 2);
  assert.equal(repo.s.links.find((l) => l.video_id === first[0]).state, 'invalid');
  assert.equal(yt.calls.search, s0, 'replacement came from stored candidates');
});

test('engine: quota exhaustion stops gracefully and keeps progress', async () => {
  const { catalog, ids } = world(); const yt = mockYT(catalog, { 'O-goshi': ids });
  let n = 0; const orig = yt.search; yt.search = async (...a) => { if (++n > 1) throw new QuotaError('quotaExceeded'); return orig(...a); };
  const repo = memRepo([T.og, T.kg]);
  const st = await runSync({ repo, yt, now: NOW });
  assert.equal(st.status, 'quota');
  assert.ok(repo.s.runs.length === 1);
});

test('engine: daily budget limits searches and the next day continues', async () => {
  const { catalog, ids } = world(); const yt = mockYT(catalog, { 'O-goshi': ids });
  const repo = memRepo([T.og, T.kg, T.um]);
  const st1 = await runSync({ repo, yt, now: NOW, cfg: { dailyBudget: 450 } });
  assert.equal(st1.status, 'partial'); assert.ok(st1.units <= 450);
  const done1 = repo.s.techniques.filter((t) => t.last_searched_at).length;
  await runSync({ repo, yt, now: new Date(NOW.getTime() + 25 * 3600e3), cfg: { dailyBudget: 450 } });
  assert.ok(repo.s.techniques.filter((t) => t.last_searched_at).length > done1);
});

test('automatic cut: chapters in the description select the technique segment', async () => {
  const { findSegment, parseChapters } = await import('../supabase/functions/youtube-sync/score.js');
  const desc = '0:00 Intro\n0:45 Seoi-nage\n2:10 O-goshi (大腰)\n3:30 Harai-goshi\nSubscribe!';
  assert.equal(parseChapters(desc).length, 4);
  assert.deepEqual(findSegment(T.og, desc, 600), { start_s: 130, end_s: 210 });
  assert.equal(findSegment(T.og, 'no chapters here', 600), null);
  assert.equal(findSegment(T.og, '0:00 Intro\n1:00 Uchi mata', 600), null);
  const r = evaluate(T.og, { ...vid('a', 'O-goshi tutorial for beginners'), snippet: { ...vid('a', 'O-goshi tutorial for beginners').snippet, description: desc } });
  assert.equal(r.excluded, null); assert.equal(r.detail.start_s, 130);
});

test('escape / defence videos are never accepted as a lesson for the technique', () => {
  assert.equal(evaluate(T.og, vid('a', 'How to escape O-goshi - Judo defense tutorial')).excluded, 'escape_or_defense');
  assert.equal(evaluate(T.og, vid('a', 'O-goshi tutorial for beginners')).excluded, null);
  assert.equal(evaluate(T.og, vid('a', 'الهروب من أوجوشي O-goshi tutorial')).excluded, 'escape_or_defense');
});

test('channel sweep: fills a technique from a trusted channel uploads list without any search', async () => {
  const ch = 'UC' + 'a'.repeat(22);
  const catalog = {}; const ogIds = [];
  for (let i = 1; i <= 5; i++) { const id = 'og' + i; ogIds.push(id); catalog[id] = vid(id, `O-goshi tutorial ${i} judo technique`, { views: 90000 - i, ch }); }
  const umId = 'um1'; catalog[umId] = vid(umId, 'Uchi mata tutorial judo technique for beginners', { views: 50000, ch });
  const yt = mockYT(catalog, { 'O-goshi': ogIds });
  let playlistCalls = 0; yt.playlist = async (pl) => { playlistCalls++; assert.equal(pl, 'UU' + 'a'.repeat(22)); return [umId]; };
  const repo = memRepo([T.og, T.um]);
  await runSync({ repo, yt, now: NOW }); // search finds the channel through o-goshi
  const st = await runSync({ repo, yt, now: new Date(NOW.getTime() + 1800e3) }); // next tick sweeps it
  assert.equal(st.channels_swept, 1); assert.equal(playlistCalls, 1);
  assert.equal(active(repo, 'uchi-mata').length, 1, 'uchi-mata found through the channel sweep');
  await runSync({ repo, yt, now: new Date(NOW.getTime() + 7200e3) });
  assert.equal(playlistCalls, 1, 'same channel is not swept again inside the cooldown');
});
