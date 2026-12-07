import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { MANUAL_WHATSAPP_AUTH } from '@/lib/config';
import { authDigest, manualAuthError, manualAuthHeaders, manualAuthUnavailable, readManualAuthInput } from '@/lib/manual-auth';
import { isPendaftarId } from '@/lib/pendaftaran-store';
import { getServerSession } from '@/lib/server-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  if (!MANUAL_WHATSAPP_AUTH) return manualAuthError('Tautan WhatsApp tidak tersedia.', 404);
  const session = await getServerSession();
  if (session?.role !== 'admin') return manualAuthError('Akses ditolak.', 403);

  const body = await readManualAuthInput(request);
  if (!isPendaftarId(body?.id)) return manualAuthError('ID anggota tidak valid.', 422);
  const db = getSupabaseAdminClient();
  if (!db) return manualAuthUnavailable();

  try {
    const url = new URL('/masuk', process.env.APP_URL ?? '');
    if (url.username || url.password || (url.protocol !== 'https:' && !(
      process.env.NODE_ENV !== 'production' && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ))) return manualAuthUnavailable();

    const token = randomBytes(32).toString('base64url');
    const { data: whatsapp, error } = await db.rpc('portal_issue_whatsapp_link', {
      p_member_id: body.id,
      p_actor: session.sub,
      p_digest: authDigest(token),
    });
    if (error) return manualAuthUnavailable();
    if (typeof whatsapp !== 'string') return manualAuthError('Tautan hanya tersedia untuk anggota disetujui dengan nomor WhatsApp Indonesia yang valid.', 409);
    url.hash = `akses=${token}`;
    return NextResponse.json({ url: url.href, whatsapp }, { headers: manualAuthHeaders });
  } catch {
    return manualAuthUnavailable();
  }
}
