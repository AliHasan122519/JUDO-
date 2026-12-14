-- Expose the automatic cut (start/end seconds taken from the uploader's chapter list) to the app. Columns are appended: safe for create or replace.
create or replace view public.technique_video_list as
  select tv.technique_id, tv.rank, v.video_id, v.title, v.channel_title, v.duration_s, v.thumbnail_url, tv.score, v.last_checked_at,
         (tv.detail->>'start_s')::int as start_s, (tv.detail->>'end_s')::int as end_s
  from public.technique_videos tv join public.yt_videos v using (video_id)
  where tv.state = 'active' and v.embeddable;
