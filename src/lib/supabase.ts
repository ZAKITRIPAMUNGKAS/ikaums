import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function cleanEnv(val?: string): string | undefined {
  const cleaned = val?.replace(/^[\uFEFF\s]+|[\uFEFF\s]+$/g, '');
  return cleaned || undefined;
}

const supabaseUrl = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
const supabaseAnonKey = cleanEnv(
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
);
const supabaseServiceRoleKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
// Production requires HTTPS; development may target a local Supabase stack over loopback HTTP.
const hasUsableUrl = Boolean(
  supabaseUrl?.startsWith('https://') ||
  (process.env.NODE_ENV !== 'production' && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(supabaseUrl ?? ''))
);

let adminClient: SupabaseClient | null = null;

/**
 * Server-only client with the service-role key. There is deliberately no anon-key fallback:
 * without the service role, data operations fail closed instead of being silently blocked by RLS.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!hasUsableUrl || !supabaseServiceRoleKey) return null;
  adminClient ??= createClient(supabaseUrl!, supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return adminClient;
}

/** Fresh per-request Auth client (publishable key) so OTP state is never shared between requests. */
export function getSupabaseAuthClient(): SupabaseClient | null {
  if (!hasUsableUrl || !supabaseAnonKey) return null;
  return createClient(supabaseUrl!, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
