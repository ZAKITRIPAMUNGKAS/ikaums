import { NextRequest, NextResponse } from 'next/server';
import { FAKULTAS_PRODI_UMS, WILAYAH_JABODETABEK, normalizeIndonesianWhatsApp } from '@/data/ums-prodi';
import { getServerSession } from '@/lib/server-auth';
import { getSupabaseAdminClient } from '@/lib/supabase';

const HEADERS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
const VALID_ORDER_STATUS = new Set(['menunggu_bayar', 'lunas', 'diproses', 'dikirim', 'dibatalkan']);
const VALID_SPONSOR_STATUS = new Set(['menunggu', 'disetujui', 'dibatalkan']);
const VALID_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function optionalSafeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const val = raw.trim().slice(0, 500);
  try {
    const parsed = new URL(val);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
  } catch {}
  return null;
}

export async function GET() {
  try {
    const db = getSupabaseAdminClient();
    if (!db) {
      return NextResponse.json({ error: 'Layanan kalender belum tersedia.' }, { status: 503, headers: HEADERS });
    }

    const session = await getServerSession();
    const isAdmin = session?.role === 'admin';

    const [settingsRes, ordersRes, sponsorsRes] = await Promise.all([
      db.from('kalender_settings').select('*').eq('id', 'default').maybeSingle(),
      db.from('kalender_orders').select('*').order('created_at', { ascending: false }),
      db.from('kalender_sponsors').select('*').order('created_at', { ascending: false }),
    ]);

    if (settingsRes.error || ordersRes.error || sponsorsRes.error) {
      return NextResponse.json({ error: 'Data kalender belum dapat dimuat.' }, { status: 503, headers: HEADERS });
    }

    const allOrders = ordersRes.data ?? [];
    const activeOrders = allOrders.filter((o) => o.status !== 'dibatalkan');
    const summary = {
      totalOrders: activeOrders.length,
      totalEksemplar: activeOrders.reduce((acc, o) => acc + (Number(o.jumlah) || 0), 0),
    };

    const allSponsors = sponsorsRes.data ?? [];
    const publicSponsors = allSponsors
      .filter((s) => s.status === 'disetujui')
      .map((s) => ({
        id: s.id,
        nama_sponsor: s.nama_sponsor,
        nama_pic: s.nama_pic,
        angkatan: s.angkatan,
        posisi_slot: s.posisi_slot,
        logo_url: s.logo_url,
        catatan: s.catatan,
      }));

    if (!isAdmin) {
      return NextResponse.json(
        { settings: settingsRes.data, summary, sponsors: publicSponsors },
        { headers: HEADERS }
      );
    }

    return NextResponse.json(
      {
        settings: settingsRes.data,
        summary,
        sponsors: publicSponsors,
        orders: allOrders,
        allSponsors,
      },
      { headers: HEADERS }
    );
  } catch {
    return NextResponse.json({ error: 'Data kalender belum dapat dimuat.' }, { status: 503, headers: HEADERS });
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getSupabaseAdminClient();
    if (!db) {
      return NextResponse.json({ error: 'Layanan kalender belum tersedia.' }, { status: 503, headers: HEADERS });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Format data tidak valid.' }, { status: 400, headers: HEADERS });
    }

    const type = body.type;

    if (type === 'order') {
      const nama = typeof body.namaLengkap === 'string' ? body.namaLengkap.trim().slice(0, 160) : '';
      const angkatan = Number(body.angkatan);
      const prodi = typeof body.prodi === 'string' ? body.prodi.trim() : '';
      const wilayah = typeof body.wilayah === 'string' ? body.wilayah.trim() : '';
      const waRaw = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
      const whatsapp = normalizeIndonesianWhatsApp(waRaw);
      const jumlah = Number(body.jumlah ?? 1);
      const tipeAlamat = body.tipeAlamat === 'Kantor' ? 'Kantor' : 'Rumah';
      const alamatLengkap = typeof body.alamatLengkap === 'string' ? body.alamatLengkap.trim().slice(0, 600) : '';
      const catatan = typeof body.catatan === 'string' ? body.catatan.trim().slice(0, 300) : null;
      const buktiUrl = optionalSafeUrl(body.buktiUrl);

      if (nama.length < 3) {
        return NextResponse.json({ error: 'Nama lengkap minimal 3 karakter.' }, { status: 422, headers: HEADERS });
      }
      if (!Number.isInteger(angkatan) || angkatan < 1970 || angkatan > 2040) {
        return NextResponse.json({ error: 'Tahun angkatan tidak valid.' }, { status: 422, headers: HEADERS });
      }
      if (!FAKULTAS_PRODI_UMS.some((f) => f.prodi.includes(prodi))) {
        return NextResponse.json({ error: 'Pilih program studi yang tersedia.' }, { status: 422, headers: HEADERS });
      }
      if (!WILAYAH_JABODETABEK.some((w) => w.nama === wilayah)) {
        return NextResponse.json({ error: 'Pilih wilayah domisili yang tersedia.' }, { status: 422, headers: HEADERS });
      }
      if (!whatsapp || !/^\+628[0-9]{8,12}$/.test(whatsapp)) {
        return NextResponse.json({ error: 'Masukkan nomor WhatsApp Indonesia yang valid.' }, { status: 422, headers: HEADERS });
      }
      if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 100) {
        return NextResponse.json({ error: 'Jumlah pesanan harus antara 1 sampai 100.' }, { status: 422, headers: HEADERS });
      }
      if (alamatLengkap.length < 10) {
        return NextResponse.json({ error: 'Alamat pengiriman lengkap minimal 10 karakter.' }, { status: 422, headers: HEADERS });
      }

      const { data: settings } = await db
        .from('kalender_settings')
        .select('harga_satuan, aktif')
        .eq('id', 'default')
        .maybeSingle();

      if (settings && settings.aktif === false) {
        return NextResponse.json({ error: 'Pemesanan kalender sedang ditutup sementara.' }, { status: 409, headers: HEADERS });
      }

      // Sinkronkan otomatis ke database alumni (public.pendaftar) jika nomor WA belum ada
      let pendaftarId: string | null = null;
      const existingMember = await db
        .from('pendaftar')
        .select('id')
        .eq('whatsapp_normalized', whatsapp)
        .maybeSingle();

      if (existingMember.data?.id) {
        pendaftarId = existingMember.data.id;
      } else {
        const createdPendaftar = await db.rpc('portal_create_pendaftar', {
          p_input: {
            nama_lengkap: nama,
            angkatan,
            prodi,
            wilayah,
            whatsapp,
            siap_mentoring: false,
            tampil_di_direktori: false,
          },
          p_status: 'menunggu',
          p_actor: null,
        });
        if (createdPendaftar.data && typeof createdPendaftar.data === 'object' && 'id' in createdPendaftar.data) {
          pendaftarId = String((createdPendaftar.data as { id: unknown }).id);
        }
      }

      const hargaSatuan = Number(settings?.harga_satuan ?? 50000);
      const totalNominal = jumlah * hargaSatuan;

      const { data: order, error: orderErr } = await db
        .from('kalender_orders')
        .insert({
          pendaftar_id: pendaftarId,
          nama_lengkap: nama,
          angkatan,
          prodi,
          wilayah,
          whatsapp,
          jumlah,
          tipe_alamat: tipeAlamat,
          alamat_lengkap: alamatLengkap,
          catatan: catatan || null,
          total_nominal: totalNominal,
          bukti_url: buktiUrl,
          status: 'menunggu_bayar',
        })
        .select('*')
        .single();

      if (orderErr || !order) {
        return NextResponse.json({ error: 'Gagal menyimpan pesanan kalender.' }, { status: 503, headers: HEADERS });
      }

      return NextResponse.json(
        {
          success: true,
          message: 'Pesanan kalender berhasil dicatat dan data alumni tersinkron ke database.',
          order,
        },
        { headers: HEADERS }
      );
    }

    if (type === 'sponsor') {
      const namaSponsor = typeof body.namaSponsor === 'string' ? body.namaSponsor.trim().slice(0, 160) : '';
      const namaPic = typeof body.namaPic === 'string' ? body.namaPic.trim().slice(0, 120) : '';
      const angkatan = body.angkatan ? Number(body.angkatan) : null;
      const waRaw = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
      const whatsapp = normalizeIndonesianWhatsApp(waRaw);
      const posisiSlot = typeof body.posisiSlot === 'string' ? body.posisiSlot.trim().slice(0, 80) : 'Halaman Depan / Belakang';
      const nominalDukungan = body.nominalDukungan ? Number(body.nominalDukungan) : null;
      const logoUrl = optionalSafeUrl(body.logoUrl);
      const catatan = typeof body.catatan === 'string' ? body.catatan.trim().slice(0, 300) : null;

      if (namaSponsor.length < 2 || namaPic.length < 2) {
        return NextResponse.json({ error: 'Nama sponsor dan nama PIC wajib diisi.' }, { status: 422, headers: HEADERS });
      }
      if (!whatsapp || !/^\+628[0-9]{8,12}$/.test(whatsapp)) {
        return NextResponse.json({ error: 'Masukkan nomor WhatsApp Indonesia yang valid.' }, { status: 422, headers: HEADERS });
      }

      const { data: sponsor, error: sponsorErr } = await db
        .from('kalender_sponsors')
        .insert({
          nama_sponsor: namaSponsor,
          nama_pic: namaPic,
          angkatan: angkatan && Number.isInteger(angkatan) ? angkatan : null,
          whatsapp,
          posisi_slot: posisiSlot || 'Halaman Depan / Belakang',
          nominal_dukungan: nominalDukungan && Number.isFinite(nominalDukungan) && nominalDukungan > 0 ? Math.round(nominalDukungan) : null,
          logo_url: logoUrl,
          catatan: catatan || null,
          status: 'menunggu',
        })
        .select('*')
        .single();

      if (sponsorErr || !sponsor) {
        return NextResponse.json({ error: 'Gagal menyimpan pendaftaran sponsor.' }, { status: 503, headers: HEADERS });
      }

      return NextResponse.json(
        { success: true, message: 'Data sponsor berhasil dikirim untuk direkap tim desain.', sponsor },
        { headers: HEADERS }
      );
    }

    // Admin-only actions below
    const session = await getServerSession();
    if (session?.role !== 'admin') {
      return NextResponse.json({ error: 'Akses ditolak. Sesi pengurus diperlukan.' }, { status: 403, headers: HEADERS });
    }

    if (type === 'settings') {
      const hargaSatuan = Number(body.harga_satuan ?? 50000);
      if (!Number.isInteger(hargaSatuan) || hargaSatuan < 0 || hargaSatuan > 10000000) {
        return NextResponse.json({ error: 'Harga satuan tidak valid.' }, { status: 422, headers: HEADERS });
      }
      const { data: updated, error } = await db
        .from('kalender_settings')
        .upsert({
          id: 'default',
          judul: typeof body.judul === 'string' && body.judul.trim() ? body.judul.trim().slice(0, 160) : 'Kalender Dinding IKA UMS Jakarta Raya 2027',
          deskripsi: typeof body.deskripsi === 'string' ? body.deskripsi.trim().slice(0, 600) : null,
          harga_satuan: hargaSatuan,
          info_ongkir: typeof body.info_ongkir === 'string' ? body.info_ongkir.trim().slice(0, 240) : null,
          bank_nama: typeof body.bank_nama === 'string' ? body.bank_nama.trim().slice(0, 80) : null,
          bank_rekening: typeof body.bank_rekening === 'string' ? body.bank_rekening.trim().slice(0, 80) : null,
          bank_atas_nama: typeof body.bank_atas_nama === 'string' ? body.bank_atas_nama.trim().slice(0, 120) : null,
          batas_pesan: typeof body.batas_pesan === 'string' ? body.batas_pesan.trim().slice(0, 120) : null,
          aktif: body.aktif !== false,
          updated_by: session.sub,
          updated_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error || !updated) {
        return NextResponse.json({ error: 'Gagal menyimpan pengaturan kalender.' }, { status: 503, headers: HEADERS });
      }
      return NextResponse.json({ success: true, message: 'Pengaturan kalender disimpan.', settings: updated }, { headers: HEADERS });
    }

    if (type === 'order_status') {
      const id = typeof body.id === 'string' ? body.id : '';
      const status = typeof body.status === 'string' ? body.status : '';
      if (!VALID_UUID.test(id) || !VALID_ORDER_STATUS.has(status)) {
        return NextResponse.json({ error: 'ID atau status pesanan tidak valid.' }, { status: 422, headers: HEADERS });
      }
      const { error } = await db.from('kalender_orders').update({ status }).eq('id', id);
      if (error) {
        return NextResponse.json({ error: 'Gagal memperbarui status pesanan.' }, { status: 503, headers: HEADERS });
      }
      return NextResponse.json({ success: true, message: 'Status pesanan diperbarui.' }, { headers: HEADERS });
    }

    if (type === 'sponsor_status') {
      const id = typeof body.id === 'string' ? body.id : '';
      const status = typeof body.status === 'string' ? body.status : '';
      if (!VALID_UUID.test(id) || !VALID_SPONSOR_STATUS.has(status)) {
        return NextResponse.json({ error: 'ID atau status sponsor tidak valid.' }, { status: 422, headers: HEADERS });
      }
      const { error } = await db.from('kalender_sponsors').update({ status }).eq('id', id);
      if (error) {
        return NextResponse.json({ error: 'Gagal memperbarui status sponsor.' }, { status: 503, headers: HEADERS });
      }
      return NextResponse.json({ success: true, message: 'Status sponsor diperbarui.' }, { headers: HEADERS });
    }

    return NextResponse.json({ error: 'Tipe permintaan tidak dikenal.' }, { status: 400, headers: HEADERS });
  } catch {
    return NextResponse.json({ error: 'Permintaan belum dapat diproses.' }, { status: 503, headers: HEADERS });
  }
}
