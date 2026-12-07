import { Suspense } from 'react';
import { Lock, ShieldAlert, Users } from 'lucide-react';
import { ProtectedPageActions } from '@/components/MembershipAction';
import { Footer, Navbar } from '@/components/Navigation';
import { getServerSession, type SessionRole } from '@/lib/server-auth';

export type ProtectedRouteVariant = 'admin' | 'member' | 'direktori';

const VARIANT_CONTENT: Record<
  ProtectedRouteVariant,
  {
    eyebrow: string;
    title: string;
    description: string;
    detail: string;
    loginHref: string;
    loginLabel: string;
  }
> = {
  admin: {
    eyebrow: 'Area Pengurus',
    title: 'Halaman ini khusus pengurus terverifikasi',
    description:
      'Gunakan akun pengurus individual untuk memeriksa pendaftaran dan mengelola agenda.',
    detail:
      'Masukkan email yang sudah diberi akses oleh sekretariat.',
    loginHref: '/masuk?role=admin&next=/admin',
    loginLabel: 'Masuk sebagai pengurus',
  },
  member: {
    eyebrow: 'Profil Anggota',
    title: 'Masuk dulu untuk membuka halaman anggota',
    description:
      'Buka profil dan atur apakah datamu dapat dilihat di Direktori Anggota.',
    detail:
      'Sudah mendaftar tetapi belum disetujui? Tunggu konfirmasi atau hubungi pengurus. Tidak perlu mendaftar ulang.',
    loginHref: '/masuk?next=/app',
    loginLabel: 'Masuk ke akun anggota',
  },
  direktori: {
    eyebrow: 'Khusus Anggota Terdaftar',
    title: 'Daftar Anggota hanya terbuka untuk anggota yang sudah masuk',
    description:
      'Untuk menjaga privasi alumni, nama dan latar bidang kerja hanya dapat dicari oleh anggota yang sudah diverifikasi dan menyetujui ketentuan tampil.',
    detail:
      'Nomor WhatsApp maupun email pribadi tidak pernah ditampilkan di halaman ini. Bila kamu belum terdaftar, silakan isi formulir pendaftaran terlebih dahulu.',
    loginHref: '/masuk?next=/direktori',
    loginLabel: 'Masuk untuk lihat Daftar Anggota',
  },
};

interface ProtectedRouteGateProps {
  variant: ProtectedRouteVariant;
}

export function ProtectedRouteGate({ variant }: ProtectedRouteGateProps) {
  const copy = VARIANT_CONTENT[variant];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-16">
        <section
          aria-labelledby="protected-route-title"
          className="w-full max-w-xl bg-white border border-[#CBD5E1] rounded-2xl p-6 sm:p-8 shadow-sm"
        >
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#92400E] mb-3">
            {variant === 'admin' ? (
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            ) : variant === 'direktori' ? (
              <Users className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Lock className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{copy.eyebrow}</span>
          </div>

          <h1
            id="protected-route-title"
            className="text-[clamp(1.5rem,1.25rem+1vw,1.875rem)] font-bold text-[#0C2340] tracking-[-0.015em]"
          >
            {copy.title}
          </h1>

          <p className="mt-3 text-base text-[#475569] leading-[1.6]">
            {copy.description}
          </p>

          <p className="mt-3 text-base text-[#475569] bg-slate-100 border border-[#E2E8F0] rounded-xl p-4 leading-[1.6]">
            {copy.detail}
          </p>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <ProtectedPageActions loginHref={copy.loginHref} loginLabel={copy.loginLabel} />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}

interface ServerProtectedRouteProps {
  variant: ProtectedRouteVariant;
  requiredRole?: SessionRole;
  renderAuthorized: () => Promise<React.ReactNode>;
}

async function SessionGate({
  variant,
  requiredRole,
  renderAuthorized,
}: ServerProtectedRouteProps) {
  const session = await getServerSession();
  const isAuthorized = session !== null &&
    (!requiredRole || session.role === requiredRole || (variant === 'direktori' && session.role === 'admin'));

  if (!isAuthorized) {
    return <ProtectedRouteGate variant={variant} />;
  }

  return <>{await renderAuthorized()}</>;
}

export function ServerProtectedRoute({
  variant,
  requiredRole,
  renderAuthorized,
}: ServerProtectedRouteProps) {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex flex-col bg-slate-50">
        <Navbar />
        <main className="flex flex-1 items-center justify-center px-4 py-16">
          <p role="status" className="text-base text-slate-600">Memeriksa akses…</p>
        </main>
      </div>
    }>
      <SessionGate
        variant={variant}
        requiredRole={requiredRole}
        renderAuthorized={renderAuthorized}
      />
    </Suspense>
  );
}
