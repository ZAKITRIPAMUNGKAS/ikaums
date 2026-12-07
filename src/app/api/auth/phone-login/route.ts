import { NextResponse } from 'next/server';
import { normalizeIndonesianWhatsApp } from '@/data/ums-prodi';
import { MANUAL_WHATSAPP_AUTH } from '@/lib/config';
import { loginDestination } from '@/lib/login-destination';
import { authDigest, manualAuthError, manualAuthHeaders, manualAuthUnavailable, readManualAuthInput } from '@/lib/manual-auth';
import { findApprovedPendaftarByWhatsApp } from '@/lib/pendaftaran-store';
import { getSessionCookieOptions, getSessionMaxAgeSeconds, getSessionSecret, signSessionToken } from '@/lib/server-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';

export async function POST(request: Request) {
  if (!MANUAL_WHATSAPP_AUTH) return manualAuthError('Login dengan nomor WhatsApp tidak tersedia.', 404);
  const body = await readManualAuthInput(request);
  const rawPhone = typeof body?.whatsapp === 'string' ? body.whatsapp.trim() : '';
  const phone = /^[+\d() .-]{8,32}$/.test(rawPhone) ? normalizeIndonesianWhatsApp(rawPhone) : null;
  if (!phone || !/^\+628[0-9]{8,12}$/.test(phone)) {
    return manualAuthError('Masukkan nomor WhatsApp Indonesia yang benar, misalnya 081234567890.', 422);
  }

  const db = getSupabaseAdminClient();
  if (!db || !getSessionSecret()) return manualAuthUnavailable();
  const ip = request.headers.get('x-vercel-forwarded-for')?.trim().slice(0, 64) || 'unknown';

  try {
    const attempt = await db.rpc('portal_take_login_attempt', {
      account_scope: `member-phone:${authDigest(phone)}`,
      role_scope: `member-phone:${ip}`,
    });
    if (attempt.error) return manualAuthUnavailable();
    if (attempt.data !== true) return manualAuthError('Terlalu banyak percobaan. Coba lagi dalam beberapa menit.', 429);

    const member = await findApprovedPendaftarByWhatsApp(phone);
    if (!member) {
      return manualAuthError('Nomor WhatsApp belum terdaftar atau pendaftaranmu masih menunggu verifikasi pengurus.', 401);
    }

    const sid = crypto.randomUUID();
    const maxAge = getSessionMaxAgeSeconds();
    const exp = Math.floor(Date.now() / 1000) + maxAge;
    const { error: sessionError } = await db.from('portal_sessions').insert({
      id: sid,
      auth_user_id: null,
      subject: member.id,
      role: 'member',
      expires_at: new Date(exp * 1000).toISOString(),
      whatsapp_normalized: phone,
    });
    if (sessionError) return manualAuthUnavailable();

    const value = await signSessionToken({ sub: member.id, role: 'member', sid, exp });
    if (!value) return manualAuthUnavailable();
    const response = NextResponse.json({ href: loginDestination('member', body?.next) }, { headers: manualAuthHeaders });
    response.cookies.set({ ...getSessionCookieOptions(maxAge), value });
    return response;
  } catch {
    return manualAuthUnavailable();
  }
}
