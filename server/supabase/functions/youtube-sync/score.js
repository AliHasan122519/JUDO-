// Scoring/filtering of YouTube candidates for one judo technique. Pure functions, no dependencies (runs in Deno and Node).
export const DEFAULT_CFG = {
  perTechnique: 5, minScore: 55, minName: 30, minInstr: 10, maxPerChannel: 2,
  minDuration: 45, maxDuration: 3600, targetRegions: ['SA'],
};

// ---------- normalisation ----------
export function norm(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622]/g, '\u0627').replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647').replace(/\u063a/g, '\u062c')
    .replace(/\u014d/g, 'o').replace(/\u016b/g, 'u').replace(/[^a-z0-9\u0600-\u06ff\u3040-\u30ff\u3400-\u9fff]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const compact = (s) => norm(s).replace(/ /g, '');
const hasWord = (hay, phrase) => ` ${hay} `.includes(` ${phrase} `);

// A technique: {id, ro:'O-goshi', kanji:'(kanji)', en:['major hip throw'], ar:['(arabic)']}
export function nameVariants(t) {
  const v = [];
  const add = (kind, s) => { const n = norm(s); if (n.length >= 2) v.push({ kind, spaced: n, compact: n.replace(/ /g, '') }); };
  add('ro', t.ro); (t.en || []).forEach((s) => add('en', s)); (t.ar || []).forEach((s) => add('ar', s));
  if (t.kanji && t.kanji.length >= 2) v.push({ kind: 'ja', spaced: t.kanji, compact: t.kanji });
  return v;
}
function matches(hayNorm, variant) {
  if (variant.kind === 'ja') return hayNorm.includes(variant.compact);
  if (variant.compact.length >= 7 && variant.kind !== 'ar') return hayNorm.replace(/ /g, '').includes(variant.compact);
  return hasWord(hayNorm, variant.spaced);
}

const TUTORIAL = ['tutorial', 'how to', 'technique', 'breakdown', 'lesson', 'explained', 'step by step', 'drill', 'details', 'fundamentals', 'learn', 'teach', 'instruction', 'detailed', '\u0634\u0631\u062d', '\u062a\u0639\u0644\u064a\u0645', '\u0643\u064a\u0641', '\u0637\u0631\u064a\u0642\u0647', '\u062f\u0631\u0633', '\u062a\u0639\u0644\u0645', '\u89e3\u8aac', '\u3084\u308a\u65b9', '\u8b1b\u5ea7', '\u6280\u8853'];
const BEGINNER = ['beginner', 'beginners', 'basic', 'basics', 'fundamental', 'fundamentals', 'white belt', 'easy', 'simple', 'for kids', 'starter', '\u0645\u0628\u062a\u062f\u0626', '\u0645\u0628\u062a\u062f\u0626\u064a\u0646', '\u0627\u0633\u0627\u0633\u064a', '\u0627\u0633\u0627\u0633\u064a\u0627\u062a', '\u0644\u0644\u0645\u0628\u062a\u062f\u0626\u064a\u0646', '\u521d\u5fc3\u8005', '\u57fa\u672c', '\u5165\u9580'];
const ADVANCED = ['advanced', 'high level', 'high-level', 'setup', 'set up', 'combination', 'counter', 'variation', 'masterclass', 'secrets'];
const BAD = ['highlights', 'highlight', 'compilation', 'best ippon', 'ippon compilation', 'full match', 'final', 'grand slam', 'grand prix', 'olympic', 'olympics', 'world championship', 'championships', 'fight', 'ufc', 'mma', 'vs', 'reaction', 'react', 'prank', 'funny', 'fail', 'fails', 'knockout', 'ko', 'street', 'bjj', 'jiu jitsu', 'jiujitsu', 'sambo', 'live stream', 'podcast', 'interview', 'shorts', '\u062a\u0644\u062e\u064a\u0635', '\u0645\u0628\u0627\u0631\u0627\u0647', '\u0646\u0647\u0627\u0626\u064a', '\u0627\u0647\u062f\u0627\u0641'];
// escape / defence videos show how to get OUT of a technique (e.g. "How to escape kesa gatame"): never a lesson for the technique itself
const ESCAPE = ['escape', 'escapes', 'escaping', 'defense', 'defence', 'defend', 'defending', 'get out', 'survive', '\u0647\u0631\u0648\u0628', '\u0627\u0644\u0647\u0631\u0648\u0628', '\u062a\u062d\u0631\u0631', '\u0627\u0644\u062a\u062d\u0631\u0631', '\u062f\u0641\u0627\u0639'];
const anyIn = (hay, list) => list.filter((w) => hasWord(hay, norm(w)));

export function iso8601ToSeconds(d) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(d || ''); if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
}


// ---------- automatic cut: the uploader's chapter list ("1:23 O-goshi") tells where the technique is demonstrated ----------
const toSec = (t) => t.split(':').reduce((a, x) => a * 60 + (+x), 0);
export function parseChapters(desc) {
  const out = [];
  for (const line of String(desc || '').split(/\r?\n/)) {
    let m = /^[\s\-*\u2022>]*\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-\u2013\u2014:.)]*\s*(.{2,120})$/.exec(line);
    if (!m) { const r = /^(.{2,120}?)[\s\-\u2013\u2014:]*\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*$/.exec(line); if (r) m = [r[0], r[2], r[1]]; }
    if (m) out.push({ t: toSec(m[1]), title: m[2].trim() });
  }
  return out.length >= 2 && out.every((c, i) => i === 0 || c.t > out[i - 1].t) ? out : [];
}
// -> {start_s, end_s} | null.  The segment is at most 120 s and at least 6 s; null means "no reliable cut": play from the start.
export function findSegment(technique, desc, duration, rivals = []) {
  const ch = parseChapters(desc); if (!ch.length) return null;
  const vars = nameVariants(technique);
  const i = ch.findIndex((c) => { const n = norm(c.title); return vars.some((v) => matches(n, v)) && !rivals.some((r) => nameVariants(r).some((v) => v.kind !== 'ar' && matches(n, v))); });
  if (i < 0) return null;
  const start = ch[i].t; let end = i + 1 < ch.length ? ch[i + 1].t : Math.min(duration || start + 90, start + 90);
  end = Math.min(end, start + 120, duration || end);
  return end - start >= 6 && start < (duration || 1e9) ? { start_s: start, end_s: end } : null;
}

// raw: a YouTube `videos` resource item. technique: see nameVariants. rivals: Array of other techniques whose names contain this one's.
export function evaluate(technique, raw, cfg = DEFAULT_CFG, rivals = []) {
  const sn = raw.snippet || {}, cd = raw.contentDetails || {}, st = raw.status || {}, stat = raw.statistics || {};
  const dur = iso8601ToSeconds(cd.duration);
  const title = norm(sn.title), desc = norm((sn.description || '').slice(0, 1500)), tags = norm((sn.tags || []).join(' '));
  const detail = { duration: dur };
  const out = (reason) => ({ excluded: reason, score: 0, detail });

  // ---- hard exclusions ----
  if (!raw.id) return out('missing');
  if (st.embeddable !== true) return out('not_embeddable');
  if (st.privacyStatus !== 'public') return out('not_public');
  if (st.uploadStatus && st.uploadStatus !== 'processed') return out('not_processed');
  if (sn.liveBroadcastContent && sn.liveBroadcastContent !== 'none') return out('live');
  const rr = cd.regionRestriction;
  if (rr) {
    for (const r of cfg.targetRegions) { if ((rr.blocked || []).includes(r)) return out('region_blocked'); if (rr.allowed && !rr.allowed.includes(r)) return out('region_blocked'); }
  }
  if (dur < cfg.minDuration) return out('too_short');
  if (dur > cfg.maxDuration) return out('too_long');

  // ---- name match (0..45) ----
  const vars = nameVariants(technique);
  const inTitle = vars.filter((v) => matches(title, v)), inDesc = vars.filter((v) => matches(desc + ' ' + tags, v));
  let name = 0;
  if (inTitle.length) name = 40 + Math.min(5, (inTitle.length - 1) * 2.5);
  else if (inDesc.length) name = 15;
  if (name === 0) return out('no_name_match');
  if (anyIn(title, ESCAPE).length || /\u8131\u51fa|\u9003\u3052/.test(sn.title || '')) return out('escape_or_defense');
  detail.name = name;
  // a longer technique that contains this name (e.g. kesa-gatame vs kuzure-kesa-gatame) must not be mistaken for it
  let rivalHit = null;
  for (const r of rivals) if (nameVariants(r).some((v) => v.kind !== 'ar' && matches(title, v))) { rivalHit = r.id; break; }
  if (rivalHit) { name -= 30; detail.rival = rivalHit; }

  // ---- instructional quality (0..30) ----
  const tut = anyIn(title, TUTORIAL).length, tutD = anyIn(desc, TUTORIAL).length;
  let instr = Math.min(12, tut * 6) + Math.min(5, tutD * 2);
  const durScore = dur >= 90 && dur <= 600 ? 8 : dur <= 900 ? 6 : dur < 90 ? 3 : dur <= 1500 ? 3 : 0;
  instr += durScore;
  const views = +stat.viewCount || 0, likes = +stat.likeCount || 0;
  instr += Math.min(3, Math.max(0, Math.log10(views + 1) - 2) * 0.8);
  if (views > 500 && likes / views > 0.015) instr += 1;
  if (cd.caption === 'true') instr += 1;
  if (cd.definition === 'hd') instr += 1;
  instr = Math.min(30, instr); detail.instr = Math.round(instr * 10) / 10;

  // ---- beginner suitability (0..15) ----
  let beg = Math.min(9, anyIn(title, BEGINNER).length * 5 + anyIn(desc, BEGINNER).length * 2);
  if (dur >= 90 && dur <= 480) beg += 3;
  beg -= Math.min(6, anyIn(title, ADVANCED).length * 3);
  beg = Math.max(0, Math.min(15, beg)); detail.beginner = beg;

  // ---- penalties for competition / unrelated content ----
  const bad = anyIn(title, BAD); detail.bad = bad;
  let pen = Math.min(40, bad.length * 14);
  if (/#shorts/i.test(sn.title || '')) pen += 20;
  detail.penalty = pen;

  const score = Math.max(0, Math.min(100, Math.round((name + instr + beg * 1.0 + 10 - pen) * 10) / 10)); // +10 base for a clean, public, embeddable, well-sized video
  detail.final = score;
  if (name < cfg.minName) return { excluded: 'weak_name_match', score, detail };
  if (instr < cfg.minInstr) return { excluded: 'not_instructional', score, detail };
  if (score < cfg.minScore) return { excluded: 'low_score', score, detail };
  const seg = findSegment(technique, sn.description, dur, rivals); if (seg) Object.assign(detail, seg);
  return { excluded: null, score, detail };
}

// choose the best N with a per-channel cap. items: [{video_id, channel_id, score}]
export function pickTop(items, cfg = DEFAULT_CFG) {
  const sorted = [...items].sort((a, b) => b.score - a.score || String(a.video_id).localeCompare(b.video_id));
  const picked = [], perCh = new Map(), rest = [];
  for (const it of sorted) {
    const n = perCh.get(it.channel_id) || 0;
    if (picked.length < cfg.perTechnique && n < cfg.maxPerChannel) { picked.push(it); perCh.set(it.channel_id, n + 1); } else rest.push(it);
  }
  return { picked, rest };
}

// For each technique, other techniques whose name contains it (for rival detection).
export function computeRivals(techniques) {
  const map = {};
  for (const t of techniques) {
    const mine = nameVariants(t).filter((v) => v.kind === 'ro' || v.kind === 'ja' || v.kind === 'en');
    map[t.id] = techniques.filter((o) => o.id !== t.id && nameVariants(o).some((ov) => mine.some((mv) => mv.kind === ov.kind && ov.compact !== mv.compact && ov.compact.includes(mv.compact)))).map((o) => o);
  }
  return map;
}
