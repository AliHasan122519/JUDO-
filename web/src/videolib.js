import { LIBRARY_URL, LIBRARY_KEY } from './config.js';
const TTL = 24 * 3600e3;
const ck = (id) => 'judo.vl.' + id;
const readCache = (id) => { try { return JSON.parse(localStorage.getItem(ck(id)) || 'null'); } catch (e) { return null; } };

// -> {state:'ok'|'empty'|'offline'|'unconfigured', rows:[{rank,video_id,title,channel_title,duration_s,thumbnail_url}], stale:boolean}
export async function fetchVideos(techId) {
  if (!LIBRARY_URL || !LIBRARY_KEY) return { state: 'unconfigured', rows: [] };
  const c = readCache(techId);
  if (c && Date.now() - c.t < TTL) return { state: c.rows.length ? 'ok' : 'empty', rows: c.rows, stale: false };
  try {
    const url = `${LIBRARY_URL}/rest/v1/technique_video_list?technique_id=eq.${encodeURIComponent(techId)}&select=rank,video_id,title,channel_title,duration_s,thumbnail_url&order=rank.asc`;
    const r = await fetch(url, { headers: { apikey: LIBRARY_KEY, Authorization: 'Bearer ' + LIBRARY_KEY, accept: 'application/json' } });
    if (!r.ok) throw new Error('http ' + r.status);
    const rows = await r.json();
    localStorage.setItem(ck(techId), JSON.stringify({ t: Date.now(), rows }));
    return { state: rows.length ? 'ok' : 'empty', rows, stale: false };
  } catch (e) {
    if (c) return { state: c.rows.length ? 'ok' : 'empty', rows: c.rows, stale: true };   // offline: show the last known list
    return { state: 'offline', rows: [] };
  }
}
// Videos that failed to play on this device are hidden locally for a day (the server re-validates them every 24h).
const bad = () => { try { return JSON.parse(localStorage.getItem('judo.vbad') || '{}'); } catch (e) { return {}; } };
export const markBad = (id) => { const b = bad(); b[id] = Date.now(); localStorage.setItem('judo.vbad', JSON.stringify(b)); };
export const notBad = (id) => { const t = bad()[id]; return !t || Date.now() - t > TTL; };
export const fmtDur = (s) => { const m = Math.floor(s / 60), x = s % 60; return `${m}:${String(x).padStart(2, '0')}`; };
