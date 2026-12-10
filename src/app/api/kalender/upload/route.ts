import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { authDigest } from '@/lib/manual-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';

const HEADERS = { 'Cache-Control': 'private, no-store' };
const MAX_SIZE_BYTES = 2 * 1024 * 1024;
const BUCKET = 'portal-media';

function detectImageType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    const db = getSupabaseAdminClient();
    if (!db) {
      return NextResponse.json({ error: 'Layanan penyimpanan belum tersedia.' }, { status: 503, headers: HEADERS });
    }

    const ip = request.headers.get('x-vercel-forwarded-for')?.trim().slice(0, 64) || 'unknown';
    const attempt = await db.rpc('portal_take_login_attempt', {
      account_scope: `kalender-upload:${authDigest(ip)}`,
      role_scope: `kalender-upload:${ip}`,
    });
    if (attempt.error) {
      return NextResponse.json({ error: 'Layanan upload belum tersedia.' }, { status: 503, headers: HEADERS });
    }
    if (attempt.data !== true) {
      return NextResponse.json({ error: 'Terlalu banyak upload. Coba lagi dalam beberapa menit.' }, { status: 429, headers: HEADERS });
    }

    const form = await request.formData();
    const kindRaw = form.get('kind');
    const kind = kindRaw === 'sponsor' ? 'sponsor' : 'bukti';
    const file = form.get('file');
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: 'Pilih file gambar terlebih dahulu.' }, { status: 422, headers: HEADERS });
    }
    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json({ error: 'Ukuran gambar maksimal 2 MB.' }, { status: 422, headers: HEADERS });
    }

    const buf = Buffer.from(await file.arrayBuffer());
    const detected = detectImageType(buf);
    if (!detected) {
      return NextResponse.json({ error: 'Format gambar harus JPG, PNG, atau WebP.' }, { status: 422, headers: HEADERS });
    }

    const objectPath = `kalender/${kind}/${Date.now()}-${randomUUID()}.${detected.ext}`;
    const { error: uploadError } = await db.storage.from(BUCKET).upload(objectPath, buf, {
      contentType: detected.mime,
      cacheControl: '31536000',
      upsert: false,
    });

    if (uploadError) {
      return NextResponse.json({ error: 'Gagal mengunggah gambar ke penyimpanan.' }, { status: 503, headers: HEADERS });
    }

    const { data: pub } = db.storage.from(BUCKET).getPublicUrl(objectPath);
    return NextResponse.json({ success: true, url: pub.publicUrl, path: objectPath }, { headers: HEADERS });
  } catch {
    return NextResponse.json({ error: 'Permintaan upload tidak dapat diproses.' }, { status: 503, headers: HEADERS });
  }
}
