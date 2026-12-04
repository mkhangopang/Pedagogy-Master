import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, Plus, 
  Loader2, CheckCircle2,
  Database, Trash2, Sparkles, BrainCircuit, RefreshCw, BookOpen, Lock, AlertTriangle, X
} from 'lucide-react';
import { Document, SubscriptionPlan, UserProfile, UserRole } from '../types';
import { ROLE_LIMITS } from '../constants';
import DocumentUploader from '../components/DocumentUploader';
import { DocumentReader } from '../components/DocumentReader';
import { supabase } from '../lib/supabase';
import { logActivity } from '../lib/activity-logger';

interface DocumentsProps {
  documents: Document[];
  userProfile: UserProfile;
  onAddDocument: (doc: any) => Promise<void>;
  onUpdateDocument: (id: string, updates: Partial<Document>) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  isConnected: boolean;
  onUpgradeFromGuest?: () => void;
}

const Documents: React.FC<DocumentsProps> = ({ 
  documents, 
  userProfile,
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
  isConnected,
  onUpgradeFromGuest
}) => {
  const [showUploader, setShowUploader] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [readingDoc, setReadingDoc] = useState<Document | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoResumedRef = useRef<Set<string>>(new Set());
  
  const isAdmin = userProfile.role === UserRole.APP_ADMIN;
  const isFreePlan = userProfile.plan === SubscriptionPlan.FREE || !userProfile.plan;
  const limits = ROLE_LIMITS[userProfile.plan] || ROLE_LIMITS[SubscriptionPlan.FREE];
  const limitReached = isAdmin ? false : documents.length >= limits.docs;
  
  const canDeleteNode = (doc: Document) => {
    if (isAdmin) return true; 
    if (doc.status === 'failed') return true; 
    if (isFreePlan) return false;
    return true; 
  };

  const processingIdsKey = documents
    .filter(d => d.status === 'processing' || d.status === 'pending')
    .map(d => d.id)
    .join(',');
    
  const [ingestionProgressMap, setIngestionProgressMap] = useState<Record<string, any>>({});

  const documentsRef = useRef(documents);
  documentsRef.current = documents;
  const onUpdateDocumentRef = useRef(onUpdateDocument);
  onUpdateDocumentRef.current = onUpdateDocument;

  // Auto-resume any pending or interrupted processing on page refresh/mount
  useEffect(() => {
    if (userProfile.isGuest) return;
    const unfinalized = documentsRef.current.filter(
      d => (d.status === 'processing' || d.status === 'pending') && !autoResumedRef.current.has(d.id)
    );
    if (unfinalized.length > 0) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (!session?.access_token) return;
        unfinalized.forEach(doc => {
          autoResumedRef.current.add(doc.id);
          fetch(`/api/docs/process/${doc.id}`, {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${session.access_token}` 
            },
            body: JSON.stringify({ reprocess: false })
          }).catch(err => console.warn('[Documents] Auto-resume check notice for', doc.id, err));
        });
      });
    }
  }, [userProfile.isGuest, processingIdsKey]);

  // Realtime progress + status polling (declared unconditionally before any early return)
  useEffect(() => {
    if (userProfile.isGuest) return;

    const idsToTrack = processingIdsKey ? processingIdsKey.split(',').filter(Boolean) : [];
    if (idsToTrack.length > 0 && !pollingRef.current) {
      const pollStatus = async () => {
        try {
          const { data, error } = await supabase
            .from('documents')
            .select('id, status, document_summary, difficulty_level, rag_indexed, error_message, extracted_text')
            .in('id', idsToTrack);

          if (error) throw error;
          if (data) {
            data.forEach(updated => {
              const current = documentsRef.current.find(d => d.id === updated.id);
              const hasChanged = current && (
                updated.status !== current.status || 
                updated.document_summary !== current.documentSummary ||
                updated.error_message !== current.errorMessage
              );

              if (hasChanged) {
                onUpdateDocumentRef.current(updated.id, { 
                  status: updated.status as any,
                  documentSummary: updated.document_summary,
                  difficultyLevel: updated.difficulty_level,
                  geminiProcessed: updated.rag_indexed,
                  extractedText: updated.extracted_text,
                  errorMessage: updated.error_message
                });
              }
            });
          }
        } catch (e) {
          console.error("Polling sync fault:", e);
        }
      };

      pollingRef.current = setInterval(pollStatus, 5000);
    } else if (idsToTrack.length === 0 && pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }

    const channel = supabase.channel('realtime-ingestion-jobs')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'ingestion_jobs'
        },
        (payload) => {
          const newRow = payload.new as any;
          if (newRow && newRow.document_id) {
            setIngestionProgressMap(prev => ({
              ...prev,
              [newRow.document_id]: {
                step: newRow.step,
                progress: newRow.progress,
                message: newRow.message
              }
            }));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [userProfile.isGuest, processingIdsKey]);

  if (userProfile.isGuest) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center animate-in fade-in">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] p-10 md:p-14 shadow-xl space-y-6">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-700/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <Lock size={28} />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight uppercase">
              Curriculum Vault Locked in Guest Preview
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
              Uploading your own syllabus PDFs, extracting SLO hierarchies, and grounding AI lessons in institutional documents requires a free educator account.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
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

  const executeDelete = async (id: string) => {
    setConfirmDeleteId(null);
    setDeletingId(id);
    setActionBanner(null);
    try { 
      const { data: { session } } = await supabase.auth.getSession();
      const response = await fetch('/api/docs/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session?.access_token}` },
        body: JSON.stringify({ id })
      });
      
      if (response.ok) {
        const deletedDoc = documents.find(d => d.id === id);
        logActivity({
          category: 'document_upload',
          action: 'Curriculum Purged from Vault',
          summary: `Purged "${deletedDoc?.name || 'Curriculum document'}" from institutional repository`,
          status: 'success',
          metadata: {
            documentId: id,
            documentName: deletedDoc?.name
          }
        });
        await onDeleteDocument(id);
        setActionBanner({ type: 'success', message: `Removed "${deletedDoc?.name || 'document'}" from your library.` });
      } else {
        const err = await response.json().catch(() => ({}));
        setActionBanner({ type: 'error', message: `Policy Restriction: ${err.error || 'Unable to remove this document.'}` });
      }
    } catch (err) {
      console.error("Purge failure:", err);
      setActionBanner({ type: 'error', message: 'Connectivity Fault: Unable to reach the document removal service.' });
    } finally { 
      setDeletingId(null); 
    }
  };

  const handleReprocess = async (id: string) => {
    setActionBanner(null);
    const previousDoc = documentsRef.current.find(d => d.id === id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      onUpdateDocument(id, { status: 'pending', documentSummary: 'Re-triggering ingestion...' });
      const response = await fetch(`/api/docs/process/${id}?force=true`, { 
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}` 
        },
        body: JSON.stringify({ force: true, reprocess: true })
      });
      if (!response.ok) throw new Error('Failed to start processing');
      setActionBanner({ type: 'success', message: 'Ingestion re-started. Live progress will update automatically.' });
    } catch (err) {
      console.error("Reprocess failure:", err);
      if (previousDoc) {
        onUpdateDocument(id, { status: previousDoc.status, documentSummary: previousDoc.documentSummary });
      }
      setActionBanner({ type: 'error', message: 'Unable to re-trigger ingestion right now. Please try again shortly.' });
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-24 px-4 text-left">
      {showUploader && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center p-6 bg-slate-950/80 backdrop-blur-xl">
          <DocumentUploader 
            userId={userProfile.id} 
            userPlan={userProfile.plan}
            docCount={documents.length}
            onComplete={async (result: any) => {
              await onAddDocument(result);
              setShowUploader(false);
            }}
            onCancel={() => setShowUploader(false)}
          />
        </div>
      )}

      {readingDoc && <DocumentReader document={readingDoc} onClose={() => setReadingDoc(null)} />}

      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-4xl font-black text-slate-900 dark:text-slate-100 tracking-tight uppercase flex items-center gap-4">
            Library
            {isAdmin && <span className="px-3 py-1 bg-rose-600 text-white rounded-full text-[10px] uppercase font-black tracking-widest shadow-lg">System Founder</span>}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 mt-2 flex items-center gap-3 font-medium italic text-sm">
            <Database size={18} className="text-indigo-600 dark:text-indigo-400" />
            Curriculum Quota: <span className="tabular-nums font-bold">{documents.length} / {isAdmin ? '∞' : limits.docs}</span> Active Segments
          </p>
          {isFreePlan && !isAdmin && (
            <p className="text-xs text-amber-700 dark:text-amber-400 font-bold mt-1">
              Free Plan: Up to 2 permanent curriculum documents (up to 100 pages each, non-deletable).
            </p>
          )}
        </div>
        <button 
          onClick={() => setShowUploader(true)}
          disabled={!isAdmin && (limitReached || !isConnected)}
          className={`flex items-center gap-4 px-12 py-5 rounded-[2.5rem] font-black shadow-2xl transition-all active:scale-95 ${
            (!isAdmin && limitReached) ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 cursor-not-allowed' : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          <Plus size={20} />
          {(!isAdmin && limitReached) ? 'Vault Saturated' : 'Ingest Document'}
        </button>
      </header>

      {actionBanner && (
        <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-semibold ${
          actionBanner.type === 'error'
            ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
        }`}>
          <div className="flex items-center gap-2.5">
            {actionBanner.type === 'error' ? <AlertTriangle size={16} className="shrink-0" /> : <CheckCircle2 size={16} className="shrink-0" />}
            <span>{actionBanner.message}</span>
          </div>
          <button type="button" onClick={() => setActionBanner(null)} className="p-1 opacity-70 hover:opacity-100" aria-label="Dismiss notice">
            <X size={14} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {documents.map(doc => {
          const isProcessing = doc.status === 'processing' || doc.status === 'pending';
          const isReady = doc.status === 'ready';
          const isFailed = doc.status === 'failed';
          const showDelete = canDeleteNode(doc);
          const isConfirming = confirmDeleteId === doc.id;

          return (
            <div key={doc.id} className="bg-white dark:bg-slate-900 p-8 rounded-[3rem] border border-slate-200 dark:border-slate-800 hover:border-indigo-400 transition-all shadow-sm hover:shadow-2xl relative overflow-hidden group">
               <div className="flex justify-between items-start mb-6">
                  <div className={`p-5 rounded-[2rem] transition-all ${
                    isProcessing ? 'bg-slate-100 dark:bg-slate-800 animate-pulse text-slate-600 dark:text-slate-300' : 
                    isFailed ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300' :
                    'bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 group-hover:bg-indigo-600 group-hover:text-white'
                  }`}>
                    {isProcessing ? <BrainCircuit size={32} className="animate-spin" /> : isFailed ? <AlertTriangle size={32}/> : <FileText size={32}/>}
                  </div>
                  <div className="flex flex-col gap-3 items-end">
                    {isReady && <button onClick={() => setReadingDoc(doc)} className="p-2.5 bg-indigo-600 text-white rounded-full hover:scale-110 transition-transform shadow-lg" aria-label="Read document"><BookOpen size={16} /></button>}
                    
                    {(isFailed || isAdmin) && !isProcessing && (
                      <button 
                        onClick={() => handleReprocess(doc.id)}
                        className="p-2.5 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 rounded-full opacity-75 group-hover:opacity-100 hover:bg-amber-600 hover:text-white transition-all shadow-sm"
                        title="Re-trigger Neural Ingestion"
                      >
                        <RefreshCw size={16} />
                      </button>
                    )}

                    {showDelete && !isConfirming && (
                      <button 
                        onClick={() => setConfirmDeleteId(doc.id)} 
                        disabled={deletingId === doc.id}
                        className="p-2.5 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 rounded-full opacity-75 group-hover:opacity-100 hover:bg-rose-500 hover:text-white transition-all disabled:opacity-50 shadow-sm"
                        title={isAdmin ? "FOUNDER OVERRIDE: Purge Record" : "Remove failed document"}
                        aria-label="Remove document"
                      >
                        {deletingId === doc.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                      </button>
                    )}

                    {!showDelete && isReady && (
                      <div className="p-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-full cursor-not-allowed opacity-75 group-hover:opacity-100 transition-all" title="Free plan documents are permanent to protect curriculum integrity.">
                        <Lock size={16} />
                      </div>
                    )}
                  </div>
               </div>

               {isConfirming && (
                 <div className="mb-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-2 text-xs">
                   <span className="font-bold text-rose-800 dark:text-rose-200">Delete permanently?</span>
                   <div className="flex items-center gap-1.5 shrink-0">
                     <button
                       type="button"
                       onClick={() => executeDelete(doc.id)}
                       className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold uppercase text-[10px]"
                     >
                       Delete
                     </button>
                     <button
                       type="button"
                       onClick={() => setConfirmDeleteId(null)}
                       className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold uppercase text-[10px]"
                     >
                       Cancel
                     </button>
                   </div>
                 </div>
               )}
               
              <div className="space-y-4">
                 <h3 className="font-bold text-slate-900 dark:text-slate-100 truncate text-lg uppercase tracking-tight">{doc.name}</h3>
                 <div className="flex flex-wrap gap-2">
                    {isReady && <span className="px-3 py-1 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5"><Sparkles size={10}/> Standard Anchored</span>}
                    {isProcessing && <span className="px-3 py-1 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5"><RefreshCw size={10} className="animate-spin"/> Syncing...</span>}
                    {isFailed && <span className="px-3 py-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5"><AlertTriangle size={10}/> Extraction Fault</span>}
                  </div>

                 {isProcessing && ingestionProgressMap[doc.id] && (
                   <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                     <div className="flex justify-between items-center mb-2">
                       <span className="text-[10px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200">
                         {ingestionProgressMap[doc.id].step || 'Processing'}
                       </span>
                       <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                         {ingestionProgressMap[doc.id].progress}%
                       </span>
                     </div>
                     <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                       <div 
                         className="h-full bg-indigo-500 rounded-full transition-all duration-500 ease-out" 
                         style={{ width: `${ingestionProgressMap[doc.id].progress || 5}%` }}
                       />
                     </div>
                     <p className="text-[11px] text-slate-600 dark:text-slate-300 italic mt-2 line-clamp-1">
                       {ingestionProgressMap[doc.id].message || 'Waking neural node...'}
                     </p>
                   </div>
                 )}

                 {!(isProcessing && ingestionProgressMap[doc.id]) && (
                   <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed italic mt-2">
                     {isFailed ? (doc.documentSummary || "Critical fault during extraction. Remove this item and try again.") : 
                      isProcessing ? (doc.documentSummary || "Master MD extraction in progress...") :
                      (doc.documentSummary || "Ready for Synthesis")}
                   </p>
                 )}

                 {isFailed && isAdmin && (
                   <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 p-2.5 rounded-xl border border-rose-200 dark:border-rose-800/60 mt-2 line-clamp-2">
                     <b>DIAGNOSTIC:</b> {doc.errorMessage || "Unknown Neural Bottleneck"}
                   </p>
                 )}
               </div>
            </div>
          );
        })}

        {documents.length === 0 && (
          <div className="col-span-full py-40 text-center border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-[4rem]">
            <FileText size={64} className="mx-auto mb-6 text-slate-400 dark:text-slate-500" />
            <p className="text-xl font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Library Empty</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Documents;
