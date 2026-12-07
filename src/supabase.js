import { createClient } from '@supabase/supabase-js';

// The publishable (anon) key is meant to be public: row-level security in the
// database decides what each signed-in user can read and write.
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://ywnlhxonglqvoqmhiiyk.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_dt9GKgnAmZz23_2T5XcCVQ_QYHysLae';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  db: { schema: 'petvitals' },
});
export const db = supabase;

// Throws on error so callers can use try/catch
export async function run(query) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data;
}

// ----- Formatting helpers -----
export function localDate(d = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return localDate(d);
}

export function fmtDate(value) {
  if (!value) return '—';
  const d = new Date(String(value).length === 10 ? value + 'T12:00:00' : value);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function fmtDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function fmtTime(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function money(n) {
  return Number(n || 0).toLocaleString(undefined, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

export function daysUntil(iso) {
  return Math.round((new Date(iso + 'T12:00:00') - new Date(localDate() + 'T12:00:00')) / 86400000);
}
