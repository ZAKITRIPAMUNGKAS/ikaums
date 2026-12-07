'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { Navbar, Footer } from '@/components/Navigation';
import { isValidEmail, normalizeIndonesianWhatsApp } from '@/data/ums-prodi';
import { revalidateDashboard } from '@/components/MembershipAction';
import { IS_DEMO_MODE, DEMO_BADGE_LABEL, MANUAL_WHATSAPP_AUTH } from '@/lib/config';
import {
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  ShieldCheck,
  User,
  LogOut,
  Sparkles,
  Loader2,
  Mail,
  MessageCircle,
  KeyRound,
} from 'lucide-react';

interface ActiveSession {
  sub: string;
  role: 'member' | 'admin';
  exp: number;
  nama?: string;
}

type LoginRole = 'member' | 'admin';

const LOGIN_ERROR_COPY: Record<string, string> = {
  invalid: 'Tautan masuk tidak valid. Minta tautan baru di bawah.',
  expired: 'Tautan masuk sudah kedaluwarsa atau pernah dipakai. Minta tautan baru di bawah.',
  access: 'Email ini belum memiliki akses. Pastikan pendaftaranmu sudah disetujui atau hubungi pengurus.',
  unavailable: 'Layanan masuk sedang tidak tersedia. Coba lagi beberapa saat lagi.',
};

const MANUAL_ERROR_COPY: Record<string, string> = {
  invalid: 'Tautan masuk tidak valid. Minta tautan baru kepada pengurus.',
  expired: 'Tautan masuk sudah kedaluwarsa atau pernah dipakai. Minta tautan baru kepada pengurus.',
  access: 'Akses belum tersedia. Pastikan pendaftaranmu sudah disetujui atau hubungi pengurus.',
  unavailable: 'Layanan masuk sedang tidak tersedia. Coba lagi beberapa saat lagi.',
};

/** Mengambil token dari fragmen #akses=… lalu menghapusnya dari bilah alamat. */
function captureAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const token = params.get('akses');
  if (!token) return null;
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  return token;
}

/** Hanya izinkan jalur internal agar parameter ?next= tidak menjadi open redirect. */
function safeNext(raw: string | null): string | undefined {
  if (!raw || raw.length > 200) return undefined;
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return undefined;
  return raw;
}

function MasukContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const role: LoginRole = searchParams.get('role') === 'admin' ? 'admin' : 'member';
  const next = safeNext(searchParams.get('next'));
  const queryError = (MANUAL_WHATSAPP_AUTH ? MANUAL_ERROR_COPY : LOGIN_ERROR_COPY)[searchParams.get('error') ?? ''] ?? '';
  const roleHref = (target: LoginRole) => {
    const params = new URLSearchParams();
    if (target === 'admin') params.set('role', 'admin');
    if (next) params.set('next', next);
    const qs = params.toString();
    return qs ? `/masuk?${qs}` : '/masuk';
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [error, setError] = useState(queryError);
  const [isLoading, setIsLoading] = useState(false);
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const shownError = error;
  const isAdmin = role === 'admin';
  const mode: 'email' | 'admin-password' | 'wa-token' | 'wa-info' = !MANUAL_WHATSAPP_AUTH
    ? 'email'
    : accessToken
      ? 'wa-token'
      : isAdmin
        ? 'admin-password'
        : 'wa-info';
  const phoneRef = useRef<HTMLInputElement>(null);

  // Token dari fragmen hanya ditangkap, tidak dipakai otomatis; fragmen langsung dihapus dari alamat.
  useEffect(() => {
    if (!MANUAL_WHATSAPP_AUTH) return;
    queueMicrotask(() => {
      const token = captureAccessToken();
      if (token) {
        setAccessToken(token);
        setError('');
      }
    });
  }, []);

  useEffect(() => {
    fetch('/api/auth')
      .then((res) => res.json())
      .then((data) => {
        if (data.authenticated && data.session) {
          setActiveSession({
            ...data.session,
            nama: data.profile?.nama || data.session.nama,
          });
        }
      })
      .catch(() => {})
      .finally(() => setSessionLoaded(true));
  }, []);

  useEffect(() => {
    if (shownError) errorRef.current?.focus();
  }, [shownError]);

  useEffect(() => {
    if (sentTo) sentHeadingRef.current?.focus();
  }, [sentTo]);

  const handleDemoLogin = async (demoRole: LoginRole) => {
    setIsLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'demo_login', role: demoRole }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        try {
          localStorage.removeItem('ikaums_current_user_profile');
        } catch {}
        revalidateDashboard();
        router.refresh();
        router.push(data.role === 'admin' ? '/admin' : '/app');
      } else {
        setError(data.error || 'Gagal masuk.');
      }
    } catch {
      setError('Terjadi kendala jaringan saat menghubungi server.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsLoading(true);
    try {
      try {
        localStorage.removeItem('ikaums_current_user_profile');
      } catch {}
      await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'logout' }),
      });
      setActiveSession(null);
      setSentTo(null);
      setEmail('');
      revalidateDashboard();
      router.refresh();
    } catch {
      setError('Gagal keluar.');
    } finally {
      setIsLoading(false);
    }
  };

  const finishLogin = (href: unknown) => {
    try {
      localStorage.removeItem('ikaums_current_user_profile');
    } catch {}
    revalidateDashboard();
    const target = typeof href === 'string' && href.startsWith('/') && !href.startsWith('//') ? href : '/app';
    window.location.assign(target);
  };

  const postLogin = async (url: string, payload: Record<string, unknown>, fallback: string) => {
    setError('');
    setIsLoading(true);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.href) {
        setError(data.error || fallback);
        setIsLoading(false);
        return;
      }
      finishLogin(data.href);
    } catch {
      setError('Terjadi kendala jaringan saat menghubungi server.');
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;

    if (mode === 'wa-token') {
      if (!normalizeIndonesianWhatsApp(phone.trim())) {
        setError('Masukkan nomor WhatsApp Indonesia yang benar, misalnya 081234567890.');
        phoneRef.current?.focus();
        return;
      }
      await postLogin(
        '/api/auth/manual-login',
        { token: accessToken, whatsapp: phone.trim(), ...(next ? { next } : {}) },
        'Tautan atau nomor WhatsApp tidak cocok. Minta tautan baru kepada pengurus.'
      );
      return;
    }

    if (mode === 'admin-password') {
      const clean = email.trim().toLowerCase();
      if (!isValidEmail(clean)) {
        setError('Masukkan alamat email yang benar, misalnya nama@domain.com.');
        emailRef.current?.focus();
        return;
      }
      if (!password) {
        setError('Masukkan kata sandi pengurus.');
        return;
      }
      await postLogin(
        '/api/auth/admin-password',
        { email: clean, password, ...(next ? { next } : {}) },
        'Email atau kata sandi tidak cocok.'
      );
      return;
    }

    if (mode !== 'email') return;
    const clean = email.trim().toLowerCase();
    if (!isValidEmail(clean)) {
      setError('Masukkan alamat email yang benar, misalnya nama@domain.com.');
      emailRef.current?.focus();
      return;
    }
    setError('');
    setIsLoading(true);
    try {
      const response = await fetch('/api/auth/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean, role, ...(next ? { next } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || 'Tautan masuk belum dapat dikirim. Coba lagi sebentar lagi.');
        return;
      }
      setSentTo(clean);
    } catch {
      setError('Terjadi kendala jaringan saat mengirim tautan masuk.');
    } finally {
      setIsLoading(false);
    }
  };


  const inputClass = `w-full min-h-[50px] sm:min-h-[52px] px-4 py-3 rounded-xl sm:rounded-2xl bg-slate-50/40 hover:bg-white text-[16px] text-[#0C2340] border transition-all shadow-2xs focus:bg-white focus:outline-hidden focus:ring-4 ${
    shownError
      ? 'border-red-500 focus:ring-red-200'
      : 'border-slate-300/80 focus:border-[#0C2340] focus:ring-amber-500/15'
  }`;

  return (
    <div className="min-h-screen bg-slate-50 text-[#0C2340] flex flex-col font-sans selection:bg-[#0C2340] selection:text-white">
      <Navbar />

      <main className="flex-grow flex items-center justify-center px-4 py-12 sm:py-16">
        <div className="surface-card rounded-3xl p-6 sm:p-9 max-w-md w-full space-y-6 relative z-[1] shadow-sm border border-slate-200/80">
          <div className="text-center space-y-2">
            <Image
              src="/images/logo-emblem.png"
              alt="Logo IKA UMS"
              width={52}
              height={52}
              className="w-13 h-13 mx-auto object-contain mb-2"
            />
            {IS_DEMO_MODE && (
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-[#92400E] text-xs font-semibold">
                {DEMO_BADGE_LABEL}
              </span>
            )}
            <h1 className="text-[clamp(1.5rem,1.25rem+1vw,1.875rem)] font-bold text-[#0C2340]">
              {!sessionLoaded ? 'Akun IKA UMS' : activeSession ? 'Dashboard' : isAdmin ? 'Masuk Pengurus' : 'Masuk Anggota'}
            </h1>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed" role={sessionLoaded ? undefined : 'status'}>
              {!sessionLoaded
                ? 'Memeriksa sesi…'
                : activeSession
                  ? 'Lanjutkan ke dashboard akunmu.'
                  : isAdmin
                    ? 'Panel internal verifikasi pendaftaran & koordinasi jadwal kopdar wilayah.'
                    : 'Akses portal Profil Saya dan Direktori Anggota terverifikasi.'}
            </p>
          </div>

          {!sessionLoaded ? null : activeSession ? (
            <div className="bg-slate-50 border border-emerald-300 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-3 text-emerald-800">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-semibold text-sm">Sesi Aktif Terverifikasi</p>
                  <p className="text-xs text-[#475569]">
                    Masuk sebagai <strong>{activeSession.nama || activeSession.sub}</strong> ({activeSession.role === 'admin' ? 'Pengurus Wilayah' : 'Anggota Alumni'})
                  </p>
                </div>
              </div>

              {error && (
                <div
                  ref={errorRef}
                  tabIndex={-1}
                  role="alert"
                  className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm focus:outline-hidden"
                >
                  {error}
                </div>
              )}

              <div className="space-y-2 pt-2">
                <Link
                  href={activeSession.role === 'admin' ? '/admin' : '/app'}
                  className="flex items-center justify-center gap-2 w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0C2340] text-white text-sm font-bold hover:bg-[#08182E] transition-colors"
                >
                  Buka Dashboard
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                <Link
                  href="/direktori"
                  className="flex items-center justify-center gap-2 w-full min-h-[46px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-[#0C2340] text-sm font-semibold hover:bg-slate-100 transition-colors"
                >
                  Buka Daftar Anggota (/direktori)
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={isLoading}
                  className="flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2 rounded-xl text-red-700 hover:bg-red-50 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  Keluar dari Sesi
                </button>
              </div>
            </div>
          ) : !sentTo ? (
            <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5" noValidate>
              {shownError && (
                <div
                  ref={errorRef}
                  tabIndex={-1}
                  id="login-error"
                  role="alert"
                  className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2 focus:outline-hidden"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                  <span>{shownError}</span>
                </div>
              )}

              {mode === 'wa-info' && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <MessageCircle className="w-5 h-5 mt-0.5 shrink-0 text-emerald-700" aria-hidden="true" />
                    <div className="space-y-1.5">
                      <p className="font-bold text-[#0C2340]">Masuk lewat tautan dari pengurus</p>
                      <p className="text-sm text-[#475569] leading-relaxed">
                        Minta pengurus mengirim tautan masuk sekali pakai ke nomor WhatsApp yang kamu daftarkan.
                        Setelah pendaftaranmu disetujui, buka tautan itu di perangkat ini lalu konfirmasi nomor
                        WhatsAppmu. Tautan berlaku 15 menit.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/kepengurusan#kontak"
                    className="inline-flex items-center justify-center gap-2 w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0C2340] text-white text-sm font-bold hover:bg-[#08182E] transition-colors"
                  >
                    Hubungi pengurus untuk meminta tautan
                    <ArrowRight className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                  </Link>
                  <p className="text-xs text-[#475569]">
                    Permintaan tidak terkirim otomatis dari halaman ini; hubungi pengurus langsung.
                  </p>
                </div>
              )}

              {mode === 'wa-token' && (
                <div className="space-y-1.5">
                  <label htmlFor="loginPhone" className="block text-sm sm:text-base font-bold text-[#0C2340]">
                    Nomor WhatsApp Terdaftar
                  </label>
                  <input
                    ref={phoneRef}
                    id="loginPhone"
                    name="whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    aria-invalid={shownError ? 'true' : undefined}
                    aria-describedby={shownError ? 'login-hint login-error' : 'login-hint'}
                    placeholder="081234567890"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (error) setError('');
                    }}
                    className={inputClass}
                  />
                  <p id="login-hint" className="text-xs text-[#475569]">
                    Tautan dari pengurus sudah diterima. Masukkan nomor WhatsApp yang menerima tautan itu untuk
                    melanjutkan. Tautan hanya bisa dipakai sekali.
                  </p>
                </div>
              )}

              {(mode === 'email' || mode === 'admin-password') && (
                <div className="space-y-1.5">
                  <label htmlFor="loginEmail" className="block text-sm sm:text-base font-bold text-[#0C2340]">
                    {isAdmin ? 'Email Pengurus' : 'Alamat Email Anggota'}
                  </label>
                  <input
                    ref={emailRef}
                    id="loginEmail"
                    name={mode === 'admin-password' ? 'username' : 'email'}
                    type="email"
                    inputMode="email"
                    autoComplete={mode === 'admin-password' ? 'username' : 'email'}
                    required
                    aria-invalid={shownError ? 'true' : undefined}
                    aria-describedby={shownError ? 'login-hint login-error' : 'login-hint'}
                    placeholder="nama@email.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    className={inputClass}
                  />
                  {mode === 'email' && (
                    <p id="login-hint" className="text-xs text-[#475569]">
                      Kami mengirim tautan masuk sekali pakai ke email yang sudah diverifikasi. Tanpa kata sandi.
                    </p>
                  )}
                </div>
              )}

              {mode === 'admin-password' && (
                <div className="space-y-1.5">
                  <label htmlFor="loginPassword" className="block text-sm sm:text-base font-bold text-[#0C2340]">
                    Kata Sandi
                  </label>
                  <input
                    id="loginPassword"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    aria-invalid={shownError ? 'true' : undefined}
                    aria-describedby={shownError ? 'login-hint login-error' : 'login-hint'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    className={inputClass}
                  />
                  <p id="login-hint" className="text-xs text-[#475569]">
                    Gunakan kata sandi pribadi akun pengurus. Jangan dibagikan ke orang lain.
                  </p>
                </div>
              )}

              {mode !== 'wa-info' && (
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl sm:rounded-2xl bg-[#0C2340] hover:bg-[#16325C] active:scale-[0.98] text-white text-base font-bold transition-all shadow-md cursor-pointer disabled:opacity-60"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin text-[#F59E0B]" />
                      <span>{mode === 'email' ? 'Mengirim tautan...' : 'Memproses...'}</span>
                    </>
                  ) : (
                    <>
                      {mode === 'email' ? (
                        <Mail className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <KeyRound className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {mode === 'email'
                          ? 'Kirim tautan masuk'
                          : mode === 'wa-token'
                            ? 'Masuk dengan tautan'
                            : 'Masuk sebagai pengurus'}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                    </>
                  )}
                </button>
              )}

              <div className="pt-3 border-t border-slate-200 text-center space-y-2">
                {isAdmin ? (
                  <p className="text-sm text-[#475569]">
                    Bukan pengurus?{' '}
                    <Link
                      href={roleHref('member')}
                      className="font-bold text-[#0C2340] hover:text-[#92400E] underline underline-offset-4"
                    >
                      Masuk sebagai anggota
                    </Link>
                  </p>
                ) : (
                  <>
                    <p className="text-sm text-[#475569]">
                      Belum terdaftar?{' '}
                      <Link
                        href="/gabung"
                        className="font-bold text-[#0C2340] hover:text-[#92400E] underline underline-offset-4"
                      >
                        Daftar jadi anggota
                      </Link>
                    </p>
                    <p className="text-xs text-[#475569]">
                      <Link
                        href={roleHref('admin')}
                        className="inline-flex items-center gap-1 min-h-[32px] font-semibold text-[#92400E] hover:underline underline-offset-4"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        Masuk sebagai pengurus
                      </Link>
                    </p>
                  </>
                )}
              </div>

              {IS_DEMO_MODE && (
                <div className="pt-4 border-t border-slate-200 space-y-2">
                  <p className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5 uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5" />
                    Uji Akses Cepat ({DEMO_BADGE_LABEL}):
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleDemoLogin('member')}
                      disabled={isLoading}
                      className="min-h-[44px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#0C2340] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <User className="w-3.5 h-3.5 text-[#92400E]" />
                      Simulasi Anggota
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDemoLogin('admin')}
                      disabled={isLoading}
                      className="min-h-[44px] px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-[#0C2340] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0C2340]" />
                      Simulasi Pengurus
                    </button>
                  </div>
                </div>
              )}
            </form>
          ) : (
            <div role="status" className="bg-white border border-emerald-200 rounded-xl p-5 text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" aria-hidden="true" />
              <h2
                ref={sentHeadingRef}
                tabIndex={-1}
                className="text-lg font-bold text-[#0C2340] focus:outline-hidden"
              >
                Cek email kamu
              </h2>
              <p className="text-base text-[#475569] leading-[1.6]">
                Jika <strong className="break-all">{sentTo}</strong> terdaftar dan sudah disetujui, tautan masuk akan dikirim. Tautan berlaku singkat dan hanya sekali pakai. Cek juga folder spam.
              </p>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSentTo(null);
                    setError('');
                    setTimeout(() => emailRef.current?.focus(), 0);
                  }}
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-[#0C2340] text-white text-base font-semibold hover:bg-[#08182E] transition-colors cursor-pointer"
                >
                  Tidak menerima? Kirim ulang atau ganti email
                </button>
                <Link
                  href="/kepengurusan#kontak"
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-[#0C2340] text-sm font-semibold hover:bg-slate-100 transition-colors"
                >
                  Hubungi pengurus untuk verifikasi
                </Link>
                <Link
                  href="/gabung"
                  className="inline-flex items-center justify-center w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-[#0C2340] hover:text-[#92400E] underline underline-offset-4"
                >
                  Belum mendaftar? Daftar jadi anggota
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default function MasukPage() {
  return (
    <Suspense fallback={null}>
      <MasukContent />
    </Suspense>
  );
}
