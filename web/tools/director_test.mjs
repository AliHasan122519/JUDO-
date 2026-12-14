import { classify, planTempo, clauses, nearestRate } from '../src/director.js';
import assert from 'node:assert/strict';
assert.equal(classify('ارمِ زميلك فوق وركك.'), 'heavy');
assert.equal(classify('اسحب ذراعه نحوك.'), 'medium');
assert.equal(classify('الأيمن على الياقة قرب الترقوة.'), 'region');
assert.equal(classify('انظر إلى بعيد وكن جديدًا.'), 'normal');         // "بعيد"/"جديد" must not match "يد"
assert.equal(classify('ريه، التحية.'), 'normal');
assert.equal(classify('اضرب الأرض بذراعيك بزاوية خمس وأربعين درجة'), 'heavy');
const texts = ['أوغوشي، رمية الورك.', 'أمسك الياقة بيدك اليمنى.', 'اسحب زميلك نحوك، وأدر ظهرك.', 'ارمِ زميلك فوق وركك ثم قف.'];
const bounds = [0, 3, 8, 14, 20];
const p = planTempo(texts, bounds, 'throw');
console.log(JSON.stringify(p.events.map((e) => [+e.t.toFixed(1), e.rate, e.kind])));
console.log(JSON.stringify(p.cues.map((c) => [+c.t.toFixed(1), c.type])));
assert.equal(p.events[0].rate, 1);
assert.ok(p.events.some((e) => e.rate === 0.25 && e.t >= 14));
assert.ok(p.events.some((e) => e.rate === 0.75));
assert.equal(p.cues.filter((c) => c.type === 'land').length, 1);
assert.equal(nearestRate(0.25, [0.5, 1, 2]), 0.5);
console.log('director ok');
