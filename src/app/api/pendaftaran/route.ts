import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import {
  claimPendaftarInvitation,
  deletePendaftar,
  exportPendaftarCsv,
  getAllPendaftar,
  getApprovedPendaftarCount,
  isPendaftarId,
  savePendaftar,
  settlePendaftarInvitation,
  updatePendaftarEmail,
  updatePendaftarStatus,
  type NewPendaftarInput,
  type PendaftarRecord,
  type PendaftarStatus,
} from '@/lib/pendaftaran-store';
import { getServerSession } from '@/lib/server-auth';
import { FAKULTAS_PRODI_UMS, WILAYAH_JABODETABEK, normalizeIndonesianWhatsApp, isValidEmail } from '@/data/ums-prodi';
import { getSupabaseAdminClient, getSupabaseAuthClient } from '@/lib/supabase';
import { IS_DEMO_MODE, MANUAL_WHATSAPP_AUTH } from '@/lib/config';

const PHOTO_LIMIT = 4 * 1024 * 1024 + 32; // Base64 encoding of up to 3 MiB plus the image MIME prefix.
const REGISTRATION_LIMIT = PHOTO_LIMIT + 8192;
const PROGRAMS = new Set(FAKULTAS_PRODI_UMS.flatMap((faculty) => faculty.prodi));
const REGIONS = new Set(WILAYAH_JABODETABEK.map((region) => region.nama));
const PRIVATE_HEADERS = { 'Cache-Control': 'no-store' };

class InvalidRequest extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function errorResponse(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: PRIVATE_HEADERS });
}

async function readBody(request: NextRequest, limit = 4096): Promise<Record<string, unknown>> {
  if (!request.body) throw new InvalidRequest('Format data tidak valid.');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => undefined);
        throw new InvalidRequest('Ukuran permintaan melebihi batas.', 413);
      }
      text += decoder.decode(value, { stream: true });
    }
    const parsed: unknown = JSON.parse(text + decoder.decode());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new InvalidRequest('Format data tidak valid.');
    return parsed as Record<string, unknown>;
  } catch (error) {
    if (error instanceof InvalidRequest) throw error;
    throw new InvalidRequest('Format data tidak valid.');
  } finally {
    reader.releaseLock();
  }
}

function textField(value: unknown, max: number, message: string, min = 0): string {
  if (value === undefined && min === 0) return '';
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f]/u.test(value) || value.trim().length < min) {
    throw new InvalidRequest(message);
  }
  return value.trim();
}

function booleanField(value: unknown): boolean {
  if (value !== undefined && typeof value !== 'boolean') throw new InvalidRequest('Pilihan persetujuan tidak valid.');
  return value === true;
}

function photoField(value: unknown): string | undefined {
  const photo = textField(value, PHOTO_LIMIT, 'Foto profil tidak valid.');
  if (!photo) return undefined;
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) return photo;
  if (photo.length <= 2048) {
    try {
      const url = new URL(photo);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch { /* Not an HTTPS URL. */ }
  }
  throw new InvalidRequest('Gunakan foto JPG, PNG, WebP, atau tautan HTTPS yang valid.');
}

function registrationInput(body: Record<string, unknown>, admin: boolean): NewPendaftarInput {
  if (textField(body.website, 100, 'Permintaan tidak dapat diproses.')) {
    throw new InvalidRequest('Permintaan tidak dapat diproses.');
  }
  const namaLengkap = textField(body.namaLengkap, 160, 'Nama lengkap harus berisi 3–160 karakter.', 3);
  const year = body.angkatan;
  const angkatan = typeof year === 'number' || (typeof year === 'string' && /^\d{4}$/.test(year)) ? Number(year) : NaN;
  if (!Number.isInteger(angkatan) || angkatan < 1975 || angkatan > 2030) {
    throw new InvalidRequest('Pilih tahun angkatan masuk UMS yang valid.');
  }
  const prodi = textField(body.prodi, 160, 'Program studi tidak valid.', 1);
  if (!PROGRAMS.has(prodi)) throw new InvalidRequest('Program studi tidak valid.');
  const wilayah = textField(body.wilayah, 100, 'Wilayah domisili Jabodetabek tidak valid.', 1);
  if (!REGIONS.has(wilayah)) throw new InvalidRequest('Wilayah domisili Jabodetabek tidak valid.');
  const rawWhatsapp = textField(body.whatsapp, 40, 'Nomor WhatsApp Indonesia tidak valid.', 1);
  const whatsapp = /^[+\d() .-]+$/.test(rawWhatsapp) ? normalizeIndonesianWhatsApp(rawWhatsapp) : null;
  if (!whatsapp) throw new InvalidRequest('Nomor WhatsApp Indonesia tidak valid.');
  const email = textField(body.email, 254, 'Format alamat email tidak valid.').toLowerCase();
  if (email && !isValidEmail(email)) throw new InvalidRequest('Format alamat email tidak valid.');
  if (!email && !admin && !MANUAL_WHATSAPP_AUTH) throw new InvalidRequest('Email wajib diisi untuk aktivasi akun anggota.');
  if (body.agreeConsent !== true) throw new InvalidRequest('Persetujuan pemrosesan data wajib dicentang.');
  const siapMentoring = booleanField(body.siapMentoring);
  if (siapMentoring && !admin && body.mentorContactConsent !== true) {
    throw new InvalidRequest('Persetujuan kontak untuk mentoring wajib dicentang.');
  }
  return {
    namaLengkap, angkatan, prodi, wilayah, whatsapp, email: email || undefined,
    pekerjaan: textField(body.pekerjaan, 160, 'Pekerjaan wajib diisi (maksimal 160 karakter).', 1),
    perusahaan: textField(body.perusahaan, 160, 'Nama perusahaan maksimal 160 karakter.') || undefined,
    fotoUrl: photoField(body.fotoUrl), siapMentoring,
    tampilDiDirektori: booleanField(body.tampilDiDirektori),
  };
}

function isStatus(value: unknown): value is PendaftarStatus {
  return value === 'disetujui' || value === 'ditolak' || value === 'menunggu';
}

function confirmationUrl(): string | undefined {
  try {
    const app = new URL(process.env.APP_URL ?? '');
    if (app.username || app.password) return undefined;
    if (app.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && app.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(app.hostname))) {
      return new URL('/auth/confirm?role=member&next=/app', app).href;
    }
  } catch { /* Invalid or missing server configuration. */ }
}

async function deliverInvitation(email: string): Promise<boolean> {
  const redirectTo = confirmationUrl();
  const admin = getSupabaseAdminClient();
  if (!redirectTo || !admin) return false;
  try {
    const invite = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (!invite.error) return Boolean(invite.data.user);
    if (invite.error.code !== 'email_exists' && invite.error.code !== 'user_already_exists') return false;
    // The address is already in Auth. Request email proof; never create a second user or confirm the email administratively.
    const auth = getSupabaseAuthClient();
    if (!auth) return false;
    const { error } = await auth.auth.signInWithOtp({
      email, options: { shouldCreateUser: false, emailRedirectTo: redirectTo },
    });
    return !error;
  } catch {
    return false;
  }
}

async function sendInvitation(id: string, actor: string) {
  const attempt = await claimPendaftarInvitation(id, actor);
  if (attempt.outcome !== 'ok') return { outcome: attempt.outcome } as const;
  const sent = await deliverInvitation(attempt.email);
  const record = await settlePendaftarInvitation(id, actor, attempt.token, sent ? 'sent' : 'failed');
  return record ? { outcome: 'ok' as const, record } : { outcome: 'superseded' as const };
}

async function approvalResponse(record: PendaftarRecord, invite: boolean, actor: string, created = false) {
  let item = record;
  let message = created ? 'Pendaftaran berhasil dicatat.' : `Status verifikasi: ${record.status}.`;
  if (MANUAL_WHATSAPP_AUTH) {
    if (record.status === 'disetujui') message += ' Buat tautan masuk untuk dikirim lewat WhatsApp.';
    return NextResponse.json({ success: true, id: item.id, item, status: item.status, inviteStatus: item.inviteStatus, message },
      { status: created ? 201 : 200, headers: PRIVATE_HEADERS });
  }
  if (record.status === 'disetujui' && !record.email) message += ' Anggota tidak memiliki alamat email untuk undangan.';
  if (invite && record.email && !IS_DEMO_MODE) {
    try {
      const result = await sendInvitation(record.id, actor);
      if (result.outcome === 'ok') {
        item = result.record;
        message += item.inviteStatus === 'sent' ? ' Undangan dikirim.' : ' Undangan gagal dikirim dan dapat dicoba kembali.';
      } else {
        message += ' Undangan tidak diproses karena data berubah atau pengiriman sedang berlangsung.';
      }
    } catch {
      console.error('Could not record the invitation outcome after saving registration.');
      return NextResponse.json({ success: true, id: record.id, status: record.status, inviteStatus: null,
        message: `${message} Status pengiriman undangan tidak dapat dipastikan; muat ulang data.`,
      }, { status: created ? 201 : 200, headers: PRIVATE_HEADERS });
    }
  }
  return NextResponse.json({ success: true, id: item.id, item, status: item.status, inviteStatus: item.inviteStatus, message },
    { status: created ? 201 : 200, headers: PRIVATE_HEADERS });
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession();
    const format = request.nextUrl.searchParams.get('format');
    if (format === 'csv') {
      if (session?.role !== 'admin') return errorResponse('Akses ditolak', 403);
      return new NextResponse(await exportPendaftarCsv(), {
        headers: {
          ...PRIVATE_HEADERS,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="ikaums-pendaftar-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }
    if (session?.role !== 'admin') {
      return NextResponse.json({ total: await getApprovedPendaftarCount() }, { headers: PRIVATE_HEADERS });
    }
    const items = await getAllPendaftar();
    return NextResponse.json({ total: items.length, items }, { headers: PRIVATE_HEADERS });
  } catch {
    console.error('Could not read registrations.');
    return errorResponse('Layanan data pendaftaran tidak tersedia.', 503);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await readBody(request, REGISTRATION_LIMIT);
    let admin: { status: PendaftarStatus; actor: string } | undefined;
    if (body.status !== undefined) {
      const session = await getServerSession();
      if (session?.role !== 'admin') return errorResponse('Akses ditolak', 403);
      if (!isStatus(body.status)) throw new InvalidRequest('Status verifikasi tidak valid.');
      admin = { actor: session.sub, status: body.status };
    }
    const result = await savePendaftar(registrationInput(body, Boolean(admin)), admin);
    if (!result.success) return errorResponse(result.error, 409);
    if (admin) {
      revalidateTag('public-community', { expire: 0 });
      return approvalResponse(result.record, admin.status === 'disetujui', admin.actor, true);
    }
    return NextResponse.json({ success: true, message: 'Pendaftaran berhasil dicatat dan menunggu verifikasi pengurus.', id: result.record.id },
      { status: 201, headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof InvalidRequest) return errorResponse(error.message, error.status);
    console.error('Could not save registration.');
    return errorResponse('Layanan penyimpanan pendaftaran tidak tersedia.', 503);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (session?.role !== 'admin') return errorResponse('Akses ditolak', 403);
    const { id, status, action, email } = await readBody(request);
    if (!isPendaftarId(id)) throw new InvalidRequest('ID pendaftar tidak valid.');
    if (action === 'set-email' && status === undefined) {
      const value = textField(email, 254, 'Format alamat email tidak valid.', 3).toLowerCase();
      if (!isValidEmail(value)) throw new InvalidRequest('Format alamat email tidak valid.');
      const item = await updatePendaftarEmail(id, value, session.sub);
      if (item === null) return errorResponse('Catatan tidak ditemukan.', 404);
      if (item === 'duplicate') return errorResponse('Email sudah dipakai pendaftar lain.', 409);
      return NextResponse.json({ success: true, message: MANUAL_WHATSAPP_AUTH ? 'Email anggota diperbarui.' : 'Email login diperbarui. Kirim undangan agar anggota dapat masuk.', item,
        status: item.status, inviteStatus: item.inviteStatus }, { headers: PRIVATE_HEADERS });
    }
    if (action === 'resend-invitation' && status === undefined) {
      if (IS_DEMO_MODE) return errorResponse('Undangan tidak dikirim dalam mode demo.', 409);
      if (MANUAL_WHATSAPP_AUTH) return errorResponse('Undangan email dinonaktifkan selama login WhatsApp digunakan.', 409);
      const result = await sendInvitation(id, session.sub);
      if (result.outcome === 'not_found') return errorResponse('Catatan tidak ditemukan.', 404);
      if (result.outcome === 'ineligible') return errorResponse('Undangan hanya untuk anggota yang disetujui dan memiliki alamat email.', 409);
      if (result.outcome !== 'ok') return errorResponse('Pengiriman sedang diproses atau data telah berubah. Muat ulang data.', 409);
      const item = result.record;
      if (item.inviteStatus !== 'sent') {
        return NextResponse.json({ success: false, error: 'Undangan gagal dikirim.', item, status: item.status, inviteStatus: item.inviteStatus },
          { status: 502, headers: PRIVATE_HEADERS });
      }
      return NextResponse.json({ success: true, message: 'Undangan dikirim.', item, status: item.status, inviteStatus: item.inviteStatus },
        { headers: PRIVATE_HEADERS });
    }
    if (action !== undefined || !isStatus(status)) throw new InvalidRequest('Tindakan atau status tidak valid.');
    const result = await updatePendaftarStatus(id, status, session.sub);
    if (!result) return errorResponse('Catatan tidak ditemukan.', 404);
    if (result.changed) revalidateTag('public-community', { expire: 0 });
    return approvalResponse(result.record, result.changed && status === 'disetujui', session.sub);
  } catch (error) {
    if (error instanceof InvalidRequest) return errorResponse(error.message, error.status);
    console.error('Could not update registration or invitation.');
    return errorResponse('Layanan status pendaftaran tidak tersedia.', 503);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (session?.role !== 'admin') return errorResponse('Akses ditolak', 403);
    const { id } = await readBody(request);
    if (!isPendaftarId(id)) throw new InvalidRequest('ID pendaftar tidak valid.');
    if (!await deletePendaftar(id, session.sub)) return errorResponse('Catatan tidak ditemukan.', 404);
    revalidateTag('public-community', { expire: 0 });
    return NextResponse.json({ success: true, message: 'Data pendaftar berhasil dihapus.' }, { headers: PRIVATE_HEADERS });
  } catch (error) {
    if (error instanceof InvalidRequest) return errorResponse(error.message, error.status);
    console.error('Could not delete registration.');
    return errorResponse('Layanan data pendaftaran tidak tersedia.', 503);
  }
}
