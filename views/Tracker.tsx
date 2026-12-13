
'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { 
  ClipboardCheck, Target, BarChart3, 
  ChevronRight, Search, CheckCircle2, 
  Clock, BookOpen, Loader2, ChevronDown, Layers, Filter, Bookmark, Hash, Edit2, Check, X, Lock
} from 'lucide-react';
import { UserProfile, Document, TeacherProgress } from '../types';
import { curriculumService } from '../lib/curriculum-service';
import { supabase } from '../lib/supabase';
import { parseSLOCode } from '../lib/rag/slo-parser';

interface TrackerProps {
  user: UserProfile;
  documents: Document[];
  onUpgradeFromGuest?: () => void;
}

interface SloRecord {
  id: string;
  slo_code: string;
  slo_full_text: string;
  documents: {
    grade_level: string;
    subject: string;
    authority: string;
  };
}

// HIERARCHY: Grade (09) -> Subject (Biology) -> Domain (A) -> List of SLOs
interface GroupedSLOs {
  [grade: string]: {
    [subject: string]: {
      [domain: string]: SloRecord[];
    };
  };
}

const Tracker: React.FC<TrackerProps> = ({ user, documents, onUpgradeFromGuest }) => {
  const [slos, setSlos] = useState<SloRecord[]>([]);
  const [progress, setProgress] = useState<Record<string, TeacherProgress>>({});
  const [isLoading, setIsLoading] = useState(!user.isGuest);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'planning' | 'teaching' | 'completed'>('all');
  const [isSaving, setIsSaving] = useState<string | null>(null);
  
  const [expandedGrades, setExpandedGrades] = useState<Record<string, boolean>>({});
  const [editingSlo, setEditingSlo] = useState<string | null>(null);
  const [editData, setEditData] = useState<{ code: string; text: string }>({ code: '', text: '' });
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  useEffect(() => {
    if (user.isGuest) {
      setIsLoading(false);
      return;
    }
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const { data: sloData } = await supabase
          .from('slo_database')
          .select('*, documents!inner(user_id, name, grade_level, subject, authority)')
          .eq('documents.user_id', user.id);
        
        const rawData = (sloData as any[]) || [];
        setSlos((rawData as unknown as SloRecord[]) || []);

        // Initial Expansion Logic
        const uniqueGrades = new Set<string>();
        rawData.forEach((s: any) => {
           // Prioritize parsed grade to ensure "Grade 09" is distinct from "Grade 9" text
           const parsed = parseSLOCode(s.slo_code);
           if (parsed) uniqueGrades.add(`Grade ${parsed.grade}`);
           else uniqueGrades.add(s.documents?.grade_level || 'General');
        });

        const initialExpanded: Record<string, boolean> = {};
        Array.from(uniqueGrades).forEach((g: any) => initialExpanded[String(g)] = true);
        setExpandedGrades(initialExpanded);

        const progressRecords = await curriculumService.getProgress(user.id);
        const progressMap: Record<string, TeacherProgress> = {};
        progressRecords.forEach(p => {
          progressMap[p.sloCode] = p;
        });
        setProgress(progressMap);
      } catch (e) {
        console.error("Tracker fetch failure", e);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [user.id, user.isGuest]);

  if (user.isGuest) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center animate-in fade-in">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-10 md:p-14 shadow-xl space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Lock size={28} />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight uppercase">
              Progress Tracker Locked in Guest Preview
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
              Saving SLO mastery statuses, taught dates, and classroom progress requires a free educator account so your records stay backed up securely.
            </p>
          </div>
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() => onUpgradeFromGuest?.()}
              className="px-7 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-lg whitespace-nowrap shrink-0"
            >
              Create Free Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleUpdateStatus = async (sloCode: string, status: TeacherProgress['status']) => {
    setIsSaving(sloCode);
    try {
      await curriculumService.updateProgress(user.id, {
        sloCode,
        status,
        taughtDate: status === 'completed' ? new Date().toISOString().split('T')[0] : undefined
      });
      
      const { data: updated } = await supabase
        .from('teacher_progress')
        .select('*')
        .eq('user_id', user.id)
        .eq('slo_code', sloCode)
        .single();

      if (updated) {
        setProgress(prev => ({
          ...prev,
          [sloCode]: {
            id: updated.id,
            userId: updated.user_id,
            sloCode: updated.slo_code,
            status: updated.status,
            taughtDate: updated.taught_date,
            studentMasteryPercentage: updated.student_mastery_percentage,
            notes: updated.notes,
            createdAt: updated.created_at
          }
        }));
      }
    } finally {
      setIsSaving(null);
    }
  };

  const handleStartEdit = (slo: SloRecord) => {
    setEditingSlo(slo.id);
    setEditData({ code: slo.slo_code, text: slo.slo_full_text });
  };

  const handleSaveEdit = async (slo: SloRecord) => {
    const trimmedCode = editData.code.trim();
    const trimmedText = editData.text.trim();
    if (!trimmedCode || !trimmedText) return;
    setIsSubmittingFeedback(true);
    try {
      // 1. Submit Feedback to API with verified session token
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        await fetch('/api/slo/feedback', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            original_text: slo.slo_full_text,
            original_json: { slo_code: slo.slo_code, slo_full_text: slo.slo_full_text },
            corrected_json: { slo_code: trimmedCode, slo_full_text: trimmedText },
            context_metadata: { document_id: (slo as any).document_id }
          })
        });
      }

      // 2. Update Local State & Database
      const { error } = await supabase
        .from('slo_database')
        .update({
          slo_code: trimmedCode,
          slo_full_text: trimmedText
        })
        .eq('id', slo.id);

      if (!error) {
        setSlos(prev => prev.map(s => s.id === slo.id ? { ...s, slo_code: trimmedCode, slo_full_text: trimmedText } : s));
        setEditingSlo(null);
      }
    } catch (err) {
      console.error('Feedback submission failed', err);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const toggleGrade = (grade: string) => {
    setExpandedGrades(prev => ({...prev, [grade]: !prev[grade]}));
  };

  const toggleAll = (expand: boolean) => {
    const newState: Record<string, boolean> = {};
    Object.keys(groupedSLOs).forEach(g => newState[g] = expand);
    setExpandedGrades(newState);
  };

  // --- LOGIC ENGINE: STRICT HIERARCHY ---
  const groupedSLOs = useMemo(() => {
    const groups: GroupedSLOs = {};
    const seenCodes = new Set<string>();

    const filtered = slos.filter(s => {
      const matchesSearch = s.slo_code.toLowerCase().includes(searchTerm.toLowerCase()) || 
                            s.slo_full_text.toLowerCase().includes(searchTerm.toLowerCase());
      const currentProgress = progress[s.slo_code];
      const matchesFilter = statusFilter === 'all' || (currentProgress?.status === statusFilter) || (statusFilter === 'planning' && !currentProgress);
      return matchesSearch && matchesFilter;
    });

    filtered.forEach(slo => {
      // 1. PARSE: Extract strict Grade and Domain from Code (e.g. B09A01)
      const parsed = parseSLOCode(slo.slo_code);
      
      let gradeKey = 'General';
      let subjectKey = 'General';
      let domainKey = 'Core';

      if (parsed) {
        // STRICT GRADE BUCKETING: "Grade 09" vs "Grade 11"
        // This ensures B09... never mixes with B11...
        gradeKey = `Grade ${parsed.grade}`; 
        subjectKey = parsed.subjectFull;
        domainKey = `Domain ${parsed.domain}`;
      } else {
        // Fallback to document metadata if code parsing fails
        gradeKey = slo.documents?.grade_level || 'General';
        subjectKey = slo.documents?.subject || 'General';
        // Try to guess domain from hyphenated structure if parser failed
        const clean = slo.slo_code.toUpperCase().replace(/SLO|[:\[\]]/g, '').trim();
        const segments = clean.split('-');
        if (segments.length >= 3) {
           domainKey = `Domain ${segments[2]}`;
        }
      }

      // 2. DEDUPLICATE: Prevent same SLO appearing twice
      const compositeKey = `${gradeKey}-${subjectKey}-${slo.slo_code}`;
      if (seenCodes.has(compositeKey)) return; 
      seenCodes.add(compositeKey);

      // 3. ASSIGN TO HIERARCHY
      if (!groups[gradeKey]) groups[gradeKey] = {};
      if (!groups[gradeKey][subjectKey]) groups[gradeKey][subjectKey] = {};
      if (!groups[gradeKey][subjectKey][domainKey]) groups[gradeKey][subjectKey][domainKey] = [];

      groups[gradeKey][subjectKey][domainKey].push(slo);
    });

    // 4. INTERNAL SORT: Sort SLOs inside the domain list by number (01, 02, 03)
    Object.keys(groups).forEach(grade => {
      Object.keys(groups[grade]).forEach(subj => {
        Object.keys(groups[grade][subj]).forEach(dom => {
          groups[grade][subj][dom].sort((a, b) => {
             const pA = parseSLOCode(a.slo_code);
             const pB = parseSLOCode(b.slo_code);
             if (pA && pB) return pA.number - pB.number;
             return a.slo_code.localeCompare(b.slo_code);
          });
        });
      });
    });

    return groups;
  }, [slos, searchTerm, statusFilter, progress]);

  // SORT GRADES NATURALLY (09 before 10 before 11)
  const sortedGrades = Object.keys(groupedSLOs).sort((a, b) => {
    const numA = parseInt(a.replace(/\D/g, '')) || 999;
    const numB = parseInt(b.replace(/\D/g, '')) || 999;
    return numA - numB;
  });

  const activeCodes = useMemo(() => new Set(slos.map(s => s.slo_code)), [slos]);
  const stats = useMemo(() => {
    let completed = 0;
    let teaching = 0;
    activeCodes.forEach((code) => {
      const status = progress[code]?.status;
      if (status === 'completed') completed += 1;
      else if (status === 'teaching') teaching += 1;
    });
    const total = activeCodes.size;
    return {
      total,
      completed,
      teaching,
      planning: Math.max(0, total - completed - teaching),
    };
  }, [activeCodes, progress]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 px-4 max-w-6xl mx-auto">
      {/* Header Stats */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight uppercase">Curriculum Tracker</h1>
          <p className="text-slate-600 dark:text-slate-300 mt-1 text-sm font-medium">Audit coverage and track student mastery across domains.</p>
        </div>
        
        <div className="flex bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 gap-8 shadow-sm">
          <StatMini label="Completed" value={stats.completed} total={stats.total} color="text-emerald-600 dark:text-emerald-400" />
          <StatMini label="In Progress" value={stats.teaching} total={stats.total} color="text-indigo-600 dark:text-indigo-400" />
          <StatMini label="Pending" value={stats.planning} total={stats.total} color="text-slate-700 dark:text-slate-200" />
        </div>
      </header>

      {/* Controls Bar */}
      <div className="flex flex-col md:flex-row gap-4 items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-sm sticky top-20 z-20">
        <div className="relative w-full md:w-96">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" size={18} />
          <input 
            type="text" 
            placeholder="Search B09A01, Physics, etc..." 
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none font-bold"
          />
        </div>
        
        <div className="flex gap-2 w-full md:w-auto overflow-x-auto scrollbar-hide items-center">
          <div className="flex gap-1 mr-4">
             <button onClick={() => toggleAll(true)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-bold text-indigo-600 dark:text-indigo-400">Expand All</button>
             <button onClick={() => toggleAll(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300">Collapse All</button>
          </div>
          <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-2" />
          {(['all', 'planning', 'teaching', 'completed'] as const).map(f => (
            <button
              key={f}
              onClick={() => setStatusFilter(f)}
              className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border shrink-0 ${
                statusFilter === f 
                  ? 'bg-indigo-600 border-indigo-500 text-white shadow-md' 
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <Loader2 className="animate-spin text-indigo-600 mb-4" size={40} />
          <p className="text-slate-500 font-bold uppercase tracking-widest text-xs">Loading Coverage Map...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {sortedGrades.map(grade => {
            const isExpanded = expandedGrades[grade];
            const subjects = groupedSLOs[grade];
            const sloCount = Object.values(subjects).reduce((acc, domains) => 
              acc + Object.values(domains).reduce((dAcc, list) => dAcc + list.length, 0)
            , 0);

            return (
              <div key={grade} className="animate-in fade-in slide-in-from-bottom-2 duration-500">
                {/* Grade Header */}
                <button 
                  onClick={() => toggleGrade(grade)}
                  className={`w-full flex items-center justify-between p-6 rounded-[2rem] border transition-all group ${
                    isExpanded 
                      ? 'bg-slate-800 dark:bg-slate-900 text-slate-100 border-slate-700 shadow-xl' 
                      : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className={`p-2 rounded-xl ${isExpanded ? 'bg-indigo-500 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                      <Layers size={20} />
                    </div>
                    <div className="text-left">
                      <h2 className="text-lg font-black uppercase tracking-tight">{grade} Curriculum</h2>
                      <p className={`text-[10px] font-bold uppercase tracking-widest ${isExpanded ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'}`}>
                        {sloCount} Objectives Found
                      </p>
                    </div>
                  </div>
                  <div className={`p-2 rounded-full transition-transform duration-300 ${isExpanded ? 'rotate-180 bg-white/15 text-slate-100' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'}`}>
                    <ChevronDown size={20} />
                  </div>
                </button>

                {/* Grade Content */}
                {isExpanded && (
                  <div className="mt-4 space-y-8 pl-2 md:pl-6 border-l-2 border-slate-200 dark:border-slate-800 ml-6 md:ml-10">
                    {Object.entries(subjects).map(([subject, domains]) => (
                      <div key={subject} className="space-y-6">
                        {/* Subject Header */}
                        <div className="flex items-center gap-3 mt-6">
                           <div className="bg-indigo-100 dark:bg-indigo-950/60 p-1.5 rounded-lg text-indigo-700 dark:text-indigo-300"><BookOpen size={16} /></div>
                           <h3 className="text-sm font-black uppercase tracking-[0.2em] text-indigo-900 dark:text-indigo-300">{subject}</h3>
                           <div className="h-px bg-indigo-100 dark:bg-slate-800 flex-1" />
                        </div>

                        {/* Domain Sections (Sorted Alphabetically: Domain A, Domain B...) */}
                        {Object.entries(domains).sort((a, b) => a[0].localeCompare(b[0])).map(([domain, domainSLOs]) => (
                          <div key={domain} className="bg-slate-50 dark:bg-slate-900/60 rounded-3xl p-6 border border-slate-200 dark:border-slate-800">
                            <div className="flex items-center gap-2 mb-4">
                              <Hash size={14} className="text-slate-500 dark:text-slate-400" />
                              <h4 className="text-xs font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">{domain}</h4>
                              <span className="text-[10px] px-2 py-0.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full text-slate-600 dark:text-slate-300 font-bold">{domainSLOs.length}</span>
                            </div>

                            <div className="grid grid-cols-1 gap-3">
                              {domainSLOs.map((slo) => {
                                const p = progress[slo.slo_code];
                                const isSavingThis = isSaving === slo.slo_code;
                                
                                return (
                                  <div 
                                    key={slo.id} 
                                    className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition-all flex flex-col md:flex-row items-start md:items-center gap-4 group shadow-sm hover:shadow-lg"
                                  >
                                    <div className="flex-1 min-w-0 w-full">
                                      {editingSlo === slo.id ? (
                                        <div className="space-y-3 animate-in fade-in zoom-in-95 duration-200">
                                          <input 
                                            value={editData.code}
                                            onChange={(e) => setEditData({ ...editData, code: e.target.value })}
                                            className="w-full bg-slate-50 dark:bg-slate-800 border border-indigo-500/40 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none"
                                            placeholder="SLO Code"
                                          />
                                          <textarea 
                                            value={editData.text}
                                            onChange={(e) => setEditData({ ...editData, text: e.target.value })}
                                            className="w-full bg-slate-50 dark:bg-slate-800 border border-indigo-500/40 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-none min-h-[80px]"
                                            placeholder="SLO Full Text"
                                          />
                                          <div className="flex justify-end gap-2">
                                            <button 
                                              onClick={() => setEditingSlo(null)}
                                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                                            >
                                              <X size={12} /> Cancel
                                            </button>
                                            <button 
                                              onClick={() => handleSaveEdit(slo)}
                                              disabled={isSubmittingFeedback}
                                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                                            >
                                              {isSubmittingFeedback ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                                              Save & Train AI
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        <>
                                          <div className="flex items-center justify-between mb-1.5">
                                            <div className="flex items-center gap-3">
                                              <span className="font-black text-white bg-indigo-600 px-2 py-0.5 rounded text-[10px] tracking-wide">{slo.slo_code}</span>
                                              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase truncate">
                                                {slo.documents?.authority || 'Standard'}
                                              </span>
                                            </div>
                                            <button 
                                              onClick={() => handleStartEdit(slo)}
                                              className="opacity-60 group-hover:opacity-100 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all"
                                              title="Correct AI Extraction"
                                            >
                                              <Edit2 size={14} />
                                            </button>
                                          </div>
                                          <p className="text-sm font-medium text-slate-800 dark:text-slate-200 leading-relaxed">{slo.slo_full_text}</p>
                                        </>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end border-t md:border-t-0 border-slate-100 dark:border-white/5 pt-3 md:pt-0">
                                      <StatusBtn 
                                        active={p?.status === 'planning' || !p} 
                                        label="Plan" 
                                        icon={<Clock size={12} />} 
                                        onClick={() => handleUpdateStatus(slo.slo_code, 'planning')}
                                        disabled={isSavingThis}
                                      />
                                      <StatusBtn 
                                        active={p?.status === 'teaching'} 
                                        label="Teach" 
                                        icon={<BookOpen size={12} />} 
                                        onClick={() => handleUpdateStatus(slo.slo_code, 'teaching')}
                                        disabled={isSavingThis}
                                      />
                                      <StatusBtn 
                                        active={p?.status === 'completed'} 
                                        label="Done" 
                                        icon={<CheckCircle2 size={12} />} 
                                        onClick={() => handleUpdateStatus(slo.slo_code, 'completed')}
                                        disabled={isSavingThis}
                                      />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {sortedGrades.length === 0 && (
            <div className="text-center py-20 bg-slate-50 dark:bg-slate-900/60 rounded-[3rem] border-2 border-dashed border-slate-200 dark:border-slate-800">
              <ClipboardCheck className="mx-auto text-slate-400 dark:text-slate-500 mb-4" size={48} />
              <h3 className="text-xl font-bold text-slate-800 dark:text-slate-200">No objectives found</h3>
              <p className="text-slate-600 dark:text-slate-300 text-sm mt-1">Adjust filters or upload curriculum docs to populate the grid.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const StatMini = ({ label, value, total, color }: any) => (
  <div className="flex flex-col">
    <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-400">{label}</span>
    <div className="flex items-baseline gap-1">
      <span className={`text-xl font-black ${color}`}>{value}</span>
      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">/ {total}</span>
    </div>
  </div>
);

const StatusBtn = ({ active, label, icon, onClick, disabled }: any) => (
  <button 
    onClick={onClick}
    disabled={disabled}
    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
      active 
        ? 'bg-indigo-600 text-white shadow-md' 
        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
    } disabled:opacity-50`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

export default Tracker;
