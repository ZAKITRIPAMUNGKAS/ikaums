'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const result: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) result.push('gap');
    result.push(p);
  });
  return result;
}

export function AdminPagination({
  page,
  pageSize,
  total,
  onPageChange,
  label,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  label: string;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn =
    'min-h-[40px] min-w-[40px] px-3 inline-flex items-center justify-center rounded-lg border text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340] disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <nav
      aria-label={label}
      className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white border border-slate-200 rounded-xl px-4 py-3"
    >
      <p className="text-xs text-slate-600 font-medium">
        Menampilkan {from}&ndash;{to} dari {total}
      </p>
      <ul className="flex flex-wrap items-center gap-1.5">
        <li>
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1}
            className={`${btn} border-slate-300 bg-white text-[#0C2340] hover:bg-slate-100`}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
        </li>
        {pageWindow(page, totalPages).map((p, i) =>
          p === 'gap' ? (
            <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-slate-400">
              &hellip;
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                aria-label={`Halaman ${p}`}
                className={`${btn} ${
                  p === page
                    ? 'border-[#0C2340] bg-[#0C2340] text-white'
                    : 'border-slate-300 bg-white text-[#0C2340] hover:bg-slate-100'
                }`}
              >
                {p}
              </button>
            </li>
          )
        )}
        <li>
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages}
            className={`${btn} border-slate-300 bg-white text-[#0C2340] hover:bg-slate-100`}
            aria-label="Halaman berikutnya"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
