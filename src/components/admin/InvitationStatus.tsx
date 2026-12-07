export type InviteStatus = 'not_sent' | 'sent' | 'failed';

const labels: Record<InviteStatus, { text: string; className: string }> = {
  sent: { text: 'Undangan email terkirim', className: 'bg-emerald-100 text-emerald-800' },
  failed: { text: 'Undangan email gagal', className: 'bg-red-100 text-red-800' },
  not_sent: { text: 'Undangan email belum dikirim', className: 'bg-slate-100 text-slate-700' },
};

/** Invitation delivery is tracked separately from the approval status. */
export function InvitationStatus({ status, hasEmail }: { status?: InviteStatus; hasEmail: boolean }) {
  if (!hasEmail) {
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
        Tanpa email login — atur email agar anggota bisa masuk
      </span>
    );
  }
  const entry = labels[status ?? 'not_sent'];
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${entry.className}`}>{entry.text}</span>;
}
