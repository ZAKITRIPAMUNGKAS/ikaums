import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { getSessionDashboard } from '@/lib/server-auth';

export const metadata: Metadata = {
  title: 'Daftar Jadi Anggota | IKA UMS Wilayah Jabodetabek',
  description:
    'Formulir pendataan awal anggota, pemetaan wilayah domisili, dan usulan kopdar pertama alumni Universitas Muhammadiyah Surakarta di Jabodetabek.',
  openGraph: {
    title: 'Daftar Jadi Anggota | IKA UMS Wilayah Jabodetabek',
    description:
      'Pendataan awal alumni UMS di Jabodetabek untuk pemetaan kopdar pertama dan jaringan profesional perantau.',
    url: 'https://ikaums.vercel.app/gabung',
  },
  twitter: {
    title: 'Daftar Jadi Anggota | IKA UMS Wilayah Jabodetabek',
    description:
      'Pendataan awal alumni UMS di Jabodetabek untuk pemetaan kopdar pertama dan jaringan profesional perantau.',
  },
};

async function GuestRegistration({ children }: { children: ReactNode }) {
  const dashboard = await getSessionDashboard();
  if (dashboard) redirect(dashboard);
  return children;
}

export default function GabungLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <Suspense fallback={null}><GuestRegistration>{children}</GuestRegistration></Suspense>;
}
