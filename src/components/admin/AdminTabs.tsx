'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface AdminTabItem<T extends string> {
  id: T;
  label: string;
  group: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
}

export const adminTabId = (id: string) => `admin-tab-${id}`;
export const adminPanelId = (id: string) => `admin-panel-${id}`;

export function AdminTabs<T extends string>({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: AdminTabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  label: string;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 6);
  }, []);

  useEffect(() => {
    const timer = setTimeout(checkScroll, 150);
    window.addEventListener('resize', checkScroll);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', checkScroll);
    };
  }, [active, checkScroll]);

  const scrollTabs = (direction: 'left' | 'right') => {
    scrollRef.current?.scrollBy({ left: direction === 'left' ? -280 : 280, behavior: 'smooth' });
    setTimeout(checkScroll, 320);
  };

  const focusTab = (id: T) => {
    const el = document.getElementById(adminTabId(id));
    el?.focus();
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    let next = -1;
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(tabs[next].id);
    focusTab(tabs[next].id);
  };

  const groups: { name: string; items: { tab: AdminTabItem<T>; index: number }[] }[] = [];
  tabs.forEach((tab, index) => {
    let group = groups.find((g) => g.name === tab.group);
    if (!group) {
      group = { name: tab.group, items: [] };
      groups.push(group);
    }
    group.items.push({ tab, index });
  });

  return (
    <div className="relative">
      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollTabs('left')}
          aria-label="Geser tab ke kiri"
          className="absolute left-1 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white/95 border border-slate-200 shadow-md flex items-center justify-center text-slate-700 hover:text-[#0C2340] hover:bg-white transition-all cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      <div
        ref={scrollRef}
        onScroll={checkScroll}
        role="tablist"
        aria-label={label}
        className="rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs flex overflow-x-auto gap-3 scroll-smooth no-scrollbar"
      >
        {groups.map((group, gi) => (
          <div
            key={group.name}
            role="presentation"
            className={`flex shrink-0 flex-col gap-0.5 ${gi > 0 ? 'border-l border-slate-200 pl-3' : ''}`}
          >
            <span
              aria-hidden="true"
              className="px-2 pt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500"
            >
              {group.name}
            </span>
            <div role="presentation" className="flex gap-1.5">
              {group.items.map(({ tab, index }) => {
                const selected = tab.id === active;
                return (
                  <button
                    key={tab.id}
                    id={adminTabId(tab.id)}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    aria-controls={adminPanelId(tab.id)}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => onChange(tab.id)}
                    onKeyDown={(e) => handleKeyDown(e, index)}
                    className={`min-h-[46px] px-4 py-2.5 text-sm sm:text-base font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0C2340] ${
                      selected
                        ? 'border-[#0C2340] bg-[#0C2340] text-white rounded-xl'
                        : 'border-transparent text-[#475569] hover:text-[#0C2340] hover:bg-slate-50 rounded-xl'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.badge}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollTabs('right')}
          aria-label="Geser tab ke kanan"
          className="absolute right-1 top-1/2 -translate-y-1/2 z-10 h-8 w-8 rounded-full bg-white/95 border border-slate-200 shadow-md flex items-center justify-center text-slate-700 hover:text-[#0C2340] hover:bg-white transition-all cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
