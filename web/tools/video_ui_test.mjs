// UI test of the video library section with a mocked REST endpoint and a stubbed YouTube IFrame API (no real YouTube access in CI).
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = '/home/user/JUDO-/android/app/src/main/assets/www', out = process.argv[2];
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json' };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r); }).listen(8124);
const mk = (i, extra = {}) => ({ rank: i, video_id: 'vid' + i, title: 'O-goshi tutorial ' + i, channel_title: 'Judo Channel ' + i, duration_s: 200 + i * 30, thumbnail_url: 'https://i.ytimg.com/vi/vid' + i + '/mqdefault.jpg', start_s: null, end_s: null, ...extra });
const rows = [mk(1, { start_s: 130, end_s: 210 }), mk(2), mk(3)];
// stubbed IFrame API: records every call so the test can check what the app commands (seek, mute, speed, play/pause)
const STUB = `window.__yt={calls:[],rate:1,t:0};
window.YT={Player:function(id,o){var el=document.getElementById(id);var f=document.createElement('iframe');f.src='about:blank';f.style.background='#222';el.replaceWith(f);var self=this,L=window.__yt.calls,cur=o.videoId;
 var fail=function(v){return (window.__fail||[]).indexOf(v)>=0};
 L.push(['create',cur,JSON.stringify(o.playerVars)]);
 this.cueVideoById=function(a){cur=a.videoId;L.push(['cue',cur,a.startSeconds]);if(fail(cur))setTimeout(function(){o.events.onError({data:150})},40)};
 this.loadVideoById=this.cueVideoById;
 this.playVideo=function(){L.push(['play'])};this.pauseVideo=function(){L.push(['pause'])};this.seekTo=function(t){window.__yt.t=t;L.push(['seek',t])};
 this.getCurrentTime=function(){return window.__yt.t};this.mute=function(){L.push(['mute'])};
 this.getAvailablePlaybackRates=function(){return [0.25,0.5,0.75,1,1.25,1.5,2]};this.setPlaybackRate=function(r){window.__yt.rate=r;L.push(['rate',r])};
 this.destroy=function(){f.remove()};
 setTimeout(function(){if(fail(cur))o.events.onError({data:150});else o.events.onReady({target:self});},30)}};
setTimeout(function(){window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady()},10);`;
const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const res = {};
async function scenario(name, handler, fn, fail = []) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'light' });
  await ctx.addInitScript((f) => { window.JUDO_LIBRARY = { url: 'https://lib.example.test', key: 'k' }; window.__fail = f; }, fail);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await ctx.route('https://lib.example.test/**', handler);
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: STUB }));
  await ctx.route('https://i.ytimg.com/**', (r) => r.abort());
  await p.goto('http://localhost:8124/#/tech/o-goshi'); await p.waitForTimeout(2500);
  await fn(p); res[name] = { ...(res[name] || {}), errs }; await ctx.close();
}
const okH = (r) => r.fulfill({ json: rows, headers: { 'access-control-allow-origin': '*' } });
const mode = (p) => p.evaluate(() => ({ ybox: !document.getElementById('ytbox').hidden, stage: !document.getElementById('stage').hidden, cards: document.querySelectorAll('.vcard').length, on: [...document.querySelectorAll('.vcard.on')].map((c) => c.dataset.v), sp: document.getElementById('sp').textContent }));
await scenario('auto', okH, async (p) => {
  res.auto = { mode1: await mode(p) };
  res.auto.tempo = await p.evaluate(() => JUDO_APP.player().plan.tempo.events.map((e) => [+e.t.toFixed(1), e.rate, e.kind]));
  res.auto.cues = await p.evaluate(() => JUDO_APP.player().plan.tempo.cues.map((e) => [+e.t.toFixed(1), e.type]));
  res.auto.calls0 = await p.evaluate(() => window.__yt.calls.map((c) => c.join(':')).slice(0, 9));
  res.auto.vars = await p.evaluate(() => JSON.parse(window.__yt.calls[0][2]));
  res.auto.iframePointer = await p.evaluate(() => getComputedStyle(document.querySelector('#ytbox iframe')).pointerEvents);
  // jump to the last narration section: the throw must be played in slow motion
  await p.evaluate(() => JUDO_APP.player().seekPass(3)); await p.waitForTimeout(1500);
  res.auto.lastRate = await p.evaluate(() => window.__yt.rate); res.auto.sp = await p.evaluate(() => document.getElementById('sp').textContent);
  // pause pauses the video; the segment (130..210) is kept by looping
  await p.evaluate(() => { window.__yt.calls.length = 0; JUDO_APP.player().pause(); }); res.auto.pauseCall = await p.evaluate(() => window.__yt.calls.map((c) => c[0]));
  await p.screenshot({ path: out + '/vid_auto.png' });
  // ordinary text must not sit over the video
  res.auto.overlayText = await p.evaluate(() => { const r = document.getElementById('ytbox').getBoundingClientRect(); return [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && e.textContent.trim() && !document.getElementById('ytbox').contains(e) && (() => { const q = e.getBoundingClientRect(); return q.width && q.top < r.bottom && q.bottom > r.top && q.left < r.right && q.right > r.left && getComputedStyle(e).position !== 'static' && e.closest('.bar') === null; })()).map((e) => e.textContent.trim().slice(0, 20)); });
  // tapping another card switches the video and restarts the narration
  await p.locator('#vsec').scrollIntoViewIfNeeded(); await p.locator('.vcard').nth(2).click(); await p.waitForTimeout(800);
  res.auto.afterSwitch = await mode(p); res.auto.cueCalls = await p.evaluate(() => window.__yt.calls.map((c) => c.join(':')).filter((c) => /^cue/.test(c)));
  res.auto.vertical = await p.evaluate(() => [...document.querySelectorAll('.vcard')].every((c, i, a) => !i || c.getBoundingClientRect().top > a[i - 1].getBoundingClientRect().top));
  res.auto.ratio = await p.evaluate(() => { const r = document.getElementById('ytbox').getBoundingClientRect(); return +(r.width / r.height).toFixed(2); });
  await p.locator('.ytbar button[data-m=mini]').click(); await p.waitForTimeout(300);
  res.auto.mini = await p.evaluate(() => { const e = document.getElementById('ytbox'); return { mode: e.dataset.mode, pos: getComputedStyle(e).position }; });
  await p.locator('.ytbar button[data-m=full]').click(); await p.waitForTimeout(300);
  res.auto.full = await p.evaluate(() => ({ mode: document.getElementById('ytbox').dataset.mode, body: document.body.classList.contains('yt-full') }));
});
// first video unplayable (error 150) -> the next one is used automatically, nothing for the user to do
await scenario('failover', okH, async (p) => { res.failover = { mode: await mode(p), bad: await p.evaluate(() => localStorage.getItem('judo.vbad')) }; }, ['vid1']);
// every video unplayable -> falls back to the 3D animation with a message
await scenario('allfail', okH, async (p) => { res.allfail = { mode: await mode(p), msg: await p.locator('#vlist').textContent() }; }, ['vid1', 'vid2', 'vid3']);
await scenario('empty', (r) => r.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }), async (p) => { res.empty = { mode: await mode(p), msg: await p.locator('#vlist').textContent() }; await p.screenshot({ path: out + '/vid_empty.png' }); });
await scenario('offline', (r) => r.abort(), async (p) => { res.offline = { mode: await mode(p), msg: await p.locator('#vlist').textContent() }; });
console.log(JSON.stringify(res, null, 1));
await b.close(); srv.close();
