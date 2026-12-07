import { NextResponse } from 'next/server';
import { isValidEmail } from '@/data/ums-prodi';
import { MANUAL_WHATSAPP_AUTH } from '@/lib/config';
import { loginDestination } from '@/lib/login-destination';
import { authDigest, manualAuthError, manualAuthHeaders, manualAuthUnavailable, readManualAuthInput } from '@/lib/manual-auth';
import { createPortalSession } from '@/lib/server-auth';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase';

export async function POST(request: Request) {
  if (!MANUAL_WHATSAPP_AUTH) return manualAuthError('Login dengan kata sandi tidak tersedia.', 404);
  const body = await readManualAuthInput(request);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (email.length > 254 || !isValidEmail(email) || typeof password !== 'string' || !password || password.length > 1024) {
    return manualAuthError('Isi email dan kata sandi pengurus.', 422);
  }

  const db = getSupabaseAdminClient();
  const auth = getSupabaseAuthClient();
  if (!db || !auth) return manualAuthUnavailable();
  const invalidLogin = () => manualAuthError('Email atau kata sandi tidak cocok, atau akun tidak memiliki akses pengurus.', 401);
  const ip = request.headers.get('x-vercel-forwarded-for')?.trim().slice(0, 64) || 'unknown';
  try {
    const attempt = await db.rpc('portal_take_login_attempt', {
      account_scope: `admin-password:${authDigest(email)}`,
      role_scope: `admin-password:${ip}`,
    });
    if (attempt.error) return manualAuthUnavailable();
    if (attempt.data !== true) return manualAuthError('Terlalu banyak percobaan. Coba lagi dalam beberapa menit.', 429);

    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error?.status === 429) return manualAuthError('Terlalu banyak percobaan. Coba lagi dalam beberapa menit.', 429);
    if (error?.status && error.status >= 500) return manualAuthUnavailable();
    const user = data.user;
    if (error || !user?.email_confirmed_at) return invalidLogin();
    const admin = await db.from('portal_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    if (admin.error) return manualAuthUnavailable();
    if (!admin.data) return invalidLogin();

    const cookie = await createPortalSession(user.id, user.id, 'admin');
    if (!cookie) return manualAuthUnavailable();
    const response = NextResponse.json({ href: loginDestination('admin', body?.next) }, { headers: manualAuthHeaders });
    response.cookies.set(cookie);
    return response;
  } catch {
    return manualAuthUnavailable();
  }
}
