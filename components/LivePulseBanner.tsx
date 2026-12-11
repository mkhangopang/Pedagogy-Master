'use client';

import React, { useEffect, useState } from 'react';
import { Users, Sparkles, Languages, BookOpenCheck, Cpu, Share2 } from 'lucide-react';
import type { LivePlatformStatsResponse } from '../lib/stats/live-presence';

const LIVE_SESSION_KEY = 'pm_live_presence_sid';

function getOrCreateClientSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let sid = window.sessionStorage.getItem(LIVE_SESSION_KEY);
    if (!sid || sid.length < 6) {
      sid =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(LIVE_SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return `sess_${Date.now()}`;
  }
}

interface LivePulseBannerProps {
  variant?: 'landing' | 'workspace';
  currentView?: string;
  isGuest?: boolean;
}

export const LivePulseBanner: React.FC<LivePulseBannerProps> = ({
  variant = 'landing',
  currentView = 'landing',
  isGuest = false,
}) => {
  const [stats, setStats] = useState<LivePlatformStatsResponse | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadStats = async () => {
      try {
        const sid = getOrCreateClientSessionId();
        const params = new URLSearchParams();
        if (sid) params.set('sid', sid);
        params.set('view', currentView);
        if (isGuest) params.set('guest', '1');

        const res = await fetch(`/api/stats/live?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as LivePlatformStatsResponse;
        if (!cancelled && data?.presence) {
          setStats(data);
        }
      } catch {
        // Non-critical live banner
      }
    };

    loadStats();
    const timer = setInterval(loadStats, 45_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [currentView, isGuest]);

  const activeNow = Math.max(1, stats?.presence?.activeNow ?? 1);
  const educatorsOnline = stats?.presence?.educatorsOnline ?? 0;
  const guestsOnline = stats?.presence?.guestsOnline ?? 0;
  const totalSyntheses = stats?.platform?.synthesesAllTime ?? 0;
  const syntheses24h = stats?.platform?.syntheses24h ?? 0;
  const translations = stats?.platform?.translationsAllTime ?? 0;
  const sloCount = stats?.platform?.sloCount ?? 0;
  const sharedPlans = stats?.platform?.sharedPlans ?? 0;
  const activeProviders = stats?.aiGrid?.activeProviders ?? 0;

  if (variant === 'workspace') {
    return (
      <section
        aria-label="Live community activity"
        className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-xs font-bold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {activeNow} Active Now
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 hidden sm:inline tabular-nums">
              {educatorsOnline} educator{educatorsOnline === 1 ? '' : 's'} &amp; {guestsOnline} guest preview{guestsOnline === 1 ? '' : 's'} online
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
              {syntheses24h.toLocaleString()} resources today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Languages size={14} className="text-teal-600 dark:text-teal-400" />
              {translations.toLocaleString()} Urdu &amp; Sindhi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Share2 size={14} className="text-amber-600 dark:text-amber-400" />
              {sharedPlans.toLocaleString()} shared plans
            </span>
            {activeProviders > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Cpu size={14} className="text-emerald-600 dark:text-emerald-400" />
                {activeProviders} AI models balanced
              </span>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Live platform statistics"
      className="px-4 sm:px-6 lg:px-8 pb-10 sm:pb-12"
    >
      <div className="max-w-7xl mx-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold uppercase tracking-wider tabular-nums">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Live Community Pulse
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Updated live across classrooms
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-6 flex-1 lg:max-w-3xl">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Users size={13} className="text-emerald-600 dark:text-emerald-400" />
                Online Now
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                {activeNow.toLocaleString()}
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1">
                  active
                </span>
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles size={13} className="text-indigo-600 dark:text-indigo-400" />
                Plans Created
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                {(totalSyntheses > 0 ? totalSyntheses : syntheses24h).toLocaleString()}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Languages size={13} className="text-teal-600 dark:text-teal-400" />
                Urdu &amp; Sindhi
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                {translations.toLocaleString()}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <BookOpenCheck size={13} className="text-amber-600 dark:text-amber-400" />
                Indexed SLOs
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                {sloCount.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
