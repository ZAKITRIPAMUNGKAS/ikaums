'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Navbar, Footer } from '@/components/Navigation';
import { PatternSection } from '@/components/PatternSection';
import { ANGKATAN_OPTIONS, FAKULTAS_PRODI_UMS, WILAYAH_JABODETABEK } from '@/data/ums-prodi';
import {
  Calendar,
  CheckCircle2,
  Copy,
  CreditCard,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Package,
  Sparkles,
  Upload,
} from 'lucide-react';

interface KalenderSettings {
  judul: string;
  deskripsi: string | null;
  harga_satuan: number;
  info_ongkir: string | null;
  bank_nama: string | null;
  bank_rekening: string | null;
  bank_atas_nama: string | null;
  batas_pesan: string | null;
  aktif: boolean;
}

interface PublicSponsor {
  id: string;
  nama_sponsor: string;
  nama_pic: string;
  angkatan: number | null;
  posisi_slot: string;
  logo_url: string | null;
  catatan: string | null;
}

const DEFAULT_SETTINGS: KalenderSettings = {
  judul: 'Kalender Dinding IKA UMS Jakarta Raya 2027',
  deskripsi:
    'Kalender resmi Keluarga Alumni Universitas Muhammadiyah Surakarta Wilayah Jakarta Raya. Setiap pemesanan sekaligus memperbarui pendataan alamat alumni untuk pengiriman ke rumah atau kantor.',
  harga_satuan: 50000,
  info_ongkir: 'Termasuk ongkos kirim Jabodetabek (pengiriman bertahap ke alamat rumah/kantor)',
  bank_nama: 'Dalam penetapan bendahara',
  bank_rekening: '-',
  bank_atas_nama: 'IKA UMS Wilayah Jabodetabek',
  batas_pesan: 'Menunggu konfirmasi gelombang cetak',
  aktif: true,
};

function formatRupiah(nominal: number): string {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(nominal);
}

export default function KalenderPage() {
  const [activeTab, setActiveTab] = useState<'pesan' | 'sponsor'>('pesan');
  const [settings, setSettings] = useState<KalenderSettings>(DEFAULT_SETTINGS);
  const [summary, setSummary] = useState({ totalOrders: 0, totalEksemplar: 0 });
  const [sponsors, setSponsors] = useState<PublicSponsor[]>([]);
  const [copiedRek, setCopiedRek] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);

  const [orderForm, setOrderForm] = useState({
    namaLengkap: '',
    angkatan: '1998',
    prodi: 'Teknik Sipil',
    wilayah: 'Jakarta Selatan',
    whatsapp: '',
    jumlah: 1,
    tipeAlamat: 'Rumah' as 'Rumah' | 'Kantor',
    alamatLengkap: '',
    catatan: '',
    buktiUrl: '',
  });
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [orderSuccess, setOrderSuccess] = useState<{ totalNominal: number; jumlah: number } | null>(null);

  const [sponsorForm, setSponsorForm] = useState({
    namaSponsor: '',
    namaPic: '',
    angkatan: '1995',
    whatsapp: '',
    posisiSlot: 'Halaman Depan / Belakang',
    nominalDukungan: '',
    logoUrl: '',
    catatan: '',
  });
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [submittingSponsor, setSubmittingSponsor] = useState(false);
  const [sponsorError, setSponsorError] = useState('');
  const [sponsorSuccess, setSponsorSuccess] = useState(false);

  const loadKalender = async () => {
    try {
      const res = await fetch('/api/kalender');
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      if (data.summary) setSummary(data.summary);
      if (Array.isArray(data.sponsors)) setSponsors(data.sponsors);
    } catch {}
  };

  useEffect(() => {
    let active = true;
    fetch('/api/kalender')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.settings) setSettings(data.settings);
        if (data.summary) setSummary(data.summary);
        if (Array.isArray(data.sponsors)) setSponsors(data.sponsors);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleUpload = async (file: File, kind: 'bukti' | 'sponsor') => {
    if (file.size > 2 * 1024 * 1024) {
      if (kind === 'bukti') setOrderError('Ukuran gambar maksimal 2 MB.');
      else setSponsorError('Ukuran logo maksimal 2 MB.');
      return;
    }
    if (kind === 'bukti') {
      setUploadingBukti(true);
      setOrderError('');
    } else {
      setUploadingLogo(true);
      setSponsorError('');
    }
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      const res = await fetch('/api/kalender/upload', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        if (kind === 'bukti') setOrderError(data.error || 'Gagal mengunggah bukti transfer.');
        else setSponsorError(data.error || 'Gagal mengunggah logo sponsor.');
        return;
      }
      if (kind === 'bukti') setOrderForm((prev) => ({ ...prev, buktiUrl: data.url }));
      else setSponsorForm((prev) => ({ ...prev, logoUrl: data.url }));
    } catch {
      if (kind === 'bukti') setOrderError('Kendala jaringan saat mengunggah bukti.');
      else setSponsorError('Kendala jaringan saat mengunggah logo.');
    } finally {
      if (kind === 'bukti') setUploadingBukti(false);
      else setUploadingLogo(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderError('');
    setSubmittingOrder(true);
    try {
      const res = await fetch('/api/kalender', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'order', ...orderForm, angkatan: Number(orderForm.angkatan) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setOrderError(data.error || 'Gagal mengirim pesanan kalender.');
        return;
      }
      setOrderSuccess({
        jumlah: orderForm.jumlah,
        totalNominal: Number(data.order?.total_nominal ?? orderForm.jumlah * settings.harga_satuan),
      });
      await loadKalender();
    } catch {
      setOrderError('Terjadi kendala jaringan saat menghubungi server.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSubmitSponsor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSponsorError('');
    setSubmittingSponsor(true);
    try {
      const res = await fetch('/api/kalender', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'sponsor',
          ...sponsorForm,
          angkatan: sponsorForm.angkatan ? Number(sponsorForm.angkatan) : null,
          nominalDukungan: sponsorForm.nominalDukungan ? Number(sponsorForm.nominalDukungan) : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSponsorError(data.error || 'Gagal mengirim pendaftaran sponsor.');
        return;
      }
      setSponsorSuccess(true);
    } catch {
      setSponsorError('Terjadi kendala jaringan saat menghubungi server.');
    } finally {
      setSubmittingSponsor(false);
    }
  };

  const handleCopyRek = async () => {
    if (!settings.bank_rekening || settings.bank_rekening === '-') return;
    try {
      await navigator.clipboard.writeText(settings.bank_rekening);
      setCopiedRek(true);
      setTimeout(() => setCopiedRek(false), 2000);
    } catch {}
  };

  const handleCopyShareWa = async () => {
    const lines = [
      `*${settings.judul.toUpperCase()}*`,
      '',
      settings.deskripsi || '',
      `💰 *Kontribusi:* ${formatRupiah(settings.harga_satuan)} / eks`,
      settings.bank_rekening && settings.bank_rekening !== '-'
        ? `🏦 *Rekening:* ${settings.bank_nama} ${settings.bank_rekening} a.n. ${settings.bank_atas_nama}`
        : '',
      '',
      `Pesan & isi alamat pengiriman (rumah/kantor) atau daftar sponsor di:\n${window.location.origin}/kalender`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedWa(true);
      setTimeout(() => setCopiedWa(false), 2000);
    } catch {}
  };

  const totalPreview = (Number(orderForm.jumlah) || 1) * settings.harga_satuan;

  return (
    <div className="min-h-screen bg-slate-50 text-[#0C2340] flex flex-col font-sans">
      <Navbar />

      <main className="flex-grow w-full">
        <PatternSection
          as="section"
          variant="contour"
          tone="tint"
          fade="top-right"
          patternOpacity={0.075}
          patternSize="180px"
          className="border-b border-slate-200"
          contentClassName="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 md:pt-8 md:pb-10"
        >
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-[#475569] mb-4">
            <Link href="/" className="hover:text-[#0C2340] transition-colors inline-flex items-center min-h-[44px]">
              Beranda
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#0C2340] font-semibold">Kalender 2027</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
            <header className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-[#92400E] text-xs font-bold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                Edisi Tahun Baru 2027 · Pendataan Alumni
              </div>
              <h1 className="text-[clamp(1.75rem,1.3rem+1.8vw,2.5rem)] font-extrabold tracking-[-0.02em] text-[#0C2340] leading-[1.15]">
                {settings.judul}
              </h1>
              <p className="text-base text-[#475569] leading-[1.6]">
                {settings.deskripsi}
              </p>
            </header>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                <span className="text-slate-500 block">Tercatat saat ini</span>
                <strong className="text-sm text-[#0C2340]">
                  {summary.totalOrders} Pemesan · {summary.totalEksemplar} Eks
                </strong>
              </div>
              <button
                type="button"
                onClick={handleCopyShareWa}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#0C2340] hover:bg-[#16325C] text-white text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#F59E0B]" />
                <span>{copiedWa ? 'Tersalin!' : 'Salin Info WA'}</span>
              </button>
            </div>
          </div>
        </PatternSection>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
          {/* Preview Desain Kalender */}
          <section aria-labelledby="preview-kalender-heading" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 id="preview-kalender-heading" className="text-lg sm:text-xl font-bold text-[#0C2340]">
                Preview Desain Kalender 2027
              </h2>
              {settings.batas_pesan && (
                <span className="text-xs font-semibold text-amber-900 bg-amber-100 px-3 py-1 rounded-full">
                  {settings.batas_pesan}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <figure className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/kalender-2027-foto.jpg"
                  alt="Preview halaman foto kebersamaan alumni IKA UMS Jabodetabek"
                  className="w-full aspect-[4/3] object-cover"
                />
                <figcaption className="px-4 py-3 text-xs text-slate-600 border-t border-slate-100">
                  Halaman dokumentasi kebersamaan alumni IKA UMS Wilayah Jakarta Raya &amp; slot sponsor.
                </figcaption>
              </figure>
              <figure className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/kalender-2027-halaman.jpg"
                  alt="Preview layout halaman tanggal kalender 2027 IKA UMS"
                  className="w-full aspect-[4/3] object-cover"
                />
                <figcaption className="px-4 py-3 text-xs text-slate-600 border-t border-slate-100">
                  Layout kalender bulanan dengan tanggal libur nasional &amp; ruang pendukung sponsor.
                </figcaption>
              </figure>
            </div>
          </section>

          {/* Info Harga & Rekening + Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 space-y-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xs">
                <div className="flex items-center gap-2.5 text-[#0C2340]">
                  <CreditCard className="w-5 h-5 text-[#F59E0B]" />
                  <h2 className="font-bold text-base">Info Harga &amp; Rekening</h2>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <span className="text-xs text-slate-500">Kontribusi per eksemplar</span>
                  <p className="text-2xl font-extrabold text-[#0C2340]">
                    {formatRupiah(settings.harga_satuan)}
                  </p>
                  {settings.info_ongkir && (
                    <p className="text-xs text-slate-600 leading-relaxed">{settings.info_ongkir}</p>
                  )}
                </div>

                <div className="space-y-2 text-xs text-slate-700 border-t border-slate-100 pt-3">
                  <p className="font-bold text-[#0C2340] uppercase tracking-wider text-[11px]">
                    Rekening Pembayaran / Sponsor
                  </p>
                  <p>
                    Bank: <strong>{settings.bank_nama || 'Dalam penetapan bendahara'}</strong>
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                    <span className="font-mono font-bold text-sm text-[#0C2340]">
                      {settings.bank_rekening || '-'}
                    </span>
                    {settings.bank_rekening && settings.bank_rekening !== '-' && (
                      <button
                        type="button"
                        onClick={handleCopyRek}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0C2340] hover:underline cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedRek ? 'Disalin' : 'Salin'}
                      </button>
                    )}
                  </div>
                  <p>
                    Atas nama: <strong>{settings.bank_atas_nama || 'IKA UMS Wilayah Jabodetabek'}</strong>
                  </p>
                </div>
              </div>

              {/* Daftar Sponsor Terverifikasi */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-3 shadow-2xs">
                <h3 className="font-bold text-sm text-[#0C2340]">Sponsor Pendukung ({sponsors.length})</h3>
                {sponsors.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada sponsor tercatat.</p>
                ) : (
                  <div className="space-y-2.5">
                    {sponsors.map((s) => (
                      <div key={s.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                        {s.logo_url && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={s.logo_url} alt={s.nama_sponsor} className="w-10 h-10 rounded-lg object-contain bg-white border border-slate-200 shrink-0" />
                        )}
                        <div className="min-w-0 text-xs">
                          <p className="font-bold text-[#0C2340]">{s.nama_sponsor}</p>
                          <p className="text-slate-600">
                            {s.nama_pic} {s.angkatan ? `(${s.angkatan})` : ''}
                          </p>
                          {s.catatan && <p className="text-slate-500 mt-0.5">{s.catatan}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </aside>

            <section className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-2xs space-y-6">
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('pesan')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
                    activeTab === 'pesan'
                      ? 'bg-[#0C2340] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Package className="w-4 h-4" />
                  Pesan Kalender
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('sponsor')}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold cursor-pointer transition-colors ${
                    activeTab === 'sponsor'
                      ? 'bg-[#0C2340] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <ImageIcon className="w-4 h-4" />
                  Daftar Jadi Sponsor
                </button>
              </div>

              {activeTab === 'pesan' ? (
                orderSuccess ? (
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-3">
                    <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
                    <h3 className="text-lg font-bold text-[#0C2340]">Pesanan Kalender Tercatat!</h3>
                    <p className="text-sm text-slate-700">
                      Terima kasih, <strong>{orderForm.namaLengkap}</strong>. Pesanan{' '}
                      <strong>{orderSuccess.jumlah} eksemplar</strong> (total{' '}
                      <strong>{formatRupiah(orderSuccess.totalNominal)}</strong>) sudah masuk dan data
                      alumnimu sekaligus diperbarui di database IKA UMS Jabodetabek.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderSuccess(null);
                        setOrderForm((prev) => ({ ...prev, alamatLengkap: '', catatan: '', buktiUrl: '' }));
                      }}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0C2340] text-white text-sm font-semibold cursor-pointer"
                    >
                      Pesan Lagi
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitOrder} className="space-y-4">
                    {orderError && (
                      <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                        {orderError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="kal-nama" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Nama Lengkap *
                        </label>
                        <input
                          id="kal-nama"
                          type="text"
                          required
                          placeholder="Nama lengkap + gelar (opsional)"
                          value={orderForm.namaLengkap}
                          onChange={(e) => setOrderForm({ ...orderForm, namaLengkap: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="kal-wa" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Nomor WhatsApp *
                        </label>
                        <input
                          id="kal-wa"
                          type="tel"
                          required
                          placeholder="081234567890"
                          value={orderForm.whatsapp}
                          onChange={(e) => setOrderForm({ ...orderForm, whatsapp: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label htmlFor="kal-angkatan" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Angkatan *
                        </label>
                        <select
                          id="kal-angkatan"
                          value={orderForm.angkatan}
                          onChange={(e) => setOrderForm({ ...orderForm, angkatan: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        >
                          {ANGKATAN_OPTIONS.map((yr) => (
                            <option key={yr} value={yr}>
                              {yr}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="kal-prodi" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Program Studi *
                        </label>
                        <select
                          id="kal-prodi"
                          value={orderForm.prodi}
                          onChange={(e) => setOrderForm({ ...orderForm, prodi: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        >
                          {FAKULTAS_PRODI_UMS.map((f) => (
                            <optgroup key={f.fakultas} label={f.fakultas}>
                              {f.prodi.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="kal-wilayah" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Wilayah Domisili *
                        </label>
                        <select
                          id="kal-wilayah"
                          value={orderForm.wilayah}
                          onChange={(e) => setOrderForm({ ...orderForm, wilayah: e.target.value })}
                          className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        >
                          {WILAYAH_JABODETABEK.map((w) => (
                            <option key={w.id} value={w.nama}>
                              {w.nama}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="kal-jumlah" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Jumlah Pesanan (Eksemplar) *
                        </label>
                        <input
                          id="kal-jumlah"
                          type="number"
                          min={1}
                          max={100}
                          required
                          value={orderForm.jumlah}
                          onChange={(e) => setOrderForm({ ...orderForm, jumlah: Math.max(1, Number(e.target.value) || 1) })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="kal-tipe-alamat" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Tujuan Pengiriman *
                        </label>
                        <select
                          id="kal-tipe-alamat"
                          value={orderForm.tipeAlamat}
                          onChange={(e) => setOrderForm({ ...orderForm, tipeAlamat: e.target.value === 'Kantor' ? 'Kantor' : 'Rumah' })}
                          className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        >
                          <option value="Rumah">Alamat Rumah</option>
                          <option value="Kantor">Alamat Kantor</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="kal-alamat" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                        Alamat Lengkap Pengiriman ({orderForm.tipeAlamat}) *
                      </label>
                      <textarea
                        id="kal-alamat"
                        rows={3}
                        required
                        placeholder="Jalan, nomor rumah/gedung, RT/RW, kelurahan, kecamatan, kota, dan kode pos"
                        value={orderForm.alamatLengkap}
                        onChange={(e) => setOrderForm({ ...orderForm, alamatLengkap: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                      <div>
                        <label htmlFor="kal-catatan" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                          Catatan (Opsional)
                        </label>
                        <input
                          id="kal-catatan"
                          type="text"
                          placeholder="Patokan alamat atau titip salam"
                          value={orderForm.catatan}
                          onChange={(e) => setOrderForm({ ...orderForm, catatan: e.target.value })}
                          className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-xs font-bold text-[#0C2340] uppercase">
                          Bukti Transfer (Opsional, bisa menyusul)
                        </span>
                        <label className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-[#0C2340] cursor-pointer">
                          <Upload className="w-4 h-4" />
                          <span>{uploadingBukti ? 'Mengunggah...' : orderForm.buktiUrl ? 'Ganti Bukti Transfer' : 'Upload Bukti Transfer'}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            disabled={uploadingBukti}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void handleUpload(f, 'bukti');
                            }}
                            className="sr-only"
                          />
                        </label>
                        {orderForm.buktiUrl && (
                          <p className="text-xs text-emerald-700 font-medium">Bukti transfer sudah terunggah.</p>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl bg-amber-50/70 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-700">
                        Total kontribusi ({orderForm.jumlah} eks × {formatRupiah(settings.harga_satuan)})
                      </span>
                      <strong className="text-lg font-extrabold text-[#0C2340]">{formatRupiah(totalPreview)}</strong>
                    </div>

                    <button
                      type="submit"
                      disabled={submittingOrder || !settings.aktif}
                      className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0C2340] hover:bg-[#16325C] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                    >
                      {submittingOrder ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4 text-[#F59E0B]" />}
                      <span>{submittingOrder ? 'Menyimpan Pesanan...' : 'Kirim Pesanan Kalender'}</span>
                    </button>
                  </form>
                )
              ) : sponsorSuccess ? (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-6 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto" />
                  <h3 className="text-lg font-bold text-[#0C2340]">Data Sponsor Diterima!</h3>
                  <p className="text-sm text-slate-700">
                    Terima kasih atas dukungan sponsor untuk Kalender IKA UMS Jakarta Raya 2027. Tim desain &amp; pengurus akan segera menindaklanjuti.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSponsorSuccess(false);
                      setSponsorForm({
                        namaSponsor: '',
                        namaPic: '',
                        angkatan: '1995',
                        whatsapp: '',
                        posisiSlot: 'Halaman Depan / Belakang',
                        nominalDukungan: '',
                        logoUrl: '',
                        catatan: '',
                      });
                    }}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#0C2340] text-white text-sm font-semibold cursor-pointer"
                  >
                    Daftarkan Sponsor Lain
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitSponsor} className="space-y-4">
                  {sponsorError && (
                    <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
                      {sponsorError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="sp-nama" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                        Nama Perusahaan / Brand / Usaha *
                      </label>
                      <input
                        id="sp-nama"
                        type="text"
                        required
                        placeholder="Contoh: PT Danendra Pakindo Jaya"
                        value={sponsorForm.namaSponsor}
                        onChange={(e) => setSponsorForm({ ...sponsorForm, namaSponsor: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="sp-pic" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                        Nama PIC / Alumni *
                      </label>
                      <input
                        id="sp-pic"
                        type="text"
                        required
                        placeholder="Contoh: Agus SBY - TM 95"
                        value={sponsorForm.namaPic}
                        onChange={(e) => setSponsorForm({ ...sponsorForm, namaPic: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="sp-angkatan" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                        Angkatan
                      </label>
                      <select
                        id="sp-angkatan"
                        value={sponsorForm.angkatan}
                        onChange={(e) => setSponsorForm({ ...sponsorForm, angkatan: e.target.value })}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                      >
                        {ANGKATAN_OPTIONS.map((yr) => (
                          <option key={yr} value={yr}>
                            {yr}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="sp-wa" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                        Nomor WhatsApp PIC *
                      </label>
                      <input
                        id="sp-wa"
                        type="tel"
                        required
                        placeholder="081234567890"
                        value={sponsorForm.whatsapp}
                        onChange={(e) => setSponsorForm({ ...sponsorForm, whatsapp: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="sp-slot" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                        Posisi Sponsor
                      </label>
                      <select
                        id="sp-slot"
                        value={sponsorForm.posisiSlot}
                        onChange={(e) => setSponsorForm({ ...sponsorForm, posisiSlot: e.target.value })}
                        className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                      >
                        <option value="Halaman Depan / Belakang">Halaman Depan / Belakang</option>
                        <option value="Halaman Depan">Halaman Depan</option>
                        <option value="Halaman Belakang">Halaman Belakang</option>
                        <option value="Footer Bulanan">Footer Bulanan</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <div>
                      <label htmlFor="sp-nominal" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                        Nominal Dukungan (Opsional, Rp)
                      </label>
                      <input
                        id="sp-nominal"
                        type="number"
                        min={0}
                        placeholder="Contoh: 1000000"
                        value={sponsorForm.nominalDukungan}
                        onChange={(e) => setSponsorForm({ ...sponsorForm, nominalDukungan: e.target.value })}
                        className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-xs font-bold text-[#0C2340] uppercase">
                        Logo Sponsor (Opsional, untuk tim desain)
                      </span>
                      <label className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-xs font-semibold text-[#0C2340] cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>{uploadingLogo ? 'Mengunggah...' : sponsorForm.logoUrl ? 'Ganti Logo' : 'Upload Logo (PNG/JPG/WebP)'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={uploadingLogo}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) void handleUpload(f, 'sponsor');
                          }}
                          className="sr-only"
                        />
                      </label>
                      {sponsorForm.logoUrl && (
                        <p className="text-xs text-emerald-700 font-medium">Logo sponsor sudah terunggah.</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="sp-catatan" className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
                      Tagline / Bidang Usaha (Untuk dicantumkan di kalender)
                    </label>
                    <input
                      id="sp-catatan"
                      type="text"
                      placeholder="Contoh: Specialist: Offset Printing, Packaging & Corrugated"
                      value={sponsorForm.catatan}
                      onChange={(e) => setSponsorForm({ ...sponsorForm, catatan: e.target.value })}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-slate-300 bg-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingSponsor}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#0C2340] hover:bg-[#16325C] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                  >
                    {submittingSponsor ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4 text-[#F59E0B]" />}
                    <span>{submittingSponsor ? 'Mengirim Data Sponsor...' : 'Kirim Data Sponsor'}</span>
                  </button>
                </form>
              )}
            </section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
