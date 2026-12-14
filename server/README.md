# Judo video library (server)

Automatic, server-side curation of **official YouTube embeds** for every technique. Nothing is downloaded or re-uploaded: only video ids and metadata
(title, channel, duration, thumbnail URL, counts) are stored; the app plays videos with the official YouTube embedded player.

## How it works
- **DB (Supabase Postgres)** – `techniques`, `yt_videos`, `technique_videos` (state: active / candidate / invalid / rejected), `sync_runs`. All tables are locked by RLS; the app reads only the view `technique_video_list` (active, embeddable top‑5 per technique).
- **Edge Function `youtube-sync`** – YouTube Data API v3. Per technique it searches in Japanese + English (one query) and Arabic (second query), reads the full video details, then scores each candidate (`score.js`):
  name match in title/description (romaji, kanji, English, Arabic), instructional quality (tutorial words, duration, engagement, captions/HD), beginner suitability, penalties for competition/highlights/shorts/live/unrelated; hard exclusions: not embeddable, not public, not processed, live, region‑blocked (`TARGET_REGIONS`, default `SA`), < 45 s or > 1 h; a longer technique name (e.g. *kuzure‑kesa‑gatame*) is never accepted for a shorter one (*kesa‑gatame*). Best 5 (max 2 per channel) become `active`; the rest stay as `candidate` replacements.
- **Schedule** – `pg_cron` calls the function hourly; the function validates every stored video every ~23 h (deleted / private / non‑embeddable → `invalid`, best stored candidate is promoted, a new search only if none remains), runs budgeted discovery (default 9 000 quota units/24 h, 7‑day search cooldown), and purges API data older than 25 days. No app launch needed.
- **No suitable video → no video**: the app shows “لا يتوفر فيديو تعليمي موثوق لهذه الحركة حاليًا”.
- **Quota**: a search costs 100 units (default key quota 10 000/day), so the first full backfill of ~58 techniques takes about 2 days, then daily upkeep is a few units.

## Deploy
1. Create/restore a Supabase project. Apply `supabase/migrations/0001_video_library.sql`, then `supabase/seed_techniques.sql` (regenerate with `node tools/gen_seed.mjs`).
2. Deploy `supabase/functions/youtube-sync/*` with `verify_jwt = false` (it authenticates the cron call itself through `check_cron_secret`).
3. In the Supabase dashboard add the Edge Function secret **`YOUTUBE_API_KEY`** (Google Cloud → enable *YouTube Data API v3* → API key; restrict it to that API). Never commit it.
4. Apply `supabase/migrations/0002_schedule.sql.template` with `__PROJECT_REF__` replaced.
5. Put the project URL + publishable key in `web/src/config.js`, rebuild the app.

## Tests
`cd server && npm test` (scoring + sync engine against a mocked YouTube API and in‑memory repository).
