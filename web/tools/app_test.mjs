import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/home/user/JUDO-/android/app/src/main/assets/www';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(8123);
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
for (const dark of [false, true]) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
  const p = await ctx.newPage(); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/'); await p.waitForTimeout(800);
  await p.screenshot({ path: `${process.argv[2]}/app_home_${dark}.png` });
  await p.goto('http://localhost:8123/#/belt/white'); await p.waitForTimeout(400);
  await p.screenshot({ path: `${process.argv[2]}/app_belt_${dark}.png` });
  await p.goto('http://localhost:8123/#/tech/o-goshi'); await p.waitForTimeout(1500);
  for (const [n, t] of [['a', 1500], ['b', 3500], ['c', 5000]]) { await p.waitForTimeout(t); await p.screenshot({ path: `${process.argv[2]}/app_tech_${dark}_${n}.png` }); }
  if (!dark) { await p.goto('http://localhost:8123/#/tech/ippon-seoi-nage'); await p.waitForTimeout(6000); await p.screenshot({ path: `${process.argv[2]}/app_tts.png` }); const st = await p.evaluate(() => { const pl = JUDO_APP.player(); return { clock: pl.clock, mode: pl.plan && pl.plan.mode, playing: pl.playing }; }); console.log('tts', JSON.stringify(st)); }
  await ctx.close();
}
console.log('errors', JSON.stringify(errs.slice(0, 10)));
await b.close(); srv.close();
