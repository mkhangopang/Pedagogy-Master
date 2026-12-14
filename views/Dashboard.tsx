'use client';

import React, { useEffect, useState } from 'react';
import { 
  FileText, Zap, Activity, BookOpen, ArrowRight, Building, 
  Cloud, CloudOff, Settings, Save, CheckCircle2, Loader2, X, ShieldCheck,
  BarChart3, Clock, Languages, Share2, Target
} from 'lucide-react';
import { UserProfile, Document, UserRole } from '../types';
import { supabase } from '../lib/supabase';
import { logActivity } from '../lib/activity-logger';
import { APP_NAME } from '../constants';
import { LivePulseBanner } from '../components/LivePulseBanner';

interface DashboardProps {
  user: UserProfile;
  documents: Document[];
  onProfileUpdate: (profile: UserProfile) => void;
  health: { status: string, message: string };
  onCheckHealth: () => Promise<boolean>;
  onViewChange: (view: string) => void;
  onExitGuest?: (targetMode?: 'login' | 'signup') => void;
}

interface PersonalAnalyticsPayload {
  syntheses7d: number;
  syntheses30d: number;
  translations: { total: number; urdu: number; sindhi: number };
  slosCompleted: number;
  estimatedHoursSaved: number;
  shares: { count: number; views: number; clones: number };
  qualityMetrics?: {
    exports30d: number;
    sectionEdits30d: number;
    sectionRegens30d: number;
    teachabilityFixes30d: number;
    mappingEdits30d: number;
  };
  toolBreakdown: Array<{ tool: string; label: string; count: number }>;
  dailyActivity: Array<{ date: string; label: string; syntheses: number; translations: number }>;
}

const Dashboard: React.FC<DashboardProps> = ({ user, documents, health, onCheckHealth, onViewChange, onProfileUpdate, onExitGuest }) => {
  const [isEditingBranding, setIsEditingBranding] = useState(false);
  const [tempWorkspaceName, setTempWorkspaceName] = useState(user.workspaceName || '');
  const [isSavingBranding, setIsSavingBranding] = useState(false);
  const [brandingError, setBrandingError] = useState<string | null>(null);
  const [myAnalytics, setMyAnalytics] = useState<PersonalAnalyticsPayload | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  useEffect(() => {
    if (!isEditingBranding) {
      setTempWorkspaceName(user.workspaceName || '');
    }
  }, [user.workspaceName, isEditingBranding]);

  const brandName = user.workspaceName || APP_NAME;

  useEffect(() => {
    if (user.isGuest) return;
    let cancelled = false;
    const loadPersonalAnalytics = async () => {
      setLoadingAnalytics(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch('/api/analytics/me', {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as PersonalAnalyticsPayload;
        if (!cancelled) setMyAnalytics(data);
      } catch {
        // Non-blocking personal analytics
      } finally {
        if (!cancelled) setLoadingAnalytics(false);
      }
    };
    loadPersonalAnalytics();
    return () => {
      cancelled = true;
    };
  }, [user.isGuest, user.id]);

  const handleSaveBranding = async () => {
    const trimmed = tempWorkspaceName.trim();
    setIsSavingBranding(true);
    setBrandingError(null);
    try {
      const { error } = await supabase.from('profiles').update({ workspace_name: trimmed || null }).eq('id', user.id);
      if (error) {
        setBrandingError(error.message || 'Unable to save workspace name right now.');
        return;
      }
      onProfileUpdate({ ...user, workspaceName: trimmed || undefined });
      logActivity({
        category: 'setting_adjustment',
        action: 'Institutional Branding Adjusted',
        summary: `Updated workspace branding to "${trimmed || APP_NAME}"`,
        status: 'success',
        metadata: {
          settingKey: 'workspaceName',
          previousValue: user.workspaceName,
          newValue: trimmed || APP_NAME
        }
      });
      setIsEditingBranding(false);
    } catch (err: any) {
      setBrandingError(err?.message || 'Unable to save workspace name right now.');
    } finally {
      setIsSavingBranding(false);
    }
  };

  const displayName = user.isGuest ? 'Guest Preview' : (user.name || user.email.split('@')[0]);
  const isConnected = health.status === 'connected';
  const readyDocsCount = documents.filter(d => d.status === 'ready').length;
  const isUnlimited = user.role === UserRole.APP_ADMIN;
  const remainingRuns = isUnlimited
    ? '∞'
    : Math.max(0, (user.queriesLimit || 12) - (user.queriesUsed || 0)).toString();
  const activeTierLabel = user.isGuest
    ? 'Guest'
    : (user.plan || 'free').toUpperCase();

  return (
    <div className="space-y-8 md:space-y-12 animate-in fade-in duration-500 pb-20 px-2 md:px-0 text-left">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
             <Building size={12} className="text-slate-500 dark:text-slate-400" />
             <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-400">{brandName} Studio</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-bold text-slate-900 dark:text-slate-100 tracking-tighter uppercase">Workspace</h1>
          <p className="text-slate-600 dark:text-slate-300 mt-1 font-semibold text-xs">Signed in as: <span className="text-indigo-600 dark:text-indigo-400">{displayName}</span></p>
        </div>
        
        <div className="flex flex-wrap gap-2">
          <button 
            onClick={() => onViewChange('activity_log')}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-indigo-700 dark:text-indigo-300 hover:scale-[1.02] transition-all shadow-sm"
          >
            <Activity size={14} />
            <span className="text-[10px] font-bold uppercase tracking-widest">Activity Log</span>
          </button>

          {!user.isGuest && (
            <button 
              type="button"
              onClick={() => {
                setTempWorkspaceName(user.workspaceName || '');
                setBrandingError(null);
                setIsEditingBranding(true);
              }}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:scale-[1.02] transition-all shadow-sm"
            >
              <Settings size={14} />
              <span className="text-[10px] font-bold uppercase tracking-widest">Settings</span>
            </button>
          )}

          {user.isGuest && onExitGuest && (
            <button
              type="button"
              onClick={() => onExitGuest('signup')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-sm"
            >
              <span className="text-[10px] font-bold uppercase tracking-widest whitespace-nowrap">Create Free Account</span>
            </button>
          )}

          <button 
            onClick={() => onCheckHealth()}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl border shadow-sm transition-all ${
              isConnected
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
            }`}
          >
            {isConnected ? <Cloud size={14} /> : <CloudOff size={14} />}
            <span className="text-[10px] font-bold uppercase tracking-widest">{user.isGuest ? 'Preview Active' : isConnected ? 'Grid Online' : 'Grid Offline'}</span>
          </button>
        </div>
      </header>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6">
        <StatCard title="Vault Documents" value={documents.length.toString()} icon={<FileText size={18} className="text-indigo-600 dark:text-indigo-400" />} color="indigo" />
        <StatCard title="Indexed Ready" value={readyDocsCount.toString()} icon={<CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400" />} color="emerald" />
        <StatCard title="Remaining Runs" value={remainingRuns} icon={<Zap size={18} className="text-amber-600 dark:text-amber-400" />} color="amber" />
        <StatCard title="Plan Tier" value={activeTierLabel} icon={<ShieldCheck size={18} className="text-purple-600 dark:text-purple-400" />} color="purple" />
      </section>

      <LivePulseBanner
        variant="workspace"
        currentView="dashboard"
        isGuest={Boolean(user.isGuest)}
      />

      <div className="grid grid-cols-1 gap-6">
        <section
          className="bg-indigo-600 rounded-[2.5rem] p-8 md:p-14 shadow-2xl relative overflow-hidden text-white group hover:shadow-indigo-500/20 transition-all"
        >
          <div className="absolute top-0 right-0 p-8 opacity-[0.05] text-white group-hover:scale-105 transition-transform duration-700 pointer-events-none"><BookOpen size={250} /></div>
          <div className="relative z-10 max-w-2xl space-y-6">
            <h2 className="text-3xl md:text-6xl font-bold tracking-tighter leading-none">Synthesis <br />Hub <span className="text-emerald-300">Active.</span></h2>
            <p className="text-indigo-100 text-sm md:text-lg leading-relaxed font-semibold opacity-90">
              Access high-fidelity tools for 5E lesson planning and Bloom-scaled assessments.
            </p>
            <div className="pt-4">
               <button
                 type="button"
                 onClick={() => onViewChange('tools')}
                 className="px-8 py-4 bg-white text-indigo-950 rounded-xl font-bold text-[10px] uppercase tracking-widest shadow-2xl group-hover:scale-105 transition-all flex items-center gap-3 cursor-pointer"
               >
                 Open Synthesis Node <ArrowRight size={14} />
               </button>
            </div>
          </div>
        </section>
      </div>

      {/* Teaching Impact & Workspace Analytics */}
      <section aria-label="Educator workspace analytics" className="bg-white dark:bg-slate-900 rounded-[2rem] border border-slate-200 dark:border-slate-800 p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
              <BarChart3 size={16} />
              <span className="text-[11px] font-extrabold uppercase tracking-widest">Teaching Impact Analytics</span>
            </div>
            <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight mt-1">
              30-Day Classroom Velocity
            </h2>
          </div>
          {user.isGuest && onExitGuest && (
            <button
              type="button"
              onClick={() => onExitGuest('signup')}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap self-start"
            >
              Sign Up Free to Track Your Impact
            </button>
          )}
        </div>

        {user.isGuest ? (
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Create a free educator account to track your weekly lesson syntheses, Urdu &amp; Sindhi translations, SLO mastery progress, shared link views, and estimated prep hours saved.
          </p>
        ) : loadingAnalytics && !myAnalytics ? (
          <div className="py-8 flex items-center gap-3 text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            <Loader2 size={16} className="animate-spin text-indigo-600" />
            Loading your 30-day workspace analytics...
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Zap size={12} className="text-indigo-600 dark:text-indigo-400" />
                  Syntheses (30d)
                </div>
                <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                  {myAnalytics?.syntheses30d ?? 0}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  {myAnalytics?.syntheses7d ?? 0} in last 7 days
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Clock size={12} className="text-emerald-600 dark:text-emerald-400" />
                  Est. Prep Saved
                </div>
                <div className="mt-1.5 text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {myAnalytics?.estimatedHoursSaved ?? 0} hrs
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Based on ~30m/plan &amp; 15m/translation
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Languages size={12} className="text-teal-600 dark:text-teal-400" />
                  Urdu &amp; Sindhi
                </div>
                <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                  {myAnalytics?.translations?.total ?? 0}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  UR: {myAnalytics?.translations?.urdu ?? 0} • SD: {myAnalytics?.translations?.sindhi ?? 0}
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Share2 size={12} className="text-amber-600 dark:text-amber-400" />
                  SLOs &amp; Shares
                </div>
                <div className="mt-1.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                  {myAnalytics?.slosCompleted ?? 0}
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 ml-1">SLOs</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  {myAnalytics?.shares?.count ?? 0} shared ({myAnalytics?.shares?.views ?? 0} views)
                </p>
              </div>
            </div>

            {myAnalytics?.qualityMetrics && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                <span className="font-bold uppercase tracking-wider text-[10px] text-slate-500 dark:text-slate-400">
                  Quality &amp; Refinement (30d)
                </span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">{myAnalytics.qualityMetrics.exports30d}</strong> exports
                </span>
                <span>·</span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">
                    {myAnalytics.qualityMetrics.sectionEdits30d + myAnalytics.qualityMetrics.sectionRegens30d}
                  </strong>{' '}
                  section refinements
                </span>
                <span>·</span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">{myAnalytics.qualityMetrics.teachabilityFixes30d}</strong> teachability fixes
                </span>
                <span>·</span>
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">{myAnalytics.qualityMetrics.mappingEdits30d}</strong> mapping edits
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
              {/* 7-Day Activity Bars */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    7-Day Activity Trend
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Syntheses + Translations
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-2 items-end h-28 pt-3">
                  {(() => {
                    const days = myAnalytics?.dailyActivity || [];
                    const maxVal = Math.max(
                      1,
                      ...days.map((d) => d.syntheses + d.translations)
                    );
                    return days.map((d) => {
                      const total = d.syntheses + d.translations;
                      const heightPct = total > 0 ? Math.max(14, Math.round((total / maxVal) * 100)) : 6;
                      return (
                        <div key={d.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                          <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                            {total > 0 ? total : ''}
                          </span>
                          <div className="w-full max-w-[32px] flex-1 flex items-end">
                            <div
                              style={{ height: `${heightPct}%` }}
                              title={`${d.label}: ${d.syntheses} syntheses, ${d.translations} translations`}
                              className={`w-full rounded-t-lg transition-all ${
                                total > 0
                                  ? 'bg-indigo-600 dark:bg-indigo-500'
                                  : 'bg-slate-200 dark:bg-slate-700/60'
                              }`}
                            />
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                            {d.label}
                          </span>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Tool Breakdown */}
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Target size={13} className="text-indigo-600 dark:text-indigo-400" />
                    Most Used Tools
                  </h3>
                  <button
                    type="button"
                    onClick={() => onViewChange('tools')}
                    className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Open Tools
                  </button>
                </div>
                {myAnalytics?.toolBreakdown && myAnalytics.toolBreakdown.length > 0 ? (
                  <div className="space-y-2.5">
                    {(() => {
                      const topCount = Math.max(1, myAnalytics.toolBreakdown[0].count);
                      return myAnalytics.toolBreakdown.map((item) => {
                        const pct = Math.max(10, Math.round((item.count / topCount) * 100));
                        return (
                          <div key={item.tool} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {item.label}
                              </span>
                              <span className="font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                                {item.count}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700/70 overflow-hidden">
                              <div
                                style={{ width: `${pct}%` }}
                                className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                              />
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600 dark:text-slate-300 py-4">
                    Run your first 5E lesson plan, quiz, rubric, or 3-tier worksheet to see tool distribution here.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </section>

      {isEditingBranding && (
        <div className="fixed inset-0 z-[600] flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-xl animate-in fade-in duration-300">
           <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl sm:rounded-[3rem] p-6 sm:p-10 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-6 sm:space-y-8">
              <div className="flex items-center justify-between">
                <h3 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight uppercase">Settings</h3>
                <button onClick={() => setIsEditingBranding(false)} aria-label="Close settings" className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-500 rounded-xl"><X size={22} /></button>
              </div>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1">Workspace Identity</label>
                  <input 
                    type="text" 
                    value={tempWorkspaceName} 
                    onChange={(e) => setTempWorkspaceName(e.target.value)}
                    className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-600 transition-all"
                    placeholder="Workspace Name"
                  />
                </div>
                {brandingError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">{brandingError}</p>
                )}
                <button 
                  type="button"
                  onClick={handleSaveBranding}
                  disabled={isSavingBranding}
                  className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold text-xs uppercase tracking-widest shadow-xl flex items-center justify-center gap-3 hover:bg-indigo-700 active:scale-95 transition-all disabled:opacity-50"
                >
                  {isSavingBranding ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                  Commit Identity Changes
                </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

const STAT_COLOR_MAP: Record<string, string> = {
  indigo: 'bg-indigo-50 dark:bg-indigo-950/50',
  emerald: 'bg-emerald-50 dark:bg-emerald-950/50',
  amber: 'bg-amber-50 dark:bg-amber-950/50',
  purple: 'bg-purple-50 dark:bg-purple-950/50',
};

const StatCard = ({ title, value, icon, color }: any) => (
  <div className="bg-white dark:bg-slate-900 p-5 md:p-8 rounded-[1.5rem] md:rounded-[2rem] border border-slate-200 dark:border-slate-800 flex flex-col gap-4 hover:shadow-lg transition-all group">
    <div className={`w-8 h-8 md:w-10 md:h-10 ${STAT_COLOR_MAP[color] || 'bg-slate-100 dark:bg-slate-800'} rounded-lg md:rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform`}>{icon}</div>
    <div>
      <div className="text-xl md:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tighter tabular-nums">{value}</div>
      <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest">{title}</p>
    </div>
  </div>
);

export default Dashboard;