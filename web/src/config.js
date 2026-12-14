// Public (read-only) connection to the video library. The anon/publishable key is designed to be embedded in clients:
// the database only exposes the `technique_video_list` view (active, embeddable videos) to it; all tables are locked by RLS.
const o = (typeof window !== 'undefined' && window.JUDO_LIBRARY) || {};   // test hook
export const LIBRARY_URL = o.url || 'https://mumefmdryzaavaateaat.supabase.co';          // e.g. https://<project-ref>.supabase.co  (filled in when the project is provisioned)
export const LIBRARY_KEY = o.key || 'sb_publishable_5SGCL5TZugmcRwYEek-CgQ_P8wz6KAq';          // publishable / anon key
