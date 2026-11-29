// FIXED: components/DocumentUploader.tsx — Pedagogy Master AI
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { BrainCircuit, UploadCloud, AlertCircle, ShieldCheck, Database, Zap, Loader2, RefreshCw, Clock, AlertTriangle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { logActivity } from '../lib/activity-logger';

export default function DocumentUploader({ userId, onComplete, onCancel }: any) {
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [mode, setMode] = useState<'upload' | 'manual'>('upload');
  const [manualText, setManualText] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  
  const [isStorageOffline, setIsStorageOffline] = useState(false);

  useEffect(() => {
    fetch('/api/docs/upload', { method: 'OPTIONS' })
      .then(res => res.json())
      .then(data => setIsStorageOffline(!data.storageActive))
      .catch(() => setIsStorageOffline(true));
  }, []);

  const isPolling = useRef(false);
  // BUG-U1 FIX: Progress ref to avoid stale closure
  const progressRef = useRef(0);
  // BUG-U2 FIX: Component-scoped ref for heartbeat tracking
  const lastTriggerRef = useRef<number>(0);
  const isTriggeringRef = useRef(false);
  const lastProgressTimeRef = useRef<number>(Date.now());

  // Helper to update both state and ref
  const updateProgress = (value: number) => {
    if (value > progressRef.current) {
      lastProgressTimeRef.current = Date.now();
    }
    progressRef.current = value;
    setProgress(value);
  };

  const notFoundCountRef = useRef(0);

  useEffect(() => {
    if (docId && isUploading && !isPolling.current) {
      isPolling.current = true;
      notFoundCountRef.current = 0;
      const poller = setInterval(async () => {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session) return;
          
          const res = await fetch(`/api/docs/status/${docId}`, {
            headers: { 'Authorization': `Bearer ${session.access_token}` }
          });
          
          if (!res.ok) {
            if (res.status === 404) {
              notFoundCountRef.current += 1;
              if (notFoundCountRef.current > 3) {
                throw new Error("Document Node Purged.");
              }
              console.warn(`Document not found (attempt ${notFoundCountRef.current}/3). Retrying...`);
            }
            return;
          }
          
          notFoundCountRef.current = 0; // Reset on success

          const data = await res.json();
          
          if (data.status === 'ready' || data.status === 'complete') {
            clearInterval(poller);
            isPolling.current = false;
            updateProgress(100);
            setStatus('Neural Alignment Verified!');
            logActivity({
              category: 'document_upload',
              action: 'Curriculum Ingestion Complete',
              summary: `Aligned and indexed ${data.name || 'Curriculum Standards'}${data.slosExtracted ? ` (${data.slosExtracted} SLOs)` : ''}`,
              status: 'success',
              metadata: {
                documentId: data.id || docId,
                documentName: data.name,
                slosExtracted: data.slosExtracted,
                status: data.status
              }
            });
            setTimeout(() => onComplete(data), 1000);
          } else if (data.status === 'failed') {
            clearInterval(poller);
            isPolling.current = false;
            
            // Clean extraction of human readable error from messy responses
            let rawErr = data.error || data.summary || 'Extraction Node Fault.';
            if (rawErr === 'Fetching PDF...' && data.error) {
              rawErr = data.error;
            }
            let cleanErr = rawErr;
            
            if (rawErr.startsWith('slo_extraction_failed')) {
               cleanErr = "Curriculum Extraction Failed. No SLOs were detected in the document. Please ensure the file contains clear text and follows a standard curriculum format.";
            } else if (rawErr.includes('{"error"')) {
               try {
                 const match = rawErr.match(/\{.*\}/);
                 if (match) {
                   const json = JSON.parse(match[0]);
                   cleanErr = json.error?.message || cleanErr;
                 }
               } catch(e) {}
            }
            
            logActivity({
              category: 'document_upload',
              action: 'Curriculum Ingestion Failed',
              summary: `Failed to process curriculum: ${cleanErr}`,
              status: 'failed',
              metadata: {
                documentId: docId,
                errorMessage: cleanErr
              }
            });

            setError(cleanErr);
            setIsUploading(false);
          } else {
            // Use real progress from backend, only fallback to slow creep if progress is not moving
            const backendProgress = data.progress || 0;
            const currentProgress = progressRef.current;
            
            if (backendProgress > currentProgress) {
              updateProgress(backendProgress);
            } else {
              // Slow creep if we're waiting on a long step, but cap at 99% to avoid looking "complete"
              updateProgress(Math.min(99, currentProgress + 0.1));
            }
            
            setStatus(data.summary || 'Unrolling Curriculum Domains...');

            // STUCK DETECTION: Only re-trigger if progress is truly stalled for > 60s and no trigger is in flight
            const now = Date.now();
            const timeSinceProgressMoved = now - lastProgressTimeRef.current;
            const timeSinceLastTrigger = now - lastTriggerRef.current;
            
            if (timeSinceProgressMoved > 60000 && timeSinceLastTrigger > 45000 && !isTriggeringRef.current) {
              lastTriggerRef.current = now;
              isTriggeringRef.current = true;
              console.log(`[Orchestrator] Heartbeat check: Progress is stalled at ${progressRef.current}%. Re-triggering...`);
              
              const triggerController = new AbortController();
              const triggerTimeout = setTimeout(() => triggerController.abort(), 290000);

              fetch(`/api/docs/process/${docId}`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${session.access_token}` },
                signal: triggerController.signal
              }).then(async (res) => {
                clearTimeout(triggerTimeout);
                isTriggeringRef.current = false;
                if (!res.ok) {
                  const errData = await res.json().catch(() => ({}));
                  console.warn("Orchestrator Trigger Fault:", errData);
                  // Only fail UI if it is a fatal non-recoverable error explicitly stated
                  if (errData.error && (errData.error.includes('Vault') || errData.error.includes('Identity Node'))) {
                    setError(errData.error || errData.details || "Vault connection error.");
                    setIsUploading(false);
                  }
                  // Otherwise allow status poller to continue reporting the backend state
                }
              }).catch(e => {
                isTriggeringRef.current = false;
                if (e.name !== 'AbortError') {
                  console.warn("Background trigger warning:", e);
                  // Don't kill the UI for network blips, the poller will retry
                }
              });
            }
          }
        } catch (e: any) {
          console.error("Poller Handshake Error:", e);
          if (e.message.includes("Node Purged")) {
             clearInterval(poller);
             setError("Institutional node lost. Please retry.");
             setIsUploading(false);
          }
        }
      }, 2000);

      return () => {
        clearInterval(poller);
        // BUG-U4 FIX: Reset isPolling.current on unmount
        isPolling.current = false;
      };
    }
  }, [docId, isUploading, onComplete]);

  const extractTextFromPDF = async (file: File): Promise<{ text: string; numPages: number }> => {
    try {
      const pdfjs = await import('pdfjs-dist');
      if (typeof window !== 'undefined' && pdfjs.GlobalWorkerOptions) {
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      }
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      const totalPages = pdf.numPages;
      
      // Extract in batches of 10 pages to avoid memory issues but speed up extraction
      const batchSize = 10;
      let fullText = '';
      
      for (let i = 1; i <= totalPages; i += batchSize) {
        const pagePromises = [];
        const endPage = Math.min(i + batchSize - 1, totalPages);
        
        for (let j = i; j <= endPage; j++) {
          pagePromises.push(
            pdf.getPage(j).then(page => 
              page.getTextContent().then(textContent => 
                textContent.items.map((item: any) => item.str).join(' ')
              )
            )
          );
        }
        
        const pageTexts = await Promise.all(pagePromises);
        fullText += pageTexts.join('\n') + '\n';
        
        const progressPercent = 10 + (endPage / totalPages) * 10;
        updateProgress(progressPercent);
      }
      
      return { text: fullText, numPages: totalPages };
    } catch (e) {
      console.error("Local PDF extraction failed:", e);
      // Fallback to empty string, letting the server try if local fails
      return { text: "", numPages: 0 };
    }
  };

  const extractTextFromDocx = async (file: File): Promise<{ text: string; numPages: number }> => {
    try {
      const mammothModule = await import('mammoth');
      const mammothApi: any = mammothModule.default || mammothModule;
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammothApi.extractRawText({ arrayBuffer });
      const text = (result?.value || '').trim();
      const numPages = Math.max(1, Math.ceil(text.length / 2500));
      return { text, numPages };
    } catch (e) {
      console.error("Local DOCX extraction failed:", e);
      return { text: "", numPages: 0 };
    }
  };

  const resolveUploadMimeType = (file: File): string => {
    const provided = (file.type || '').split(';')[0].trim().toLowerCase();
    if (provided && provided !== 'application/octet-stream') return provided;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (lower.endsWith('.doc')) return 'application/msword';
    if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'text/markdown';
    if (lower.endsWith('.csv')) return 'text/csv';
    if (lower.endsWith('.txt')) return 'text/plain';
    return 'application/pdf';
  };

  const handleManualSubmit = async () => {
    if (!manualText.trim() || !manualTitle.trim()) {
      setError("Please provide both a title and curriculum text.");
      return;
    }

    setError(null);
    setIsUploading(true);
    lastTriggerRef.current = Date.now();
    updateProgress(10);
    setStatus('Initializing Neural Context...');

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Identity node unreachable.");

      const handshake = await handshakeWithGateway(manualTitle, 'text/plain', manualText, session.access_token);
      const { documentId } = handshake;
      setDocId(documentId);
      
      logActivity({
        category: 'document_upload',
        action: 'Manual Curriculum Ingested',
        summary: `Ingested text standards for "${manualTitle}" (${manualText.length} characters)`,
        status: 'processing',
        metadata: {
          documentId,
          title: manualTitle,
          charCount: manualText.length
        }
      });

      updateProgress(40);
      setStatus('Initializing Neural Orchestrator...');
      
      const triggerController = new AbortController();
      const triggerTimeout = setTimeout(() => triggerController.abort(), 290000);

      fetch(`/api/docs/process/${documentId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}` },
        signal: triggerController.signal
      }).then(async (res) => {
        clearTimeout(triggerTimeout);
        if (!res.ok) {
           const errData = await res.json().catch(() => ({}));
           console.warn("Orchestrator Trigger Notice:", errData);
           if (errData.error && (errData.error.includes('Vault') || errData.error.includes('Identity Node'))) {
             setError(errData.error || errData.details || "Vault connection failure.");
             setIsUploading(false);
           }
        }
      }).catch(e => {
        if (e.name !== 'AbortError') console.warn("Background trigger warning:", e);
      });

    } catch (err: any) {
      setError(err.message || "Institutional Sync Failure.");
      setIsUploading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setIsUploading(true);
    lastTriggerRef.current = Date.now();
    updateProgress(5);
    setStatus('Handshaking with Grid...');

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Identity node unreachable.");

      const resolvedMime = resolveUploadMimeType(file);
      const lowerName = file.name.toLowerCase();

      if (resolvedMime === 'application/msword' || (lowerName.endsWith('.doc') && !lowerName.endsWith('.docx'))) {
        throw new Error('Legacy binary .doc files are not supported. Please save your document as .docx or .pdf and upload again.');
      }

      // Extract text client-side where supported so R2 offline/fallback works seamlessly
      let extractedText = "";
      let pageCount = 0;

      if (resolvedMime === 'application/pdf' || lowerName.endsWith('.pdf')) {
        setStatus('Extracting PDF Text...');
        updateProgress(10);
        const res = await extractTextFromPDF(file);
        extractedText = res.text;
        pageCount = res.numPages;
      } else if (
        resolvedMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        lowerName.endsWith('.docx')
      ) {
        setStatus('Extracting Word (.docx) Text...');
        updateProgress(10);
        const res = await extractTextFromDocx(file);
        extractedText = res.text;
        pageCount = res.numPages;
      } else if (
        resolvedMime.startsWith('text/') ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.csv')
      ) {
        setStatus('Reading Text Document...');
        updateProgress(10);
        extractedText = await file.text();
        pageCount = Math.max(1, Math.ceil(extractedText.length / 2500));
      }

      const handshake = await handshakeWithGateway(file.name, resolvedMime, extractedText, session.access_token, pageCount);
      const { uploadUrl, documentId } = handshake;
      setDocId(documentId);
      
      updateProgress(25);
      
      if (uploadUrl) {
        setStatus('Streaming Binary Payload...');
        const uploadRes = await fetch(uploadUrl, { 
          method: 'PUT', 
          body: file, 
          headers: { 'Content-Type': resolvedMime } 
        });
        
        if (!uploadRes.ok) throw new Error("R2_GATEWAY_REJECTION: Link severed.");
      } else {
        setStatus('Binary Payload Skipped (Storage Offline)...');
      }

      updateProgress(40);
      setStatus('Initializing Neural Orchestrator...');
      
      logActivity({
        category: 'document_upload',
        action: 'Curriculum Upload Initiated',
        summary: `Initiated upload of "${file.name}" (${(file.size / 1024).toFixed(1)} KB)`,
        status: 'processing',
        metadata: {
          documentId,
          documentName: file.name,
          fileSize: file.size,
          mimeType: file.type
        }
      });

      // BUG-U3 FIX: Add AbortController and timeout
      const triggerController = new AbortController();
      const triggerTimeout = setTimeout(() => triggerController.abort(), 290000);

      fetch(`/api/docs/process/${documentId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${session.access_token}` },
        signal: triggerController.signal
      }).then(async (res) => {
        clearTimeout(triggerTimeout);
        if (!res.ok) {
           const errData = await res.json().catch(() => ({}));
           console.warn("Orchestrator Trigger Notice:", errData);
           if (errData.error && (errData.error.includes('Vault') || errData.error.includes('Identity Node'))) {
             setError(errData.error || errData.details || "Vault connection failure.");
             setIsUploading(false);
           }
        }
      }).catch(e => {
        if (e.name !== 'AbortError') console.warn("Background trigger warning:", e);
      });

    } catch (err: any) {
      setError(err.message || "Institutional Sync Failure.");
      setIsUploading(false);
    }
  };

  async function handshakeWithGateway(name: string, contentType: string, extractedText: string, token: string, pageCount = 0) {
    const safeText = extractedText ? extractedText.substring(0, 500000) : "";
    
    // Attempt 1 & 2: API Gateway endpoint with retry
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`[Upload Gateway] Handshake attempt ${attempt}/2 for "${name}" (${contentType})...`);
        const res = await fetch('/api/docs/upload', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, contentType, extractedText: safeText, pageCount })
        });
        
        if (res.ok) {
          const data = await res.json();
          console.log("[Upload Gateway] Handshake successful, received documentId:", data.documentId);
          return data;
        }

        const err = await res.json().catch(() => ({}));
        if (res.status >= 400 && res.status < 500 && res.status !== 408) {
          throw new Error(err.error || `Upload Refused (Status: ${res.status})`);
        }
        if (attempt === 2) {
          throw new Error(err.error || `Gateway Handshake Refused (Status: ${res.status})`);
        }
      } catch (err: any) {
        console.warn(`[Upload Gateway] Attempt ${attempt} failed:`, err.message);
        if (err.message?.includes('Free plan') || err.message?.includes('Unsupported document type') || err.message?.includes('Upload Refused')) {
          throw err;
        }
        if (attempt === 1) {
          await new Promise(r => setTimeout(r, 1000));
        }
      }
    }

    // Direct Database Fallback if API route is unreachable or fails
    console.log("[Upload Gateway] Falling back to direct institutional database registration...");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Identity node validation failed. Please sign in again.");

      const documentId = crypto.randomUUID();
      const safeName = name.replace(/<[^>]*>/g, '').substring(0, 255).trim();

      // De-select previous context
      await supabase.from('documents').update({ is_selected: false }).eq('user_id', user.id);

      const { data: docData, error: dbError } = await supabase.from('documents').insert({
        id: documentId,
        user_id: user.id,
        name: safeName,
        file_path: null,
        status: 'pending',
        mime_type: contentType,
        subject: 'Detecting...',
        grade_level: 'Auto',
        is_selected: true,
        document_summary: 'Parsing curriculum standards and SLO structures...',
        rag_indexed: false,
        extracted_text: safeText,
        is_approved: false,
        version: 1
      }).select().single();

      if (dbError) throw dbError;

      return {
        success: true,
        documentId: docData.id,
        uploadUrl: null,
        r2Key: null
      };
    } catch (fallbackErr: any) {
      console.error("❌ [Direct DB Fallback Error]:", fallbackErr);
      throw new Error(fallbackErr.message || "Failed to establish upload context. Please check your network connection and retry.");
    }
  }

  const isQuotaError = error?.toLowerCase().includes('quota') || error?.toLowerCase().includes('429');

  return (
    <div className="bg-white dark:bg-slate-900 rounded-[3rem] p-6 md:p-12 w-full max-w-xl shadow-2xl border border-slate-200 dark:border-slate-800 relative overflow-hidden text-left">
      <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-indigo-600 via-purple-500 to-emerald-500" />
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div className="w-14 h-14 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-2xl">
             {isUploading ? <BrainCircuit size={28} className="animate-pulse" /> : <UploadCloud size={28} />}
          </div>
          <div className="px-4 py-1.5 bg-emerald-50 dark:bg-emerald-950/50 rounded-full border border-emerald-200 dark:border-emerald-700/50 flex items-center gap-2">
             <Zap size={12} className="text-emerald-600 dark:text-emerald-400" />
             <span className="text-[10px] font-black uppercase tracking-widest text-emerald-700 dark:text-emerald-300">Grid Sync v164.0</span>
          </div>
        </div>

        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-slate-100 uppercase tracking-tight">Ingest Asset</h2>
          <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest mt-1">Foundational Curriculum Orchestrator</p>
        </div>

        {!isUploading && !error && (
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-2xl">
            <button 
              onClick={() => setMode('upload')}
              className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${mode === 'upload' ? 'bg-white dark:bg-slate-700 shadow-sm text-indigo-700 dark:text-indigo-200' : 'text-slate-600 dark:text-slate-300'}`}
            >
              File Upload
            </button>
            <button 
              onClick={() => setMode('manual')}
              className={`flex-1 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${mode === 'manual' ? 'bg-white dark:bg-slate-700 shadow-sm text-indigo-700 dark:text-indigo-200' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Manual Entry
            </button>
          </div>
        )}

        {isStorageOffline && mode === 'upload' && !isUploading && (
          <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="text-[11px] font-bold text-amber-800 dark:text-amber-200 uppercase tracking-tight">
              Cloud Storage Offline: Using local extraction only. For best results, use <button onClick={() => setMode('manual')} className="underline decoration-2">Manual Entry</button>.
            </p>
          </div>
        )}

        {error ? (
          <div className="p-8 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-[2rem] space-y-6 animate-in slide-in-from-top-2">
            <div className="flex items-start gap-4 text-rose-700 dark:text-rose-300">
               {isQuotaError ? <Clock size={24} className="shrink-0 mt-1" /> : <AlertCircle size={24} className="shrink-0 mt-1" />}
               <div className="space-y-1">
                 <p className="text-sm font-black uppercase tracking-tight">{isQuotaError ? 'Grid Saturated' : 'Sync Handshake Fault'}</p>
                 <p className="text-xs font-medium leading-relaxed">{error}</p>
               </div>
            </div>
            <button 
              onClick={() => {setError(null); setIsUploading(false); updateProgress(0); setDocId(null);}} 
              className={`w-full py-4 ${isQuotaError ? 'bg-indigo-600' : 'bg-rose-600'} text-white rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] shadow-xl hover:opacity-90 active:scale-95 transition-all flex items-center justify-center gap-2`}
            >
              <RefreshCw size={14}/> {isQuotaError ? 'Wait and Retry' : 'Re-Initialize Node'}
            </button>
          </div>
        ) : isUploading ? (
          <div className="space-y-6 py-4">
             <div className="h-3 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden shadow-inner">
                <div className="h-full bg-indigo-600 rounded-full transition-all duration-1000 ease-out" style={{ width: `${progress}%` }} />
             </div>
             <div className="flex items-center justify-between">
               <div className="flex items-center gap-3">
                 <Loader2 size={16} className="text-indigo-600 dark:text-indigo-400 animate-spin" />
                 <p className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-700 dark:text-indigo-300">{status}</p>
               </div>
               <span className="text-[10px] font-black text-slate-600 dark:text-slate-300">{Math.round(progress)}%</span>
             </div>
             <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium italic">Establishing neural context nodes. Do not sever the connection.</p>
          </div>
        ) : mode === 'manual' ? (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Document Title</label>
              <input 
                type="text" 
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="e.g. Grade 10 Mathematics - Sindh Board"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl px-6 py-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
              />
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Curriculum Text (Paste Content)</label>
              <textarea 
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Paste the SLOs or curriculum content here..."
                className="w-full h-48 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-2xl px-6 py-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none"
              />
            </div>
            <button 
              onClick={handleManualSubmit}
              className="w-full py-5 bg-indigo-600 text-white rounded-[2rem] font-black text-[10px] uppercase tracking-[0.2em] shadow-xl hover:bg-indigo-700 active:scale-95 transition-all flex items-center justify-center gap-3"
            >
              <Zap size={16} /> Sync Manual Asset
            </button>
          </div>
        ) : (
          <label className="group relative cursor-pointer block">
            <input type="file" className="hidden" accept=".pdf,.docx,.txt,.md,.csv" onChange={handleFileUpload} />
            <div className="py-20 md:py-24 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-[3rem] group-hover:border-indigo-500 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all text-center">
              <UploadCloud size={64} className="text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-all mx-auto mb-6" />
              <p className="text-xl font-black text-slate-900 dark:text-slate-100 uppercase tracking-tight">Select Curriculum</p>
              <p className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase mt-2 tracking-[0.2em]">PDF, Word (.docx), TXT, or Markdown</p>
            </div>
          </label>
        )}
      </div>
    </div>
  );
}
