import { NextResponse } from 'next/server';
import { normalizeIndonesianWhatsApp } from '@/data/ums-prodi';
import { MANUAL_WHATSAPP_AUTH } from '@/lib/config';
import { loginDestination } from '@/lib/login-destination';
import { authDigest, manualAuthError, manualAuthHeaders, manualAuthUnavailable, readManualAuthInput } from '@/lib/manual-auth';
import { getSessionCookieOptions, getSessionMaxAgeSeconds, getSessionSecret, signSessionToken } from '@/lib/server-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';

export async function POST(request: Request) {
  if (!MANUAL_WHATSAPP_AUTH) return manualAuthError('Tautan WhatsApp tidak tersedia.', 404);
  const body = await readManualAuthInput(request);
  const rawPhone = typeof body?.whatsapp === 'string' ? body.whatsapp.trim() : '';
  const phone = /^[+\d() .-]{8,32}$/.test(rawPhone) ? normalizeIndonesianWhatsApp(rawPhone) : null;
  const token = body?.token;
  if (!phone || !/^\+628[0-9]{8,12}$/.test(phone) || typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return manualAuthError('Periksa nomor WhatsApp dan buka kembali tautan dari pengurus.', 422);
  }

  const db = getSupabaseAdminClient();
  if (!db || !getSessionSecret()) return manualAuthUnavailable();
  const sid = crypto.randomUUID();
  const maxAge = getSessionMaxAgeSeconds();
  const exp = Math.floor(Date.now() / 1000) + maxAge;
  const { data: sub, error } = await db.rpc('portal_redeem_whatsapp_link', {
    p_digest: authDigest(token),
    p_whatsapp: phone,
    p_session_id: sid,
    p_expires_at: new Date(exp * 1000).toISOString(),
  });
  if (error) return manualAuthUnavailable();
  if (typeof sub !== 'string') return manualAuthError('Nomor tidak cocok atau tautan tidak berlaku. Periksa nomor atau minta tautan baru ke pengurus.', 401);

  const value = await signSessionToken({ sub, role: 'member', sid, exp });
  if (!value) return manualAuthUnavailable();
  const response = NextResponse.json({ href: loginDestination('member', body?.next) }, { headers: manualAuthHeaders });
  response.cookies.set({ ...getSessionCookieOptions(maxAge), value });
  return response;
}
