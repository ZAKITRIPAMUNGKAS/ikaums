'use client';

import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';

export type AdminToastTone = 'success' | 'warning' | 'error';

export interface AdminToastMessage {
  id: number;
  message: string;
  tone: AdminToastTone;
}

const toneStyles: Record<AdminToastTone, { box: string; icon: string; button: string }> = {
  success: {
    box: 'bg-emerald-50 border-emerald-300 text-emerald-950',
    icon: 'text-emerald-700',
    button: 'text-emerald-800 hover:text-emerald-950',
  },
  warning: {
    box: 'bg-amber-50 border-amber-300 text-amber-950',
    icon: 'text-amber-700',
    button: 'text-amber-900 hover:text-amber-950',
  },
  error: {
    box: 'bg-red-50 border-red-300 text-red-950',
    icon: 'text-red-700',
    button: 'text-red-800 hover:text-red-950',
  },
};

function ToastCard({ toast, onDismiss }: { toast: AdminToastMessage; onDismiss: () => void }) {
  const styles = toneStyles[toast.tone];
  const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'warning' ? AlertTriangle : XCircle;
  return (
    <div
      className={`pointer-events-auto mt-2 flex items-start justify-between gap-4 rounded-xl border px-4 py-3 text-sm shadow-lg ${styles.box}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${styles.icon}`} aria-hidden="true" />
        <span className="font-medium">{toast.message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className={`min-h-[32px] shrink-0 cursor-pointer px-2 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340] ${styles.button}`}
      >
        Tutup
      </button>
    </div>
  );
}

/**
 * Live regions stay mounted so screen readers announce content that is added later.
 * Errors use the assertive `alert` region; success and warnings use polite `status`.
 */
export function AdminToast({
  toast,
  onDismiss,
}: {
  toast: AdminToastMessage | null;
  onDismiss: () => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[70] sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[26rem]">
      <div role="status" aria-live="polite" aria-atomic="true">
        {toast && toast.tone !== 'error' && <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />}
      </div>
      <div role="alert" aria-atomic="true">
        {toast && toast.tone === 'error' && <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />}
      </div>
    </div>
  );
}
