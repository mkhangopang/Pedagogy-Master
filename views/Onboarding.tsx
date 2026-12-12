'use client';

import React, { useState } from 'react';
import { UserProfile } from '../types';
import { supabase } from '../lib/supabase';
import { logActivity } from '../lib/activity-logger';
import { 
  GraduationCap, 
  ArrowRight, 
  CheckCircle2, 
  Sparkles,
  Loader2,
  AlertCircle
} from 'lucide-react';

interface OnboardingProps {
  user: UserProfile;
  onComplete: (profile: UserProfile) => void;
}

const Onboarding: React.FC<OnboardingProps> = ({ user, onComplete }) => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: user.name || '',
    school_name: '',
    grade_level: '',
    subject: '',
    pedagogical_approach: '5E Model'
  });

  const handleComplete = async (skip = false) => {
    setLoading(true);
    setErrorMsg(null);
    const displayName = formData.name.trim() || user.name || 'Educator';
    try {
      const { error } = await supabase.from('profiles').upsert({
        id: user.id,
        email: user.email || '',
        name: displayName,
        school_name: skip ? (formData.school_name || 'Independent Educator') : formData.school_name,
        grade_level: skip ? (formData.grade_level || 'all') : formData.grade_level,
        subject: skip ? (formData.subject || 'General') : formData.subject,
        pedagogical_approach: formData.pedagogical_approach,
        onboarding_completed: true
      }, { onConflict: 'id' });

      if (error) {
        setErrorMsg(error.message || 'Could not save your profile right now. Please try again or skip.');
        return;
      }

      logActivity({
        category: 'setting_adjustment',
        action: skip ? 'Educator Onboarding Skipped' : 'Educator Profile Configured',
        summary: skip
          ? 'Entered workspace using default educator settings'
          : `Configured profile: ${formData.pedagogical_approach} model, ${formData.subject || 'All Subjects'} (Grade ${formData.grade_level || 'General'})`,
        status: 'success',
        metadata: formData
      });
      onComplete({
        ...user,
        name: displayName,
        onboarding_completed: true
      });
    } catch (e: any) {
      setErrorMsg(e?.message || 'Unexpected error saving onboarding profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[3rem] shadow-2xl border border-slate-100 dark:border-white/5 overflow-hidden">
        <div className="flex">
          {/* Sidebar */}
          <div className="w-1/3 bg-indigo-600 p-10 text-white hidden md:flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center mb-8">
                <GraduationCap className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight uppercase mb-4">Educator Setup</h2>
              <p className="text-indigo-100 text-sm leading-relaxed opacity-80">
                Personalize your teaching preferences and school curriculum defaults.
              </p>
            </div>
            
            <div className="space-y-4">
              {[1, 2, 3].map((s) => (
                <div key={s} className="flex items-center gap-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border ${step === s ? 'bg-white text-indigo-600 border-white' : 'border-white/30 text-white/50'}`}>
                    {s}
                  </div>
                  <span className={`text-[10px] font-bold uppercase tracking-widest ${step === s ? 'text-white' : 'text-white/50'}`}>
                    {s === 1 ? 'Profile' : s === 2 ? 'Teaching Focus' : 'Ready'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 p-8 md:p-12">
            {step === 1 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                <div>
                  <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight uppercase">Educator Profile</h3>
                  <p className="text-slate-600 dark:text-slate-300 text-sm mt-1">How should we address you in exports and lesson headers?</p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1">Full Name</label>
                    <input 
                      type="text" 
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-600 transition-all"
                      placeholder="e.g. Dr. Sarah Jenkins"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1">Institution</label>
                    <input 
                      type="text" 
                      value={formData.school_name}
                      onChange={(e) => setFormData({...formData, school_name: e.target.value})}
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-600 transition-all"
                      placeholder="e.g. Westside High School"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <button 
                    onClick={() => setStep(2)}
                    disabled={!formData.name.trim() || !formData.school_name.trim()}
                    className="w-full py-4 bg-indigo-600 text-white rounded-2xl font-bold text-xs uppercase tracking-widest shadow-xl flex items-center justify-center gap-3 hover:bg-indigo-700 active:scale-95 transition-all disabled:opacity-50"
                  >
                    Continue to Context <ArrowRight size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleComplete(true)}
                    disabled={loading}
                    className="w-full py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    Skip setup &amp; enter workspace
                  </button>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
                <div>
                  <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight uppercase">Pedagogical Context</h3>
                  <p className="text-slate-600 dark:text-slate-300 text-sm mt-1">Define your teaching environment.</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1">Grade Level</label>
                    <select 
                      value={formData.grade_level}
                      onChange={(e) => setFormData({...formData, grade_level: e.target.value})}
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-600 transition-all"
                    >
                      <option value="" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Select...</option>
                      <option value="k-2" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Early Years / Grades K–2</option>
                      <option value="3-5" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Primary / Grades 3–5</option>
                      <option value="6-8" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Middle / Grades 6–8</option>
                      <option value="09" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Grade 9</option>
                      <option value="10" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Grade 10</option>
                      <option value="11" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Grade 11</option>
                      <option value="12" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">Grade 12</option>
                      <option value="higher-ed" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">College / University</option>
                      <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Grades / Curriculum Lead</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1">Subject</label>
                    <input 
                      type="text" 
                      value={formData.subject}
                      onChange={(e) => setFormData({...formData, subject: e.target.value})}
                      className="w-full px-5 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-600 transition-all"
                      placeholder="e.g. Biology"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest ml-1">Primary Framework</label>
                  <div className="grid grid-cols-2 gap-3">
                    {['5E Model', 'Bloom-Scaled', 'UbD', 'Direct Instruction'].map((f) => (
                      <button 
                        key={f}
                        onClick={() => setFormData({...formData, pedagogical_approach: f})}
                        className={`px-4 py-3 rounded-xl border text-[10px] font-bold uppercase tracking-widest transition-all ${formData.pedagogical_approach === f ? 'bg-indigo-600 text-white border-indigo-600 shadow-lg' : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'}`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3">
                  <button onClick={() => setStep(1)} className="flex-1 py-4 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-slate-200 dark:hover:bg-slate-700 transition-all">Back</button>
                  <button 
                    onClick={() => setStep(3)}
                    disabled={!formData.grade_level || !formData.subject}
                    className="flex-[2] py-4 bg-indigo-600 text-white rounded-2xl font-bold text-xs uppercase tracking-widest shadow-xl flex items-center justify-center gap-3 hover:bg-indigo-700 active:scale-95 transition-all disabled:opacity-50"
                  >
                    Finalize Setup <ArrowRight size={18} />
                  </button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500 text-center">
                <div className="w-20 h-20 bg-emerald-50 dark:bg-emerald-950/50 rounded-full flex items-center justify-center mx-auto mb-6">
                  <Sparkles className="w-10 h-10 text-emerald-600 dark:text-emerald-400" />
                </div>
                
                <div>
                  <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight uppercase">Workspace Ready</h3>
                  <p className="text-slate-600 dark:text-slate-300 text-sm mt-1">Your teaching profile and preferred standards are saved.</p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/80 p-6 rounded-[2rem] border border-slate-200 dark:border-slate-700 text-left space-y-3">
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" size={16} />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">Educator: {formData.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" size={16} />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">School: {formData.school_name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="text-emerald-600 dark:text-emerald-400" size={16} />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">Framework: {formData.pedagogical_approach}</span>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-semibold flex items-center gap-2 text-left">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="space-y-3">
                  <button 
                    onClick={() => handleComplete(false)}
                    disabled={loading}
                    className="w-full py-5 bg-indigo-600 text-white rounded-[2rem] font-bold text-xs uppercase tracking-widest shadow-2xl flex items-center justify-center gap-3 hover:bg-indigo-700 active:scale-95 transition-all disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="animate-spin" size={20} /> : <><CheckCircle2 size={20} /> Enter Workspace</>}
                  </button>
                  {errorMsg && (
                    <button
                      type="button"
                      onClick={() => {
                        onComplete({
                          ...user,
                          name: formData.name.trim() || user.name || 'Educator',
                          onboarding_completed: true
                        });
                      }}
                      className="w-full py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                    >
                      Continue to workspace anyway
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Onboarding;
