// Prints the automatic tempo plan (rate per narration clause) for every technique, to review the keyword rules.
import { TECHS } from '../src/data/techniques.js';
import { classify, clauses, planTempo } from '../src/director.js';
const cnt = { heavy: 0, medium: 0, region: 0, normal: 0 }; let noHeavy = [], throwsNoHeavy = [];
for (const t of TECHS) {
  const ks = t.narr.map((x) => clauses(x).map((c) => classify(c)));
  const pl = planTempo(t.narr, [0, 5, 10, 15, 20], t.kind); pl.events.forEach((e) => cnt[e.kind]++);
  const has = pl.events.some((e) => e.kind === 'heavy'); if (!has) { noHeavy.push(t.id + ':' + t.kind); if (t.kind === 'throw' || t.kind === 'sweep') throwsNoHeavy.push(t.id); }
  if (process.argv[2] === 'v') console.log(t.id, t.kind, '|', t.narr.map((x, i) => `[${ks[i].join(',')}] ${x}`).join(' | '));
}
console.log('events', cnt, '| without slow-motion:', noHeavy.length, noHeavy.join(' '), '| throws/sweeps without it:', throwsNoHeavy.length);
