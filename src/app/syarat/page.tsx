import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Navbar, Footer } from '@/components/Navigation';
import { RegistrationLink } from '@/components/MembershipAction';
import { PatternSection } from '@/components/PatternSection';
import { COMMUNITY_PLACEHOLDERS } from '@/lib/config';

export const metadata: Metadata = {
  title: 'Ketentuan Komunitas | IKA UMS Wilayah Jabodetabek',
  description:
    'Aturan sederhana penggunaan situs, etika berinteraksi, dan batasan penggunaan data anggota IKA UMS Wilayah Jabodetabek.',
};

export default function SyaratPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-[#0C2340] flex flex-col font-sans selection:bg-[#0C2340] selection:text-white">
      <Navbar />

      <main className="flex-grow  w-full">
        <PatternSection
          as="section"
          variant="dots"
          tone="tint"
          fade="right-focus"
          patternOpacity={0.05}
          patternSize="24px"
          className="border-b border-slate-200"
          contentClassName="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-8 sm:pt-8 sm:pb-10"
        >
          <nav aria-label="Breadcrumb" className="text-sm text-[#475569] mb-4 flex items-center gap-2">
            <Link
              href="/"
              className="hover:text-[#0C2340] transition-colors inline-flex items-center min-h-[44px]"
            >
              Beranda
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-[#0C2340] font-medium">Ketentuan Komunitas</span>
          </nav>

          <header className="space-y-3">
            <span className="inline-block text-sm font-semibold text-[#92400E]">
              Aturan Bersama
            </span>
            <h1 className="text-[clamp(1.75rem,1.3rem+1.8vw,2.5rem)] font-bold tracking-[-0.02em] text-[#0C2340]">
              Ketentuan &amp; Etika Komunitas IKA UMS Jabodetabek
            </h1>
            <p className="text-base text-[#475569] leading-[1.6]">
              Kesepakatan dasar agar Daftar Anggota, jadwal kopdar, Mentoring Alumni, serta Info Kerja &amp;
              Usaha tetap aman dan saling menghormati bagi seluruh alumni Universitas Muhammadiyah Surakarta.
            </p>
            <p className="text-base text-[#475569]">
              Status organisasi: {COMMUNITY_PLACEHOLDERS.ppIkaUmsStatus}
            </p>
          </header>
        </PatternSection>

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-14 w-full relative z-[1]">
        <div className="py-8 space-y-8 text-base text-[#334155] leading-[1.6]">
          <section className="space-y-2.5">
            <h2 className="text-xl font-bold text-[#0C2340]">
              1. Siapa yang Dapat Mendaftar
            </h2>
            <p>
              Komunitas ini ditujukan bagi lulusan maupun alumni Universitas Muhammadiyah Surakarta
              (diploma, sarjana, profesi, maupun pascasarjana) yang saat ini berdomisili, bekerja, atau
              banyak beraktivitas di Jakarta, Bogor, Depok, Tangerang, dan Bekasi.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-xl font-bold text-[#0C2340]">
              2. Etika Komunikasi &amp; Info Kerja
            </h2>
            <ul className="space-y-2 list-disc pl-5 text-[#475569]">
              <li>Gunakan bahasa yang sopan dan menghargai rekan lintas fakultas maupun angkatan.</li>
              <li>Jangan mengirimkan pesan berantai, promosi komersial tanpa izin, tawaran investasi mencurigakan, atau spam lowongan yang tidak jelas sumbernya.</li>
              <li>Info Kerja &amp; Usaha yang dibagikan antaranggota harus menyebut peran, lokasi, atau kontak resmi perusahaan/usaha dengan jelas.</li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-xl font-bold text-[#0C2340]">
              3. Larangan Pengumpulan Data Anggota
            </h2>
            <p>
              Informasi rekan alumni di Daftar Anggota hanya ditujukan untuk saling mengenal antaralumni,
              mencari teman satu wilayah, dan kebutuhan mentoring atau kerja sama profesional yang wajar.
              Pengguna dilarang menyalin, mengumpulkan secara otomatis (scraping), atau memindahkan daftar
              anggota ke luar komunitas untuk kepentingan pemasaran massal.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-xl font-bold text-[#0C2340]">
              4. Kesepakatan Sesi Mentoring Alumni
            </h2>
            <p>
              Alumni yang bersedia menjadi mentor meluangkan waktu secara sukarela di sela kesibukan kerja.
              Pemohon mentoring diharapkan menyiapkan pertanyaan spesifik sejak awal (misalnya ulas CV atau
              persiapan wawancara), menghormati jadwal yang disepakati, dan tidak memaksa di luar kesediaan mentor.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-xl font-bold text-[#0C2340]">
              5. Moderasi &amp; Penghapusan Akses
            </h2>
            <p>
              Pengurus wilayah berhak memeriksa kesesuaian data alumni saat pendaftaran serta menonaktifkan
              atau menghapus profil yang melanggar etika komunitas, menyalahgunakan data anggota lain, atau
              terbukti memalsukan identitas alumni UMS. Pertanyaan atau laporan pelanggaran dapat disampaikan
              melalui saluran resmi pengurus di halaman{' '}
              <Link
                href="/kepengurusan"
                className="text-[#0C2340] font-semibold underline decoration-[#92400E] underline-offset-4"
              >
                Pengurus &amp; Kontak
              </Link>
              .
            </p>
          </section>
        </div>

        <div className="pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/privasi"
            className="inline-flex items-center min-h-[44px] text-sm font-semibold text-[#0C2340] hover:text-[#92400E] transition-colors"
          >
            &larr; Baca Kebijakan Privasi
          </Link>
          <RegistrationLink
            label="Setuju &amp; daftar jadi anggota"
            className="inline-flex items-center min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0C2340] hover:bg-[#16325C] text-white text-sm font-semibold transition-colors"
          />
        </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
