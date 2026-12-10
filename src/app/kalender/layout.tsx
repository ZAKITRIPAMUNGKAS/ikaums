import type { Metadata } from 'next';

const title = 'Pemesanan Kalender IKA UMS Jakarta Raya 2027';
const description =
  'Pesan Kalender Dinding IKA UMS Jakarta Raya 2027 (dikirim ke rumah/kantor) sekaligus perbarui data alumni, atau dukung sebagai sponsor.';

export const metadata: Metadata = {
  title,
  description,
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    url: '/kalender',
    title,
    description,
    images: [
      {
        url: '/images/kalender-2027-foto.jpg',
        width: 1200,
        height: 850,
        alt: 'Preview Desain Kalender IKA UMS Jakarta Raya 2027',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: ['/images/kalender-2027-foto.jpg'],
  },
};

export default function KalenderLayout({ children }: { children: React.ReactNode }) {
  return children;
}
