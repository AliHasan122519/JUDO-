// UI test of the video library section with a mocked REST endpoint and a stubbed YouTube IFrame API (no real YouTube access in CI).
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/home/user/JUDO-/android/app/src/main/assets/www', out = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(8124);
const rows = [1, 2, 3].map((i) => ({ rank: i, video_id: 'vid' + i, title: 'O-goshi tutorial ' + i + ' — شرح أوغوشي للمبتدئين', channel_title: 'Judo Channel ' + i, duration_s: 200 + i * 30, thumbnail_url: 'https://i.ytimg.com/vi/vid' + i + '/mqdefault.jpg' }));
const STUB = `window.YT={Player:function(id,o){var el=document.getElementById(id);var f=document.createElement('iframe');f.src='about:blank';f.style.background='#222';el.replaceWith(f);var self=this;this.id=o.videoId;
 this.loadVideoById=function(v){self.id=v;if(v==='vid2')setTimeout(function(){o.events.onError({data:150})},50)};this.playVideo=function(){};this.destroy=function(){f.remove()};
 setTimeout(function(){o.events.onReady({target:self});if(o.videoId==='vid2')o.events.onError({data:150});},30)}};setTimeout(function(){window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady()},10);`;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const res = {};
async function scenario(name, handler, fn) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'light' });
  await ctx.addInitScript(() => { window.JUDO_LIBRARY = { url: 'https://lib.example.test', key: 'k' }; });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await ctx.route('https://lib.example.test/**', handler);
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: STUB }));
  await ctx.route('https://i.ytimg.com/**', (r) => r.abort());
  await p.goto('http://localhost:8124/#/tech/o-goshi'); await p.waitForTimeout(1500);
  await fn(p); res[name] = { errs }; await ctx.close();
}
await scenario('ok', (r) => r.fulfill({ json: rows, headers: { 'access-control-allow-origin': '*' } }), async (p) => {
  await p.evaluate(() => JUDO_APP.player().pause());
  res.cards = await p.locator('.vcard').count();
  await p.locator('#vsec').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  await p.locator('.vcard').first().click(); await p.waitForTimeout(600);
  res.inlineBox = await p.evaluate(() => { const r = document.getElementById('ytbox').getBoundingClientRect(); return { mode: document.getElementById('ytbox').dataset.mode, ratio: +(r.width / r.height).toFixed(2), vertical: [...document.querySelectorAll('.vcard')].every((c, i, a) => !i || c.getBoundingClientRect().top > a[i - 1].getBoundingClientRect().top) }; });
  await p.screenshot({ path: out + '/vid_inline.png' });
  await p.locator('.ytbar button[data-m=mini]').click(); await p.waitForTimeout(300);
  res.mini = await p.evaluate(() => { const e = document.getElementById('ytbox'), r = e.getBoundingClientRect(); return { mode: e.dataset.mode, pos: getComputedStyle(e).position, w: Math.round(r.width), ratio: +(r.width / r.height).toFixed(2) }; });
  await p.screenshot({ path: out + '/vid_mini.png' });
  await p.locator('.ytbar button[data-m=full]').click(); await p.waitForTimeout(300);
  res.full = await p.evaluate(() => { const e = document.getElementById('ytbox'), r = e.getBoundingClientRect(); return { mode: e.dataset.mode, w: Math.round(r.width), h: Math.round(r.height), bodyClass: document.body.classList.contains('yt-full') }; });
  await p.screenshot({ path: out + '/vid_full.png' });
  await p.locator('.ytbar button[data-m=inline]').click(); await p.waitForTimeout(200);
  // an unplayable video (error 150) is hidden and a message is shown
  await p.locator('.vcard').nth(1).click(); await p.waitForTimeout(500);
  res.afterError = { cards: await p.locator('.vcard').count(), toast: await p.locator('#toast').textContent() };
});
await scenario('empty', (r) => r.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }), async (p) => { res.empty = await p.locator('#vlist').textContent(); await p.locator('#vsec').scrollIntoViewIfNeeded(); await p.screenshot({ path: out + '/vid_empty.png' }); });
await scenario('offline', (r) => r.abort(), async (p) => { res.offline = await p.locator('#vlist').textContent(); });
console.log(JSON.stringify(res, null, 1));
await b.close(); srv.close();
