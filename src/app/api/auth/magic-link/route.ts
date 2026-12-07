import { NextRequest, NextResponse } from 'next/server';
import { isValidEmail } from '@/data/ums-prodi';
import { findApprovedPendaftarByEmail } from '@/lib/pendaftaran-store';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase';
import { loginDestination } from '@/lib/login-destination';
import { IS_DEMO_MODE, MANUAL_WHATSAPP_AUTH } from '@/lib/config';

const unavailable = () => NextResponse.json({ error: 'Layanan masuk email belum tersedia. Hubungi pengurus jika masalah berlanjut.' }, { status: 503 });

export async function POST(request: NextRequest) {
  if (MANUAL_WHATSAPP_AUTH) {
    return NextResponse.json({ error: 'Login email sedang dinonaktifkan. Buka halaman Masuk untuk opsi yang tersedia.' }, { status: 409 });
  }
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !isValidEmail(email) || (body.role !== 'member' && body.role !== 'admin')) {
    return NextResponse.json({ error: 'Periksa alamat email dan jenis akun.' }, { status: 422 });
  }
  const role = body.role;
  const db = getSupabaseAdminClient();
  const auth = getSupabaseAuthClient();
  const origin = process.env.APP_URL || (process.env.NODE_ENV !== 'production' ? request.nextUrl.origin : '');
  if (IS_DEMO_MODE || !db || !auth || !origin) return unavailable();

  try {
    const redirect = new URL('/auth/confirm', origin);
    if (process.env.NODE_ENV === 'production' && redirect.protocol !== 'https:') return unavailable();
    redirect.searchParams.set('role', role);
    redirect.searchParams.set('next', loginDestination(role, body.next));

    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email));
    const key = Buffer.from(digest).toString('hex');
    // Vercel sets x-forwarded-for; scoping by client address keeps one client from locking out others.
    const client = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 64) || 'unknown';
    const result = await db.rpc('portal_take_login_attempt', {
      account_scope: `${role}:${key}:${client}`,
      role_scope: `${role}:${client}`,
    });
    if (result.error) return unavailable();
    if (result.data !== true) return NextResponse.json({ error: 'Terlalu banyak permintaan. Coba lagi dalam beberapa menit.' }, { status: 429 });

    let eligible = false;
    if (role === 'admin') {
      const admin = await db.rpc('portal_admin_has_email', { address: email });
      if (admin.error) return unavailable();
      eligible = admin.data === true;
    } else {
      eligible = Boolean(await findApprovedPendaftarByEmail(email));
    }
    if (eligible) {
      await auth.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: redirect.href } });
    }
    return NextResponse.json({ success: true });
  } catch {
    return unavailable();
  }
}
