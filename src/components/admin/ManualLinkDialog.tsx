'use client';

import { useId, useState } from 'react';
import { AlertCircle, Loader2, MessageCircle, ShieldAlert } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface ManualLinkTarget {
  id: string;
  nama: string;
}

interface GeneratedLink {
  url: string;
  whatsapp: string;
}

/**
 * Generates a single-use login link for an approved member and hands it to the admin as an
 * explicit WhatsApp link. Nothing is sent automatically; the link is discarded when the dialog closes.
 */
export function ManualLinkDialog({
  target,
  onClose,
}: {
  target: ManualLinkTarget | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-w-md bg-white border border-slate-200 shadow-xl p-6 sm:p-8 rounded-2xl">
        {/* key discards any generated link when a different member is opened */}
        {target && <ManualLinkBody key={target.id} target={target} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ManualLinkBody({ target, onClose }: { target: ManualLinkTarget; onClose: () => void }) {
  const headingId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState<GeneratedLink | null>(null);

  const generate = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/manual-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: target.id }),
      });
      const data = (await res.json().catch(() => null)) as
        | { url?: string; whatsapp?: string; error?: string }
        | null;
      if (!res.ok || !data?.url || !data.whatsapp) {
        setError(data?.error || 'Tautan masuk belum dapat dibuat. Coba lagi sebentar lagi.');
        return;
      }
      setLink({ url: data.url, whatsapp: data.whatsapp });
    } catch {
      setError('Terjadi kendala jaringan. Tautan belum dibuat.');
    } finally {
      setPending(false);
    }
  };

  const waHref = link
    ? `https://wa.me/${link.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(
        `Assalamu'alaikum Wr. Wb. Mas/Mbak ${target.nama},\n\nPendaftaran keanggotaan IKA UMS Anda sudah disetujui. Silakan masuk melalui tautan sekali pakai berikut (berlaku 15 menit):\n${link.url}\n\nSaat masuk, Anda akan diminta memasukkan nomor WhatsApp ini. Jangan bagikan tautan ini kepada orang lain.\n\nSalam hangat, Pengurus IKA UMS.`
      )}`
    : null;

  return (
    <>
      <DialogHeader>
        <DialogTitle id={headingId} className="text-lg font-bold text-[#0C2340]">
          Tautan masuk untuk {target.nama}
        </DialogTitle>
        <DialogDescription className="text-sm text-[#475569] leading-relaxed">
          Buat tautan sekali pakai, lalu kirim sendiri lewat WhatsApp ke nomor anggota. Tidak ada pesan yang
          terkirim otomatis.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {link && waHref ? (
          <div className="space-y-3" role="status">
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-[#92400E] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              <p className="leading-relaxed">
                Pastikan nomor tujuan <strong>{link.whatsapp}</strong> benar milik {target.nama} sebelum
                mengirim. Tautan berlaku <strong>15 menit</strong> dan hanya bisa dipakai sekali.
              </p>
            </div>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-800"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              Buka WhatsApp ke {link.whatsapp}
            </a>
            <p className="text-xs text-[#475569]">
              Tautan hanya ditampilkan di sini dan tidak tersimpan di daftar. Menutup dialog akan membuangnya.
            </p>
          </div>
        ) : (
          <button
            type="button"
            onClick={generate}
            disabled={pending}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0C2340] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#08182E] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Membuat tautan...
              </>
            ) : (
              'Buat tautan masuk'
            )}
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-[#0C2340] transition-colors hover:bg-slate-100 cursor-pointer"
        >
          Tutup
        </button>
      </div>
    </>
  );
}
