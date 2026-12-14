// Render stills of a technique at given times/cameras with headless Chromium.  usage: node tools/shots.mjs <id> <t1,t2,..> <yaw,pitch,dist,fov,focus> [outprefix]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = process.env.DEVROOT || '/tmp/claude-0/s/264632206102/scratchpad/dev';
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(d); } }); }).listen(0);
const port = srv.address().port;
const [id, times, cam, prefix = 'shot'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-gl=angle', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 900, height: 600 } });
pg.on('console', (m) => console.log('[page]', m.text())); pg.on('pageerror', (e) => console.log('[err]', e.message));
await pg.goto(`http://localhost:${port}/`);
const [yaw, pitch, dist, fov, focus = 'pair', dark = '0'] = (cam || '30,18,4,45,pair').split(',');
const outs = await pg.evaluate(async ({ id, times, yaw, pitch, dist, fov, focus, dark }) => {
  const { Stage, TECHS } = window.JUDO_DEV; const canvas = document.getElementById('c');
  const st = new Stage(canvas, { dark: dark === '1' }); const t = TECHS.find((x) => x.id === id); st.setTechnique(t);
  st.setCameraTarget({ yaw: +yaw, pitch: +pitch, dist: +dist, fov: +fov, focus }); st.snapCamera();
  const res = [];
  for (const tt of times.split(',').map(Number)) { for (let i = 0; i < 3; i++) st.frame(tt, 1 / 30, { tAnim: tt }); res.push(canvas.toDataURL('image/png')); }
  return res;
}, { id, times, yaw, pitch, dist, fov, focus, dark });
outs.forEach((d, i) => fs.writeFileSync(`${process.env.SHOTDIR || '/tmp/claude-0/s/264632206102/scratchpad'}/${prefix}_${i}.png`, Buffer.from(d.split(',')[1], 'base64')));
console.log('wrote', outs.length); await b.close(); srv.close();
