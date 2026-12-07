import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getServerSession, getSessionCookieOptions, revokeCurrentSession, signSessionToken } from '@/lib/server-auth';
import { IS_DEMO_MODE, MANUAL_WHATSAPP_AUTH } from '@/lib/config';
import { normalizeIndonesianWhatsApp, WILAYAH_JABODETABEK, FAKULTAS_PRODI_UMS } from '@/data/ums-prodi';
import { DuplicateContactError, findPendaftarById, updatePendaftarProfile, type PendaftarRecord } from '@/lib/pendaftaran-store';

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/u;

const PRIVATE_HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

function pendaftarToUserProfile(pendaftar: PendaftarRecord) {
  const angkatanStr = String(pendaftar.angkatan);
  const hash = (pendaftar.namaLengkap.length * 37 + pendaftar.angkatan * 13) % 900 + 100;
  return {
    idAnggota: `UMS-JBD-${angkatanStr.slice(-2)}${hash}`,
    nama: pendaftar.namaLengkap,
    prodi: pendaftar.prodi,
    angkatan: pendaftar.angkatan,
    wilayah: pendaftar.wilayah,
    whatsapp: pendaftar.whatsapp,
    email: pendaftar.email,
    pekerjaan: pendaftar.pekerjaan,
    perusahaan: pendaftar.perusahaan,
    fotoUrl: pendaftar.fotoUrl,
    tampilDiDirektori: pendaftar.tampilDiDirektori === true,
    siapMentoring: pendaftar.siapMentoring === true,
  };
}

const DEMO_PROFILE = {
  idAnggota: 'UMS-JBD-11234', nama: 'Alumni Simulasi', prodi: 'Teknik Informatika',
  angkatan: 2011, wilayah: 'Jakarta Selatan', siapMentoring: true, tampilDiDirektori: false,
};

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session) return NextResponse.json({ authenticated: false, session: null, profile: null }, { headers: PRIVATE_HEADERS });
    let profile = null;
    if (session.role === 'member') {
      if (IS_DEMO_MODE && session.sub === 'demo:member') {
        profile = DEMO_PROFILE;
      } else {
        const pendaftar = await findPendaftarById(session.sub);
        if (pendaftar?.status !== 'disetujui') {
          return NextResponse.json({ authenticated: false, session: null, profile: null }, { headers: PRIVATE_HEADERS });
        }
        profile = pendaftarToUserProfile(pendaftar);
      }
    }
    const { sub, role, exp } = session;
    return NextResponse.json({ authenticated: true, session: { sub: role === 'admin' ? 'Pengurus IKA UMS' : sub, role, exp }, profile }, { headers: PRIVATE_HEADERS });
  } catch {
    return NextResponse.json({ error: 'Sesi belum dapat diperiksa. Coba lagi.' }, { status: 503, headers: PRIVATE_HEADERS });
  }
}

function parseProfile(input: unknown): Partial<PendaftarRecord> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const value = input as Record<string, unknown>;
  const updates: Partial<PendaftarRecord> = {};
  if ('nama' in value) {
    if (typeof value.nama !== 'string' || value.nama.trim().length < 3 || value.nama.length > 160 || CONTROL_CHARS.test(value.nama)) return null;
    updates.namaLengkap = value.nama.trim();
  }
  if ('angkatan' in value) {
    const angkatan = typeof value.angkatan === 'string' || typeof value.angkatan === 'number' ? Number(value.angkatan) : NaN;
    if (!Number.isInteger(angkatan) || angkatan < 1975 || angkatan > 2030) return null;
    updates.angkatan = angkatan;
  }
  if ('prodi' in value) {
    if (typeof value.prodi !== 'string' || !FAKULTAS_PRODI_UMS.some(({ prodi }) => prodi.includes(value.prodi as string))) return null;
    updates.prodi = value.prodi;
  }
  if ('wilayah' in value) {
    if (typeof value.wilayah !== 'string' || !WILAYAH_JABODETABEK.some(({ nama }) => nama === value.wilayah)) return null;
    updates.wilayah = value.wilayah;
  }
  for (const field of ['pekerjaan', 'perusahaan'] as const) {
    if (field in value) {
      if (typeof value[field] !== 'string' || value[field].length > 160 || CONTROL_CHARS.test(value[field])) return null;
      updates[field] = value[field].trim();
    }
  }
  if ('whatsapp' in value) {
    const whatsapp = typeof value.whatsapp === 'string' && value.whatsapp.length <= 32 ? normalizeIndonesianWhatsApp(value.whatsapp) : null;
    if (!whatsapp) return null;
    updates.whatsapp = whatsapp;
  }
  for (const field of ['tampilDiDirektori', 'siapMentoring'] as const) {
    if (field in value) {
      if (typeof value[field] !== 'boolean') return null;
      updates[field] = value[field];
    }
  }
  // Email is a verified login identity, not an editable profile attribute.
  return Object.keys(updates).length > 0 ? updates : null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (body?.action === 'logout') {
      if (!await revokeCurrentSession()) return NextResponse.json({ error: 'Sesi belum dapat diakhiri. Coba lagi.' }, { status: 503 });
      const response = NextResponse.json({ success: true });
      response.cookies.set({ ...getSessionCookieOptions(0), value: '' });
      return response;
    }
    if (IS_DEMO_MODE && body?.action === 'demo_login' && (body.role === 'member' || body.role === 'admin')) {
      const token = await signSessionToken({ sub: `demo:${body.role}`, role: body.role });
      if (!token) return NextResponse.json({ error: 'Sesi simulasi belum dapat dibuat.' }, { status: 503 });
      const response = NextResponse.json({ success: true, role: body.role });
      response.cookies.set({ ...getSessionCookieOptions(), value: token });
      return response;
    }
    if (body?.action !== 'update_profile') {
      return NextResponse.json({ error: 'Gunakan opsi yang tersedia di halaman Masuk.' }, { status: 400 });
    }
    const session = await getServerSession();
    if (session?.role !== 'member') return NextResponse.json({ error: 'Masuk kembali untuk mengubah profil.' }, { status: 401 });
    if (IS_DEMO_MODE && session.sub === 'demo:member') {
      return NextResponse.json({ error: 'Perubahan profil tidak disimpan dalam simulasi.' }, { status: 409 });
    }
    const updates = parseProfile(body.profile);
    if (!updates) return NextResponse.json({ error: 'Periksa kembali data profil.' }, { status: 422 });
    if (MANUAL_WHATSAPP_AUTH && updates.whatsapp !== undefined) {
      return NextResponse.json({ error: 'Hubungi pengurus untuk mengubah nomor WhatsApp yang dipakai masuk.' }, { status: 409, headers: PRIVATE_HEADERS });
    }
    const updated = await updatePendaftarProfile(session.sub, updates);
    if (!updated) return NextResponse.json({ error: 'Profil belum dapat diperbarui.' }, { status: 409 });
    revalidateTag('public-community', { expire: 0 });
    return NextResponse.json({ success: true, profile: pendaftarToUserProfile(updated) }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof DuplicateContactError) {
      return NextResponse.json({ error: 'Nomor WhatsApp sudah dipakai anggota lain.' }, { status: 409, headers: PRIVATE_HEADERS });
    }
    return NextResponse.json({ error: 'Permintaan belum dapat diproses. Coba lagi.' }, { status: 503, headers: PRIVATE_HEADERS });
  }
}
