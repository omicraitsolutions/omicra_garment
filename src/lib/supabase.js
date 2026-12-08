import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** True when the app has been configured with a Supabase project. */
export const isConfigured = Boolean(url && anonKey);

/**
 * Database schema: "public" on a client's own Supabase project,
 * "garment" on the shared Omicra database (set VITE_SUPABASE_SCHEMA).
 */
export const SCHEMA = import.meta.env.VITE_SUPABASE_SCHEMA || 'public';

/** Storage bucket for the business logo ("branding", or "garment-branding" on the shared database). */
export const BRANDING_BUCKET = `${import.meta.env.VITE_STORAGE_PREFIX || ''}branding`;

/**
 * The single Supabase client. Uses the PUBLIC anon key only — every
 * permission is enforced by Row Level Security and database functions.
 */
export const supabase = isConfigured
  ? createClient(url, anonKey, { db: { schema: SCHEMA }, auth: { persistSession: true, autoRefreshToken: true } })
  : null;
