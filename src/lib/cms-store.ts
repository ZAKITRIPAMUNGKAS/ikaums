import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { cacheLife, cacheTag } from 'next/cache';
import { getSupabaseAdminClient } from './supabase';
import { COMMUNITY_PLACEHOLDERS, IS_DEMO_MODE } from './config';
import { type LokerItem, DEFAULT_LOKERS } from '@/data/loker';

export { type LokerItem, DEFAULT_LOKERS };

export interface BeritaItem {
  id: string;
  judul: string;
  slug: string;
  kategori: string;
  tanggal: string;
  wilayah?: string;
  ringkasan: string;
  konten: string;
  fotoUrl?: string;
  captionFoto?: string;
  penulis?: string;
  published: boolean;
  createdAt: string;
}

export const AGENDA_JENIS_OPTIONS = [
  'Kopdar Wilayah',
  'Olahraga & Hobi',
  'Mentoring Alumni',
  'Info Kerja & Usaha',
  'Bakti Sosial',
  'Lainnya',
] as const;

export const AGENDA_STATUS_OPTIONS = [
  'Cek Minat / Tentative',
  'Terjadwal',
  'Penuh',
  'Selesai',
] as const;

export interface AgendaItem {
  id: string;
  judul: string;
  jenis: 'Kopdar Wilayah' | 'Olahraga & Hobi' | 'Mentoring Alumni' | 'Info Kerja & Usaha' | 'Bakti Sosial' | 'Lainnya' | string;
  tanggalWIB: string;
  jamWIB?: string;
  wilayah: string;
  lokasi: string;
  deskripsi?: string;
  mapsUrl?: string;
  gambar?: string;
  status?: string;
  kapasitas: number;
  terdaftarCount?: number;
  penanggungJawab?: string;
  createdAt: string;
}

export interface KorwilItem {
  nama: string;
  whatsapp: string;
  titikKumpul: string;
}

export interface PengurusData {
  dewanPembina: string;
  ketuaWilayah: string;
  wakilKetua: string;
  sekretaris: string;
  bendahara: string;
  bidangKarier: string;
  bidangUsaha: string;
  bidangKopdar: string;
  bidangHumas: string;
  korwil: Record<string, KorwilItem>;
}

export interface KomunitasSettings {
  contactWhatsapp: string;
  contactEmail: string;
  firstKopdarDate: string;
  firstKopdarLocation: string;
  ppIkaUmsStatus: string;
  heroPhotoCaption: string;
}

export interface LandingValueItem {
  judul: string;
  isi: string;
}

export interface LandingCityItem {
  nama: string;
  jumlah: string;
}

export interface LandingProgramItem {
  judul: string;
  deskripsi: string;
  href: string;
}

export interface LandingContent {
  heroEyebrow: string;
  heroTitle: string;
  heroHighlight: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroBadgeTitle: string;
  heroBadgeSubtitle: string;
  values: LandingValueItem[];
  sebaranTitle: string;
  sebaranDescription: string;
  sebaranCta: string;
  cities: LandingCityItem[];
  programEyebrow: string;
  programTitle: string;
  programDescription: string;
  programs: LandingProgramItem[];
  kopdarEyebrow: string;
  kopdarTitle: string;
  kopdarDescription: string;
  kopdarCta: string;
  ceritaTitle: string;
}

export interface CmsStoreData {
  agendas: AgendaItem[];
  pengurus: PengurusData;
  settings: KomunitasSettings;
  lokers: LokerItem[];
  beritas: BeritaItem[];
  landing: LandingContent;
}

export const DEFAULT_LANDING: LandingContent = {
  heroEyebrow: 'Ikatan Keluarga Alumni UMS',
  heroTitle: 'Jauh dari kampus, dekat sebagai',
  heroHighlight: 'keluarga.',
  heroSubtitle:
    'Temukan kembali teman, bangun koneksi, dan bertumbuh bersama alumni Universitas Muhammadiyah Surakarta di Jabodetabek.',
  heroPrimaryCta: 'Daftar jadi anggota',
  heroSecondaryCta: 'Jelajahi jaringan',
  heroBadgeTitle: 'Satu almamater. Banyak cerita.',
  heroBadgeSubtitle: 'Keluarga besar UMS di perantauan.',
  values: [
    { judul: 'Perluas Jaringan', isi: 'Terhubung kembali dengan sesama alumni UMS.' },
    { judul: 'Dukung Karier', isi: 'Mentoring, berbagi peluang, dan kolaborasi profesi.' },
    { judul: 'Ruang Bertemu', isi: 'Kopdar, diskusi, dan berbagai kegiatan bermanfaat.' },
  ],
  sebaranTitle: 'Satu Jaringan. Lima Kota.',
  sebaranDescription:
    'Sebaran alumni UMS di wilayah Jabodetabek yang terus bertumbuh. Mari lengkapi datamu, agar jejaring kita semakin kuat.',
  sebaranCta: 'Lihat sebaran alumni',
  cities: [
    { nama: 'Jakarta', jumlah: '' },
    { nama: 'Bogor', jumlah: '' },
    { nama: 'Depok', jumlah: '' },
    { nama: 'Tangerang', jumlah: '' },
    { nama: 'Bekasi', jumlah: '' },
  ],
  programEyebrow: 'Lebih dari Sekadar Kopdar',
  programTitle: 'Program untuk Alumni UMS',
  programDescription:
    'Berbagai inisiatif untuk saling terhubung, berbagi pengalaman, dan tumbuh bersama.',
  programs: [
    { judul: 'Kopdar & Silaturahmi', deskripsi: 'Temu alumni di berbagai wilayah Jabodetabek.', href: '#kopdar-section' },
    { judul: 'Mentoring Karier', deskripsi: 'Diskusi, bimbingan, dan berbagi pengalaman kerja.', href: '/peluang#mentoring' },
    { judul: 'Peluang & Kolaborasi', deskripsi: 'Info karier, proyek, dan kolaborasi lintas alumni.', href: '/peluang#loker' },
    { judul: 'Komunitas Minat', deskripsi: 'Ruang berkumpul sesuai minat dan bidang keahlian.', href: '/direktori' },
  ],
  kopdarEyebrow: 'Kopdar Pertama',
  kopdarTitle: 'Mulai dari Kotamu',
  kopdarDescription:
    'Kami sedang memetakan anggota dan agenda temu pertama di tiap wilayah Jabodetabek. Daftarkan dirimu sebagai anggota agar bisa kami kabari langsung lewat WhatsApp.',
  kopdarCta: 'Daftar jadi anggota',
  ceritaTitle: 'Cerita dari Keluarga UMS',
};

const DEFAULT_PENGURUS: PengurusData = {
  dewanPembina: 'Dalam penetapan musyawarah',
  ketuaWilayah: COMMUNITY_PLACEHOLDERS.chairpersonName,
  wakilKetua: 'Dalam penetapan musyawarah',
  sekretaris: 'Dalam penetapan musyawarah',
  bendahara: 'Dalam penetapan musyawarah',
  bidangKarier: 'Menunggu penetapan pengurus',
  bidangUsaha: 'Menunggu penetapan pengurus',
  bidangKopdar: 'Menunggu penetapan pengurus',
  bidangHumas: 'Menunggu penetapan pengurus',
  korwil: {
    'Jakarta Selatan': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Tebet & Blok M',
    },
    'Jakarta Pusat': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Cikini & Menteng',
    },
    'Jakarta Barat': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Tomang & Grogol',
    },
    'Jakarta Timur': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Rawamangun & Cawang',
    },
    'Jakarta Utara': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Kelapa Gading & Tanjung Priok',
    },
    'Tangerang Raya': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'BSD City & Bintaro',
    },
    'Bekasi': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Summarecon & Cikarang',
    },
    'Depok': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Margonda & Cinere',
    },
    'Bogor': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Pajajaran & Sentul',
    },
    'Karawang': {
      nama: 'Dalam penetapan',
      whatsapp: '',
      titikKumpul: 'Galuh Mas & KIIC',
    },
  },
};

const DEFAULT_SETTINGS: KomunitasSettings = {
  contactWhatsapp: COMMUNITY_PLACEHOLDERS.contactWhatsapp,
  contactEmail: COMMUNITY_PLACEHOLDERS.contactEmail,
  firstKopdarDate: COMMUNITY_PLACEHOLDERS.firstKopdarDate,
  firstKopdarLocation: COMMUNITY_PLACEHOLDERS.firstKopdarLocation,
  ppIkaUmsStatus: COMMUNITY_PLACEHOLDERS.ppIkaUmsStatus,
  heroPhotoCaption: COMMUNITY_PLACEHOLDERS.heroPhotoCaption,
};

const DEFAULT_AGENDAS: AgendaItem[] = [];

export const DEFAULT_BERITAS: BeritaItem[] = [
  {
    id: 'berita-kopdar-perdana-2026',
    judul: 'Kopdar Perdana IKA UMS Jabodetabek Sukses Digelar di Jakarta',
    slug: 'kopdar-perdana-ika-ums-jabodetabek-2026',
    kategori: 'Kopdar & Temu Alumni',
    tanggal: '15 Februari 2026',
    wilayah: 'Jakarta Pusat',
    ringkasan:
      'Silaturahmi tatap muka perdana alumni Universitas Muhammadiyah Surakarta di Jabodetabek berlangsung hangat, mempererat kebersamaan lintas fakultas dan angkatan.',
    konten:
      'Alumni Universitas Muhammadiyah Surakarta (UMS) yang berdomisili dan berkarier di wilayah Jakarta, Bogor, Depok, Tangerang, dan Bekasi sukses menyelenggarakan pertemuan tatap muka (Kopdar) perdana.\n\nKegiatan ini dihadiri oleh puluhan alumni lintas fakultas mulai dari Teknik, Ekonomi, Hukum, Farmasi, FKIP, Psikologi, Agama Islam, Geografi, hingga FKI dari angkatan senior hingga lulusan muda.\n\nDalam temu perdana ini, para alumni bersepakat memperkuat simpul komunikasi di 9 wilayah Jabodetabek, menyusun program pendampingan karier bagi lulusan baru, serta memperkuat sinergi profesional sesama alumni di perantauan.',
    fotoUrl: '/images/hero-kumpul-bolo-pisah.jpg',
    captionFoto: 'Kebersamaan alumni UMS lintas angkatan saat gelaran kopdar perdana di Jakarta.',
    penulis: 'Humas IKA UMS Jabodetabek',
    published: true,
    createdAt: '2026-02-15T10:00:00.000Z',
  },
];

const DATA_DIR = path.join(process.cwd(), '.data');
const CMS_FILE = path.join(DATA_DIR, 'cms.json');
const PUBLIC_TAG = 'public-community';

type DocumentKey = 'pengurus' | 'settings' | 'landing' | 'lokers' | 'beritas';
type Documents = Omit<CmsStoreData, 'agendas'>;

export class CmsConflictError extends Error {}
export class CmsValidationError extends Error {}

const DEFAULTS: CmsStoreData = {
  agendas: DEFAULT_AGENDAS,
  pengurus: DEFAULT_PENGURUS,
  settings: DEFAULT_SETTINGS,
  lokers: DEFAULT_LOKERS,
  beritas: DEFAULT_BERITAS,
  landing: DEFAULT_LANDING,
};

function withDefaults(partial: Partial<CmsStoreData>): CmsStoreData {
  return {
    agendas: Array.isArray(partial.agendas) ? partial.agendas : DEFAULTS.agendas,
    pengurus: { ...DEFAULT_PENGURUS, ...(partial.pengurus ?? {}), korwil: { ...DEFAULT_PENGURUS.korwil, ...(partial.pengurus?.korwil ?? {}) } },
    settings: { ...DEFAULT_SETTINGS, ...(partial.settings ?? {}) },
    lokers: Array.isArray(partial.lokers) ? partial.lokers : DEFAULTS.lokers,
    beritas: Array.isArray(partial.beritas) ? partial.beritas : DEFAULTS.beritas,
    landing: { ...DEFAULT_LANDING, ...(partial.landing ?? {}) },
  };
}

function requireClient() {
  const client = getSupabaseAdminClient();
  if (!client) throw new Error('Content storage is unavailable');
  return client;
}

// ---- Demo-only local file (never used when NEXT_PUBLIC_DEMO_MODE is off) ----
let localQueue = Promise.resolve();

async function readLocal(): Promise<CmsStoreData> {
  try {
    return withDefaults(JSON.parse(await fs.readFile(CMS_FILE, 'utf-8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return withDefaults({});
    // A corrupt file is reported, never silently replaced with defaults.
    throw new Error('Demo content storage is unreadable');
  }
}

function mutateLocal<T>(mutate: (data: CmsStoreData) => T): Promise<T> {
  const next = localQueue.then(async () => {
    const data = await readLocal();
    const value = mutate(data);
    await fs.mkdir(DATA_DIR, { recursive: true });
    const temporary = `${CMS_FILE}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, JSON.stringify(data, null, 2));
      await fs.rename(temporary, CMS_FILE);
    } finally {
      await fs.rm(temporary, { force: true });
    }
    return value;
  });
  localQueue = next.then(() => undefined, () => undefined);
  return next;
}

// ---- Supabase ----
interface KegiatanRow {
  id: string; judul: string; jenis: string; tanggal_wib: string; jam_wib: string | null;
  wilayah: string; lokasi: string | null; lokasi_spesifik: string | null;
  deskripsi: string | null; maps_url: string | null; gambar: string | null; status: string | null;
  kapasitas: number; terdaftar_count: number | null;
  penanggung_jawab: string | null; created_at: string;
}

function agendaFromRow(row: KegiatanRow): AgendaItem {
  return {
    id: row.id, judul: row.judul, jenis: row.jenis, tanggalWIB: row.tanggal_wib,
    jamWIB: row.jam_wib ?? undefined, wilayah: row.wilayah,
    lokasi: row.lokasi || row.lokasi_spesifik || '',
    deskripsi: row.deskripsi ?? undefined,
    mapsUrl: row.maps_url ?? undefined,
    gambar: row.gambar ?? undefined,
    status: row.status ?? 'Terjadwal',
    kapasitas: row.kapasitas,
    terdaftarCount: row.terdaftar_count ?? 0,
    penanggungJawab: row.penanggung_jawab ?? undefined, createdAt: row.created_at,
  };
}

async function readRemote(): Promise<{ data: CmsStoreData; versions: Partial<Record<DocumentKey, number>> }> {
  const client = requireClient();
  const [documents, kegiatan] = await Promise.all([
    client.from('portal_cms_documents').select('key,value,version'),
    client.from('kegiatan').select('*').order('created_at', { ascending: false }),
  ]);
  if (documents.error || !documents.data || kegiatan.error || !kegiatan.data) {
    throw new Error('Unable to read content');
  }
  const partial: Partial<CmsStoreData> = { agendas: (kegiatan.data as KegiatanRow[]).map(agendaFromRow) };
  const versions: Partial<Record<DocumentKey, number>> = {};
  for (const row of documents.data as Array<{ key: DocumentKey; value: never; version: number }>) {
    partial[row.key] = row.value;
    versions[row.key] = row.version;
  }
  return { data: withDefaults(partial), versions };
}

/** Strict read for pengurus: storage failures surface as errors. */
export async function getCmsData(): Promise<CmsStoreData> {
  return IS_DEMO_MODE ? readLocal() : (await readRemote()).data;
}

/**
 * Cached read for public pages. Falls back to the editorial defaults when storage is
 * unavailable so pages still prerender; it never writes.
 */
export async function getPublicCmsData(): Promise<CmsStoreData> {
  'use cache';
  cacheTag(PUBLIC_TAG);
  cacheLife('minutes');
  try {
    return await getCmsData();
  } catch {
    return withDefaults({});
  }
}

async function writeDocument<K extends DocumentKey>(
  key: K, actor: string, update: (current: Documents[K]) => Documents[K]
): Promise<Documents[K]> {
  if (IS_DEMO_MODE) {
    return mutateLocal((data) => {
      const value = update(data[key]);
      Object.assign(data, { [key]: value });
      return value;
    });
  }
  const client = requireClient();
  const { data, versions } = await readRemote();
  const value = update(data[key]);
  const version = versions[key];
  const result = version === undefined
    ? await client.from('portal_cms_documents').insert({ key, value, version: 1, updated_by: actor }).select('key')
    : await client.from('portal_cms_documents')
      .update({ value, version: version + 1, updated_by: actor, updated_at: new Date().toISOString() })
      .eq('key', key).eq('version', version).select('key');
  if (result.error?.code === '23505') throw new CmsConflictError();
  if (result.error) throw new Error('Unable to save content');
  if (!result.data?.length) throw new CmsConflictError();
  return value;
}

/** Replaces by id while keeping the original creation date, or prepends a new item. */
function upsertById<T extends { id: string; createdAt: string }>(list: T[], item: T): T[] {
  return list.some((entry) => entry.id === item.id)
    ? list.map((entry) => (entry.id === item.id ? { ...item, createdAt: entry.createdAt } : entry))
    : [item, ...list];
}

function requireRemoved<T extends { id: string }>(list: T[], id: string): T[] {
  const next = list.filter((entry) => entry.id !== id);
  if (next.length === list.length) throw new CmsValidationError('Konten tidak ditemukan.');
  return next;
}

// ---- Validation ----
function plainObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new CmsValidationError('Format konten tidak valid.');
  return value as Record<string, unknown>;
}

function text(record: Record<string, unknown>, key: string, max: number, required = false): string {
  const value = record[key];
  if (value === undefined || value === null || value === '') {
    if (required) throw new CmsValidationError(`Kolom ${key} wajib diisi.`);
    return '';
  }
  if (typeof value !== 'string' || value.length > max) throw new CmsValidationError(`Kolom ${key} tidak valid.`);
  return value.trim();
}

function optionalText(record: Record<string, unknown>, key: string, max: number) {
  return text(record, key, max) || undefined;
}

function contentId(record: Record<string, unknown>, prefix: string) {
  const id = record.id;
  if (id === undefined || id === '') return `${prefix}-${randomUUID()}`;
  if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)) throw new CmsValidationError('ID konten tidak valid.');
  return id;
}

function stringRecord<T>(value: unknown, template: T, max = 2000): T {
  const record = plainObject(value);
  const result = { ...template } as Record<string, unknown>;
  for (const key of Object.keys(template as object)) {
    if (typeof (template as Record<string, unknown>)[key] === 'string') result[key] = text(record, key, max);
  }
  return result as T;
}

function optionalHttpUrl(record: Record<string, unknown>, key: string, max: number): string | undefined {
  const raw = optionalText(record, key, max);
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new CmsValidationError(`Kolom ${key} harus berupa tautan http/https yang valid.`);
    }
    return parsed.href;
  } catch (err) {
    if (err instanceof CmsValidationError) throw err;
    throw new CmsValidationError(`Kolom ${key} harus berupa tautan URL yang valid.`);
  }
}

function optionalBannerImage(record: Record<string, unknown>, key: string, max: number): string | undefined {
  const raw = optionalText(record, key, max);
  if (!raw) return undefined;
  if (raw.startsWith('/images/') && !raw.includes('..') && !raw.includes('\\')) {
    return raw;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new CmsValidationError(`Kolom ${key} harus berupa path /images/... atau tautan http/https yang valid.`);
    }
    return parsed.href;
  } catch (err) {
    if (err instanceof CmsValidationError) throw err;
    throw new CmsValidationError(`Kolom ${key} harus berupa path /images/... atau tautan URL yang valid.`);
  }
}

// ---- Mutations ----
export async function saveAgendaItem(input: unknown, actor: string): Promise<AgendaItem> {
  const record = plainObject(input);
  const kapasitas = Number(record.kapasitas ?? 50);
  if (!Number.isInteger(kapasitas) || kapasitas < 1 || kapasitas > 10000) throw new CmsValidationError('Kapasitas tidak valid.');
  const agenda: AgendaItem = {
    id: contentId(record, 'ag'),
    judul: text(record, 'judul', 160, true),
    jenis: text(record, 'jenis', 80, true),
    tanggalWIB: text(record, 'tanggalWIB', 80, true),
    jamWIB: optionalText(record, 'jamWIB', 40),
    wilayah: text(record, 'wilayah', 80, true),
    lokasi: text(record, 'lokasi', 240, true),
    deskripsi: optionalText(record, 'deskripsi', 1500),
    mapsUrl: optionalHttpUrl(record, 'mapsUrl', 500),
    gambar: optionalBannerImage(record, 'gambar', 500),
    status: optionalText(record, 'status', 60) || 'Terjadwal',
    kapasitas,
    penanggungJawab: optionalText(record, 'penanggungJawab', 120),
    createdAt: new Date().toISOString(),
  };
  if (IS_DEMO_MODE) return mutateLocal((data) => { data.agendas = upsertById(data.agendas, agenda); return agenda; });
  const { data, error } = await requireClient().from('kegiatan').upsert({
    id: agenda.id, judul: agenda.judul, slug: agenda.id, jenis: agenda.jenis,
    tanggal_wib: agenda.tanggalWIB, jam_wib: agenda.jamWIB ?? null, wilayah: agenda.wilayah,
    lokasi: agenda.lokasi, deskripsi: agenda.deskripsi ?? null, maps_url: agenda.mapsUrl ?? null,
    gambar: agenda.gambar ?? null, status: agenda.status ?? 'Terjadwal', kapasitas: agenda.kapasitas,
    penanggung_jawab: agenda.penanggungJawab ?? null, updated_by: actor,
  }).select('*').single();
  if (error || !data) throw new Error('Unable to save agenda');
  return agendaFromRow(data as KegiatanRow);
}

export async function deleteAgendaItem(id: string, actor: string): Promise<boolean> {
  if (IS_DEMO_MODE) {
    return mutateLocal((data) => {
      const before = data.agendas.length;
      data.agendas = data.agendas.filter((agenda) => agenda.id !== id);
      return data.agendas.length < before;
    });
  }
  const { data, error } = await requireClient().rpc('portal_delete_kegiatan', { p_id: id, p_actor: actor });
  if (error) throw new Error('Unable to delete agenda');
  return data === true;
}

export async function savePengurusData(input: unknown, actor: string): Promise<PengurusData> {
  const record = plainObject(input);
  const pengurus = stringRecord(record, { ...DEFAULT_PENGURUS, korwil: undefined } as unknown as PengurusData, 160);
  const korwil = plainObject(record.korwil ?? {});
  pengurus.korwil = Object.fromEntries(Object.keys(DEFAULT_PENGURUS.korwil).map((wilayah) => {
    const entry = korwil[wilayah] === undefined ? DEFAULT_PENGURUS.korwil[wilayah] : korwil[wilayah];
    return [wilayah, stringRecord(entry, DEFAULT_PENGURUS.korwil[wilayah], 160)];
  }));
  return writeDocument('pengurus', actor, () => pengurus);
}

export async function saveKomunitasSettings(input: unknown, actor: string): Promise<KomunitasSettings> {
  const settings = stringRecord(input, DEFAULT_SETTINGS, 500);
  return writeDocument('settings', actor, () => settings);
}

export async function saveLandingContent(input: unknown, actor: string): Promise<LandingContent> {
  const record = plainObject(input);
  const landing = stringRecord(record, DEFAULT_LANDING, 1000);
  const list = <T>(key: 'values' | 'cities' | 'programs', template: T, max: number): T[] => {
    const value = record[key];
    if (!Array.isArray(value) || value.length > max) throw new CmsValidationError(`Daftar ${key} tidak valid.`);
    return value.map((entry) => stringRecord(entry, template, 500));
  };
  landing.values = list('values', { judul: '', isi: '' }, 12);
  landing.cities = list('cities', { nama: '', jumlah: '' }, 20);
  landing.programs = list('programs', { judul: '', deskripsi: '', href: '' }, 12);
  for (const program of landing.programs) {
    if (program.href && !/^(\/(?![/\\])|#[\w-]+$)/.test(program.href)) {
      throw new CmsValidationError('Tautan program harus berupa halaman internal atau bagian halaman (#).');
    }
  }
  return writeDocument('landing', actor, () => landing);
}

export async function saveLokerItem(input: unknown, actor: string): Promise<LokerItem> {
  const record = plainObject(input);
  const kualifikasi = record.kualifikasi;
  if (!Array.isArray(kualifikasi) || kualifikasi.length > 30 || kualifikasi.some((item) => typeof item !== 'string' || item.length > 300)) {
    throw new CmsValidationError('Kualifikasi tidak valid.');
  }
  const tipeKerja = text(record, 'tipeKerja', 40, true);
  const sistemKerja = text(record, 'sistemKerja', 40, true);
  const status = text(record, 'status', 10, true);
  if (!['Penuh Waktu', 'Paruh Waktu', 'Magang', 'Kontrak'].includes(tipeKerja) ||
      !['On-site', 'Hybrid', 'Remote'].includes(sistemKerja) || !['Aktif', 'Tutup'].includes(status)) {
    throw new CmsValidationError('Jenis, sistem, atau status lowongan tidak valid.');
  }
  const linkLamar = optionalText(record, 'linkLamar', 500);
  if (linkLamar && !/^https:\/\//.test(linkLamar)) throw new CmsValidationError('Tautan lamaran harus memakai https://.');
  const loker: LokerItem = {
    id: contentId(record, 'loker'),
    posisi: text(record, 'posisi', 160, true),
    perusahaan: text(record, 'perusahaan', 160, true),
    industri: text(record, 'industri', 160),
    wilayah: text(record, 'wilayah', 80, true),
    tipeKerja: tipeKerja as LokerItem['tipeKerja'],
    sistemKerja: sistemKerja as LokerItem['sistemKerja'],
    gajiPerkiraan: optionalText(record, 'gajiPerkiraan', 120),
    alumniRujukan: optionalText(record, 'alumniRujukan', 160),
    kualifikasi: kualifikasi.map((item: string) => item.trim()).filter(Boolean),
    deskripsi: text(record, 'deskripsi', 4000, true),
    kontakLamar: text(record, 'kontakLamar', 200, true),
    linkLamar,
    status: status as LokerItem['status'],
    createdAt: new Date().toISOString(),
  };
  const saved = await writeDocument('lokers', actor, (current) => upsertById(current, loker));
  return saved.find((entry) => entry.id === loker.id) ?? loker;
}

export async function deleteLokerItem(id: string, actor: string): Promise<void> {
  await writeDocument('lokers', actor, (current) => requireRemoved(current, id));
}

export async function saveBeritaItem(input: unknown, actor: string): Promise<BeritaItem> {
  const record = plainObject(input);
  const judul = text(record, 'judul', 200, true);
  const fotoUrl = optionalText(record, 'fotoUrl', 2000);
  if (fotoUrl && !/^(https:\/\/|\/(?!\/))/.test(fotoUrl)) throw new CmsValidationError('Foto harus berupa tautan https:// atau berkas situs.');
  const berita: BeritaItem = {
    id: contentId(record, 'berita'),
    judul,
    slug: (optionalText(record, 'slug', 100) ?? judul).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80),
    kategori: text(record, 'kategori', 80, true),
    tanggal: text(record, 'tanggal', 80, true),
    wilayah: optionalText(record, 'wilayah', 80),
    ringkasan: text(record, 'ringkasan', 600, true),
    konten: text(record, 'konten', 20000, true),
    fotoUrl,
    captionFoto: optionalText(record, 'captionFoto', 300),
    penulis: optionalText(record, 'penulis', 120),
    published: record.published === true,
    createdAt: new Date().toISOString(),
  };
  const saved = await writeDocument('beritas', actor, (current) => upsertById(current, berita));
  return saved.find((entry) => entry.id === berita.id) ?? berita;
}

export async function deleteBeritaItem(id: string, actor: string): Promise<void> {
  await writeDocument('beritas', actor, (current) => requireRemoved(current, id));
}
