import React, { useState, useEffect, useCallback } from 'react';
import { 
  RefreshCw, Zap, Check, ShieldCheck, Cpu, Activity, Layers, 
  Rocket, TrendingUp, Copy, Lock, FileCode, Search, Database, 
  AlertTriangle, CheckCircle2, X, Loader2, DatabaseZap, Terminal,
  ShieldAlert, Settings2, Save, Wrench, RotateCcw, WrenchIcon, RotateCcwIcon
} from 'lucide-react';
import { NeuralBrain, JobStatus, IngestionStep } from '../types';
import { supabase } from '../lib/supabase';
import { DEFAULT_MASTER_PROMPT, LATEST_SQL_BLUEPRINT } from '../constants';
import { logActivity } from '../lib/activity-logger';

interface BrainControlProps {
  brain: NeuralBrain;
  onUpdate: (brain: NeuralBrain) => void;
}

const BrainControl: React.FC<BrainControlProps> = ({ brain, onUpdate }) => {
  const [activeTab, setActiveTab] = useState<'prompt' | 'blueprint' | 'ingestion' | 'telemetry'>('prompt');
  const [formData, setFormData] = useState<NeuralBrain>(brain);
  const [isSaving, setIsSaving] = useState(false);
  const [isResyncing, setIsResyncing] = useState(false);
  const [isResettingGrid, setIsResettingGrid] = useState(false);
  const [copiedBlueprint, setCopiedBlueprint] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncSuccess, setSyncSuccess] = useState<string | null>(null);
  
  const [jobs, setJobs] = useState<any[]>([]);

  useEffect(() => {
    if (brain) {
      setFormData(prev => ({
        ...prev,
        masterPrompt: brain.masterPrompt || prev.masterPrompt || DEFAULT_MASTER_PROMPT,
        blueprintSql: brain.blueprintSql || prev.blueprintSql || LATEST_SQL_BLUEPRINT,
        version: brain.version || prev.version,
        updatedAt: brain.updatedAt || prev.updatedAt
      }));
    }
  }, [brain]);

  const fetchStatus = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      if (activeTab === 'ingestion') {
        const { data, error } = await supabase
          .from('ingestion_jobs')
          .select('*, documents(name)')
          .order('updated_at', { ascending: false })
          .limit(20);
        if (!error) setJobs(data || []);
      }
    } catch (e) {}
  }, [activeTab]);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 10000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const handleResetGrid = async () => {
    setIsResettingGrid(true);
    setSyncError(null);
    setSyncSuccess(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch('/api/ai-reset', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session?.access_token}` }
      });
      if (res.ok) {
        logActivity({
          category: 'setting_adjustment',
          action: 'Neural Grid Re-aligned',
          summary: 'Reset AI provider fallback chains and cached models',
          status: 'success'
        });
        setSyncSuccess("GRID RE-ALIGNED: All AI nodes have been reset and are ready for synthesis.");
      } else {
        const err = await res.json().catch(() => ({}));
        setSyncError(err.error || "Failed to reset grid.");
      }
    } catch (e) {
      setSyncError("Failed to reset grid.");
    } finally {
      setIsResettingGrid(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSyncError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Session Invalid.");

      const res = await fetch('/api/brain/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
        body: JSON.stringify({ 
          master_prompt: formData.masterPrompt,
          blueprint_sql: formData.blueprintSql
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Persistence Refused.");

      const updatedBrain: NeuralBrain = {
        ...formData,
        masterPrompt: data.brain.master_prompt,
        blueprintSql: data.brain.blueprint_sql || formData.blueprintSql,
        version: data.brain.version,
        updatedAt: data.brain.updated_at
      };

      setFormData(updatedBrain);
      onUpdate(updatedBrain);

      logActivity({
        category: 'setting_adjustment',
        action: 'Neural Brain Recipe Calibrated',
        summary: `Updated Master Pedagogical Prompt to version ${updatedBrain.version}`,
        status: 'success',
        metadata: {
          version: updatedBrain.version,
          settingKey: 'masterPrompt',
          promptLength: updatedBrain.masterPrompt.length
        }
      });
    } catch (e: any) {
      setSyncError(e.message);
    } finally { setIsSaving(false); }
  };

  const handleReloadSchema = async () => {
    setIsResyncing(true);
    setSyncError(null);
    setSyncSuccess(null);
    try {
      const { error } = await supabase.rpc('reload_schema_cache');
      if (error) throw error;
      logActivity({
        category: 'setting_adjustment',
        action: 'PostgreSQL Schema Cache Reloaded',
        summary: 'Purged database schema cache via Supabase RPC reload_schema_cache()',
        status: 'success'
      });
      setSyncSuccess("API Cache purged. All new columns are now visible.");
    } catch (e: any) {
      setSyncError("Grid Refusal: " + e.message);
    } finally { setIsResyncing(false); }
  };

  const handleCopyBlueprint = () => {
    navigator.clipboard.writeText(formData.blueprintSql || LATEST_SQL_BLUEPRINT);
    setCopiedBlueprint(true);
    setTimeout(() => setCopiedBlueprint(false), 2000);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 px-2 text-left">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldAlert size={14} className="text-indigo-500" />
            <span className="text-[9px] font-black uppercase tracking-[0.3em] text-indigo-500">Founder Command Node</span>
          </div>
          <h1 className="text-3xl font-black tracking-tight uppercase dark:text-white">Brain Control</h1>
        </div>
        
        <div className="flex bg-slate-100 dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-inner">
          {['prompt', 'blueprint', 'ingestion'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab as any)} className={`px-6 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === tab ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-300'}`}>{tab}</button>
          ))}
        </div>
      </header>

      {syncError && (
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs font-bold text-rose-700 dark:text-rose-200">
          <div className="flex items-center gap-2"><AlertTriangle size={16} /><span>{syncError}</span></div>
          <button onClick={() => setSyncError(null)} className="hover:opacity-75"><X size={16} /></button>
        </div>
      )}

      {syncSuccess && (
        <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-xs font-bold text-emerald-700 dark:text-emerald-200">
          <div className="flex items-center gap-2"><CheckCircle2 size={16} /><span>{syncSuccess}</span></div>
          <button onClick={() => setSyncSuccess(null)} className="hover:opacity-75"><X size={16} /></button>
        </div>
      )}

      {activeTab === 'prompt' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-10 rounded-[3.5rem] border border-slate-200 dark:border-slate-800 shadow-sm space-y-8">
            <div className="flex items-center justify-between">
               <div>
                 <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300">Institutional Master Prompt</h3>
                 <p className="text-[10px] text-indigo-700 dark:text-indigo-300 font-bold mt-1 uppercase tracking-widest">Version {formData.version}.0 Active</p>
               </div>
               <div className="flex gap-2">
                 <button onClick={handleReloadSchema} disabled={isResyncing} className="px-6 py-4 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 transition-all flex items-center gap-2 shadow-sm">
                   {isResyncing ? <RefreshCw className="animate-spin" size={14}/> : <Wrench size={14}/>} Re-Sync Grid
                 </button>
                 <button onClick={handleSave} disabled={isSaving} className="px-8 py-4 bg-indigo-600 text-white rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-xl hover:bg-indigo-700 transition-all flex items-center justify-center gap-3">
                   {isSaving ? <RefreshCw className="animate-spin" size={16}/> : <Save size={16}/>} Commit IP
                 </button>
               </div>
            </div>
            <textarea 
              value={formData.masterPrompt}
              onChange={(e) => setFormData({...formData, masterPrompt: e.target.value})}
              className="w-full h-[600px] p-8 bg-slate-900 dark:bg-slate-950 text-slate-100 border border-slate-700 dark:border-slate-800 rounded-[2.5rem] font-mono text-[11px] leading-relaxed resize-none outline-none shadow-inner custom-scrollbar"
              placeholder="Inject Universal Ingestion logic here..."
            />
          </div>
          <div className="space-y-6">
             <div className="bg-slate-900 dark:bg-slate-900 text-white p-10 rounded-[3.5rem] shadow-2xl relative overflow-hidden flex flex-col gap-6 border border-slate-800">
                <div className="absolute top-0 right-0 p-8 opacity-10"><ShieldAlert size={150} /></div>
                <h3 className="text-xl font-black uppercase tracking-tight text-emerald-400">Recovery</h3>
                <p className="text-xs text-slate-300 font-medium leading-relaxed italic">If the AI is returning "Quota Exceeded" or "saturated" errors, use the reset button below to force a grid re-alignment.</p>
                <button onClick={handleResetGrid} disabled={isResettingGrid} className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-bold text-[10px] uppercase tracking-widest flex items-center justify-center gap-2 shadow-xl hover:bg-emerald-700 transition-all">
                   {isResettingGrid ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcwIcon size={14}/>} Force Reset Synthesis Grid
                </button>
             </div>
          </div>
        </div>
      )}

      {activeTab === 'blueprint' && (
        <div className="bg-white dark:bg-slate-900 p-10 rounded-[3.5rem] border border-slate-200 dark:border-slate-800 shadow-sm space-y-8">
           <div className="flex items-center justify-between">
              <div>
                 <h3 className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white">Infrastructure Blueprint SQL</h3>
                 <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest mt-1">v12.1 FIXED INFRASTRUCTURE EDITION</p>
              </div>
              <div className="flex gap-3">
                <button onClick={handleCopyBlueprint} className="flex items-center gap-3 px-6 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 transition-all">
                   {copiedBlueprint ? <Check size={14} className="text-emerald-600 dark:text-emerald-400"/> : <Copy size={14}/>} {copiedBlueprint ? 'Script Copied' : 'Copy Repair SQL'}
                </button>
                <button onClick={handleSave} disabled={isSaving} className="flex items-center gap-3 px-8 py-3 bg-slate-900 dark:bg-indigo-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-slate-800 dark:hover:bg-indigo-700 transition-all shadow-lg">
                   {isSaving ? <RefreshCw className="animate-spin" size={14}/> : <DatabaseZap size={14}/>} Save Changes
                </button>
              </div>
           </div>
           <textarea 
              value={formData.blueprintSql || LATEST_SQL_BLUEPRINT}
              onChange={(e) => setFormData({...formData, blueprintSql: e.target.value})}
              className="w-full h-[600px] p-8 bg-slate-900 dark:bg-slate-950 text-emerald-300 border border-slate-700 dark:border-slate-800 rounded-[2.5rem] font-mono text-[11px] leading-relaxed resize-none outline-none shadow-inner custom-scrollbar"
            />
        </div>
      )}

      {activeTab === 'ingestion' && (
        <div className="bg-white dark:bg-slate-900 rounded-[3.5rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
           <div className="p-10 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <h3 className="text-xl font-black uppercase tracking-tight text-slate-900 dark:text-white flex items-center gap-3"><Layers size={24}/> Telemetry</h3>
              <button onClick={fetchStatus} className="p-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-full transition-all"><RefreshCw size={16} /></button>
           </div>
           <div className="overflow-x-auto">
              <table className="w-full text-left text-[10px]">
                 <thead className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black uppercase tracking-widest text-[9px]">
                    <tr><th className="p-6">Curriculum</th><th className="p-6">Step</th><th className="p-6">Status</th><th className="p-6">Diagnostic</th></tr>
                 </thead>
                 <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {jobs.map(job => (
                       <tr key={job.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="p-6 font-bold text-slate-800 dark:text-slate-100 uppercase tracking-tighter">{job.documents?.name}</td>
                          <td className="p-6"><span className="px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg uppercase font-black text-[9px] tracking-widest">{job.step}</span></td>
                          <td className="p-6">
                             <span className={`flex items-center gap-2 font-black uppercase tracking-widest ${job.status === 'completed' ? 'text-emerald-600 dark:text-emerald-400' : job.status === 'failed' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                {job.status === 'processing' && <Loader2 size={10} className="animate-spin" />} {job.status}
                             </span>
                          </td>
                          <td className="p-6 text-slate-600 dark:text-slate-300 font-mono italic max-w-xs truncate">{job.error_message || "Grid Clear."}</td>
                       </tr>
                    ))}
                 </tbody>
              </table>
           </div>
        </div>
      )}
    </div>
  );
};

export default BrainControl;
