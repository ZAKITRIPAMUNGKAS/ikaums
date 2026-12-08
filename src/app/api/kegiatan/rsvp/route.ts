import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { getServerSession } from '@/lib/server-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';

const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
const VALID_ID = /^[\w-]{1,100}$/;

interface RsvpParticipant {
  id: string;
  nama: string;
  angkatan: number;
  wilayah: string;
  whatsapp?: string;
  catatan?: string;
  createdAt: string;
}

interface RawRsvpRow {
  kegiatan_id: string;
  pendaftar_id: string;
  catatan: string | null;
  created_at: string;
  pendaftar:
    | { id: string; nama_lengkap: string; angkatan: number; wilayah: string; whatsapp: string }
    | Array<{ id: string; nama_lengkap: string; angkatan: number; wilayah: string; whatsapp: string }>
    | null;
}

export async function GET(request: NextRequest) {
  try {
    const db = getSupabaseAdminClient();
    if (!db) {
      return NextResponse.json({ counts: {}, myRsvpIds: [], participants: {} }, { headers: HEADERS });
    }

    const session = await getServerSession();
    const isAdmin = session?.role === 'admin';
    const memberId = session?.role === 'member' ? session.sub : null;

    const filterId = request.nextUrl.searchParams.get('kegiatanId');
    if (filterId && !VALID_ID.test(filterId)) {
      return NextResponse.json({ error: 'ID kegiatan tidak valid.' }, { status: 400, headers: HEADERS });
    }

    let query = db
      .from('kegiatan_rsvp')
      .select('kegiatan_id, pendaftar_id, catatan, created_at, pendaftar(id, nama_lengkap, angkatan, wilayah, whatsapp)')
      .order('created_at', { ascending: true });

    if (filterId) query = query.eq('kegiatan_id', filterId);

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: 'Daftar peserta belum dapat dimuat.' }, { status: 503, headers: HEADERS });
    }

    const counts: Record<string, number> = {};
    const myRsvpIds: string[] = [];
    const participants: Record<string, RsvpParticipant[]> = {};

    for (const row of (data ?? []) as RawRsvpRow[]) {
      const kId = row.kegiatan_id;
      counts[kId] = (counts[kId] ?? 0) + 1;
      if (memberId && row.pendaftar_id === memberId) {
        myRsvpIds.push(kId);
      }

      const person = Array.isArray(row.pendaftar) ? row.pendaftar[0] : row.pendaftar;
      if (!person) continue;

      if (!participants[kId]) participants[kId] = [];
      const entry: RsvpParticipant = {
        id: person.id,
        nama: person.nama_lengkap,
        angkatan: person.angkatan,
        wilayah: person.wilayah,
        createdAt: row.created_at,
      };
      if (isAdmin) {
        entry.whatsapp = person.whatsapp;
        if (row.catatan) entry.catatan = row.catatan;
      }
      participants[kId].push(entry);
    }

    return NextResponse.json({ counts, myRsvpIds, participants }, { headers: HEADERS });
  } catch {
    return NextResponse.json({ error: 'Daftar peserta belum dapat dimuat.' }, { status: 503, headers: HEADERS });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (session?.role !== 'member') {
      return NextResponse.json(
        { error: 'Masuk dengan nomor WhatsApp terdaftar terlebih dahulu untuk ikut ngelist.' },
        { status: 401, headers: HEADERS }
      );
    }

    const body = await request.json().catch(() => null);
    const kegiatanId = typeof body?.kegiatanId === 'string' ? body.kegiatanId.trim() : '';
    const action = body?.action;
    const catatan = typeof body?.catatan === 'string' ? body.catatan.trim().slice(0, 200) : null;

    if (!VALID_ID.test(kegiatanId) || (action !== 'join' && action !== 'cancel')) {
      return NextResponse.json({ error: 'Permintaan tidak valid.' }, { status: 422, headers: HEADERS });
    }

    const db = getSupabaseAdminClient();
    if (!db) {
      return NextResponse.json({ error: 'Layanan belum tersedia.' }, { status: 503, headers: HEADERS });
    }

    const { data: kegiatan, error: kegErr } = await db
      .from('kegiatan')
      .select('id, kapasitas, status, terdaftar_count')
      .eq('id', kegiatanId)
      .maybeSingle();

    if (kegErr) {
      return NextResponse.json({ error: 'Gagal memeriksa agenda.' }, { status: 503, headers: HEADERS });
    }
    if (!kegiatan) {
      return NextResponse.json({ error: 'Agenda tidak ditemukan.' }, { status: 404, headers: HEADERS });
    }

    if (action === 'join') {
      if (kegiatan.status === 'Selesai') {
        return NextResponse.json({ error: 'Agenda ini sudah selesai.' }, { status: 409, headers: HEADERS });
      }

      const { data: existing } = await db
        .from('kegiatan_rsvp')
        .select('id')
        .eq('kegiatan_id', kegiatanId)
        .eq('pendaftar_id', session.sub)
        .maybeSingle();

      if (!existing && (kegiatan.terdaftar_count ?? 0) >= kegiatan.kapasitas) {
        return NextResponse.json({ error: 'Kuota peserta untuk agenda ini sudah penuh.' }, { status: 409, headers: HEADERS });
      }

      if (!existing) {
        const { error: insertErr } = await db.from('kegiatan_rsvp').insert({
          kegiatan_id: kegiatanId,
          pendaftar_id: session.sub,
          catatan: catatan || null,
        });
        if (insertErr && insertErr.code !== '23505') {
          return NextResponse.json({ error: 'Gagal menyimpan keikutsertaan.' }, { status: 503, headers: HEADERS });
        }
      }
    } else {
      const { error: delErr } = await db
        .from('kegiatan_rsvp')
        .delete()
        .eq('kegiatan_id', kegiatanId)
        .eq('pendaftar_id', session.sub);
      if (delErr) {
        return NextResponse.json({ error: 'Gagal membatalkan keikutsertaan.' }, { status: 503, headers: HEADERS });
      }
    }

    revalidateTag('public-community', { expire: 0 });

    const { data: updated } = await db
      .from('kegiatan')
      .select('terdaftar_count')
      .eq('id', kegiatanId)
      .maybeSingle();

    return NextResponse.json(
      {
        success: true,
        joined: action === 'join',
        count: updated?.terdaftar_count ?? 0,
      },
      { headers: HEADERS }
    );
  } catch {
    return NextResponse.json({ error: 'Permintaan belum dapat diproses.' }, { status: 503, headers: HEADERS });
  }
}
