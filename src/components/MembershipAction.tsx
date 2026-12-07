'use client';

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { DashboardHref } from '@/lib/server-auth';
import { ArrowRight } from 'lucide-react';

const ProviderContext = createContext(false);

type RenderAction = (href: DashboardHref | null) => ReactNode;

// Session dashboard state lives in a module-level store so network results
// update React only through subscriptions, never synchronously from effects.
let current: DashboardHref | null = null;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

function getServerSnapshot(): DashboardHref | null {
  return null;
}

async function refresh() {
  controller?.abort();
  const own = new AbortController();
  controller = own;
  try {
    const res = await fetch('/api/session/navigation', {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: own.signal,
    });
    if (!res.ok) return;
    const data = (await res.json()) as { dashboard?: DashboardHref | null };
    const next = data.dashboard === '/app' || data.dashboard === '/admin' ? data.dashboard : null;
    if (next !== current) {
      current = next;
      listeners.forEach((listener) => listener());
    }
  } catch {
    // Aborted or offline: keep the last known state.
  }
}

/** Re-read session state (e.g. after same-path login/logout). */
export function revalidateDashboard() {
  if (typeof window !== 'undefined') void refresh();
}

export function DashboardProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    void refresh();
  }, [pathname]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const onShow = () => void refresh();
    window.addEventListener('focus', onShow);
    window.addEventListener('pageshow', onShow);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      controller?.abort();
      window.removeEventListener('focus', onShow);
      window.removeEventListener('pageshow', onShow);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return <ProviderContext value={true}>{children}</ProviderContext>;
}

export function MembershipAction({ children }: { children: RenderAction }) {
  const provided = useContext(ProviderContext);
  const dashboard = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (!provided) throw new Error('MembershipAction requires DashboardProvider');
  return <>{children(dashboard)}</>;
}

export function RegistrationLink({ href = '/gabung', className, label, children }: {
  href?: string;
  className: string;
  label: string;
  children?: ReactNode;
}) {
  return (
    <MembershipAction>
      {(dashboard) => (
        <Link href={dashboard ?? href} className={className}>
          {dashboard ? 'Dashboard' : label}
          {children}
        </Link>
      )}
    </MembershipAction>
  );
}

export function RegistrationButton({ onClick, className, label, tabIndex, children }: {
  onClick: () => void;
  className: string;
  label: string;
  tabIndex?: number;
  children?: ReactNode;
}) {
  return (
    <MembershipAction>
      {(dashboard) => dashboard ? (
        <Link href={dashboard} className={className} tabIndex={tabIndex}>Dashboard{children}</Link>
      ) : (
        <button type="button" onClick={onClick} className={className} tabIndex={tabIndex}>{label}{children}</button>
      )}
    </MembershipAction>
  );
}

export function ProtectedPageActions({ loginHref, loginLabel }: { loginHref: string; loginLabel: string }) {
  return (
    <MembershipAction>
      {(dashboard) => (
        <>
          <Link
            href={dashboard ?? loginHref}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-lg bg-[#0C2340] hover:bg-[#08182E] active:scale-[0.99] text-white text-base font-semibold transition-all duration-150"
          >
            {dashboard ? 'Dashboard' : loginLabel}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
          {!dashboard && (
            <Link
              href="/gabung"
              className="inline-flex items-center justify-center min-h-[48px] px-5 py-3 rounded-lg border border-[#CBD5E0] bg-white hover:bg-[#F8FAFC] active:scale-[0.99] text-[#0C2340] text-base font-semibold transition-all duration-150"
            >
              Daftar jadi anggota
            </Link>
          )}
        </>
      )}
    </MembershipAction>
  );
}
