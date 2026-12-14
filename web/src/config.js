// Public (read-only) connection to the video library. The anon/publishable key is designed to be embedded in clients:
// the database only exposes the `technique_video_list` view (active, embeddable videos) to it; all tables are locked by RLS.
const o = (typeof window !== 'undefined' && window.JUDO_LIBRARY) || {};   // test hook
export const LIBRARY_URL = o.url || '';          // e.g. https://<project-ref>.supabase.co  (filled in when the project is provisioned)
export const LIBRARY_KEY = o.key || '';          // publishable / anon key
