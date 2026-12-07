import { NextRequest, NextResponse } from 'next/server';
import { findApprovedPendaftarByEmail } from '@/lib/pendaftaran-store';
import { createPortalSession } from '@/lib/server-auth';
import { loginDestination } from '@/lib/login-destination';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase';
import { IS_DEMO_MODE } from '@/lib/config';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get('token_hash');
  const type = params.get('type');
  const role = params.get('role') === 'admin' ? 'admin' : 'member';
  const destination = loginDestination(role, params.get('next'));
  // Email links point at APP_URL; redirect there so the session cookie and the next page share one host.
  const origin = process.env.APP_URL || request.url;
  const loginError = (code: 'invalid' | 'expired' | 'access' | 'unavailable') => {
    const url = new URL('/masuk', origin);
    if (role === 'admin') url.searchParams.set('role', 'admin');
    url.searchParams.set('next', destination);
    url.searchParams.set('error', code);
    return NextResponse.redirect(url, { headers: { 'Cache-Control': 'no-store' } });
  };
  if (!tokenHash || tokenHash.length > 512 || (type !== 'email' && type !== 'invite')) return loginError('invalid');

  const auth = getSupabaseAuthClient();
  const db = getSupabaseAdminClient();
  if (IS_DEMO_MODE || !auth || !db) return loginError('unavailable');
  try {
    const { data, error } = await auth.auth.verifyOtp({ token_hash: tokenHash, type });
    const user = data.user;
    if (error || !user?.email || !user.email_confirmed_at) return loginError('expired');

    let subject: string;
    if (role === 'admin') {
      const admin = await db.from('portal_admins').select('user_id').eq('user_id', user.id).maybeSingle();
      if (admin.error) return loginError('unavailable');
      if (!admin.data) return loginError('access');
      subject = user.id;
    } else {
      const member = await findApprovedPendaftarByEmail(user.email.toLowerCase());
      if (!member) return loginError('access');
      subject = member.id;
    }
    const cookie = await createPortalSession(user.id, subject, role);
    if (!cookie) return loginError('unavailable');
    const response = NextResponse.redirect(new URL(destination, origin), { headers: { 'Cache-Control': 'no-store' } });
    response.cookies.set(cookie);
    return response;
  } catch {
    return loginError('unavailable');
  }
}
