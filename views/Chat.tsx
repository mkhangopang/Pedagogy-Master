
'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Sparkles, AlertCircle, Layout, ChevronRight, ChevronLeft, X, ShieldCheck, Trash2 } from 'lucide-react';
import { BlinkingRobot } from '../components/BlinkingRobot';
import { ChatMessage, Document, NeuralBrain, UserProfile, SubscriptionPlan } from '../types';
import { geminiService } from '../services/geminiService';
import { adaptiveService } from '../services/adaptiveService';
import { MessageItem } from '../components/chat/MessageItem';
import { ChatInput } from '../components/chat/ChatInput';
import { SuggestedPrompts } from '../components/chat/SuggestedPrompts';
import { PedagogyToolbar } from '../components/pedagogy/PedagogyToolbar';
import { ValidationPanel } from '../components/pedagogy/ValidationPanel';
import { DifferentiationPanel } from '../components/pedagogy/DifferentiationPanel';
import { AssessmentGenerator } from '../components/pedagogy/AssessmentGenerator';
import { validateLessonStructure, LessonValidation } from '../lib/pedagogy/pedagogy-engine';
import { buildDifferentiationPrompt, parseDifferentiatedResponse, DifferentiatedLesson } from '../lib/pedagogy/differentiation';
import { buildAssessmentPrompt, AssessmentOptions, Assessment } from '../lib/pedagogy/assessment-generator';
import { DocumentSelector } from '../components/chat/DocumentSelector';
import { supabase } from '../lib/supabase';
import { logActivity } from '../lib/activity-logger';
import { isAdminUser } from '../lib/auth/user-role';
import { TranslationQuotaStatus, fetchTranslationQuota } from '../lib/translate/client-translate';
import { trackProductEvent } from '../lib/analytics';

interface ChatProps {
  brain: NeuralBrain;
  documents: Document[];
  onQuery: () => void;
  canQuery: boolean;
  user: UserProfile;
  onViewChange?: (view: string) => void;
  onUpgradeFromGuest?: () => void;
  onSelectDocument?: (docId: string | null) => void;
}

const Chat: React.FC<ChatProps> = ({ brain, documents, onQuery, canQuery, user, onViewChange, onUpgradeFromGuest, onSelectDocument }) => {
  const isGuest = Boolean(user.isGuest);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [localDocs, setLocalDocs] = useState<Document[]>(documents);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);
  const [currentValidation, setCurrentValidation] = useState<LessonValidation | null>(null);
  const [focusedDocId, setFocusedDocId] = useState<string | null>(null); 
  
  const [diffResults, setDiffResults] = useState<Record<string, DifferentiatedLesson | null>>({ below: null, at: null, above: null });
  const [diffLoading, setDiffLoading] = useState(false);
  const [assessmentResult, setAssessmentResult] = useState<Assessment | null>(null);
  const [assessmentLoading, setAssessmentLoading] = useState(false);
  const [assessmentSavedId, setAssessmentSavedId] = useState<string | null>(null);
  const [isSpeechDictating, setIsSpeechDictating] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [translationQuota, setTranslationQuota] = useState<TranslationQuotaStatus | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSaveAssessment = async (assessment: Assessment) => {
    if (isGuest) {
      onUpgradeFromGuest?.();
      return;
    }
    try {
      const id = await adaptiveService.captureGeneration(
        user.id, 
        'assessment', 
        JSON.stringify(assessment), 
        { type: 'assessment_generator', title: assessment.title }
      );
      await adaptiveService.captureEvent(user.id, id, 'accept');
      setAssessmentSavedId(id);
      setTimeout(() => {
        setAssessmentSavedId(null);
      }, 3000);
    } catch (e) {
      console.error('Save failed:', e);
    }
  };

  const [showSidebar, setShowSidebar] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const selectedDocsCount = localDocs.filter(d => d.isSelected).length;
  const activeDoc = localDocs.find(d => d.isSelected);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setShowSidebar(true);
    }
  }, []);

  useEffect(() => {
    setLocalDocs(documents);
    const selected = documents.find(d => d.isSelected);
    if (selected) setFocusedDocId(selected.id);
  }, [documents]);

  useEffect(() => {
    if (isGuest) return;
    let active = true;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token || !active) return;
      const q = await fetchTranslationQuota(session.access_token);
      if (q && active) setTranslationQuota(q);
    })();
    return () => {
      active = false;
    };
  }, [user.id, user.plan, isGuest]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: isLoading ? 'auto' : 'smooth',
      });
    }
  }, [messages, isLoading, currentValidation]);

  const toggleDocContext = async (docId: string) => {
    if (isGuest) return;
    const updated = localDocs.map(d => ({ 
      ...d, 
      isSelected: d.id === docId ? !d.isSelected : false 
    }));
    setLocalDocs(updated);
    
    const targetDoc = updated.find(d => d.id === docId);
    const newFocusId = targetDoc?.isSelected ? docId : null;
    setFocusedDocId(newFocusId);
    onSelectDocument?.(newFocusId);

    try {
      await supabase.from('documents').update({ is_selected: false }).eq('user_id', user.id);
      if (newFocusId) {
        await supabase.from('documents').update({ is_selected: true }).eq('id', docId).eq('user_id', user.id);
      }
    } catch (e) {
      console.error("Context sync error:", e);
    }
  };

  const handleToolSelect = (tool: string) => {
    if (activeTool === tool) {
      setActiveTool(null);
      return;
    }
    setActiveTool(tool);
    
    if (tool === 'validate') {
      const lastAiMsg = [...messages].reverse().find(m => m.role === 'assistant');
      if (lastAiMsg?.content) {
        setCurrentValidation(validateLessonStructure(lastAiMsg.content));
      }
    }
  };

  const clearChat = () => {
    setMessages([]);
    setActiveTool(null);
    setCurrentValidation(null);
    setDiffResults({ below: null, at: null, above: null });
    setAssessmentResult(null);
    setConfirmClear(false);
  };

  const handleDifferentiate = async (level: 'below' | 'at' | 'above') => {
    const lastAiMsg = [...messages].reverse().find(m => m.role === 'assistant');
    if (!lastAiMsg || !lastAiMsg.content.trim() || diffLoading) return;
    if (!canQuery) {
      setActionError(isGuest ? 'Guest preview limit reached. Create a free account to continue.' : 'Daily synthesis limit reached. Resets tomorrow (UTC).');
      return;
    }

    setDiffLoading(true);
    setActionError(null);
    try {
      const prompt = buildDifferentiationPrompt(lastAiMsg.content, level);
      let fullResponse = "";
      const stream = geminiService.chatWithDocumentStream(prompt, {}, [], brain, user, focusedDocId || undefined);
      for await (const chunk of stream) {
        fullResponse += chunk;
      }
      onQuery();
      const parsed = parseDifferentiatedResponse(fullResponse, level);
      setDiffResults(prev => ({ ...prev, [level]: parsed }));
      logActivity({
        category: 'query_completion',
        action: `Differentiation Matrix (${level.toUpperCase()})`,
        summary: `Synthesized differentiated instructional material for ${level}-level learners`,
        status: 'success',
        metadata: { level, tool: 'differentiation' }
      });
    } catch (e: any) {
      console.error("Diff failed", e);
      setActionError(e?.message || 'Unable to generate differentiated variation right now.');
    } finally {
      setDiffLoading(false);
    }
  };

  const handleAssessment = async (options: AssessmentOptions) => {
    const lastAiMsg = [...messages].reverse().find(m => m.role === 'assistant');
    if (!lastAiMsg || !lastAiMsg.content.trim() || assessmentLoading) return;
    if (!canQuery) {
      setActionError(isGuest ? 'Guest preview limit reached. Create a free account to continue.' : 'Daily synthesis limit reached. Resets tomorrow (UTC).');
      return;
    }

    setAssessmentLoading(true);
    setActionError(null);
    try {
      const prompt = buildAssessmentPrompt(lastAiMsg.content, options);
      let fullResponse = "";
      const stream = geminiService.chatWithDocumentStream(prompt, {}, [], brain, user, focusedDocId || undefined);
      for await (const chunk of stream) {
        fullResponse += chunk;
      }
      const fencedMatch = fullResponse.match(/```(?:json)?\s*([\s\S]*?)```/i);
      const candidateText = (fencedMatch ? fencedMatch[1] : fullResponse).trim();
      const firstBrace = candidateText.indexOf('{');
      const lastBrace = candidateText.lastIndexOf('}');
      const jsonSlice =
        firstBrace !== -1 && lastBrace > firstBrace
          ? candidateText.slice(firstBrace, lastBrace + 1)
          : candidateText;
      const parsed = JSON.parse(jsonSlice);
      onQuery();
      setAssessmentResult(parsed);
      logActivity({
        category: 'query_completion',
        action: 'Assessment Matrix Generated',
        summary: `Synthesized assessment: "${parsed.title || 'Instructional Evaluation'}" (${options.questionCount} items)`,
        status: 'success',
        metadata: { assessmentTitle: parsed.title, questionCount: options.questionCount, tool: 'assessment_generator' }
      });
    } catch (e: any) {
      console.error("Assessment failed", e);
      setActionError(e?.message || 'Unable to generate structured assessment right now.');
    } finally {
      setAssessmentLoading(false);
    }
  };

  const handleSend = async (msgContent: string) => {
    if (!msgContent.trim() || isLoading || !canQuery) return;

    const startTime = performance.now();
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: msgContent,
      timestamp: new Date().toISOString()
    };

    setMessages(prev => [...prev, userMessage]);
    setIsLoading(true);
    setCurrentValidation(null);
    setDiffResults({ below: null, at: null, above: null });
    setAssessmentResult(null);

    const aiMessageId = crypto.randomUUID();
    setMessages(prev => [...prev, {
      id: aiMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString()
    }]);

    setActionError(null);
    try {
      let fullContent = '';
      
      const history = messages
        .filter(m => (m.role === 'user' || m.role === 'assistant') && m.content && m.content.trim().length > 0)
        .map(m => ({ 
          role: m.role as 'user' | 'assistant', 
          content: m.content 
        }));

      const stream = geminiService.chatWithDocumentStream(
        msgContent,
        {},
        history,
        brain,
        user,
        focusedDocId || undefined
      );

      let rafId: number | null = null;
      const flushContent = () => {
        rafId = null;
        const snapshot = fullContent;
        setMessages(prev => prev.map(m => m.id === aiMessageId ? { ...m, content: snapshot } : m));
      };

      for await (const chunk of stream) {
        if (chunk) {
          fullContent += chunk;
          if (typeof window !== 'undefined' && rafId === null) {
            rafId = window.requestAnimationFrame(flushContent);
          }
        }
      }

      if (rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId);
      }
      setMessages(prev => prev.map(m => m.id === aiMessageId ? { ...m, content: fullContent } : m));

      if (fullContent.trim()) {
        onQuery();
      }

      if (activeTool === 'validate') {
        setCurrentValidation(validateLessonStructure(fullContent));
      }
      if (!isGuest) {
        void adaptiveService.captureGeneration(user.id, 'chat', fullContent, { query: msgContent });
      }

      logActivity({
        category: 'query_completion',
        action: 'Neural Chat Query Completed',
        summary: `Synthesized response for: "${msgContent.slice(0, 60)}${msgContent.length > 60 ? '...' : ''}"`,
        status: 'success',
        durationMs: Math.round(performance.now() - startTime),
        metadata: {
          promptPreview: msgContent.slice(0, 250),
          responseLength: fullContent.length,
          focusedDocId: focusedDocId || undefined,
          model: 'synthesizer-grid'
        }
      });
      if (!isGuest) {
        trackProductEvent({
          action: 'chat_query_completed',
          category: 'synthesis',
          label: focusedDocId ? 'grounded' : 'general',
          value: fullContent.length,
          toolType: 'neural_chat',
        });
      }
    } catch (err: any) {
      const errorText = err?.message || "Unable to complete synthesis right now. Please try again.";
      setMessages(prev => prev.map(m => m.id === aiMessageId ? { ...m, content: `⚠️ ${errorText}` } : m));
      logActivity({
        category: 'query_completion',
        action: 'Neural Chat Query Failed',
        summary: `Synthesis failure: ${errorText}`,
        status: 'failed',
        durationMs: Math.round(performance.now() - startTime),
        metadata: {
          promptPreview: msgContent.slice(0, 250),
          errorMessage: errorText
        }
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-100px)] lg:h-[calc(100vh-40px)] bg-slate-50 dark:bg-slate-950 relative overflow-hidden">
      {showSidebar && (
        <div 
          className="fixed inset-0 z-[40] bg-black/20 backdrop-blur-sm md:hidden" 
          onClick={() => setShowSidebar(false)}
        />
      )}

      <div className={`
        fixed md:relative inset-y-0 left-0 z-[50] md:z-10
        transition-all duration-300 border-r border-slate-200 dark:border-slate-800 
        bg-white dark:bg-slate-900 md:bg-white/80 md:dark:bg-slate-900/80 md:backdrop-blur-md
        ${showSidebar ? 'w-72 md:w-64 translate-x-0 opacity-100' : '-translate-x-full md:translate-x-0 md:w-0 md:opacity-0 overflow-hidden'}
      `}>
        <div className="p-4 space-y-6 flex flex-col h-full">
          <div className="flex items-center justify-between">
             <h3 className="text-xs font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">Curriculum Assets</h3>
             <div className="flex items-center gap-2">
               <Sparkles size={14} className="text-indigo-600 dark:text-indigo-400" />
               <button onClick={() => setShowSidebar(false)} className="md:hidden p-1 hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg">
                 <X size={16} />
               </button>
             </div>
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar">
            <DocumentSelector documents={localDocs} onToggle={toggleDocContext} />
          </div>
          
          <div className="mt-auto p-4 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-500/30 rounded-2xl">
            <p className="text-[11px] text-indigo-800 dark:text-indigo-200 font-semibold leading-relaxed">
              <b>PRO TIP:</b> Grounding is locked to one document for maximum SLO precision. Switch assets to change context.
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col min-w-0 relative">
        <button 
          onClick={() => setShowSidebar(!showSidebar)}
          className={`
            absolute left-0 top-1/2 -translate-y-1/2 z-30 
            p-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 
            rounded-r-xl shadow-xl hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 transition-all
            ${showSidebar ? 'opacity-0 md:opacity-100' : 'opacity-100'}
          `}
        >
          {showSidebar ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        </button>

        <div className="flex items-center justify-between px-6 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Layout size={16} className="text-slate-500 dark:text-slate-400" />
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600 dark:text-slate-300">Synthesis Hub</span>
            </div>
            {isSpeechDictating && (
              <div className="flex items-center gap-2 px-3 py-1 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-full animate-pulse shadow-sm">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
                </span>
                <span className="text-[9px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  Microphone Dictating
                </span>
              </div>
            )}
            {selectedDocsCount > 0 && (
              <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 rounded-full">
                <ShieldCheck size={12} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-[9px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 truncate max-w-[120px]">
                  {activeDoc?.name}
                </span>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <PedagogyToolbar onToolSelect={handleToolSelect} activeTool={activeTool} />
            <div className="w-px h-6 bg-slate-200 dark:bg-slate-700 mx-2" />
            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={clearChat}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-bold uppercase"
                >
                  Erase
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold uppercase"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button 
                type="button"
                onClick={() => setConfirmClear(true)}
                className="p-2 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                title="Clear Synthesis History"
                aria-label="Clear Synthesis History"
              >
                <Trash2 size={18} />
              </button>
            )}
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto custom-scrollbar px-4 pt-10 pb-4">
          <div className="max-w-3xl mx-auto">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center min-h-[50vh] text-center space-y-8 animate-in fade-in duration-700">
                <div className="relative">
                  <BlinkingRobot size="lg" isThinking={isLoading} />
                  <div className="absolute inset-0 bg-indigo-600 rounded-[24px] blur-2xl opacity-20 -z-10 animate-pulse" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight text-center">Pedagogy Master Neural</h2>
                  <p className="text-slate-600 dark:text-slate-300 max-w-sm mx-auto text-sm font-medium leading-relaxed">
                    {focusedDocId 
                      ? `Neural sync active for your curriculum: "${activeDoc?.name}". Type or use the microphone to dictate your prompt.`
                      : 'Select a curriculum asset from the sidebar or click the microphone to dictate your inquiry.'}
                  </p>
                </div>
                <SuggestedPrompts onSelect={handleSend} />
              </div>
            ) : (
              <div className="space-y-2 pb-20">
                {messages
                  .filter(m => m.role !== 'system')
                  .map((m, idx, arr) => (
                  <MessageItem 
                    key={m.id} 
                    id={m.id} 
                    role={m.role as 'user' | 'assistant'} 
                    content={m.content} 
                    timestamp={m.timestamp} 
                    isLatest={idx === arr.length - 1}
                    isStreaming={isLoading && idx === arr.length - 1}
                    enableTranslateExport={!isLoading || idx !== arr.length - 1}
                    canExport={!isGuest && (user.plan !== SubscriptionPlan.FREE || isAdminUser(user))}
                    isGuest={isGuest}
                    userName={user.name}
                    translationQuota={translationQuota}
                    onQuotaUpdate={setTranslationQuota}
                    onUpgradeClick={() => (isGuest && onUpgradeFromGuest ? onUpgradeFromGuest() : onViewChange?.('pricing'))}
                  />
                ))}
                
                {activeTool === 'validate' && currentValidation && (
                  <div className="max-w-3xl mx-auto mt-6 px-4 md:px-12 animate-in slide-in-from-bottom-4">
                     <ValidationPanel validation={currentValidation} />
                  </div>
                )}

                {activeTool === 'differentiate' && (
                  <div className="max-w-3xl mx-auto mt-6 px-4 md:px-12 animate-in slide-in-from-bottom-4">
                     <DifferentiationPanel onGenerate={handleDifferentiate} isLoading={diffLoading} results={diffResults} />
                  </div>
                )}

                {activeTool === 'assessment' && (
                  <div className="max-w-3xl mx-auto mt-6 px-4 md:px-12 animate-in slide-in-from-bottom-4">
                     <AssessmentGenerator 
                       onGenerate={handleAssessment} 
                       isLoading={assessmentLoading} 
                       result={assessmentResult}
                       onSave={handleSaveAssessment}
                     />
                     {assessmentSavedId && (
                       <div className="mt-2 text-center text-xs font-bold text-emerald-600 animate-pulse bg-emerald-50 dark:bg-emerald-950/20 py-2 rounded-xl border border-emerald-100 dark:border-emerald-900/30">
                         ✓ Saved to history successfully!
                       </div>
                     )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 bg-gradient-to-t from-slate-50 dark:from-slate-950 via-slate-50 dark:via-slate-950 to-transparent">
          {actionError && (
            <div className="max-w-2xl mx-auto mb-2 px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 rounded-2xl flex items-center justify-between gap-3 text-rose-800 dark:text-rose-200 text-xs font-semibold">
              <span className="flex items-center gap-2"><AlertCircle size={15} className="shrink-0" />{actionError}</span>
              <button type="button" onClick={() => setActionError(null)} className="p-1 opacity-70 hover:opacity-100" aria-label="Dismiss error"><X size={14} /></button>
            </div>
          )}
          {!canQuery && (
            <div className="max-w-2xl mx-auto mb-2 px-4 py-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-2xl flex items-center justify-between gap-3 text-amber-900 dark:text-amber-200 text-xs font-bold animate-in slide-in-from-bottom-2">
              <div className="flex items-center gap-2">
                <AlertCircle size={16} className="shrink-0" />
                <span>
                  {isGuest
                    ? `Guest preview limit reached (${user.queriesUsed}/${user.queriesLimit}). Create a free educator account for 12 daily runs.`
                    : `Daily free synthesis limit reached (${user.queriesUsed}/${user.queriesLimit}). Your quota resets tomorrow (UTC).`}
                </span>
              </div>
              {(onViewChange || onUpgradeFromGuest) && (
                <button
                  type="button"
                  onClick={() => (isGuest && onUpgradeFromGuest ? onUpgradeFromGuest() : onViewChange?.('pricing'))}
                  className="text-indigo-600 dark:text-indigo-400 underline whitespace-nowrap shrink-0"
                >
                  {isGuest ? 'Create Free Account' : 'Upcoming Plans'}
                </button>
              )}
            </div>
          )}
          <ChatInput 
            onSend={handleSend} 
            isLoading={isLoading} 
            disabled={!canQuery} 
            onSpeechStateChange={setIsSpeechDictating}
            onAttachClick={() => setShowSidebar(s => !s)}
            attachTitle="Select curriculum document"
          />
        </div>
      </div>
    </div>
  );
};

export default Chat;
