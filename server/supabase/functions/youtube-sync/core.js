// Sync engine: validates stored videos, replaces dead ones, discovers new ones with the YouTube Data API v3.
// No downloading or re-uploading: only video ids + metadata are stored; playback happens in the official embedded player.
import { DEFAULT_CFG, evaluate, pickTop, computeRivals } from './score.js';

export const COST = { search: 100, list: 1 };
const API = 'https://www.googleapis.com/youtube/v3';

export class QuotaError extends Error {}

export function makeYouTube(apiKey, fetchFn = fetch) {
  async function call(path, params) {
    const url = `${API}/${path}?${new URLSearchParams(params)}`;
    const r = await fetchFn(url, { headers: { 'x-goog-api-key': apiKey, accept: 'application/json' } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const reason = j?.error?.errors?.[0]?.reason || j?.error?.status || r.status;
      if (['quotaExceeded', 'dailyLimitExceeded', 'rateLimitExceeded'].includes(reason)) throw new QuotaError(String(reason));
      throw new Error(`youtube ${path} ${r.status} ${reason}`);
    }
    return j;
  }
  return {
    async search(q, lang) {
      const j = await call('search', { part: 'snippet', type: 'video', q, maxResults: '25', videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'moderate', relevanceLanguage: lang, order: 'relevance' });
      return (j.items || []).map((i) => i.id?.videoId).filter(Boolean);
    },
    // channel uploads (playlist UU...) cost 1 unit per 50 videos, far cheaper than search (100 units)
    async playlist(playlistId, maxPages = 10) {
      const out = []; let token = '';
      for (let i = 0; i < maxPages; i++) {
        const j = await call('playlistItems', { part: 'contentDetails', playlistId, maxResults: '50', ...(token ? { pageToken: token } : {}) });
        out.push(...(j.items || []).map((x) => x.contentDetails?.videoId).filter(Boolean));
        token = j.nextPageToken || ''; if (!token) break;
      }
      return out;
    },
    async videos(ids) {
      const out = [];
      for (let i = 0; i < ids.length; i += 50) {
        const j = await call('videos', { part: 'snippet,contentDetails,statistics,status', id: ids.slice(i, i + 50).join(','), maxResults: '50' });
        out.push(...(j.items || []));
      }
      return out;
    },
  };
}

// Queries cover Japanese + English (one query), and Arabic (second query).
export function buildQueries(t) {
  const q = [];
  const jp = [t.ro, t.kanji, (t.en || [])[0], 'judo'].filter(Boolean).join(' ');
  q.push({ q: jp, lang: 'en' });
  if (t.kanji) q.push({ q: `${t.kanji} \u67d4\u9053 \u89e3\u8aac`, lang: 'ja', optional: true });
  const ar = (t.ar || [])[0];
  if (ar) q.push({ q: `${ar} \u062c\u0648\u062f\u0648 \u0634\u0631\u062d`, lang: 'ar' });
  return q;
}

const row = (raw, now) => {
  const sn = raw.snippet || {}, st = raw.statistics || {}, cd = raw.contentDetails || {};
  return {
    video_id: raw.id, title: sn.title || '', channel_id: sn.channelId || '', channel_title: sn.channelTitle || '',
    duration_s: Math.round(durationOf(cd.duration)), thumbnail_url: sn.thumbnails?.medium?.url || sn.thumbnails?.default?.url || '',
    published_at: sn.publishedAt || null, view_count: +st.viewCount || 0, like_count: +st.likeCount || 0,
    embeddable: raw.status?.embeddable === true, last_checked_at: now.toISOString(),
  };
};
import { iso8601ToSeconds } from './score.js';
const durationOf = iso8601ToSeconds;

/**
 * repo interface (all async):
 *  listTechniques() -> [{id, ro, kanji, en[], ar[], last_searched_at}]
 *  listLinks() -> [{technique_id, video_id, state, score, rank, detail, reason}]   state: active|candidate|invalid|rejected
 *  upsertVideos(rows), upsertLinks(rows), setSearched(ids, iso), purgeStaleVideos(isoCutoff)
 *  unitsUsedSince(iso) -> number ; lastValidatedAt() -> iso|null ; recordRun(fields)
 */
export async function runSync({ repo, yt, now = new Date(), cfg = {}, log = () => {} }) {
  const C = { ...DEFAULT_CFG, dailyBudget: 9000, searchCooldownDays: 7, maxRuntimeMs: 110000, validateEveryHours: 23, sweepCooldownDays: 14, sweepChannelsPerRun: 4, sweepPages: 10, ...cfg };
  const t0 = Date.now();
  const stats = { searches: 0, lists: 0, units: 0, validated: 0, invalidated: 0, promoted: 0, discovered: 0, techniques_searched: 0, channels_swept: 0, errors: [], status: 'ok' };
  const spent = await repo.unitsUsedSince(new Date(now.getTime() - 24 * 3600e3).toISOString());
  let budget = C.dailyBudget - spent;
  const techniques = await repo.listTechniques();
  const tById = Object.fromEntries(techniques.map((t) => [t.id, t]));
  const rivals = computeRivals(techniques);
  let links = await repo.listLinks();
  const byKey = new Map(links.map((l) => [`${l.technique_id}|${l.video_id}`, l]));
  const dirty = new Map(); // key -> link row to upsert
  const setLink = (l) => { byKey.set(`${l.technique_id}|${l.video_id}`, l); dirty.set(`${l.technique_id}|${l.video_id}`, l); };
  const videoRows = new Map();
  const timeUp = () => Date.now() - t0 > C.maxRuntimeMs;
  const listCall = async (ids) => { if (!ids.length) return []; const r = await yt.videos(ids); const calls = Math.ceil(ids.length / 50); stats.lists += calls; stats.units += calls * COST.list; budget -= calls * COST.list; return r; };

  try {
    // ---- 1. validate everything we currently rely on (active + candidate) every ~24h ----
    const lastValidated = await repo.lastValidatedAt?.();
    const due = !lastValidated || (now - new Date(lastValidated)) >= C.validateEveryHours * 3600e3;
    const touched = new Set();
    if (due) {
      const ids = [...new Set(links.filter((l) => l.state === 'active' || l.state === 'candidate').map((l) => l.video_id))];
      const raws = await listCall(ids); const rawBy = new Map(raws.map((r) => [r.id, r]));
      for (const l of links.filter((l) => l.state === 'active' || l.state === 'candidate')) {
        const raw = rawBy.get(l.video_id); stats.validated++;
        const ev = raw ? evaluate(tById[l.technique_id], raw, C, rivals[l.technique_id] || []) : { excluded: 'missing', score: 0, detail: {} };
        if (raw) videoRows.set(raw.id, row(raw, now));
        if (ev.excluded) { // dead/unsuitable now
          if (l.state === 'active') { stats.invalidated++; touched.add(l.technique_id); }
          setLink({ ...l, state: ['missing', 'not_embeddable', 'not_public', 'not_processed', 'region_blocked', 'live'].includes(ev.excluded) ? 'invalid' : 'rejected', reason: ev.excluded, rank: null, score: ev.score, detail: { ...ev.detail, channel_id: raw?.snippet?.channelId ?? l.detail?.channel_id } });
        } else setLink({ ...l, score: ev.score, detail: { ...ev.detail, channel_id: raw.snippet?.channelId } });
      }
      stats.validatedRun = true;
    }

    // ---- 2. recompute top-N per technique from active+candidate pool (promotes candidates to replace dead videos without searching) ----
    const rerank = () => {
      for (const t of techniques) {
        const pool = [...byKey.values()].filter((l) => l.technique_id === t.id && (l.state === 'active' || l.state === 'candidate'));
        const meta = pool.map((l) => ({ ...l, channel_id: (videoRows.get(l.video_id) || l.video || {}).channel_id || (l.detail && l.detail.channel_id) || l.video_id }));
        const { picked, rest } = pickTop(meta, C);
        picked.forEach((p, i) => { const l = byKey.get(`${t.id}|${p.video_id}`); if (l.state !== 'active' || l.rank !== i + 1) { if (l.state === 'candidate') stats.promoted++; setLink({ ...l, state: 'active', rank: i + 1 }); } });
        rest.forEach((p) => { const l = byKey.get(`${t.id}|${p.video_id}`); if (l.state !== 'candidate' || l.rank != null) setLink({ ...l, state: 'candidate', rank: null }); });
      }
    };
    rerank();

    const activeCount = (id) => [...byKey.values()].filter((l) => l.technique_id === id && l.state === 'active').length;
    // ---- 2b. channel sweep: trusted judo channels already found are scanned through their uploads list (1 unit / 50 videos) ----
    const lacking = () => techniques.filter((t) => activeCount(t.id) < C.perTechnique);
    if (repo.listSweeps && lacking().length) {
      const sweeps = new Map((await repo.listSweeps()).map((x) => [x.channel_id, x.swept_at]));
      const chCount = new Map();
      for (const l of byKey.values()) if (l.state === 'active') { const c = (videoRows.get(l.video_id) || l.video || {}).channel_id || l.detail?.channel_id; if (c) chCount.set(c, (chCount.get(c) || 0) + 1); }
      const chans = [...chCount.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
        .filter((c) => /^UC[\w-]{22}$/.test(c) && !(sweeps.has(c) && now - new Date(sweeps.get(c)) < C.sweepCooldownDays * 86400e3)).slice(0, C.sweepChannelsPerRun);
      const swept = [];
      for (const ch of chans) {
        if (timeUp() || budget < 120) { stats.status = 'partial'; break; }
        const ids = await yt.playlist('UU' + ch.slice(2), C.sweepPages);
        const callsP = Math.ceil(ids.length / 50) || 1; stats.lists += callsP; stats.units += callsP; budget -= callsP;
        const known = new Set([...byKey.values()].map((l) => l.video_id));
        const raws = await listCall(ids.filter((id) => !known.has(id)));
        for (const raw of raws) {
          for (const t of lacking()) {
            const ev = evaluate(t, raw, C, rivals[t.id] || []);
            if (ev.excluded) continue;
            videoRows.set(raw.id, row(raw, now));
            setLink({ technique_id: t.id, video_id: raw.id, state: 'candidate', reason: null, score: ev.score, rank: null, detail: { ...ev.detail, channel_id: raw.snippet?.channelId, via: 'channel' } });
            stats.discovered++;
          }
        }
        swept.push(ch); stats.channels_swept++;
        rerank();
      }
      if (swept.length) await repo.markSwept(swept, now.toISOString());
    }

    // ---- 3. discovery for techniques that still lack videos (budget- and cooldown-limited) ----
    const cool = (t) => !t.last_searched_at || (now - new Date(t.last_searched_at)) >= C.searchCooldownDays * 86400e3 || touched.has(t.id);
    const todo = techniques.filter((t) => activeCount(t.id) < C.perTechnique && cool(t))
      .sort((a, b) => (a.last_searched_at ? 1 : 0) - (b.last_searched_at ? 1 : 0) || activeCount(a.id) - activeCount(b.id) || String(a.last_searched_at).localeCompare(String(b.last_searched_at)));
    const searched = [];
    for (const t of todo) {
      if (timeUp()) { stats.status = 'partial'; break; }
      const qs = buildQueries(t).filter((q) => !q.optional || activeCount(t.id) === 0);
      const need = qs.length * COST.search + 2;
      if (budget < need + 50) { stats.status = 'partial'; break; }
      const cand = new Set();
      for (const q of qs) { const ids = await yt.search(q.q, q.lang); stats.searches++; stats.units += COST.search; budget -= COST.search; ids.forEach((i) => cand.add(i)); }
      const known = new Set([...byKey.values()].filter((l) => l.technique_id === t.id).map((l) => l.video_id));
      const fresh = [...cand].filter((id) => !known.has(id));
      const raws = await listCall(fresh);
      for (const raw of raws) {
        const ev = evaluate(t, raw, C, rivals[t.id] || []);
        videoRows.set(raw.id, row(raw, now));
        setLink({ technique_id: t.id, video_id: raw.id, state: ev.excluded ? 'rejected' : 'candidate', reason: ev.excluded, score: ev.score, rank: null, detail: { ...ev.detail, channel_id: raw.snippet?.channelId } });
        if (!ev.excluded) stats.discovered++;
      }
      searched.push(t.id); stats.techniques_searched++;
      rerank();
    }
    if (searched.length) await repo.setSearched(searched, now.toISOString());
  } catch (e) {
    if (e instanceof QuotaError) { stats.status = 'quota'; stats.errors.push('quota: ' + e.message); } else { stats.status = 'error'; stats.errors.push(String(e && e.message || e)); }
  }
  // persist whatever progress we made (videos first: links reference them)
  if (videoRows.size) await repo.upsertVideos([...videoRows.values()]);
  const affected = new Set([...dirty.values()].map((l) => l.technique_id));
  const toSave = [...byKey.values()].filter((l) => affected.has(l.technique_id)).map((l) => ({ technique_id: l.technique_id, video_id: l.video_id, state: l.state, rank: l.rank ?? null, score: l.score ?? 0, reason: l.reason ?? null, detail: l.detail ?? {} }));
  if (toSave.length) await repo.upsertLinks(toSave);
  await repo.purgeStaleVideos(new Date(now.getTime() - 25 * 86400e3).toISOString()); // API-data freshness: nothing older than 25 days survives
  const active = stats.searches || stats.validated || stats.errors.length || dirty.size;
  if (active) await repo.recordRun({ finished_at: now.toISOString(), status: stats.status, searches: stats.searches, list_calls: stats.lists, units: stats.units, validated: stats.validated, invalidated: stats.invalidated, promoted: stats.promoted, discovered: stats.discovered, errors: stats.errors, validated_pass: !!stats.validatedRun });
  return stats;
}
