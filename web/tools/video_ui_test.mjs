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
 var pl=false;setInterval(function(){if(pl)window.__yt.t+=0.1*window.__yt.rate},100);
 this.playVideo=function(){L.push(['play']);if(window.__stuck)return;setTimeout(function(){pl=true;o.events.onStateChange({data:1})},60)};this.pauseVideo=function(){L.push(['pause']);pl=false;o.events.onStateChange({data:2})};this.seekTo=function(t){window.__yt.t=t;L.push(['seek',t])};
 this.getCurrentTime=function(){return window.__yt.t};this.mute=function(){L.push(['mute'])};
 this.getAvailablePlaybackRates=function(){return [0.25,0.5,0.75,1,1.25,1.5,2]};this.setPlaybackRate=function(r){window.__yt.rate=r;L.push(['rate',r])};
 this.destroy=function(){f.remove()};
 setTimeout(function(){if(fail(cur))o.events.onError({data:150});else o.events.onReady({target:self});},30)}};
setTimeout(function(){window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady()},10);`;

const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const res = {};
async function scenario(name, handler, fn, fail = [], init = null) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, colorScheme: 'light' });
  await ctx.addInitScript((f) => { window.JUDO_LIBRARY = { url: 'https://lib.example.test', key: 'k' }; window.__fail = f; }, fail);
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await ctx.route('https://lib.example.test/**', handler);
  await ctx.route('https://www.youtube.com/iframe_api', (r) => r.fulfill({ contentType: 'text/javascript', body: STUB }));
  await ctx.route('https://i.ytimg.com/**', (r) => r.abort());
  await p.goto('http://localhost:8124/#/tech/o-goshi'); await p.waitForTimeout(2500);
  res[name] = {}; await fn(p, res[name]); res[name].errs = errs; await ctx.close();
}
const okH = (r) => r.fulfill({ json: rows, headers: { 'access-control-allow-origin': '*' } });
const ui = (p) => p.evaluate(() => ({ ybox: !document.getElementById('ytbox').hidden, stage: !document.getElementById('stage').hidden, vsec: !!document.getElementById('vsec'), vcards: document.querySelectorAll('.vcard').length, steps: document.querySelectorAll('#steps li').length, activeStep: [...document.querySelectorAll('#steps li.on')].map((l) => l.dataset.k), cover: document.querySelector('.ytcover') ? document.querySelector('.ytcover').classList.contains('on') : null, textInBox: (() => { const r = document.getElementById('ytbox').getBoundingClientRect(); return [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && e.textContent.trim() && !document.getElementById('ytbox').contains(e) && (() => { const q = e.getBoundingClientRect(); return q.width && q.top < r.bottom && q.bottom > r.top && q.left < r.right && q.right > r.left && getComputedStyle(e).position === 'absolute'; })()).map((e) => e.textContent.trim()).slice(0, 3); })() }));
await scenario('auto', okH, async (p, r) => {
  r.ui0 = await ui(p);
  const f = await p.evaluate(() => { const i = document.querySelector('#ytbox iframe').getBoundingClientRect(), c = document.querySelector('#ytbox .ytframe').getBoundingClientRect(); return { cropTop: +(c.top - i.top).toFixed(1), cropBottom: +(i.bottom - c.bottom).toFixed(1), cropLeft: +(c.left - i.left).toFixed(1), cropRight: +(i.right - c.right).toFixed(1) }; });
  r.crop = f;
  r.calls0 = await p.evaluate(() => window.__yt.calls.map((c) => c.join(':')).slice(1, 8));
  // the cut (130..210) is played once: when the video reaches its end it is paused, never sought back
  await p.evaluate(() => { window.__yt.calls.length = 0; window.__yt.t = 209.9; }); await p.waitForTimeout(900);
  r.atEnd = await p.evaluate(() => window.__yt.calls.map((c) => c.join(':')));
  r.noLoop = !r.atEnd.some((c) => c.startsWith('seek:130')) && r.atEnd.includes('pause');
  await p.evaluate(() => JUDO_APP.player().seekPass(2)); await p.waitForTimeout(300); r.stepAfterSeek = (await ui(p)).activeStep;
  await p.evaluate(() => JUDO_APP.player().seekPass(3)); await p.waitForTimeout(1500); r.lastRate = await p.evaluate(() => window.__yt.rate);
  await p.evaluate(() => JUDO_APP.player().pause()); await p.waitForTimeout(1300); r.coverAfterPause = (await ui(p)).cover;
  await p.screenshot({ path: out + '/vid_auto.png' });
  await p.locator('.ytbar button[data-m=full]').click(); await p.waitForTimeout(300);
  r.full = await p.evaluate(() => ({ mode: document.getElementById('ytbox').dataset.mode, body: document.body.classList.contains('yt-full') }));
});
await scenario('stuck', okH, async (p, r) => {
  // autoplay blocked on the first try: the app must retry play() and only then start the narration
  r.calls = await p.evaluate(() => window.__yt.calls.filter((c) => c[0] === 'play').length);
  r.playingAtStart = await p.evaluate(() => JUDO_APP.player().playing);
  await p.waitForTimeout(3500);
  r.playingLater = await p.evaluate(() => JUDO_APP.player().playing); r.clockLater = await p.evaluate(() => +JUDO_APP.player().clock.toFixed(1)); r.videoT = await p.evaluate(() => +window.__yt.t.toFixed(1));
}, [], () => { window.__stuck = true; setTimeout(() => { window.__stuck = false; }, 2500); });
await scenario('failover', okH, async (p, r) => { r.ui = await ui(p); r.created = await p.evaluate(() => window.__yt.calls.filter((c) => /^(create|cue)/.test(c[0])).map((c) => c.slice(0, 2).join(':'))); r.bad = await p.evaluate(() => localStorage.getItem('judo.vbad')); }, ['vid1']);
await scenario('allfail', okH, async (p, r) => { r.ui = await ui(p); }, ['vid1', 'vid2', 'vid3']);
await scenario('empty', (rt) => rt.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }), async (p, r) => { r.ui = await ui(p); });
await scenario('offline', (rt) => rt.abort(), async (p, r) => { r.ui = await ui(p); });
console.log(JSON.stringify(res, null, 1)); await b.close(); srv.close();
