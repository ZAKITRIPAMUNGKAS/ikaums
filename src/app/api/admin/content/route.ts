import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import {
  CmsConflictError,
  CmsValidationError,
  getCmsData,
  getPublicCmsData,
  saveAgendaItem,
  deleteAgendaItem,
  savePengurusData,
  saveKomunitasSettings,
  saveLokerItem,
  deleteLokerItem,
  saveBeritaItem,
  deleteBeritaItem,
  saveLandingContent,
} from '@/lib/cms-store';
import { getServerSession } from '@/lib/server-auth';

const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
const BODY_LIMIT = 512 * 1024;

export async function GET() {
  try {
    const session = await getServerSession();
    if (session?.role === 'admin') return NextResponse.json(await getCmsData(), { headers: HEADERS });
    const data = await getPublicCmsData();
    return NextResponse.json({
      lokers: data.lokers,
      beritas: data.beritas.filter((berita) => berita.published),
      agendas: data.agendas,
      pengurus: data.pengurus,
      settings: data.settings,
    }, { headers: HEADERS });
  } catch {
    return NextResponse.json({ error: 'Konten belum dapat dimuat. Coba lagi.' }, { status: 503, headers: HEADERS });
  }
}

const MESSAGES = {
  agenda: 'Jadwal kopdar disimpan.',
  'agenda-delete': 'Jadwal kopdar dihapus.',
  loker: 'Info lowongan kerja disimpan.',
  'loker-delete': 'Info lowongan kerja dihapus.',
  berita: 'Berita & dokumentasi disimpan.',
  'berita-delete': 'Berita & dokumentasi dihapus.',
  pengurus: 'Data pengurus & koordinator wilayah disimpan.',
  settings: 'Pengaturan komunitas disimpan.',
  landing: 'Konten beranda disimpan.',
} as const;

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (session?.role !== 'admin') {
      return NextResponse.json({ error: 'Akses ditolak. Sesi pengurus diperlukan.' }, { status: 403, headers: HEADERS });
    }
    if (Number(request.headers.get('content-length') ?? 0) > BODY_LIMIT) {
      return NextResponse.json({ error: 'Ukuran konten melebihi batas.' }, { status: 413, headers: HEADERS });
    }
    const raw = await request.text();
    if (raw.length > BODY_LIMIT) return NextResponse.json({ error: 'Ukuran konten melebihi batas.' }, { status: 413, headers: HEADERS });
    const body = JSON.parse(raw) as { type?: unknown; data?: unknown; id?: unknown };
    const type = body.type as keyof typeof MESSAGES;
    if (!(type in MESSAGES)) return NextResponse.json({ error: 'Tipe konten tidak dikenal.' }, { status: 400, headers: HEADERS });
    const id = typeof body.id === 'string' && /^[\w-]{1,100}$/.test(body.id) ? body.id : null;
    const actor = session.sub;

    let item: unknown;
    if (type === 'agenda') item = await saveAgendaItem(body.data, actor);
    else if (type === 'loker') item = await saveLokerItem(body.data, actor);
    else if (type === 'berita') item = await saveBeritaItem(body.data, actor);
    else if (type === 'pengurus') item = await savePengurusData(body.data, actor);
    else if (type === 'settings') item = await saveKomunitasSettings(body.data, actor);
    else if (type === 'landing') item = await saveLandingContent(body.data, actor);
    else {
      if (!id) return NextResponse.json({ error: 'ID konten tidak valid.' }, { status: 400, headers: HEADERS });
      if (type === 'agenda-delete') {
        if (!await deleteAgendaItem(id, actor)) return NextResponse.json({ error: 'Jadwal tidak ditemukan.' }, { status: 404, headers: HEADERS });
      } else if (type === 'loker-delete') await deleteLokerItem(id, actor);
      else await deleteBeritaItem(id, actor);
    }

    revalidateTag('public-community', { expire: 0 });
    return NextResponse.json({ success: true, message: MESSAGES[type], item, data: item }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Format data tidak valid.' }, { status: 400, headers: HEADERS });
    if (error instanceof CmsValidationError) return NextResponse.json({ error: error.message }, { status: 422, headers: HEADERS });
    if (error instanceof CmsConflictError) {
      return NextResponse.json({ error: 'Konten diubah pengurus lain. Muat ulang lalu ulangi perubahan.' }, { status: 409, headers: HEADERS });
    }
    console.error('Could not save CMS content.');
    return NextResponse.json({ error: 'Konten belum tersimpan. Coba lagi.' }, { status: 503, headers: HEADERS });
  }
}
