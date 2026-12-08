import type { Metadata } from 'next';
import { getPublicCmsData } from '@/lib/cms-store';

export async function generateMetadata(): Promise<Metadata> {
  const data = await getPublicCmsData();
  const topAgenda = data.agendas[0];

  const title = topAgenda
    ? `${topAgenda.judul} | Kegiatan IKA UMS Jabodetabek`
    : 'Kegiatan & Agenda | IKA UMS Wilayah Jabodetabek';

  const description = topAgenda
    ? `${topAgenda.tanggalWIB}${topAgenda.jamWIB ? ` · ${topAgenda.jamWIB}` : ''} · ${topAgenda.lokasi} (${topAgenda.wilayah}). ${topAgenda.deskripsi || 'Ikut ngelist di portal IKA UMS Jabodetabek.'}`
    : 'Dokumentasi kegiatan dan jadwal pertemuan alumni Universitas Muhammadiyah Surakarta di Jabodetabek.';

  const imageUrl = topAgenda?.gambar || '/images/hero-kumpul-bolo-pisah.jpg';

  return {
    title,
    description,
    openGraph: {
      type: 'website',
      locale: 'id_ID',
      url: '/kegiatan',
      title,
      description,
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 675,
          alt: topAgenda?.judul || 'Kegiatan IKA UMS Jabodetabek',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default function KegiatanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
