// Official YouTube IFrame player, shown 16:9 like YouTube: inline (in the page), expanded (full screen) or mini (floating).
let apiPromise = null;
function loadApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev && prev(); res(window.YT); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { apiPromise = null; rej(new Error('offline')); };
    document.head.appendChild(s);
  });
  return apiPromise;
}
export class YtBox {
  constructor(host, { onError, onEnded, onClose, onPlay } = {}) {
    this.host = host; this.cb = { onError, onEnded, onClose, onPlay }; this.mode = 'inline'; this.player = null;
    host.innerHTML = `<div class="ytbar"><button data-m="inline" aria-label="تصغير إلى الصفحة">▭</button><button data-m="mini" aria-label="مشغّل صغير">▁</button><button data-m="full" aria-label="تكبير إلى ملء الشاشة">⤢</button><button data-m="close" aria-label="إغلاق الفيديو">✕</button></div><div class="ytframe"><div class="ytclip"><div id="ytmount"></div></div><div class="ytcover" aria-hidden="true"><span>\u67d4</span></div></div>`;
    host.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const m = b.dataset.m; if (m === 'close') this.close(); else this.setMode(m); }));
  }
  setMode(m) {
    this.mode = m; this.host.dataset.mode = m;
    document.body.classList.toggle('yt-full', m === 'full');
    this.host.querySelectorAll('.ytbar button').forEach((b) => { b.hidden = b.dataset.m === m; });
    if (m === 'full' && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { });
    if (m !== 'full' && screen.orientation && screen.orientation.unlock) try { screen.orientation.unlock(); } catch (e) { }
  }
  // Opens a video in the official player. Resolves true when it is ready to play, false when it cannot be shown (error / offline / timeout).
  // opts: {start, end, muted, auto}: auto = remote-controlled by the app (no YouTube controls, silent, touches do not reach the iframe)
  open(videoId, opts = {}) {
    this.host.hidden = false; this.host.classList.toggle('auto', !!opts.auto); this.setMode(this.mode === 'mini' ? 'mini' : 'inline');
    this.opts = opts; this.current = videoId; this.ready = false; this.state = -2;
    return new Promise(async (resolve) => {
      let YT; try { YT = await loadApi(); } catch (e) { this.cb.onError && this.cb.onError(videoId, 'offline'); return resolve(false); }
      let settled = false; const done = (ok, code) => { if (settled) return; settled = true; clearTimeout(tm); if (!ok) this.cb.onError && this.cb.onError(videoId, code); resolve(ok); };
      const tm = setTimeout(() => done(false, 'timeout'), 15000);
      this._settle = done;
      const start = Math.max(0, opts.start || 0);
      if (this.player && this.player.loadVideoById) {
        this.player.cueVideoById({ videoId, startSeconds: start });
        this.ready = true; return done(true);
      }
      this.player = new YT.Player('ytmount', {
        videoId, host: 'https://www.youtube.com',
        playerVars: { playsinline: 1, rel: 0, showinfo: 0, color: 'white', modestbranding: 1, fs: opts.auto ? 0 : 1, origin: location.origin, hl: 'ar', cc_lang_pref: 'ar', start,
          controls: opts.auto ? 0 : 1, disablekb: opts.auto ? 1 : 0, iv_load_policy: 3, cc_load_policy: 0, mute: opts.muted ? 1 : 0 },
        events: {
          onReady: (e) => { this.ready = true; if (opts.muted) e.target.mute(); if (!opts.auto) e.target.playVideo(); done(true); },
          onStateChange: (e) => { this.state = e.data; if (e.data === 1) this.cb.onPlay && this.cb.onPlay(); if (e.data === 0) this.cb.onEnded && this.cb.onEnded(); },
          onError: (e) => { if (!settled) done(false, e.data); else this.cb.onError && this.cb.onError(this.current, e.data); },
        },
      });
    });
  }
  // ---- remote control used by the Player (the app decides speed and position; the video stays silent) ----
  get driver() {
    const pl = () => this.player; const ok = () => pl() && this.ready;
    return {
      play: () => { try { ok() && pl().playVideo(); } catch (e) { } },
      pause: () => { try { ok() && pl().pauseVideo(); } catch (e) { } },
      seek: (t) => { try { ok() && pl().seekTo(t, true); } catch (e) { } },
      time: () => { try { return ok() ? pl().getCurrentTime() : 0; } catch (e) { return 0; } },
      setRate: (r) => { try { if (!ok()) return 1; const av = pl().getAvailablePlaybackRates ? pl().getAvailablePlaybackRates() : []; const x = av && av.length ? av.reduce((b, v) => (Math.abs(v - r) < Math.abs(b - r) ? v : b), av[0]) : r; pl().setPlaybackRate(x); return x; } catch (e) { return 1; } },
      mute: () => { try { ok() && pl().mute(); } catch (e) { } },
      state: () => (ok() ? this.state : -2),
      cover: (on) => this.cover(on),
      segment: () => ({ start: this.opts ? this.opts.start || 0 : 0, end: this.opts ? this.opts.end || 0 : 0 }),
    };
  }
  // our own opaque curtain (no text): hides YouTube's pause / end-of-video panels (title, channel, subscribe, suggestions)
  cover(on) { const c = this.host.querySelector('.ytcover'); if (c) c.classList.toggle('on', !!on); }
  close() { try { this.player && this.player.destroy(); } catch (e) { } this.player = null; this.ready = false; this.setMode('inline'); this.host.hidden = true; const m = document.createElement('div'); m.id = 'ytmount'; this.host.querySelector('.ytclip').replaceChildren(m); this.cover(false); this.cb.onClose && this.cb.onClose(); }
  destroy() { this.close(); }
}
