import { Stage } from './engine/stage.js';
import { TECHS, BELTS } from './data/techniques.js';
import { AudioEngine } from './audio.js';
import { Player } from './player.js';
import { fetchVideos, markBad, notBad, fmtDur } from './videolib.js';
import { YtBox } from './ytplayer.js';

const $app = document.getElementById('app');
const KEY = 'judo.settings', DONE = 'judo.done';
const DEF = { theme: 'auto' };
// Everything else is automatic (no user options): short Arabic narration, effects, calm ambience, hand/foot markers, autoplay.
const FIXED = { narr: 'short', commentary: true, fx: true, music: true, markers: true, labels: false, autoplay: true, voice: true };
const load = (k, d) => { try { return Object.assign(Array.isArray(d) ? [] : {}, d, JSON.parse(localStorage.getItem(k) || 'null') || (Array.isArray(d) ? [] : {})); } catch (e) { return d; } };
let settings = Object.assign(load(KEY, DEF), FIXED); let done = new Set(JSON.parse(localStorage.getItem(DONE) || '[]'));
const save = () => { localStorage.setItem(KEY, JSON.stringify(settings)); localStorage.setItem(DONE, JSON.stringify([...done])); };
const byBelt = (b) => TECHS.filter((t) => t.belt === b);
const byId = Object.fromEntries(TECHS.map((t) => [t.id, t]));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const AR_NUM = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

// ---- theme ----
const mq = window.matchMedia('(prefers-color-scheme: dark)');
const isDark = () => settings.theme === 'dark' || (settings.theme === 'auto' && mq.matches);
function applyTheme() { document.documentElement.dataset.theme = isDark() ? 'dark' : 'light'; stage && stage.setTheme(isDark()); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = isDark() ? '#0d1117' : '#f4f6f8'; }
mq.addEventListener && mq.addEventListener('change', () => applyTheme());

// ---- speech fallback (Android TextToSpeech bridge, else Web Speech) ----
const tts = {
  speak(text) { try { if (window.AndroidTTS) { window.AndroidTTS.speak(text, 1.0); return; } if ('speechSynthesis' in window) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'ar-SA'; u.rate = 1.0; speechSynthesis.speak(u); } } catch (e) { } },
  stop() { try { if (window.AndroidTTS) window.AndroidTTS.stop(); else if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { } },
};

const audio = new AudioEngine();
let stage = null, player = null, cur = null, raf = 0, last = 0, videoMap = {};
fetch('videos/manifest.json').then((r) => (r.ok ? r.json() : {})).then((j) => { videoMap = j || {}; }).catch(() => { });

function ensureStage() {
  if (stage) return;
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
  stage = new Stage(cv, { dark: isDark() });
  stage.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  player = new Player({ stage, audio, tts, onState: onPlayerState });
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, d: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; stage.cam.user.yaw -= dx * 0.4; stage.cam.user.pitch += dy * 0.3; });
  cv.addEventListener('pointerup', () => { drag = null; }); cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); stage.cam.user.zoom = Math.min(2, Math.max(0.5, stage.cam.user.zoom * (1 + e.deltaY * 0.001))); }, { passive: false });
  cv.addEventListener('dblclick', () => { Object.assign(stage.cam.user, { yaw: 0, pitch: 0, zoom: 1 }); });
  window.addEventListener('resize', () => stage.resize());
}

// ---- routing ----
const route = () => { const h = location.hash.replace(/^#\/?/, '').split('/'); return { name: h[0] || 'home', id: h[1] }; };
const go = (h) => { location.hash = h; };
window.addEventListener('hashchange', render);

let ybox = null;
function leaveTech() { if (ybox) { ybox.destroy(); ybox = null; } document.body.classList.remove('yt-full', 'real-video'); currentVid = null; cancelAnimationFrame(raf); raf = 0; if (player) player.stop(); audio.ambient(false); audio.stopVoice(); cur = null; }

function render() {
  const r = route(); leaveTech();
  if (r.name === 'belt' && BELTS.find((b) => b.id === r.id)) return screenBelt(r.id);
  if (r.name === 'tech' && byId[r.id]) return screenTech(byId[r.id]);
  if (r.name === 'settings') return screenSettings();
  screenHome();
}

const bar = (title, back) => `<div class="bar">${back ? `<button class="ibtn" data-go="${back}" aria-label="رجوع">›</button>` : ''}<h1>${title}</h1><button class="ibtn" data-go="#/settings" aria-label="الإعدادات">⚙</button></div>`;
function wire(root) { root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { audio.ensure(); settings.fx && audio.click(); go(b.dataset.go); })); }

function screenHome() {
  const next = TECHS.find((t) => !done.has(t.id)) || TECHS[0];
  $app.innerHTML = `<main class="screen">${bar('جودو')}
  <div class="hero"><b>Judo</b><span>${AR_NUM(TECHS.length)} حركة مرتبة حسب الأحزمة، بشرح صوتي عربي، وفيديو حقيقي من يوتيوب بسرعة تلقائية تبطؤ عند الحركة المهمّة.</span></div>
  <button class="belt" data-go="#/tech/${next.id}" aria-label="تابع التعلّم: ${esc(next.ar)}"><span class="num">▶</span><span class="t"><b>تابع التعلّم</b><small>${esc(next.ar)}</small></span></button>
  <ul class="list">${BELTS.map((b) => { const l = byBelt(b.id), d = l.filter((t) => done.has(t.id)).length; return `<li><button class="belt" data-go="#/belt/${b.id}" aria-label="${b.ar}، ${AR_NUM(l.length)} حركة، أنجزت ${AR_NUM(d)}"><span class="beltbar" style="background:${b.color}"></span><span class="t"><b>${b.ar}</b><small>${AR_NUM(l.length)} حركة</small></span><span class="pill">${AR_NUM(d)}/${AR_NUM(l.length)}</span></button></li>`; }).join('')}</ul>
  <p class="note">الصوت يعمل وحده، فيمكن استخدام التطبيق دون النظر إلى الشاشة. عند عدم توفر فيديو موثوق تُعرض رسوم ثلاثية الأبعاد مولّدة داخل التطبيق.</p></main>`;
  wire($app); window.scrollTo(0, 0);
}
function screenBelt(id) {
  const b = BELTS.find((x) => x.id === id), l = byBelt(id);
  $app.innerHTML = `<main class="screen">${bar(b.ar, '#/')}<ul class="list">${l.map((t, i) => `<li><button class="item ${done.has(t.id) ? 'done' : ''}" data-go="#/tech/${t.id}" aria-label="${AR_NUM(i + 1)}. ${esc(t.ar)}${done.has(t.id) ? '، تمّت' : ''}"><span class="num">${done.has(t.id) ? '✓' : AR_NUM(i + 1)}</span><span class="t"><b>${esc(t.ar)}</b><small>${esc(t.jp)}</small></span></button></li>`).join('')}</ul></main>`;
  wire($app); window.scrollTo(0, 0);
}

const SEG = (id, label, opts, val) => `<div class="row"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button aria-pressed="${val === v}" data-seg="${id}" data-v="${v}">${t}</button>`).join('')}</div></div>`;
function screenSettings() {
  $app.innerHTML = `<main class="screen"><div class="bar"><button class="ibtn" data-back aria-label="رجوع">›</button><h1>الإعدادات</h1></div><div class="sect">
  ${SEG('theme', 'المظهر', [['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']], settings.theme)}</div>
  <p class="note">كل شيء آخر تلقائي: يختار التطبيق سرعة الفيديو بحسب كلام الشرح (أبطأ عند تحديد منطقة من الجسم، وأبطأ ما يمكن عند الرمي)، ويشغّل الشرح العربي والمؤثرات والأجواء الهادئة وعلامات اليد (أحمر) والقدم (أصفر) دون أي خيارات.</p>
  <p class="note">الفيديوهات تُعرض عبر مشغّل يوتيوب الرسمي بلا صوت، ولا يُنزَّل أي فيديو ولا يُعاد رفعه. الخط: Cairo (رخصة OFL). المؤثرات: SFXMint (CC0) ومؤثرات مولّدة داخل التطبيق.</p></main>`;
  $app.querySelector('[data-back]').onclick = () => history.back();
  $app.querySelectorAll('[data-seg]').forEach((b) => b.onclick = () => { settings[b.dataset.seg] = b.dataset.v; save(); applyTheme(); screenSettings(); });
}

// ---- technique screen: real video (official YouTube player, silent) driven automatically; 3D animation only as fallback ----
function screenTech(t) {
  ensureStage(); cur = t; lastRes = null;
  const l = byBelt(t.belt), i = l.indexOf(t), next = l[i + 1], prev = l[i - 1];
  const belt = BELTS.find((b) => b.id === t.belt);
  $app.innerHTML = `<main class="screen">${bar(esc(t.ar), '#/belt/' + t.belt)}
  <div class="ytbox" id="ytbox" hidden></div>
  <div class="stage" id="stage"><div class="loading" id="ld" role="status" aria-label="جارٍ التحضير"><span class="spin"></span></div></div>
  <div class="stagebar"><span class="sp" id="sp" aria-live="off"></span></div>
  <div class="prog" aria-hidden="true"><i id="pg"></i></div>
  <div class="cap" id="cap" aria-hidden="true"></div>
  <div class="legend" aria-hidden="true"><span><i style="border-color:var(--red)"></i>اليد</span><span><i style="border-color:var(--yellow)"></i>القدم</span></div>
  <div class="ctl"><button class="ibtn" id="rs" aria-label="إعادة من البداية">↺</button><button class="ibtn play" id="pl" aria-label="تشغيل">▶</button><button class="ibtn" id="nx" aria-label="الحركة التالية" ${next ? '' : 'disabled'}>⏭</button></div>
  <div class="sect"><h2>${esc(t.jp)} — ${belt.ar}، الحركة ${AR_NUM(i + 1)} من ${AR_NUM(l.length)}</h2><ol>${t.narr.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>
  <section class="sect" id="vsec" aria-labelledby="vh"><h2 id="vh">فيديوهات تعليمية من يوتيوب</h2><div id="vlist" class="vlist" aria-live="polite"><p class="note">جارٍ تحميل الفيديوهات…</p></div></section>
  <div class="nav">${prev ? `<button data-go="#/tech/${prev.id}">‹ ${esc(prev.ar.split(' — ')[0])}</button>` : '<span style="flex:1"></span>'}${next ? `<button data-go="#/tech/${next.id}">${esc(next.ar.split(' — ')[0])} ›</button>` : ''}</div></main>`;
  wire($app); window.scrollTo(0, 0);
  const host = $app.querySelector('#stage'); host.prepend(stage.canvas); stage.setTechnique(t); stage.resize(); applyTheme();
  player.video = null; player.setDriver(null);
  ybox = new YtBox($app.querySelector('#ytbox'), {
    onError: (id, code) => { if (typeof code !== 'number') return; markBad(id); if (id === currentVid) onVideoFailed(t, id); },
    onClose: () => { },
  });
  const vm = videoMap[t.id];
  if (vm && vm.file) { const el = document.createElement('video'); el.muted = true; el.playsInline = true; el.setAttribute('aria-hidden', 'true'); el.src = 'videos/' + vm.file; el.style.cssText = 'position:absolute;inset:0'; host.insertBefore(el, host.firstChild.nextSibling); stage.canvas.style.visibility = 'hidden'; player.video = { el, start: vm.start || 0, end: vm.end || 1e9 }; }
  else stage.canvas.style.visibility = '';
  const $pl = $app.querySelector('#pl');
  $pl.onclick = () => { audio.ensure(); if (player.playing) player.pause(); else { startAmbient(); player.play(); } syncBtn(); };
  $app.querySelector('#rs').onclick = () => { audio.ensure(); player.stop(); player.restartState(); startAmbient(); player.play(); syncBtn(); };
  $app.querySelector('#nx').onclick = () => next && go('#/tech/' + next.id);
  prepare(settings.autoplay);
}
const startAmbient = () => { if (settings.music) audio.ambient(true); };
let lastRes = null, currentVid = null;
async function prepare(play) {
  const t = cur; const ld = document.getElementById('ld');
  audio.preloadSfx();
  const [plan, res] = await Promise.all([player.load(t, settings), player.video ? Promise.resolve({ state: 'ok', rows: [] }) : fetchVideos(t.id)]);
  if (!plan || cur !== t) return;
  lastRes = res;
  if (!player.video) await useVideo(t, 0);
  if (cur !== t) return;
  renderVideos(t);
  if (ld) ld.remove();
  last = performance.now(); loop();
  if (play) { startAmbient(); await player.play(); }
  syncBtn();
}
const usable = () => ((lastRes && lastRes.rows) || []).filter((r) => notBad(r.video_id));
function showMode(video) {
  const st = document.getElementById('stage'), yb = document.getElementById('ytbox'); if (!st || !yb) return;
  st.hidden = !!video; yb.hidden = !video; document.body.classList.toggle('real-video', !!video);
}
// Try the stored videos in rank order until one opens in the official player; otherwise fall back to the 3D animation.
async function useVideo(t, from = 0, only = false) {
  const rows = usable();
  for (let i = from; i < rows.length; i++) {
    if (cur !== t) return false;
    const r = rows[i];
    const ok = await ybox.open(r.video_id, { start: r.start_s || 0, end: r.end_s || 0, muted: true, auto: true });
    if (cur !== t) return false;
    if (ok) { currentVid = r.video_id; player.setDriver(ybox.driver); showMode(true); return true; }
    if (only) break;
  }
  currentVid = null; player.setDriver(null); try { ybox.close(); } catch (e) { } showMode(false); return false;
}
// a video that fails while the player is up is hidden and the next one is used automatically
async function onVideoFailed(t, id) {
  if (cur !== t) return; markBad(id); toast('هذا الفيديو غير متاح، تم استبداله تلقائيًا');
  const was = player.playing; player.stop(); player.restartState();
  await useVideo(t, 0); if (cur !== t) return; renderVideos(t);
  if (was) { startAmbient(); await player.play(); } syncBtn();
}
async function switchTo(t, id) {
  const idx = usable().findIndex((r) => r.video_id === id); if (idx < 0) return;
  audio.ensure(); player.stop(); player.restartState();
  const ok = await useVideo(t, idx, true);
  if (!ok && cur === t) { toast('هذا الفيديو غير متاح، تم إخفاؤه'); markBad(id); await useVideo(t, 0); }
  if (cur !== t) return; renderVideos(t);
  startAmbient(); await player.play(); syncBtn();
  document.getElementById('ytbox').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function syncBtn() { const b = document.getElementById('pl'); if (!b) return; b.textContent = player.playing ? '❚❚' : '▶'; b.setAttribute('aria-label', player.playing ? 'إيقاف مؤقت' : 'تشغيل'); }
function onPlayerState(s) {
  syncBtn();
  if (s === 'done' && cur) {
    done.add(cur.id); save(); audio.ambient(false);
    if (settings.autoplay) { const l = byBelt(cur.belt); const nx = l[l.indexOf(cur) + 1]; if (nx) setTimeout(() => { if (cur && !player.playing) go('#/tech/' + nx.id); }, 700); }
  }
}
function loop() {
  cancelAnimationFrame(raf);
  const step = (now) => {
    if (!cur) return; const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const info = player.tick(dt, 0);
    if (info) paint(info);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
function paint(info) {
  const sp = document.getElementById('sp'); if (sp) { const x = info.speed ? `×${info.speed.toFixed(info.speed < 1 ? 2 : 1)}  ${info.passName}` : ''; if (sp.textContent !== x) sp.textContent = x; }
  const cap = document.getElementById('cap'); if (cap && cap.textContent !== info.text) cap.textContent = info.text;
  const pg = document.getElementById('pg'); if (pg) pg.style.width = (100 * info.t / info.total) + '%';
}
document.addEventListener('visibilitychange', () => { if (document.hidden && player && player.playing) { player.pause(); syncBtn(); } });

// ---- the stored list (server-curated top 5) ----
function renderVideos(t) {
  const list = document.getElementById('vlist'); if (!list || cur !== t) return;
  const res = lastRes || { state: 'offline', rows: [] };
  const MSG = {
    unconfigured: 'مكتبة الفيديو غير مفعّلة بعد. تُعرض رسوم ثلاثية الأبعاد بدلًا منها.',
    offline: 'تعذّر تحميل الفيديوهات. تحقق من الاتصال بالإنترنت. تُعرض رسوم ثلاثية الأبعاد بدلًا منها.',
    empty: 'لا يتوفر فيديو تعليمي موثوق لهذه الحركة حاليًا، فتُعرض رسوم ثلاثية الأبعاد. تُحدَّث المكتبة تلقائيًا كل ٢٤ ساعة.',
  };
  const rows = usable();
  if (!rows.length) { list.innerHTML = `<p class="note">${res.state === 'ok' ? MSG.empty : (MSG[res.state] || MSG.empty)}</p>${res.state === 'offline' ? '<button class="btn" id="vretry">إعادة المحاولة</button>' : ''}`; const rb = document.getElementById('vretry'); if (rb) rb.onclick = async () => { list.innerHTML = '<p class="note">جارٍ تحميل الفيديوهات…</p>'; lastRes = await fetchVideos(t.id); if (cur !== t) return; await useVideo(t, 0); renderVideos(t); }; return; }
  list.innerHTML = rows.map((r) => `<button class="vcard${r.video_id === currentVid ? ' on' : ''}" data-v="${esc(r.video_id)}" aria-label="تشغيل: ${esc(r.title)}، ${esc(r.channel_title)}، ${fmtDur(r.duration_s)}"><span class="vthumb"><img src="${esc(r.thumbnail_url)}" alt="" loading="lazy"></span><span class="vmeta"><b>${esc(r.title)}</b><small>${esc(r.channel_title)} · ${fmtDur(r.duration_s)}</small></span></button>`).join('') + (res.stale ? '<p class="note">تُعرض آخر قائمة محفوظة (لا يوجد اتصال).</p>' : '');
  list.querySelectorAll('.vcard').forEach((b) => b.onclick = () => switchTo(t, b.dataset.v));
}
let toastT = 0;
function toast(msg) { let d = document.getElementById('toast'); if (!d) { d = document.createElement('div'); d.id = 'toast'; d.setAttribute('role', 'status'); document.body.appendChild(d); } d.textContent = msg; d.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => d.classList.remove('on'), 3500); }
window.JUDO_APP = { ybox: () => ybox, player: () => player, go, settings: () => settings, TECHS };
applyTheme(); render();
