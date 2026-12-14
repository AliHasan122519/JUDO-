// "Director": decides, with no user choices, when the real video plays at normal speed and when it slows down.
// It reads the Arabic narration clause by clause:  naming a body area  -> slightly slower,
//                                                   a pull/turn/hold    -> slower,
//                                                   the throw / fall / strike itself -> slowest (slow motion).
// Clause times are spread over each narration section in proportion to its length, so the tempo follows the voice.
const norm = (s) => String(s || '').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
// stems (after normalisation) – matched anywhere in the clause, so prefixes such as و / ب / ال do not matter
const HEAVY = ['ارم', 'اقلب', 'اسقط', 'اكنس', 'ادحرج', 'اضرب الارض', 'اضرب الاره', 'اطرح', 'ارتم', 'تدحرج', 'انقلب', 'اقفز', 'اندفع'];
const MEDIUM = ['اسحب', 'اجذب', 'ادفع', 'ادر', 'لف ', 'ثبت', 'اضغط', 'ارفع', 'انزل', 'اثن', 'قوس', 'اضرب', 'اخطو', 'تقدم', 'ارجع', 'اغلق', 'اقفل', 'اخنق', 'مد '];
const REGION = ['يد', 'كف', 'ذراع', 'مرفق', 'كتف', 'ورك', 'خصر', 'ركبه', 'قدم', 'ساق', 'رجل', 'ياقه', 'كم', 'صدر', 'ظهر', 'بطن', 'عنق', 'رقبه', 'معصم', 'راس', 'ذقن', 'ترقوه', 'كاحل', 'حزام', 'ابط', 'فخذ', 'جذع'];
// word-based matching: a stem matches a word that starts with it (after removing prefixes such as و / ب / ال);
// very short stems (يد, كم, لف, مد) only match the bare word plus a short suffix (يداك, كمك) so "بعيد" or "جديد" never match.
const PREFIX = ['\u0627\u0644', '\u0648', '\u0641', '\u0628', '\u0644', '\u0643'];
const forms = (tok) => { const out = new Set([tok]); let cur = [tok]; for (let r = 0; r < 3; r++) { const nx = []; for (const w of cur) for (const p of PREFIX) if (w.startsWith(p) && w.length - p.length >= 2) { const x = w.slice(p.length); if (!out.has(x)) { out.add(x); nx.push(x); } } cur = nx; } return [...out]; };
const stemHit = (w, stem) => w.startsWith(stem) && (stem.length >= 3 || w.length <= stem.length + 2);
const has = (s, list) => { const text = s.trim(); const toks = text.split(/[^\u0621-\u064a]+/).filter(Boolean).flatMap(forms); return list.some((st) => (st.includes(' ') ? ` ${text} `.includes(` ${st.trim()} `) || text.includes(st.trim()) : toks.some((w) => stemHit(w, st.trim())))); };
// words that describe the fall / flight of the opponent in the last section of a throw
const FALL = ['يسقط', 'سقط', 'تسقط', 'يطير', 'يتعثر', 'يدور', 'يمر', 'يتدحرج'];
export const isFall = (clause) => has(' ' + norm(clause) + ' ', FALL);
export const RATE = { heavy: 0.25, medium: 0.5, region: 0.75, normal: 1 };

export function classify(clause) {
  const s = ' ' + norm(clause) + ' ';
  if (has(s, HEAVY)) return 'heavy';
  if (has(s, MEDIUM)) return 'medium';
  if (has(s, REGION)) return 'region';
  return 'normal';
}
// split one narration section into clauses; fragments shorter than 12 characters are merged with the next one
export function clauses(text) {
  const raw = String(text || '').split(/(?<=[.!؟?،,;؛])\s+/).map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < raw.length; i++) { let c = raw[i]; while (c.length < 12 && i + 1 < raw.length) c += ' ' + raw[++i]; out.push(c); }
  return out.length ? out : [String(text || '')];
}

/**
 * texts: 4 narration strings, bounds: 5 section boundaries in seconds (start of each section + end).
 * kind: technique kind ('throw'|'ground'|'solo'|...).
 * -> { events: [{t, rate, kind, text}], cues: [{t, type:'whoosh'|'land'}] } sorted by time.
 */
export function planTempo(texts, bounds, kind = 'throw') {
  const events = [], flat = [];
  texts.forEach((txt, k) => {
    const a = bounds[k], b = bounds[k + 1]; if (!(b > a)) return;
    const cl = clauses(txt), total = cl.reduce((n, c) => n + c.length, 0) || 1;
    const throwLike = kind === 'throw' || kind === 'sweep';
    let cls0 = cl.map((c, i) => (k === 0 && i === 0) ? 'normal' : classify(c));   // the opening clause only names the technique
    if (throwLike && k === 3) {   // the last section of a throw/sweep is the throw itself: the action and the fall are shown in slow motion
      cls0 = cls0.map((x, i) => (x !== 'normal' || isFall(cl[i])) ? 'heavy' : x);
      if (!cls0.includes('heavy')) cls0[0] = 'heavy';
    }
    let t = a;
    cl.forEach((c, i) => { const len = (b - a) * c.length / total; flat.push({ t, len, cls: cls0[i], text: c }); t += len; });
  });
  for (const f of flat) { const rate = RATE[f.cls]; if (!events.length || events[events.length - 1].rate !== rate) events.push({ t: f.t, rate, kind: f.cls, text: f.text }); }
  // sound cues: one "whoosh" when a run of slow-motion clauses starts and one impact when it ends
  const cues = [];
  for (let i = 0; i < flat.length; i++) {
    if (flat[i].cls !== 'heavy') continue;
    let j = i; while (j + 1 < flat.length && flat[j + 1].cls === 'heavy') j++;
    cues.push({ t: flat[i].t, type: 'whoosh' }, { t: flat[j].t + flat[j].len * 0.85, type: 'land' });
    i = j;
  }
  return { events, cues, kind };
}

// nearest rate that the player offers (YouTube offers 0.25, 0.5, 0.75, 1, 1.25 ... ; some videos fewer)
export function nearestRate(want, available) {
  const list = (available && available.length ? available : [0.25, 0.5, 0.75, 1]);
  return list.reduce((best, r) => (Math.abs(r - want) < Math.abs(best - want) ? r : best), list[0]);
}
