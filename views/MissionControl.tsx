'use client';

import React, { useState, useEffect } from 'react';
import { 
  Users, ShieldAlert, CreditCard, Activity, 
  Settings2, Search, Trash2, CheckCircle2, 
  XCircle, Zap, TrendingUp, AlertTriangle, 
  Filter, MoreVertical, Key, Database,
  Wallet, ShieldCheck, Clock, RefreshCcw,
  Scale, Eye, UserCircle, Building,
  BarChart3, ThumbsUp, ThumbsDown, MessageSquare, Languages, Bell, X
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { UserProfile, SubscriptionPlan, UserRole, StakeholderRole } from '../types';

interface PendingAdminAction {
  type: 'plan' | 'stakeholder';
  userId: string;
  email: string;
  plan?: SubscriptionPlan;
  stakeholderRole?: StakeholderRole | null;
  label: string;
}

const MissionControl: React.FC = () => {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [stats, setStats] = useState({ totalUsers: 0, proUsers: 0, revenueEst: 0 });
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAdminAction | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'analytics' | 'recipe'>('users');
  const [recipeData, setRecipeData] = useState<{ sqlSchema: string, masterPrompt: string } | null>(null);
  const [loadingRecipe, setLoadingRecipe] = useState(false);
  const [analyticsData, setAnalyticsData] = useState<any | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  useEffect(() => {
    fetchAdminData();
  }, []);

  const fetchAnalytics = async (force = false) => {
    if (analyticsData && !force) return;
    setLoadingAnalytics(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch('/api/admin/analytics', {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAnalyticsData(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const fetchRecipe = async () => {
    if (recipeData) return;
    setLoadingRecipe(true);
    setStatusBanner(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const res = await fetch('/api/admin/recipe', {
        headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setRecipeData(data);
      } else {
        setStatusBanner({ type: 'error', message: 'Failed to load App Recipe.' });
      }
    } catch (e) {
      console.error(e);
      setStatusBanner({ type: 'error', message: 'Unable to reach App Recipe endpoint.' });
    } finally {
      setLoadingRecipe(false);
    }
  };

  const handleTabChange = (tab: 'users' | 'analytics' | 'recipe') => {
    setActiveTab(tab);
    if (tab === 'recipe') {
      fetchRecipe();
    } else if (tab === 'analytics') {
      fetchAnalytics();
    }
  };

  const fetchAdminData = async () => {
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusBanner({ type: 'error', message: data.error || 'Failed to load user directory.' });
        return;
      }
      const profiles = Array.isArray(data.users) ? data.users : [];
      setUsers(profiles);
      const pro = profiles.filter((p: any) => p.plan === 'pro' || p.plan === 'enterprise').length;
      setStats({
        totalUsers: profiles.length,
        proUsers: pro,
        revenueEst: pro * 2500
      });
    } catch (e) {
      console.error(e);
      setStatusBanner({ type: 'error', message: 'Unable to reach admin user directory.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateRole = async (userId: string, payload: { plan?: SubscriptionPlan; stakeholder_role?: StakeholderRole | null; resetUsage?: boolean }) => {
    setIsUpdating(userId);
    setStatusBanner(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/admin/users/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ userId, ...payload }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        await fetchAdminData();
        setStatusBanner({ type: 'success', message: 'User permissions updated successfully.' });
      } else {
        setStatusBanner({ type: 'error', message: `Authorization Fault: ${data.error || 'Update refused.'}` });
      }
    } catch (err: any) {
      setStatusBanner({ type: 'error', message: err?.message || 'Unable to update user.' });
    } finally {
      setIsUpdating(null);
      setPendingAction(null);
    }
  };

  const requestPlanChange = (user: any, plan: SubscriptionPlan) => {
    setPendingAction({
      type: 'plan',
      userId: user.id,
      email: user.email,
      plan,
      label: plan === SubscriptionPlan.FREE
        ? `Return ${user.email} to Free tier (12 runs/day)?`
        : `Upgrade ${user.email} to ${plan.toUpperCase()} tier?`,
    });
  };

  const requestStakeholderChange = (user: any, sRole: StakeholderRole | null) => {
    setPendingAction({
      type: 'stakeholder',
      userId: user.id,
      email: user.email,
      stakeholderRole: sRole,
      label: !sRole
        ? `Remove stakeholder privileges from ${user.email}?`
        : `Assign ${sRole.toUpperCase()} credentials to ${user.email}?`,
    });
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-20 text-left">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 px-4 md:px-0">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-rose-50 dark:bg-rose-950/30 rounded-full border border-rose-100 dark:border-rose-900/30 mb-3">
            <ShieldAlert size={12} className="text-rose-600" />
            <span className="text-[9px] font-bold uppercase tracking-widest text-rose-600 dark:text-rose-400">Founder Control</span>
          </div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white tracking-tight uppercase">Mission Control</h1>
          <p className="text-slate-600 dark:text-slate-300 mt-1 font-medium text-xs">Bootstrap Grid &amp; Identities.</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
           <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button 
                onClick={() => handleTabChange('users')}
                className={`px-4 py-2 text-[10px] font-bold uppercase tracking-widest rounded-lg transition-all whitespace-nowrap ${activeTab === 'users' ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
              >
                Identities
              </button>
              <button 
                onClick={() => handleTabChange('analytics')}
                className={`px-4 py-2 text-[10px] font-bold uppercase tracking-widest rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap ${activeTab === 'analytics' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
              >
                <BarChart3 size={12} /> Pilot Analytics
              </button>
              <button 
                onClick={() => handleTabChange('recipe')}
                className={`px-4 py-2 text-[10px] font-bold uppercase tracking-widest rounded-lg transition-all flex items-center gap-2 whitespace-nowrap ${activeTab === 'recipe' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'}`}
              >
                <Key size={12} /> App Recipe
              </button>
           </div>
           <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-center min-w-[120px]">
              <p className="text-[9px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest mb-1">Public Tier</p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">$0 Free</p>
           </div>
           <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-center min-w-[120px]">
              <p className="text-[9px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest mb-1">Active Nodes</p>
              <p className="text-xl font-bold text-indigo-700 dark:text-indigo-400 tabular-nums">{stats.totalUsers}</p>
           </div>
        </div>
      </header>

      {statusBanner && (
        <div className={`mx-4 md:mx-0 p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
          statusBanner.type === 'error'
            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
        }`}>
          <span>{statusBanner.message}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="p-1 opacity-70 hover:opacity-100" aria-label="Dismiss notice">
            <X size={14} />
          </button>
        </div>
      )}

      {pendingAction && (
        <div className="mx-4 md:mx-0 p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-bold text-indigo-900 dark:text-indigo-100">{pendingAction.label}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isUpdating === pendingAction.userId}
              onClick={() =>
                pendingAction.type === 'plan'
                  ? handleUpdateRole(pendingAction.userId, { plan: pendingAction.plan, resetUsage: true })
                  : handleUpdateRole(pendingAction.userId, {
                      stakeholder_role: pendingAction.stakeholderRole,
                      ...(pendingAction.stakeholderRole ? { plan: SubscriptionPlan.ENTERPRISE } : {}),
                    })
              }
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold uppercase tracking-wider text-[10px]"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold uppercase tracking-wider text-[10px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {activeTab === 'users' ? (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 px-4 md:px-0">
          <section className="lg:col-span-1 space-y-6">
           <div className="bg-indigo-50 dark:bg-indigo-950/30 p-6 rounded-[2.5rem] border border-indigo-200 dark:border-indigo-800">
              <h3 className="text-xs font-bold uppercase tracking-widest text-indigo-700 dark:text-indigo-300 mb-4 flex items-center gap-2">
                 <Wallet size={16} /> Activator
              </h3>
              <div className="space-y-4">
                 <div className="p-4 bg-white/80 dark:bg-slate-900/80 rounded-2xl border border-dashed border-indigo-300 dark:border-indigo-700">
                    <p className="text-[9px] font-bold text-indigo-700 dark:text-indigo-300 uppercase mb-2">High Usage Nodes</p>
                    {users.filter(u => u.queries_used >= 10 && u.plan === 'free').length > 0 ? (
                       users.filter(u => u.queries_used >= 10 && u.plan === 'free').slice(0, 3).map(u => (
                         <div key={u.id} className="flex items-center justify-between py-2 border-b border-indigo-200 dark:border-indigo-800 last:border-0">
                           <span className="text-[10px] font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[100px]">{u.email}</span>
                           <button onClick={() => requestPlanChange(u, SubscriptionPlan.PRO)} className="text-[9px] font-bold text-indigo-700 dark:text-indigo-300 uppercase hover:underline">Activate</button>
                         </div>
                       ))
                    ) : (
                      <p className="text-[10px] text-indigo-700 dark:text-indigo-300 italic text-center py-2">System Balanced.</p>
                    )}
                 </div>
              </div>
           </div>
        </section>

        <section className="lg:col-span-3 space-y-6">
           <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between gap-4">
                 <h3 className="text-md font-bold text-slate-900 dark:text-white uppercase tracking-tight">Identity Grid</h3>
                 <div className="relative">
                   <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" size={14} />
                   <input 
                     type="text" 
                     placeholder="Search identity..." 
                     value={searchTerm}
                     onChange={(e) => setSearchTerm(e.target.value)}
                     className="pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500 w-full sm:w-64 font-semibold"
                   />
                 </div>
              </div>
              <div className="overflow-x-auto custom-scrollbar">
                 <table className="w-full text-left text-[10px]">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold uppercase tracking-widest text-[9px]">
                       <tr>
                          <th className="p-4">Identity</th>
                          <th className="p-4">Tier</th>
                          <th className="p-4">Lens</th>
                          <th className="p-4 text-right">Ops</th>
                       </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                       {users.filter(u => u.email.toLowerCase().includes(searchTerm.toLowerCase())).map((user) => (
                          <tr key={user.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                             <td className="p-4">
                                <p className="font-semibold text-slate-900 dark:text-white truncate max-w-[160px]">{user.email}</p>
                                <p className="text-[9px] text-slate-600 dark:text-slate-400 font-medium uppercase">{new Date(user.created_at).toLocaleDateString()}</p>
                             </td>
                             <td className="p-4">
                                <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] uppercase tracking-widest ${
                                  user.plan === 'pro' ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' : 
                                  user.plan === 'enterprise' ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                }`}>
                                   {user.plan}
                                </span>
                             </td>
                             <td className="p-4">
                                {user.stakeholder_role ? (
                                  <div className="flex items-center gap-1.5 text-[9px] font-bold text-indigo-700 dark:text-indigo-300 uppercase">
                                     <Eye size={10}/> Lens Active
                                  </div>
                                ) : (
                                  <span className="text-[9px] text-slate-600 dark:text-slate-400 font-medium uppercase italic">User</span>
                                )}
                             </td>
                             <td className="p-4 text-right">
                                <div className="flex gap-1.5 justify-end">
                                   <button 
                                     disabled={isUpdating === user.id}
                                     onClick={() => requestStakeholderChange(user, user.stakeholder_role === StakeholderRole.INST_LEAD ? null : StakeholderRole.INST_LEAD)}
                                     className={`p-1.5 rounded-lg transition-all ${user.stakeholder_role === StakeholderRole.INST_LEAD ? 'bg-purple-600 text-white shadow-md' : 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/60'}`}
                                     title="Toggle Institutional Lens"
                                   >
                                      <Building size={12} />
                                   </button>
                                   <button 
                                     disabled={isUpdating === user.id}
                                     onClick={() => requestPlanChange(user, user.plan === 'pro' ? SubscriptionPlan.FREE : SubscriptionPlan.PRO)}
                                     className={`p-1.5 rounded-lg transition-all ${user.plan === 'pro' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300'}`}
                                     title={user.plan === 'pro' ? 'Set to Free Tier' : 'Upgrade to Pro'}
                                   >
                                      <Zap size={12} />
                                   </button>
                                </div>
                             </td>
                          </tr>
                       ))}
                    </tbody>
                 </table>
              </div>
           </div>
        </section>
      </div>
      ) : activeTab === 'analytics' ? (
        <div className="px-4 md:px-0 space-y-6 animate-in fade-in duration-300">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Public Pilot Analytics &amp; Educator Micro-Feedback
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Real-time aggregated usage across free educators (30-day rolling window)
              </p>
            </div>
            <button
              type="button"
              onClick={() => fetchAnalytics(true)}
              disabled={loadingAnalytics}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <RefreshCcw size={13} className={loadingAnalytics ? 'animate-spin' : ''} />
              Refresh
            </button>
          </div>

          {loadingAnalytics && !analyticsData ? (
            <div className="p-12 text-center text-slate-600 dark:text-slate-300 text-xs font-bold uppercase tracking-widest">
              Aggregating Telemetry Signals...
            </div>
          ) : analyticsData ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
                <div className="p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Online Now (5m)
                  </p>
                  <p className="mt-2 text-2xl font-black text-emerald-900 dark:text-emerald-200 tabular-nums">
                    {analyticsData.live?.activeNow ?? 1}
                  </p>
                  <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-1 tabular-nums">
                    {analyticsData.live?.educatorsOnline ?? 0} users • {analyticsData.live?.guestsOnline ?? 0} guests
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Active (7d / 24h)</p>
                  <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {analyticsData.users?.active7d ?? 0}
                    <span className="text-sm font-bold text-slate-600 dark:text-slate-300 ml-1">/ {analyticsData.users?.active24h ?? 0}</span>
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                    {analyticsData.users?.new7d ?? 0} new educators this week
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">AI Syntheses (30d)</p>
                  <p className="mt-2 text-2xl font-black text-indigo-700 dark:text-indigo-400 tabular-nums">
                    {analyticsData.usage?.syntheses30d ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                    {analyticsData.usage?.syntheses24h ?? 0} in last 24h
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Languages size={12} /> Translations (30d)
                  </p>
                  <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {analyticsData.usage?.translations?.total ?? 0}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                    Urdu: {analyticsData.usage?.translations?.urdu ?? 0} • Sindhi: {analyticsData.usage?.translations?.sindhi ?? 0}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Output Satisfaction</p>
                  <p className="mt-2 text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {analyticsData.feedback?.micro?.satisfactionRate !== null && analyticsData.feedback?.micro?.satisfactionRate !== undefined
                      ? `${analyticsData.feedback.micro.satisfactionRate}%`
                      : '—'}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                    👍 {analyticsData.feedback?.micro?.helpful ?? 0} • 👎 {analyticsData.feedback?.micro?.needsWork ?? 0}
                  </p>
                </div>

                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1">
                    <Bell size={12} /> Paid Waitlist
                  </p>
                  <p className="mt-2 text-2xl font-black text-amber-700 dark:text-amber-400 tabular-nums">
                    {(analyticsData.waitlist?.proInterested ?? 0) + (analyticsData.waitlist?.enterpriseInterested ?? 0)}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 tabular-nums">
                    Pro (~$9): {analyticsData.waitlist?.proInterested ?? 0} • Inst (~$29): {analyticsData.waitlist?.enterpriseInterested ?? 0}
                  </p>
                </div>
              </div>

              {/* Multi-LLM Grid Balance & Token Conservation Panel */}
              {analyticsData.aiGrid && (
                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                        <Zap size={13} className="text-indigo-600 dark:text-indigo-400" />
                        Balanced Multi-LLM Grid &amp; Token Savings
                      </h3>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        Runtime provider distribution since last server boot • Lookup traffic offloaded to fast nodes &amp; SHA-256 cache
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
                      <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                        Cache Hits: {analyticsData.aiGrid.cacheHits ?? 0}
                      </span>
                      <span className="px-3 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300">
                        ~{(analyticsData.aiGrid.estimatedTokensSaved ?? 0).toLocaleString()} Tokens Saved
                      </span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          <th className="py-2 pr-4">Provider</th>
                          <th className="py-2 px-3">Tier</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Requests</th>
                          <th className="py-2 px-3">Success %</th>
                          <th className="py-2 pl-3 text-right">Avg Latency</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {(analyticsData.aiGrid.providers || []).map((p: any) => (
                          <tr key={p.id}>
                            <td className="py-2.5 pr-4 font-bold text-slate-900 dark:text-slate-100">{p.name}</td>
                            <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums">Tier {p.tier}</td>
                            <td className="py-2.5 px-3">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                p.status === 'active'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                  : p.status === 'saturated'
                                    ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              }`}>
                                {p.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-bold text-slate-800 dark:text-slate-200 tabular-nums">{p.requests}</td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 tabular-nums">{p.successRate}%</td>
                            <td className="py-2.5 pl-3 text-right text-slate-600 dark:text-slate-300 tabular-nums">
                              {p.avgLatencyMs > 0 ? `${p.avgLatencyMs} ms` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">Top Tools &amp; Routes</h3>
                  {analyticsData.usage?.topTools?.length > 0 ? (
                    <div className="space-y-2.5">
                      {analyticsData.usage.topTools.map((item: any) => (
                        <div key={item.tool} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                          <span className="font-bold text-slate-800 dark:text-slate-100 uppercase tracking-tight">{item.tool}</span>
                          <span className="font-black text-indigo-700 dark:text-indigo-400 tabular-nums">{item.count}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-300 py-4">No tool runs recorded yet.</p>
                  )}
                </div>

                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">Micro-Feedback Tags</h3>
                  {analyticsData.feedback?.micro?.topTags?.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {analyticsData.feedback.micro.topTags.map((t: any) => (
                        <span key={t.tag} className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                          {t.tag}: {t.count}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-300 py-4">No micro-feedback tags submitted yet.</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <ThumbsUp size={13} className="text-emerald-600 dark:text-emerald-400" /> Recent Output Micro-Feedback
                  </h3>
                  {analyticsData.feedback?.micro?.recent?.length > 0 ? (
                    <div className="space-y-3 max-h-80 overflow-y-auto custom-scrollbar">
                      {analyticsData.feedback.micro.recent.map((fb: any) => (
                        <div key={fb.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-bold uppercase text-[10px] text-slate-800 dark:text-slate-100">
                              {fb.rating === 'up' ? (
                                <ThumbsUp size={12} className="text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <ThumbsDown size={12} className="text-rose-600 dark:text-rose-400" />
                              )}
                              {fb.toolType} ({fb.language})
                            </span>
                            <span className="text-[10px] text-slate-600 dark:text-slate-300 tabular-nums">
                              {new Date(fb.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          {fb.tags?.length > 0 && (
                            <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                              {fb.tags.join(' • ')}
                            </p>
                          )}
                          {fb.comment && <p className="text-slate-700 dark:text-slate-200">{fb.comment}</p>}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-300 py-4">Waiting for first output ratings from educators.</p>
                  )}
                </div>

                <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-2">
                    <MessageSquare size={13} className="text-indigo-600 dark:text-indigo-400" /> Educator Feedback Notes
                  </h3>
                  {analyticsData.feedback?.pilot?.length > 0 ? (
                    <div className="space-y-3 max-h-80 overflow-y-auto custom-scrollbar">
                      {analyticsData.feedback.pilot.map((note: any) => (
                        <div key={note.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-indigo-700 dark:text-indigo-300 uppercase text-[10px]">
                              {note.category}{note.rating ? ` • ${note.rating}/5` : ''}
                            </span>
                            <span className="text-[10px] text-slate-600 dark:text-slate-300 tabular-nums">
                              {note.view} • {new Date(note.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{note.message}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 dark:text-slate-300 py-4">No pilot feedback notes submitted yet.</p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-600 dark:text-slate-300">Unable to load analytics.</div>
          )}
        </div>
      ) : (
        <div className="px-4 md:px-0 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="bg-rose-50 dark:bg-rose-950/20 p-6 rounded-[2.5rem] border border-rose-100 dark:border-rose-900/30">
            <h2 className="text-lg font-black text-rose-900 dark:text-rose-100 uppercase tracking-tight mb-2 flex items-center gap-3">
              <Key size={20} className="text-rose-600" />
              Founder Secrets & App Recipe
            </h2>
            <p className="text-xs text-rose-700 dark:text-rose-300 font-medium max-w-3xl leading-relaxed">
              Because this repository is public on GitHub, hardcoding your SQL schema or Master Prompts in the source code exposes them to the world. 
              To keep your "App Recipe" strictly private, you must store it in the <strong className="font-black">FOUNDER_SQL_SCHEMA</strong> and <strong className="font-black">FOUNDER_MASTER_PROMPT</strong> environment variables. 
              Only authorized founders can view this tab.
            </p>
          </div>

          {loadingRecipe ? (
            <div className="p-12 text-center text-slate-400 text-xs font-bold uppercase tracking-widest animate-pulse">
              Decrypting Founder Secrets...
            </div>
          ) : recipeData ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* SQL Schema Section */}
              <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-100 dark:border-white/5 shadow-sm overflow-hidden flex flex-col">
                <div className="p-6 border-b border-slate-100 dark:border-white/5 flex items-center justify-between bg-slate-50 dark:bg-white/5">
                  <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-widest flex items-center gap-2">
                    <Database size={14} className="text-indigo-600" />
                    SQL Schema
                  </h3>
                  <button 
                    onClick={() => navigator.clipboard.writeText(recipeData.sqlSchema)}
                    className="text-[9px] font-bold text-indigo-600 uppercase hover:underline flex items-center gap-1"
                  >
                    Copy SQL
                  </button>
                </div>
                <div className="p-6 bg-slate-900 flex-1">
                  <pre className="text-[10px] text-emerald-400 font-mono whitespace-pre-wrap overflow-x-auto custom-scrollbar">
                    {recipeData.sqlSchema}
                  </pre>
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                  Copy this schema and run it manually in your Supabase SQL Editor.
                </div>
              </div>

              {/* Master Prompt Section */}
              <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col">
                <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/70">
                  <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-widest flex items-center gap-2">
                    <Zap size={14} className="text-amber-600 dark:text-amber-400" />
                    Brain Master Prompt
                  </h3>
                  <button 
                    onClick={() => navigator.clipboard.writeText(recipeData.masterPrompt)}
                    className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase hover:underline flex items-center gap-1"
                  >
                    Copy Prompt
                  </button>
                </div>
                <div className="p-6 bg-slate-900 dark:bg-slate-950 flex-1">
                  <pre className="text-[11px] text-amber-300 font-mono whitespace-pre-wrap overflow-x-auto custom-scrollbar">
                    {recipeData.masterPrompt}
                  </pre>
                </div>
                <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                  This is your core AI instruction set. Keep it secure.
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default MissionControl;