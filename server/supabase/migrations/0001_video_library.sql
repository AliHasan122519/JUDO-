-- Judo video library: ids + metadata only (no media is stored or downloaded). Playback = official YouTube embedded player.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists supabase_vault with schema vault;

create table if not exists public.techniques (
  id text primary key,
  belt text not null,
  sort_order int not null,
  name_ar text not null,
  name_ro text not null,
  name_kanji text,
  names_en text[] not null default '{}',
  names_ar text[] not null default '{}',
  last_searched_at timestamptz
);

create table if not exists public.yt_videos (
  video_id text primary key,
  title text not null,
  channel_id text not null default '',
  channel_title text not null default '',
  duration_s int not null default 0,
  thumbnail_url text not null default '',
  published_at timestamptz,
  view_count bigint not null default 0,
  like_count bigint not null default 0,
  embeddable boolean not null default false,
  last_checked_at timestamptz not null default now()
);

create table if not exists public.technique_videos (
  technique_id text not null references public.techniques(id) on delete cascade,
  video_id text not null references public.yt_videos(video_id) on delete cascade,
  state text not null check (state in ('active','candidate','invalid','rejected')),
  rank int check (rank between 1 and 5),
  score numeric not null default 0,
  reason text,
  detail jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (technique_id, video_id),
  constraint rank_only_when_active check ((state = 'active') = (rank is not null))
);
create unique index if not exists technique_videos_rank_uq on public.technique_videos (technique_id, rank) where state = 'active';
create index if not exists technique_videos_state_idx on public.technique_videos (state);

create table if not exists public.sync_runs (
  id bigint generated always as identity primary key,
  finished_at timestamptz not null default now(),
  status text not null,
  searches int not null default 0,
  list_calls int not null default 0,
  units int not null default 0,
  validated int not null default 0,
  invalidated int not null default 0,
  promoted int not null default 0,
  discovered int not null default 0,
  validated_pass boolean not null default false,
  errors jsonb not null default '[]'::jsonb
);

-- Lock the base tables: only the service role (Edge Function) can touch them.
alter table public.techniques enable row level security;
alter table public.yt_videos enable row level security;
alter table public.technique_videos enable row level security;
alter table public.sync_runs enable row level security;

revoke all on public.techniques, public.yt_videos, public.technique_videos, public.sync_runs from anon, authenticated;

-- Public, read-only surface for the app: the active top-5 per technique, nothing else.
create or replace view public.technique_video_list as
  select tv.technique_id, tv.rank, v.video_id, v.title, v.channel_title, v.duration_s, v.thumbnail_url, tv.score, v.last_checked_at
  from public.technique_videos tv join public.yt_videos v using (video_id)
  where tv.state = 'active' and v.embeddable;
create or replace view public.video_library_status as
  select (select max(finished_at) from public.sync_runs where validated_pass) as last_validated_at,
         (select count(distinct technique_id) from public.technique_videos where state = 'active') as techniques_with_video,
         (select count(*) from public.techniques) as techniques_total;
revoke all on public.technique_video_list, public.video_library_status from public;
grant select on public.technique_video_list, public.video_library_status to anon, authenticated;

-- Cron authentication without a user-supplied secret: the secret lives in Vault and is checked by a service-role-only function.
select vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'judo_cron_secret', 'shared secret for the youtube-sync cron')
where not exists (select 1 from vault.secrets where name = 'judo_cron_secret');

create or replace function public.check_cron_secret(p text) returns boolean
language sql security definer set search_path = public, vault as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'judo_cron_secret' and decrypted_secret = p);
$$;
revoke all on function public.check_cron_secret(text) from public, anon, authenticated;
grant execute on function public.check_cron_secret(text) to service_role;
