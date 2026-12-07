'use client';

import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react';

export function DataLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center space-y-3"
    >
      <Loader2 className="w-8 h-8 mx-auto animate-spin text-[#0C2340]" aria-hidden="true" />
      <p className="text-sm font-semibold text-[#0C2340]">{label}</p>
    </div>
  );
}

export function DataError({
  title,
  message,
  onRetry,
  retrying,
}: {
  title: string;
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}) {
  return (
    <div role="alert" className="bg-red-50 border border-red-200 rounded-2xl p-6 sm:p-10 text-center space-y-3">
      <AlertTriangle className="w-9 h-9 mx-auto text-red-700" aria-hidden="true" />
      <h3 className="text-base sm:text-lg font-bold text-red-900">{title}</h3>
      <p className="text-sm leading-5 text-red-800 max-w-md mx-auto">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0C2340] text-white text-sm font-semibold hover:bg-[#08182E] transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
      >
        {retrying ? (
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        ) : (
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
        )}
        {retrying ? 'Memuat ulang...' : 'Coba Lagi'}
      </button>
    </div>
  );
}

/** Inline error that stays inside a modal, where page-level live regions are hidden from assistive tech. */
export function FormAlert({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-medium text-red-900"
    >
      {message}
    </p>
  );
}
