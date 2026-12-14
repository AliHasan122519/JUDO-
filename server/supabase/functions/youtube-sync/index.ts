// Supabase Edge Function: youtube-sync. Triggered hourly by pg_cron (see migrations/0002). Needs the secret YOUTUBE_API_KEY.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { runSync, makeYouTube } from './core.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const must = <T,>(r: { data: T | null; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as T; };

const repo = {
  async listTechniques() {
    const d = must(await db.from('techniques').select('id,name_ro,name_kanji,names_en,names_ar,last_searched_at').order('sort_order'));
    return d.map((t: any) => ({ id: t.id, ro: t.name_ro, kanji: t.name_kanji, en: t.names_en, ar: t.names_ar, last_searched_at: t.last_searched_at }));
  },
  async listLinks() { return must(await db.from('technique_videos').select('technique_id,video_id,state,rank,score,reason,detail').limit(20000)); },
  async upsertVideos(rows: unknown[]) { must(await db.from('yt_videos').upsert(rows, { onConflict: 'video_id' }).select('video_id')); },
  async upsertLinks(rows: any[]) {
    // clear ranks first so the partial unique index (technique_id, rank) cannot clash mid-update
    const ids = [...new Set(rows.map((r) => r.technique_id))];
    must(await db.from('technique_videos').update({ rank: null, state: 'candidate' }).in('technique_id', ids).eq('state', 'active').select('video_id'));
    must(await db.from('technique_videos').upsert(rows.map((r) => ({ ...r, updated_at: new Date().toISOString() })), { onConflict: 'technique_id,video_id' }).select('video_id'));
  },
  async setSearched(ids: string[], iso: string) { must(await db.from('techniques').update({ last_searched_at: iso }).in('id', ids).select('id')); },
  async purgeStaleVideos(iso: string) { must(await db.from('yt_videos').delete().lt('last_checked_at', iso).select('video_id')); },
  async unitsUsedSince(iso: string) { const d = must(await db.from('sync_runs').select('units').gte('finished_at', iso)); return d.reduce((a: number, r: any) => a + r.units, 0); },
  async lastValidatedAt() { const d = must(await db.from('sync_runs').select('finished_at').eq('validated_pass', true).order('finished_at', { ascending: false }).limit(1)); return d[0]?.finished_at ?? null; },
  async listSweeps() { return must(await db.from('channel_sweeps').select('channel_id,swept_at')); },
  async markSwept(ids: string[], iso: string) { must(await db.from('channel_sweeps').upsert(ids.map((c) => ({ channel_id: c, swept_at: iso })), { onConflict: 'channel_id' }).select('channel_id')); },
  async recordRun(f: Record<string, unknown>) { must(await db.from('sync_runs').insert(f).select('id')); await db.from('sync_runs').delete().lt('finished_at', new Date(Date.now() - 90 * 864e5).toISOString()); },
};

Deno.serve(async (req) => {
  const secret = req.headers.get('x-cron-secret') ?? '';
  const chk = secret ? await db.rpc('check_cron_secret', { p: secret }) : null;
  const ok = !!chk && !chk.error && chk.data === true;
  if (!ok) return new Response('forbidden', { status: 403 });
  const key = Deno.env.get('YOUTUBE_API_KEY');
  if (!key) return new Response(JSON.stringify({ error: 'YOUTUBE_API_KEY secret is not set' }), { status: 500, headers: { 'content-type': 'application/json' } });
  const stats = await runSync({ repo, yt: makeYouTube(key), cfg: { targetRegions: (Deno.env.get('TARGET_REGIONS') ?? 'SA').split(',') } });
  return new Response(JSON.stringify(stats), { headers: { 'content-type': 'application/json' } });
});
