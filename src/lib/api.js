import { supabase } from './supabase';

/** Error with a message that is safe and useful to show to users. */
export class AppError extends Error {}

function friendlyMessage(error) {
  if (!error) return 'Something went wrong.';
  const msg = error.message || String(error);
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'Cannot reach the server. Check your internet connection and try again.';
  if (error.code === '42501' && !/permission for this action|Only the owner|not active/i.test(msg)) {
    return 'You do not have permission to do this.';
  }
  if (error.code === '23505') {
    if (/name/i.test(msg)) return 'A record with this name already exists.';
    return 'This record already exists.';
  }
  if (error.code === '23503') return 'This record is linked to other records and cannot be changed this way.';
  if (error.code === 'PGRST301' || /JWT/i.test(msg)) return 'Your session has expired. Please sign in again.';
  return msg.replace(/^ERROR:\s*/, '');
}

function unwrap({ data, error }) {
  if (error) throw new AppError(friendlyMessage(error));
  return data;
}

/** Call a database function (all multi-record business actions go through these). */
export async function rpc(fn, args = {}) {
  return unwrap(await supabase.rpc(fn, args));
}

/** Read rows from a table or view. `build` receives the query builder for filters/order. */
export async function list(table, build = (q) => q, columns = '*') {
  return unwrap(await build(supabase.from(table).select(columns)));
}

/** Read one row (or null). */
export async function one(table, build = (q) => q, columns = '*') {
  return unwrap(await build(supabase.from(table).select(columns)).maybeSingle());
}

/** Insert a master-data row (customers, fabrics, contractors, employees, setup). */
export async function insertRow(table, values) {
  return unwrap(await supabase.from(table).insert(values).select().single());
}

/** Update a master-data row by id. */
export async function updateRow(table, id, values) {
  return unwrap(await supabase.from(table).update(values).eq('id', id).select().single());
}

/** Escape a value for use inside a PostgREST `or()` / `ilike` filter. */
export function likeTerm(text) {
  return `%${String(text).replace(/[%,()*]/g, ' ').trim()}%`;
}
