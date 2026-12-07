import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getSupabaseAdminClient } from './supabase';
import { IS_DEMO_MODE } from './config';
import { isValidEmail, normalizeIndonesianWhatsApp } from '@/data/ums-prodi';
import type { AlumniProfile } from '@/types';

export type PendaftarStatus = 'menunggu' | 'disetujui' | 'ditolak';
export type InviteStatus = 'not_sent' | 'sent' | 'failed';

export interface PendaftarRecord {
  id: string;
  namaLengkap: string;
  angkatan: number;
  prodi: string;
  wilayah: string;
  whatsapp: string;
  email?: string;
  pekerjaan?: string;
  perusahaan?: string;
  fotoUrl?: string;
  siapMentoring: boolean;
  tampilDiDirektori: boolean;
  status: PendaftarStatus;
  inviteStatus: InviteStatus;
  createdAt: string;
}

export type NewPendaftarInput = Omit<PendaftarRecord, 'id' | 'status' | 'inviteStatus' | 'createdAt'>;
type DirectoryFields = Pick<PendaftarRecord, 'id' | 'namaLengkap' | 'angkatan' | 'prodi' | 'wilayah' | 'pekerjaan' | 'perusahaan' | 'fotoUrl' | 'siapMentoring'>;

interface DirectoryRow {
  id: string;
  nama_lengkap: string;
  angkatan: number;
  prodi: string;
  wilayah: string;
  pekerjaan: string | null;
  perusahaan: string | null;
  foto_url: string | null;
  siap_mentoring: boolean;
}

interface SupabasePendaftarRow extends DirectoryRow {
  whatsapp: string;
  email: string | null;
  tampil_di_direktori: boolean;
  status: PendaftarStatus;
  invite_status: InviteStatus;
  created_at: string;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'pendaftar.json');
const DIRECTORY_FIELDS = 'id,nama_lengkap,angkatan,prodi,wilayah,pekerjaan,perusahaan,foto_url,siap_mentoring';
const RECORD_FIELDS = `${DIRECTORY_FIELDS},whatsapp,email,tampil_di_direktori,status,invite_status,created_at`;
const PAGE_SIZE = 100;
let localQueue = Promise.resolve();

function requireAdminClient() {
  const client = getSupabaseAdminClient();
  if (!client) throw new Error('Registration storage is unavailable');
  return client;
}

export function isPendaftarId(id: unknown): id is string {
  return typeof id === 'string' && (
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ||
    (IS_DEMO_MODE && /^pnd-[\w-]{1,80}$/.test(id))
  );
}

function directoryFields(row: DirectoryRow): DirectoryFields {
  return {
    id: row.id,
    namaLengkap: row.nama_lengkap,
    angkatan: row.angkatan,
    prodi: row.prodi,
    wilayah: row.wilayah,
    pekerjaan: row.pekerjaan ?? undefined,
    perusahaan: row.perusahaan ?? undefined,
    fotoUrl: row.foto_url ?? undefined,
    siapMentoring: row.siap_mentoring === true,
  };
}

function mapRowToRecord(row: SupabasePendaftarRow): PendaftarRecord {
  return {
    ...directoryFields(row),
    whatsapp: row.whatsapp,
    email: row.email ?? undefined,
    tampilDiDirektori: row.tampil_di_direktori === true,
    status: row.status,
    inviteStatus: row.invite_status,
    createdAt: row.created_at,
  };
}

async function getLocalPendaftar(): Promise<PendaftarRecord[]> {
  try {
    const records: PendaftarRecord[] = JSON.parse(await fs.readFile(DATA_FILE, 'utf-8'));
    return records.map((record) => ({ ...record, inviteStatus: record.inviteStatus ?? 'not_sent' }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new Error('Demo registration storage is unreadable');
  }
}

function mutateLocal<T>(mutation: (list: PendaftarRecord[]) => { value: T; changed?: boolean }): Promise<T> {
  const next = localQueue.then(async () => {
    const list = await getLocalPendaftar();
    const { value, changed } = mutation(list);
    if (changed) {
      await fs.mkdir(DATA_DIR, { recursive: true });
      const temporaryFile = `${DATA_FILE}.${randomUUID()}.tmp`;
      try {
        await fs.writeFile(temporaryFile, JSON.stringify(list), { mode: 0o600 });
        await fs.rename(temporaryFile, DATA_FILE);
      } finally {
        await fs.rm(temporaryFile, { force: true });
      }
    }
    return value;
  });
  localQueue = next.then(() => undefined, () => undefined);
  return next;
}

async function selectRegistrations<T>(fields: string, directoryOnly = false): Promise<T[]> {
  const client = requireAdminClient();
  const rows: T[] = [];
  // Exact count lets us detect truncation even if PostgREST has a lower configured row limit.
  for (let offset = 0;;) {
    let query = client.from('pendaftar').select(fields, { count: 'exact' });
    if (directoryOnly) query = query.eq('status', 'disetujui').eq('tampil_di_direktori', true);
    const { data, error, count } = await query
      .order('created_at', { ascending: false }).order('id').range(offset, offset + PAGE_SIZE - 1);
    if (error || !data || count === null) throw new Error('Unable to read registrations');
    for (const row of data) rows.push(row as T);
    offset += data.length;
    if (offset >= count) return rows;
    if (data.length === 0) throw new Error('Incomplete registration listing');
  }
}

export async function getAllPendaftar(): Promise<PendaftarRecord[]> {
  if (IS_DEMO_MODE) return getLocalPendaftar();
  return (await selectRegistrations<SupabasePendaftarRow>(RECORD_FIELDS)).map(mapRowToRecord);
}

export async function getApprovedPendaftarCount(): Promise<number> {
  if (IS_DEMO_MODE) return (await getLocalPendaftar()).filter((item) => item.status === 'disetujui').length;
  const { count, error } = await requireAdminClient().from('pendaftar')
    .select('id', { count: 'exact', head: true }).eq('status', 'disetujui');
  if (error || count === null) throw new Error('Unable to count approved registrations');
  return count;
}

/** Aggregate-only data for public statistics: no identity fields leave this function. */
export async function getApprovedRegionSummary(): Promise<Array<{ wilayah: string; siapMentoring: boolean; status: 'disetujui' }>> {
  if (IS_DEMO_MODE) {
    return (await getLocalPendaftar()).filter((item) => item.status === 'disetujui')
      .map((item) => ({ wilayah: item.wilayah, siapMentoring: item.siapMentoring, status: 'disetujui' as const }));
  }
  const rows: Array<{ wilayah: string; siap_mentoring: boolean }> = [];
  const client = requireAdminClient();
  for (let offset = 0;;) {
    const { data, error, count } = await client.from('pendaftar').select('wilayah,siap_mentoring', { count: 'exact' })
      .eq('status', 'disetujui').order('id').range(offset, offset + PAGE_SIZE - 1);
    if (error || !data || count === null) throw new Error('Unable to summarise registrations');
    rows.push(...data);
    offset += data.length;
    if (offset >= count) break;
    if (data.length === 0) throw new Error('Incomplete registration summary');
  }
  return rows.map((row) => ({ wilayah: row.wilayah, siapMentoring: row.siap_mentoring === true, status: 'disetujui' as const }));
}

async function findApproved(column: 'email_normalized' | 'whatsapp_normalized', value: string) {
  if (IS_DEMO_MODE) {
    return (await getLocalPendaftar()).find((item) => item.status === 'disetujui' && (
      column === 'email_normalized' ? item.email?.trim().toLowerCase() : normalizeIndonesianWhatsApp(item.whatsapp)
    ) === value) ?? null;
  }
  const { data, error } = await requireAdminClient().from('pendaftar')
    .select(RECORD_FIELDS).eq(column, value).eq('status', 'disetujui').maybeSingle();
  if (error) throw new Error('Unable to look up approved registration');
  return data ? mapRowToRecord(data as unknown as SupabasePendaftarRow) : null;
}

export async function findApprovedPendaftarByEmail(email: string): Promise<PendaftarRecord | null> {
  const normalizedEmail = email.trim().toLowerCase();
  return normalizedEmail ? findApproved('email_normalized', normalizedEmail) : null;
}

export async function findApprovedPendaftarByWhatsApp(whatsapp: string): Promise<PendaftarRecord | null> {
  const normalizedWhatsApp = normalizeIndonesianWhatsApp(whatsapp);
  return normalizedWhatsApp ? findApproved('whatsapp_normalized', normalizedWhatsApp) : null;
}

export async function findPendaftarById(id: string): Promise<PendaftarRecord | null> {
  if (!isPendaftarId(id)) return null;
  if (IS_DEMO_MODE) return (await getLocalPendaftar()).find((item) => item.id === id) ?? null;
  const { data, error } = await requireAdminClient().from('pendaftar')
    .select(RECORD_FIELDS).eq('id', id).maybeSingle();
  if (error) throw new Error('Unable to look up registration');
  return data ? mapRowToRecord(data as unknown as SupabasePendaftarRow) : null;
}

type SaveResult = { success: true; record: PendaftarRecord } | { success: false; error: string };
const DUPLICATE: SaveResult = { success: false, error: 'Nomor WhatsApp atau alamat email sudah terdaftar.' };

export async function savePendaftar(
  input: NewPendaftarInput,
  admin?: { status: PendaftarStatus; actor: string }
): Promise<SaveResult> {
  const status = admin?.status ?? 'menunggu';
  if (IS_DEMO_MODE) {
    return mutateLocal<SaveResult>((list) => {
      if (list.some((item) => normalizeIndonesianWhatsApp(item.whatsapp) === input.whatsapp ||
          (input.email && item.email?.trim().toLowerCase() === input.email))) return { value: DUPLICATE };
      const record: PendaftarRecord = { ...input, id: randomUUID(), status, inviteStatus: 'not_sent', createdAt: new Date().toISOString() };
      list.unshift(record);
      return { value: { success: true, record }, changed: true };
    });
  }
  const { data, error } = await requireAdminClient().rpc('portal_create_pendaftar', {
    p_input: {
      nama_lengkap: input.namaLengkap,
      angkatan: input.angkatan,
      prodi: input.prodi,
      wilayah: input.wilayah,
      whatsapp: input.whatsapp,
      email: input.email ?? null,
      pekerjaan: input.pekerjaan ?? null,
      perusahaan: input.perusahaan ?? null,
      foto_url: input.fotoUrl ?? null,
      siap_mentoring: input.siapMentoring,
      tampil_di_direktori: input.tampilDiDirektori,
    },
    p_status: status,
    p_actor: admin?.actor ?? null,
  });
  if (error?.code === '23505') return DUPLICATE;
  if (error || !data?.id) throw new Error('Unable to save registration');
  return { success: true, record: mapRowToRecord(data as SupabasePendaftarRow) };
}

async function changeRegistration(id: string, actor: string, action: string, value?: string, token?: string) {
  const { data, error } = await requireAdminClient().rpc('portal_change_pendaftar', {
    p_id: id, p_actor: actor, p_action: action, p_value: value ?? null, p_token: token ?? null,
  });
  if (error || !data?.outcome) throw new Error('Unable to change registration');
  return data as { outcome: string; row?: SupabasePendaftarRow; changed?: boolean };
}

export async function updatePendaftarStatus(id: string, status: PendaftarStatus, actor: string) {
  if (IS_DEMO_MODE) {
    return mutateLocal<{ record: PendaftarRecord; changed: boolean } | null>((list) => {
      const record = list.find((item) => item.id === id);
      if (!record) return { value: null };
      const changed = record.status !== status;
      record.status = status;
      return { value: { record, changed }, changed };
    });
  }
  const result = await changeRegistration(id, actor, 'status', status);
  if (result.outcome === 'not_found') return null;
  if (result.outcome !== 'ok' || !result.row) throw new Error('Registration status was not saved');
  return { record: mapRowToRecord(result.row), changed: result.changed === true };
}

export async function claimPendaftarInvitation(id: string, actor: string) {
  const token = randomUUID();
  const result = await changeRegistration(id, actor, 'invite_claim', undefined, token);
  if (result.outcome === 'not_found' || result.outcome === 'ineligible' || result.outcome === 'busy') {
    return { outcome: result.outcome } as const;
  }
  if (result.outcome !== 'ok' || !result.row?.email) throw new Error('Invitation could not be started');
  return { outcome: 'ok' as const, email: result.row.email, token };
}

export async function settlePendaftarInvitation(id: string, actor: string, token: string, status: 'sent' | 'failed') {
  const result = await changeRegistration(id, actor, 'invite_result', status, token);
  if (result.outcome === 'not_found' || result.outcome === 'superseded') return null;
  if (result.outcome !== 'ok' || !result.row) throw new Error('Invitation result was not saved');
  return mapRowToRecord(result.row);
}

/** Pengurus sets or corrects the verified-login email of a registration (e.g. WhatsApp-only legacy members). */
export async function updatePendaftarEmail(id: string, email: string, actor: string) {
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !isValidEmail(normalized)) throw new Error('Invalid email');
  if (IS_DEMO_MODE) {
    return mutateLocal<PendaftarRecord | 'duplicate' | null>((list) => {
      const record = list.find((item) => item.id === id);
      if (!record) return { value: null };
      if (list.some((item) => item.id !== id && item.email?.trim().toLowerCase() === normalized)) return { value: 'duplicate' };
      record.email = normalized;
      record.inviteStatus = 'not_sent';
      return { value: record, changed: true };
    });
  }
  const { data, error } = await requireAdminClient().rpc('portal_change_pendaftar', {
    p_id: id, p_actor: actor, p_action: 'email', p_value: normalized, p_token: null,
  });
  if (error?.code === '23505') return 'duplicate' as const;
  if (error || !data?.outcome) throw new Error('Unable to change registration email');
  if (data.outcome === 'not_found') return null;
  return mapRowToRecord(data.row as SupabasePendaftarRow);
}

export class DuplicateContactError extends Error {}

export async function updatePendaftarProfile(
  id: string,
  updates: Partial<NewPendaftarInput>
): Promise<PendaftarRecord | null> {
  if (!isPendaftarId(id)) return null;
  const row: Record<string, unknown> = {};
  if (updates.namaLengkap !== undefined) row.nama_lengkap = updates.namaLengkap;
  if (updates.angkatan !== undefined) row.angkatan = updates.angkatan;
  if (updates.prodi !== undefined) row.prodi = updates.prodi;
  if (updates.wilayah !== undefined) row.wilayah = updates.wilayah;
  if (updates.whatsapp !== undefined) {
    const whatsapp = normalizeIndonesianWhatsApp(updates.whatsapp);
    if (!whatsapp) throw new Error('Invalid profile phone');
    updates.whatsapp = whatsapp;
    row.whatsapp = whatsapp;
  }
  if (updates.email !== undefined) {
    const email = updates.email.trim().toLowerCase();
    if (email && (email.length > 254 || !isValidEmail(email))) throw new Error('Invalid profile email');
    updates.email = email;
    row.email = email || null;
  }
  if (updates.pekerjaan !== undefined) row.pekerjaan = updates.pekerjaan || null;
  if (updates.perusahaan !== undefined) row.perusahaan = updates.perusahaan || null;
  if (updates.fotoUrl !== undefined) row.foto_url = updates.fotoUrl || null;
  if (updates.siapMentoring !== undefined) row.siap_mentoring = updates.siapMentoring;
  if (updates.tampilDiDirektori !== undefined) row.tampil_di_direktori = updates.tampilDiDirektori;
  if (!Object.keys(row).length) return findPendaftarById(id);
  if (IS_DEMO_MODE) {
    return mutateLocal<PendaftarRecord | null>((list) => {
      const index = list.findIndex((item) => item.id === id);
      if (index < 0) return { value: null };
      if (list.some((item) => item.id !== id && (
        (updates.whatsapp && normalizeIndonesianWhatsApp(item.whatsapp) === updates.whatsapp) ||
        (updates.email && item.email?.trim().toLowerCase() === updates.email)
      ))) throw new DuplicateContactError();
      const record = list[index];
      for (const key of Object.keys(updates) as (keyof NewPendaftarInput)[]) {
        if (updates[key] !== undefined) Object.assign(record, { [key]: updates[key] });
      }
      return { value: record, changed: true };
    });
  }
  const { data, error } = await requireAdminClient().from('pendaftar')
    .update(row).eq('id', id).select(RECORD_FIELDS).maybeSingle();
  if (error?.code === '23505') throw new DuplicateContactError();
  if (error) throw new Error('Unable to save registration profile');
  return data ? mapRowToRecord(data as unknown as SupabasePendaftarRow) : null;
}

export async function deletePendaftar(id: string, actor: string): Promise<boolean> {
  if (IS_DEMO_MODE) {
    return mutateLocal((list) => {
      const index = list.findIndex((item) => item.id === id);
      if (index < 0) return { value: false };
      list.splice(index, 1);
      return { value: true, changed: true };
    });
  }
  const result = await changeRegistration(id, actor, 'delete');
  if (result.outcome === 'not_found') return false;
  if (result.outcome !== 'ok') throw new Error('Registration was not deleted');
  return true;
}

export async function exportPendaftarCsv(): Promise<string> {
  const list = await getAllPendaftar();
  const headers = [
    'ID', 'Nama Lengkap', 'Angkatan', 'Program Studi', 'Wilayah Domisili', 'Nomor WhatsApp',
    'Email', 'Pekerjaan', 'Perusahaan', 'Siap Mentoring', 'Tampil di Direktori', 'Status Verifikasi',
    'Status Undangan', 'Tanggal Daftar',
  ];
  const escapeCsv = (value: string | number | undefined) => {
    let cell = String(value ?? '');
    // Spreadsheet apps may ignore leading controls/whitespace before formula markers.
    if (typeof value === 'string' && /^[\s\p{Cc}\p{Cf}]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(cell)) cell = `'${cell}`;
    return `"${cell.replace(/"/g, '""')}"`;
  };
  return [headers.map(escapeCsv).join(','), ...list.map((item) => [
    item.id, item.namaLengkap, item.angkatan, item.prodi, item.wilayah, item.whatsapp,
    item.email, item.pekerjaan, item.perusahaan, item.siapMentoring ? 'Ya' : 'Tidak',
    item.tampilDiDirektori ? 'Ya' : 'Tidak', item.status, item.inviteStatus, item.createdAt,
  ].map(escapeCsv).join(','))].join('\r\n');
}

export async function getApprovedAlumniProfiles(): Promise<AlumniProfile[]> {
  const approved = IS_DEMO_MODE
    ? (await getLocalPendaftar()).filter((item) => item.status === 'disetujui' && item.tampilDiDirektori === true)
    : (await selectRegistrations<DirectoryRow>(DIRECTORY_FIELDS, true)).map(directoryFields);
  return approved.map((item) => {
    const parts = item.namaLengkap.trim().split(/\s+/).filter(Boolean);
    const initials = parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : (parts[0]?.slice(0, 2) || 'AL').toUpperCase();
    return {
      id: item.id,
      nama: item.namaLengkap,
      prodi: item.prodi,
      angkatan: item.angkatan,
      wilayah: item.wilayah,
      industri: item.perusahaan ? `${item.pekerjaan || 'Profesional'} di ${item.perusahaan}` : item.pekerjaan || 'Alumni',
      pekerjaan: item.pekerjaan || 'Alumni UMS',
      perusahaan: item.perusahaan,
      bio: `Alumni ${item.prodi} UMS angkatan ${item.angkatan}, berdomisili di ${item.wilayah}.`,
      keahlian: item.pekerjaan ? [item.pekerjaan] : ['Networking & Karier'],
      mentoringFokus: item.siapMentoring ? 'Sharing pengalaman karier & industri' : undefined,
      isVerified: true,
      bersediaMentoring: item.siapMentoring,
      avatarInitials: initials,
      avatarUrl: item.fotoUrl,
    };
  });
}
