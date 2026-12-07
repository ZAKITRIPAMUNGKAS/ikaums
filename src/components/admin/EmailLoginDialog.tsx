'use client';

import { useId, useState } from 'react';
import { CheckCircle2, Loader2, Mail } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from './AdminFeedback';

export interface EmailLoginTarget {
  id: string;
  nama: string;
  email: string;
  /** Resend is only offered for approved members. */
  canResend: boolean;
}

/**
 * Sets the login email of a member. After a successful save the dialog switches to a
 * confirmation step that offers the existing "resend invitation" action.
 */
export function EmailLoginDialog({
  target,
  saved,
  pending,
  error,
  onSave,
  onResend,
  onClose,
}: {
  target: EmailLoginTarget | null;
  saved: boolean;
  pending: boolean;
  error: string | null;
  onSave: (email: string) => void;
  onResend: () => void;
  onClose: () => void;
}) {
  const fieldId = useId();
  return (
    <Dialog
      open={target !== null}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent className="max-w-md bg-white border border-slate-200 shadow-xl p-6 sm:p-8 rounded-2xl">
        {target && (
          // key resets the draft whenever a different member is opened
          <EmailLoginBody
            key={target.id}
            target={target}
            fieldId={fieldId}
            saved={saved}
            pending={pending}
            error={error}
            onSave={onSave}
            onResend={onResend}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EmailLoginBody({
  target,
  fieldId,
  saved,
  pending,
  error,
  onSave,
  onResend,
  onClose,
}: {
  target: EmailLoginTarget;
  fieldId: string;
  saved: boolean;
  pending: boolean;
  error: string | null;
  onSave: (email: string) => void;
  onResend: () => void;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(target.email);

  if (saved) {
    return (
      <>
        <DialogHeader className="space-y-1.5">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[#0C2340]">
            <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" /> Email login tersimpan
          </DialogTitle>
          <DialogDescription className="text-sm text-[#475569]">
            {target.nama} kini masuk dengan email <strong>{email.trim()}</strong>.
            {target.canResend
              ? ' Kirim undangan agar anggota dapat mengatur akses akunnya.'
              : ' Setujui pendaftaran terlebih dahulu sebelum mengirim undangan.'}
          </DialogDescription>
        </DialogHeader>
        <FormAlert message={error} />
        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border border-slate-300 hover:bg-slate-100 text-[#0C2340] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            Selesai
          </button>
          {target.canResend && (
            <button
              type="button"
              onClick={onResend}
              disabled={pending}
              className="inline-flex min-h-[44px] items-center gap-2 px-5 py-2 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
              {pending ? 'Mengirim...' : 'Kirim Undangan Email'}
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <DialogHeader className="space-y-1.5">
        <DialogTitle className="text-xl font-bold text-[#0C2340]">Atur email login</DialogTitle>
        <DialogDescription className="text-sm text-[#475569]">
          Login anggota kini hanya melalui email. Isi email aktif untuk {target.nama}.
        </DialogDescription>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending) onSave(email.trim());
        }}
      >
        <FormAlert message={error} />
        <div>
          <label htmlFor={fieldId} className="block text-xs font-bold text-[#0C2340] mb-1 uppercase">
            Email login *
          </label>
          <input
            id={fieldId}
            type="email"
            required
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="nama@email.com"
            aria-invalid={error ? true : undefined}
            className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-white border border-slate-300 text-[#0C2340]"
          />
        </div>
        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border border-slate-300 hover:bg-slate-100 text-[#0C2340] cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex min-h-[44px] items-center gap-2 px-5 py-2 rounded-lg bg-[#0C2340] hover:bg-[#08182E] text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {pending ? 'Menyimpan...' : 'Simpan Email'}
          </button>
        </div>
      </form>
    </>
  );
}
