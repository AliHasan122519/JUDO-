-- When a trusted channel's uploads list was last scanned (cheap discovery: 1 API unit per 50 videos).
create table if not exists public.channel_sweeps (
  channel_id text primary key,
  swept_at timestamptz not null default now()
);
alter table public.channel_sweeps enable row level security;
revoke all on public.channel_sweeps from anon, authenticated;
