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
    host.innerHTML = `<div class="ytbar"><button data-m="inline" aria-label="تصغير إلى الصفحة">▭</button><button data-m="mini" aria-label="مشغّل صغير">▁</button><button data-m="full" aria-label="تكبير إلى ملء الشاشة">⤢</button><button data-m="close" aria-label="إغلاق الفيديو">✕</button></div><div class="ytframe"><div id="ytmount"></div></div>`;
    host.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { const m = b.dataset.m; if (m === 'close') this.close(); else this.setMode(m); }));
  }
  setMode(m) {
    this.mode = m; this.host.dataset.mode = m;
    document.body.classList.toggle('yt-full', m === 'full');
    this.host.querySelectorAll('.ytbar button').forEach((b) => { b.hidden = b.dataset.m === m; });
    if (m === 'full' && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { });
    if (m !== 'full' && screen.orientation && screen.orientation.unlock) try { screen.orientation.unlock(); } catch (e) { }
  }
  async open(videoId) {
    this.host.hidden = false; this.setMode(this.mode === 'mini' ? 'mini' : 'inline');
    let YT; try { YT = await loadApi(); } catch (e) { this.cb.onError && this.cb.onError(videoId, 'offline'); return false; }
    this.current = videoId;
    if (this.player) { this.player.loadVideoById(videoId); return true; }
    this.player = new YT.Player('ytmount', {
      videoId, host: 'https://www.youtube.com',
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1, fs: 1, origin: location.origin, hl: 'ar', cc_lang_pref: 'ar' },
      events: {
        onReady: (e) => e.target.playVideo(), onStateChange: (e) => { if (e.data === 1) this.cb.onPlay && this.cb.onPlay(); if (e.data === 0) this.cb.onEnded && this.cb.onEnded(); },
        onError: (e) => this.cb.onError && this.cb.onError(this.current, e.data),
      },
    });
    return true;
  }
  close() { try { this.player && this.player.destroy(); } catch (e) { } this.player = null; this.setMode('inline'); this.host.hidden = true; const m = document.createElement('div'); m.id = 'ytmount'; this.host.querySelector('.ytframe').replaceChildren(m); this.cb.onClose && this.cb.onClose(); }
  destroy() { this.close(); }
}
