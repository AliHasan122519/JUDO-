// Scoring/filtering of YouTube candidates for one judo technique. Pure functions, no dependencies (runs in Deno and Node).
export const DEFAULT_CFG = {
  perTechnique: 5, minScore: 55, minName: 30, minInstr: 10, maxPerChannel: 2,
  minDuration: 45, maxDuration: 3600, targetRegions: ['SA'],
};

// ---------- normalisation ----------
export function norm(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ًͯ-ٟـ]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/غ/g, 'ج')
    .replace(/ō/g, 'o').replace(/ū/g, 'u').replace(/[^a-z0-9؀-ۿ぀-ヿ㐀-鿿]+/g, ' ').replace(/\s+/g, ' ').trim();
}
const compact = (s) => norm(s).replace(/ /g, '');
const hasWord = (hay, phrase) => ` ${hay} `.includes(` ${phrase} `);

// A technique: {id, ro:'O-goshi', kanji:'大腰', en:['major hip throw'], ar:['أوغوشي','الورك الكبير']}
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

const TUTORIAL = ['tutorial', 'how to', 'technique', 'breakdown', 'lesson', 'explained', 'step by step', 'drill', 'details', 'fundamentals', 'learn', 'teach', 'instruction', 'detailed', 'شرح', 'تعليم', 'كيف', 'طريقه', 'درس', 'تعلم', '解説', 'やり方', '講座', '技術'];
const BEGINNER = ['beginner', 'beginners', 'basic', 'basics', 'fundamental', 'fundamentals', 'white belt', 'easy', 'simple', 'for kids', 'starter', 'مبتدئ', 'مبتدئين', 'اساسي', 'اساسيات', 'للمبتدئين', '初心者', '基本', '入門'];
const ADVANCED = ['advanced', 'high level', 'high-level', 'setup', 'set up', 'combination', 'counter', 'variation', 'masterclass', 'secrets'];
const BAD = ['highlights', 'highlight', 'compilation', 'best ippon', 'ippon compilation', 'full match', 'final', 'grand slam', 'grand prix', 'olympic', 'olympics', 'world championship', 'championships', 'fight', 'ufc', 'mma', 'vs', 'reaction', 'react', 'prank', 'funny', 'fail', 'fails', 'knockout', 'ko', 'street', 'bjj', 'jiu jitsu', 'jiujitsu', 'sambo', 'live stream', 'podcast', 'interview', 'shorts', 'تلخيص', 'مباراه', 'نهائي', 'اهداف'];
const anyIn = (hay, list) => list.filter((w) => hasWord(hay, norm(w)));

export function iso8601ToSeconds(d) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(d || ''); if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0);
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
