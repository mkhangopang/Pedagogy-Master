'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { UserProfile, Document } from '../types';
import { Search, Filter, BookOpen, Target, ArrowRight, Copy, CheckCircle2, AlertTriangle, ChevronRight, BarChart3, Loader2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { parseSLOCode } from '../lib/rag/slo-parser';
import { BLOOM_LEVELS } from '../constants';

interface StandardsBrowserProps {
  user: UserProfile;
  documents: Document[];
}

const StandardsBrowser: React.FC<StandardsBrowserProps> = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGrade, setSelectedGrade] = useState('all');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [selectedBloom, setSelectedBloom] = useState('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [slos, setSlos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlo, setSelectedSlo] = useState<any | null>(null);
  const [activeModal, setActiveModal] = useState<'bloom' | 'vertical' | null>(null);

  useEffect(() => {
    const fetchAllSlos = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('slo_database')
          .select('slo_code, slo_full_text, grade_level, domain, domain_name, subject, bloom_level')
          .limit(1000);
        
        if (error) throw error;
        setSlos(data || []);
      } catch (err) {
        console.error("Failed to fetch SLOs:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchAllSlos();
  }, []);

  const uniqueGrades = useMemo(() => {
    const rawGrades = slos.map(s => s.grade_level).filter(Boolean);
    return Array.from(new Set(rawGrades)).sort();
  }, [slos]);

  const uniqueSubjects = useMemo(() => {
    const rawSubs = slos.map(s => s.subject).filter(Boolean);
    return Array.from(new Set(rawSubs)).sort();
  }, [slos]);

  const sortedSlos = useMemo(() => {
    const filtered = slos.filter(s => {
      const matchesSearch = !searchQuery || 
        s.slo_code?.toLowerCase().includes(searchQuery.toLowerCase()) || 
        s.slo_full_text?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const matchesGrade = selectedGrade === 'all' || s.grade_level === selectedGrade;
      const matchesSubject = selectedSubject === 'all' || s.subject === selectedSubject;
      const matchesBloom = selectedBloom === 'all' || (s.bloom_level || 'Understand') === selectedBloom;
      
      return matchesSearch && matchesGrade && matchesSubject && matchesBloom;
    });

    return [...filtered].sort((a, b) => {
      const pa = parseSLOCode(a.slo_code);
      const pb = parseSLOCode(b.slo_code);
      
      if (!pa || !pb) return (a.slo_code || '').localeCompare(b.slo_code || '');
      
      if (pa.subject !== pb.subject) return pa.subject.localeCompare(pb.subject);
      if (pa.grade !== pb.grade) return pa.grade.localeCompare(pb.grade);
      if (pa.domain !== pb.domain) return pa.domain.localeCompare(pb.domain);
      return pa.number - pb.number;
    });
  }, [slos, searchQuery, selectedGrade, selectedSubject, selectedBloom]);

  const bloomStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const lvl of BLOOM_LEVELS) counts[lvl] = 0;
    for (const s of sortedSlos) {
      const lvl = BLOOM_LEVELS.includes(s.bloom_level) ? s.bloom_level : 'Understand';
      counts[lvl] = (counts[lvl] || 0) + 1;
    }
    const total = sortedSlos.length || 1;
    return BLOOM_LEVELS.map(level => ({
      level,
      count: counts[level] || 0,
      pct: Math.round(((counts[level] || 0) / total) * 100),
    }));
  }, [sortedSlos]);

  const verticalProgression = useMemo(() => {
    const bySubject: Record<string, Record<string, number>> = {};
    for (const s of slos) {
      const subj = s.subject || 'General';
      const grade = s.grade_level || 'Auto';
      if (!bySubject[subj]) bySubject[subj] = {};
      bySubject[subj][grade] = (bySubject[subj][grade] || 0) + 1;
    }
    return Object.entries(bySubject).map(([subject, grades]) => ({
      subject,
      grades: Object.entries(grades).sort(([a], [b]) => a.localeCompare(b)),
      total: Object.values(grades).reduce((acc, n) => acc + n, 0),
    }));
  }, [slos]);

  const relatedSlosForSelected = useMemo(() => {
    if (!selectedSlo) return [];
    const targetGrade = parseInt(String(selectedSlo.grade_level || '0'), 10);
    return slos
      .filter(s => s.slo_code !== selectedSlo.slo_code && s.subject === selectedSlo.subject)
      .filter(s => {
        const g = parseInt(String(s.grade_level || '0'), 10);
        if (Number.isFinite(targetGrade) && Number.isFinite(g)) {
          return Math.abs(g - targetGrade) <= 1;
        }
        return s.domain === selectedSlo.domain;
      })
      .slice(0, 6);
  }, [selectedSlo, slos]);

  const hasActiveFilters = Boolean(
    searchQuery || selectedGrade !== 'all' || selectedSubject !== 'all' || selectedBloom !== 'all'
  );

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedGrade('all');
    setSelectedSubject('all');
    setSelectedBloom('all');
  };

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 text-left">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
             <BookOpen size={12} className="text-slate-500 dark:text-slate-400" />
             <span className="text-[10px] font-bold uppercase tracking-widest text-slate-600 dark:text-slate-400">Registry Node</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-bold text-slate-900 dark:text-slate-100 tracking-tighter uppercase">Standards Browser</h1>
          <p className="text-slate-600 dark:text-slate-300 mt-1 font-semibold text-xs">
            Access <span className="text-indigo-600 dark:text-indigo-400">Global SLO Repository</span> (<span className="tabular-nums">{sortedSlos.length}</span> visible)
          </p>
        </div>
      </header>

      <div className="bg-white dark:bg-slate-900 p-6 rounded-[2.5rem] shadow-xl border border-slate-200 dark:border-slate-800 space-y-6">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search by SLO code or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-600 transition-all"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <select 
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="px-6 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-600 transition-all text-xs uppercase tracking-widest"
            >
              <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Subjects</option>
              {uniqueSubjects.map(sub => (
                <option key={sub} value={sub} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">{sub}</option>
              ))}
            </select>

            <select 
              value={selectedGrade}
              onChange={(e) => setSelectedGrade(e.target.value)}
              className="px-6 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-600 transition-all text-xs uppercase tracking-widest"
            >
              <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Grades</option>
              {uniqueGrades.map(grade => {
                let label = `Grade ${parseInt(grade, 10)}`;
                if (grade === '00') label = 'Early Years / KG';
                else if (isNaN(parseInt(grade, 10))) label = `Grade ${grade}`;
                return (
                  <option key={grade} value={grade} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">{label}</option>
                );
              })}
            </select>

            <select
              value={selectedBloom}
              onChange={(e) => setSelectedBloom(e.target.value)}
              className="px-6 py-4 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-600 transition-all text-xs uppercase tracking-widest"
            >
              <option value="all" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">All Bloom Levels</option>
              {BLOOM_LEVELS.map(level => (
                <option key={level} value={level} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">{level}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={resetFilters}
              disabled={!hasActiveFilters}
              className="px-4 py-4 bg-indigo-600 text-white rounded-2xl shadow-lg hover:bg-indigo-700 transition-all disabled:opacity-40 flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
              aria-label="Reset filters"
              title={hasActiveFilters ? 'Clear all active filters' : 'Filters clear'}
            >
              <Filter size={18} />
              {hasActiveFilters && <span>Reset</span>}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-20">
            <Loader2 size={32} className="animate-spin text-indigo-600 dark:text-indigo-400 mb-4" />
            <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Retrieving Standards...</p>
          </div>
        ) : sortedSlos.length > 0 ? (
          <div className="grid grid-cols-1 gap-4">
            {sortedSlos.map((slo, idx) => (
              <div key={`${slo.slo_code || 'slo'}-${idx}`} className="group bg-slate-50 dark:bg-slate-800/70 p-6 rounded-3xl border border-slate-200 dark:border-slate-700 hover:border-indigo-500/40 transition-all flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="flex items-start gap-6">
                  <div className="w-14 h-14 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl flex flex-col items-center justify-center shadow-sm shrink-0">
                    <span className="text-[9px] font-black text-slate-600 dark:text-slate-400 uppercase">Grade</span>
                    <span className="text-lg font-bold text-indigo-600 dark:text-indigo-400 leading-none tabular-nums">{slo.grade_level || '??'}</span>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center gap-3 flex-wrap">
                      <button 
                        type="button"
                        onClick={() => handleCopy(slo.slo_code)}
                        className="text-[10px] font-black uppercase tracking-widest px-2.5 py-1 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 rounded-md hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-all flex items-center gap-2"
                      >
                        {slo.slo_code || 'GENERAL'} {copiedCode === slo.slo_code ? <CheckCircle2 size={10} /> : <Copy size={10} />}
                      </button>
                      <span className={`text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md border ${
                        slo.bloom_level === 'Analyze' || slo.bloom_level === 'Evaluate'
                          ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                      }`}>
                        {slo.bloom_level || 'Understand'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">{slo.slo_full_text}</p>
                  </div>
                </div>
                
                <button
                  type="button"
                  onClick={() => setSelectedSlo(slo)}
                  className="px-6 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-[10px] uppercase tracking-widest shadow-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-all flex items-center gap-2 shrink-0"
                >
                  View Alignment <ArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-20 text-center">
            <AlertTriangle size={48} className="mx-auto mb-4 text-slate-400 dark:text-slate-500" />
            <p className="text-xl font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">No Standards Found</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div
          onClick={() => setActiveModal('bloom')}
          className="bg-indigo-600 rounded-[2.5rem] p-8 text-white space-y-4 relative overflow-hidden group cursor-pointer shadow-lg hover:bg-indigo-700 transition-colors"
        >
          <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-110 transition-transform"><BarChart3 size={120} /></div>
          <h3 className="text-2xl font-bold tracking-tight uppercase">Bloom Distribution</h3>
          <p className="text-indigo-100 text-xs opacity-90 leading-relaxed">Analyze the cognitive complexity across your curriculum nodes.</p>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setActiveModal('bloom'); }}
            className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest bg-white/15 px-4 py-2 rounded-lg hover:bg-white/25 transition-all"
          >
            Open Analytics <ChevronRight size={14} />
          </button>
        </div>
        
        <div
          onClick={() => setActiveModal('vertical')}
          className="bg-emerald-600 rounded-[2.5rem] p-8 text-white space-y-4 relative overflow-hidden group cursor-pointer shadow-lg hover:bg-emerald-700 transition-colors"
        >
          <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:scale-110 transition-transform"><Target size={120} /></div>
          <h3 className="text-2xl font-bold tracking-tight uppercase">Vertical Alignment</h3>
          <p className="text-emerald-100 text-xs opacity-90 leading-relaxed">Map the progression of concepts across grade levels.</p>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setActiveModal('vertical'); }}
            className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest bg-white/15 px-4 py-2 rounded-lg hover:bg-white/25 transition-all"
          >
            Open Alignment Map <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* SLO Alignment Detail Modal */}
      {selectedSlo && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                  {selectedSlo.subject || 'Curriculum'} · Grade {selectedSlo.grade_level || 'N/A'}
                </p>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{selectedSlo.slo_code}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlo(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close alignment detail"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider">
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                    Bloom: {selectedSlo.bloom_level || 'Understand'}
                  </span>
                  {selectedSlo.domain_name && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                      Domain: {selectedSlo.domain_name}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
                  {selectedSlo.slo_full_text}
                </p>
              </div>

              <div className="space-y-3">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Adjacent Grade Progression ({relatedSlosForSelected.length})
                </h4>
                {relatedSlosForSelected.length > 0 ? (
                  <div className="space-y-2">
                    {relatedSlosForSelected.map((rel, i) => (
                      <div key={i} className="p-3.5 rounded-xl bg-white dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400">
                            {rel.slo_code} · Grade {rel.grade_level}
                          </span>
                          <p className="text-xs text-slate-700 dark:text-slate-200">{rel.slo_full_text}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(rel.slo_code)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 shrink-0"
                          title="Copy SLO code"
                        >
                          {copiedCode === rel.slo_code ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Copy size={14} />}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 italic">
                    No adjacent grade standards loaded for this subject yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bloom / Vertical Analytics Modals */}
      {activeModal && (
        <div className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">
                {activeModal === 'bloom' ? 'Bloom Taxonomy Distribution' : 'Vertical Grade Alignment Map'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close analytics modal"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto custom-scrollbar">
              {activeModal === 'bloom' ? (
                <div className="space-y-3">
                  {bloomStats.map((item) => (
                    <div key={item.level} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                        <span>{item.level}</span>
                        <span className="tabular-nums">{item.count} ({item.pct}%)</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${item.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : verticalProgression.length > 0 ? (
                <div className="space-y-4">
                  {verticalProgression.map((entry) => (
                    <div key={entry.subject} className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-black uppercase text-slate-900 dark:text-white">{entry.subject}</span>
                        <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{entry.total} SLOs</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {entry.grades.map(([grade, count]) => (
                          <button
                            key={grade}
                            type="button"
                            onClick={() => {
                              setSelectedSubject(entry.subject);
                              setSelectedGrade(grade);
                              setActiveModal(null);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 tabular-nums"
                          >
                            Grade {grade}: {count}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300 py-8 text-center">No standards loaded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StandardsBrowser;
