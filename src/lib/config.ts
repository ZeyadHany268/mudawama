// Backend configuration is baked in at build time from repo variables.
// Nothing here is a secret: the publishable key is meant to ship in the client,
// and row-level security is what protects each user's data.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export const BACKEND = {
  url,
  key,
  configured: Boolean(url && key),
  host: url ? url.replace(/^https?:\/\//, '') : 'غير متظبط'
};
