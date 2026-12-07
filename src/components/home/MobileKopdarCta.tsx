'use client';

import { useEffect, useState } from 'react';
import { RegistrationButton } from '@/components/MembershipAction';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MobileKopdarCtaProps {
  onOpenForm: () => void;
  label?: string;
}

const ctaClass =
  'inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0C2340] px-5 py-3 text-sm sm:text-base font-bold text-white transition-colors hover:bg-[#08182E] active:scale-[0.99] shadow-sm';

export function MobileKopdarCta({ onOpenForm, label = 'Daftar jadi anggota' }: MobileKopdarCtaProps) {
  const [formVisible, setFormVisible] = useState(false);

  useEffect(() => {
    const formSection = document.getElementById('kopdar-section');
    if (!formSection || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => setFormVisible(entry.isIntersecting),
      { threshold: 0.15 }
    );
    observer.observe(formSection);

    return () => observer.disconnect();
  }, []);

  return (
    <div
      aria-hidden={formVisible}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md shadow-lg transition-transform duration-200 lg:hidden',
        formVisible && 'pointer-events-none translate-y-full'
      )}
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="mx-auto max-w-7xl px-4 py-2.5">
        <RegistrationButton
          onClick={onOpenForm}
          label={label}
          tabIndex={formVisible ? -1 : undefined}
          className={ctaClass}
        >
          <ArrowRight className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
        </RegistrationButton>
      </div>
    </div>
  );
}
