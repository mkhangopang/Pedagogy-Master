'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Sparkles, ClipboardCheck, BookOpen, Layers, Loader2, 
  FileText, Copy, ArrowRight, PenTool, Compass, SearchCode, 
  Zap, ChevronLeft, Library, Globe, Check, X,
  BookMarked, ArrowRightCircle, ShieldCheck, Printer,
  BrainCircuit, Languages, FileDown, Download, Lock, AlertCircle,
  Image as ImageIcon, ShieldAlert, Share2, MessageCircle, ArrowUpRight,
  FileSpreadsheet, FileSearch, Edit3
} from 'lucide-react';
import { BlinkingRobot } from '../components/BlinkingRobot';
import { geminiService } from '../services/geminiService';
import { adaptiveService } from '../services/adaptiveService';
import { NeuralBrain, Document, UserProfile, SubscriptionPlan } from '../types';
import { ChatInput } from '../components/chat/ChatInput';
import { MessageItem } from '../components/chat/MessageItem';
import { supabase } from '../lib/supabase';
import { ToolType, detectToolIntent, getToolDisplayName, isValidToolType } from '../lib/ai/tool-router';
import { markdownToHtml } from '../lib/markdown-renderer';
import { PRINT_STYLES } from '../lib/tools-constants';
import { logActivity } from '../lib/activity-logger';
import { isAdminUser } from '../lib/auth/user-role';
import {
  sanitizeStreamMaterials,
  MAX_STREAM_IMAGE_BYTES,
} from '../lib/ai/stream-safety';
import type { StreamQuotaStatus } from '../lib/rate-limit/free-tier-guard';
import {
  TranslationQuotaError,
  TranslationQuotaStatus,
  fetchTranslationQuota,
  translateContentStream,
} from '../lib/translate/client-translate';
import {
  ArtifactLanguage,
  exportArtifactAsDocx,
  exportArtifactAsPdf,
} from '../lib/export/artifact-exporter';
import { buildWhatsAppBrief, buildWhatsAppShareHref } from '../lib/export/whatsapp-brief';
import { extractTitleFromMarkdown, type PendingRemixPayload } from '../lib/share/share-utils';
import { MicroFeedbackBar } from '../components/MicroFeedbackBar';
import { trackProductEvent } from '../lib/analytics';
import {
  DEFAULT_WORKFLOW_SPEC,
  LessonWorkflowSpec,
  buildWorkflowContext,
} from '../lib/pedagogy/lesson-workflow';
import type { TeachabilityFinding } from '../lib/pedagogy/teachability-check';
import type { AlignmentAuditPayload } from '../lib/pedagogy/alignment-evidence';
import { ArtifactSection, replaceArtifactSection } from '../lib/pedagogy/section-editor';
import { LessonWorkflowPanel } from '../components/tools/LessonWorkflowPanel';
import { TeachabilityCheckPanel } from '../components/tools/TeachabilityCheckPanel';
import { EvidenceDrawer } from '../components/tools/EvidenceDrawer';
import { SectionEditorList } from '../components/tools/SectionEditorList';

interface ToolsProps {
  brain: NeuralBrain;
  documents: Document[];
  onQuery: () => void;
  canQuery: boolean;
  user: UserProfile;
  onViewChange?: (view: string) => void;
  onUpgradeFromGuest?: () => void;
  onSelectDocument?: (docId: string | null) => void;
  initialRemix?: PendingRemixPayload | null;
  onClearRemix?: () => void;
  initialStarter?: { prompt: string; toolType?: ToolType } | null;
  onClearStarter?: () => void;
}

type PersonaMode = 'architect' | 'creative' | 'auditor';

const Tools: React.FC<ToolsProps> = ({ brain, documents, onQuery, canQuery, user, onViewChange, onUpgradeFromGuest, onSelectDocument, initialRemix, onClearRemix, initialStarter, onClearStarter }) => {
  const [activeTool, setActiveTool] = useState<ToolType | null>(null);
  const [persona, setPersona] = useState<PersonaMode>('architect');
  const [messages, setMessages] = useState<any[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [canvasContent, setCanvasContent] = useState<string>('');
  const [mobileActiveTab, setMobileActiveTab] = useState<'logs' | 'artifact'>('logs');
  
  const [isCurriculumEnabled, setIsCurriculumEnabled] = useState(true);
  const [isGlobalEnabled, setIsGlobalEnabled] = useState(false);
  const [isSliderOpen, setIsSliderOpen] = useState(false);
  const [localDocs, setLocalDocs] = useState<Document[]>(documents);
  const [isSwitchingContext, setIsSwitchingContext] = useState(false);
  const [copySuccess, setCopySuccess] = useState(false);
  
  const [workflowRecommendation, setWorkflowRecommendation] = useState<{tool: ToolType, reason: string} | null>(null);
  const [selectedLang, setSelectedLang] = useState<ArtifactLanguage>('en');
  const [translatingLang, setTranslatingLang] = useState<'ur' | 'sd' | null>(null);
  const [translations, setTranslations] = useState<Partial<Record<'ur' | 'sd', string>>>({});
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translationQuota, setTranslationQuota] = useState<TranslationQuotaStatus | null>(null);
  const [quotaUpgradePrompt, setQuotaUpgradePrompt] = useState(false);
  const [isExporting, setIsExporting] = useState<'docx' | 'pdf' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [showUpgradeHint, setShowUpgradeHint] = useState(false);

  const [streamQuota, setStreamQuota] = useState<StreamQuotaStatus | null>(null);
  const [streamMaterials, setStreamMaterials] = useState('');
  const [streamPhoto, setStreamPhoto] = useState<{ mimeType: string; data: string; previewUrl: string; name: string } | null>(null);
  const [streamPhotoError, setStreamPhotoError] = useState<string | null>(null);

  const [shareResult, setShareResult] = useState<{ shareId: string; url: string } | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
  const [whatsappBriefState, setWhatsappBriefState] = useState<{ brief: string; copied: boolean } | null>(null);
  const [workflowSpec, setWorkflowSpec] = useState<LessonWorkflowSpec>({ ...DEFAULT_WORKFLOW_SPEC });
  const [isSectionEditMode, setIsSectionEditMode] = useState(false);
  const [regeneratingSectionId, setRegeneratingSectionId] = useState<string | null>(null);
  const [isEvidenceOpen, setIsEvidenceOpen] = useState(false);
  const [isEvidenceLoading, setIsEvidenceLoading] = useState(false);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [evidenceAudit, setEvidenceAudit] = useState<AlignmentAuditPayload | null>(null);
  const appliedRemixKeyRef = useRef<string | null>(null);
  const appliedStarterKeyRef = useRef<string | null>(null);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const streamFileInputRef = useRef<HTMLInputElement>(null);
  const activeDoc = localDocs.find(d => d.isSelected);
  const isGuest = Boolean(user.isGuest);
  const isDev = !isGuest && isAdminUser(user);
  const isPro = !isGuest && (user.plan !== SubscriptionPlan.FREE || isDev);

  const refreshQuotas = useCallback(async () => {
    if (isGuest) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) return;
    const [tq, qRes] = await Promise.all([
      fetchTranslationQuota(session.access_token).catch(() => null),
      fetch('/api/quota', { headers: { Authorization: `Bearer ${session.access_token}` } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);
    if (tq) setTranslationQuota(tq);
    if (qRes?.streamQuota) setStreamQuota(qRes.streamQuota);
  }, [isGuest]);

  // -- Inject print styles ----------------------------------------------------
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const styleId = 'pm-print-styles';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = PRINT_STYLES;
    document.head.appendChild(style);
  }, []);

  useEffect(() => {
    setLocalDocs(documents);
  }, [documents]);

  useEffect(() => {
    if (!initialRemix?.content) return;
    const remixKey = `${initialRemix.shareId || 'local'}:${initialRemix.createdAt || initialRemix.content.slice(0, 32)}`;
    if (appliedRemixKeyRef.current === remixKey) return;
    appliedRemixKeyRef.current = remixKey;

    const mappedTool: ToolType = isValidToolType(initialRemix.toolType)
      ? initialRemix.toolType
      : 'master_plan';
    const remixLang: ArtifactLanguage =
      initialRemix.language === 'ur' || initialRemix.language === 'sd' ? initialRemix.language : 'en';

    setActiveTool(mappedTool);
    setWorkflowRecommendation(null);
    setTranslationError(null);
    setExportError(null);
    setShowUpgradeHint(false);
    setShareResult(null);
    setShareError(null);
    setShareLinkCopied(false);
    setWhatsappBriefState(null);

    if (remixLang === 'en') {
      setSelectedLang('en');
      setTranslations({});
    } else {
      setTranslations({ [remixLang]: initialRemix.content });
      setSelectedLang(remixLang);
    }
    setCanvasContent(initialRemix.content);

    const planTitle =
      initialRemix.title ||
      extractTitleFromMarkdown(initialRemix.content, getToolDisplayName(mappedTool));
    setMessages([
      {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `**Cloned Shared Plan:** "${planTitle}"\n\nSend a refinement prompt below to adapt grade level, add Three-Tier Worksheets, or translate into Urdu or Sindhi.`,
        timestamp: new Date().toISOString(),
      },
    ]);

    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setMobileActiveTab('artifact');
    }
    onClearRemix?.();
  }, [initialRemix, onClearRemix]);

  useEffect(() => {
    if (isGuest) return;
    void refreshQuotas();
  }, [user.id, user.plan, isGuest, refreshQuotas]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: isGenerating ? 'auto' : 'smooth',
      });
    }
  }, [messages, isGenerating]);

  useEffect(() => {
    if (!canvasContent || isGenerating) return;
    const match = canvasContent.match(/--- Workflow Recommendation:\s*(\w+)\s*\|\s*([^---]+)\s*---/i);
    const candidate = match?.[1]?.toLowerCase();
    if (match && candidate && isValidToolType(candidate)) {
      setWorkflowRecommendation({
        tool: candidate,
        reason: match[2].trim()
      });
    } else {
      setWorkflowRecommendation(null);
    }
  }, [canvasContent, isGenerating]);

  const toggleDocContext = async (docId: string) => {
    if (isGuest) return;
    const updated = localDocs.map(d => ({ ...d, isSelected: d.id === docId ? !d.isSelected : false }));
    setLocalDocs(updated);
    const newlySelected = updated.find(d => d.id === docId)?.isSelected ? docId : null;
    onSelectDocument?.(newlySelected);
    setIsSwitchingContext(true);
    try {
      await supabase.from('documents').update({ is_selected: false }).eq('user_id', user.id);
      if (newlySelected) {
        await supabase.from('documents').update({ is_selected: true }).eq('id', docId).eq('user_id', user.id);
      }
      setTimeout(() => setIsSliderOpen(false), 300);
    } catch (e) { 
      console.error(e); 
    } finally { 
      setIsSwitchingContext(false); 
    }
  };

  const handleSelectStreamPhoto = (file: File | null | undefined) => {
    setStreamPhotoError(null);
    if (!file) return;
    const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (!allowedTypes.has(file.type)) {
      setStreamPhotoError('Please attach a PNG, JPEG, or WEBP photo.');
      return;
    }
    if (file.size > MAX_STREAM_IMAGE_BYTES) {
      setStreamPhotoError('Photo exceeds 4 MB limit. Please upload a smaller image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      if (!base64) {
        setStreamPhotoError('Could not read the selected image.');
        return;
      }
      setStreamPhoto({
        mimeType: file.type,
        data: base64,
        previewUrl: dataUrl,
        name: file.name,
      });
    };
    reader.onerror = () => setStreamPhotoError('Failed to read the selected image file.');
    reader.readAsDataURL(file);
  };

  const isStreamTool = activeTool === 'stream_project';
  const streamSafetyPreview = isStreamTool ? sanitizeStreamMaterials(streamMaterials) : null;
  const streamQuotaBlocked =
    isStreamTool &&
    (isGuest || (streamQuota !== null && !streamQuota.isDeveloper && !streamQuota.allowed));

  const handleGenerate = async (userInput: string, handoffContext?: string, toolOverride?: ToolType) => {
    const effectiveTool = toolOverride || activeTool || 'master_plan';
    const effectiveStreamBlocked =
      effectiveTool === 'stream_project' &&
      (isGuest || (streamQuota !== null && !streamQuota.isDeveloper && !streamQuota.allowed));
    const hasStreamInputs = effectiveTool === 'stream_project' && (streamMaterials.trim().length > 0 || Boolean(streamPhoto));
    if ((!userInput.trim() && !hasStreamInputs) || isGenerating || !canQuery || effectiveStreamBlocked) return;

    const startTime = performance.now();
    const displayPrompt = userInput.trim() || (streamMaterials.trim()
      ? `Generate STREAM project from materials: ${streamMaterials.trim().slice(0, 140)}`
      : `Generate STREAM project from uploaded materials photo (${streamPhoto?.name || 'image'})`);

    setIsGenerating(true);
    setWorkflowRecommendation(null);
    setTranslations({});
    setTranslationError(null);
    setExportError(null);
    setShowUpgradeHint(false);
    setShareResult(null);
    setShareError(null);
    setShareLinkCopied(false);
    setWhatsappBriefState(null);
    const aiMsgId = crypto.randomUUID();

    setMessages(prev => [...prev,
      { id: crypto.randomUUID(), role: 'user', content: displayPrompt, timestamp: new Date().toISOString() },
      { id: aiMsgId, role: 'assistant', content: '', timestamp: new Date().toISOString() }
    ]);

    try {
      if (window.innerWidth < 768) setMobileActiveTab('artifact');

      const workflowContext = buildWorkflowContext(workflowSpec).promptBlock;
      const adaptiveContextOverride = [
        `CURRICULUM_MODE: ${isCurriculumEnabled ? 'ACTIVE' : 'INACTIVE'}`,
        `GLOBAL_RESOURCES_MODE: ${isGlobalEnabled ? 'ACTIVE' : 'INACTIVE'}`,
        `EXPERT_MODULE: ${getToolDisplayName(effectiveTool)}`,
        persona === 'creative' ? 'PERSONA: Use highly engaging, active learning strategies.' : '',
        persona === 'auditor' ? 'PERSONA: Focus on standards rigor and alignment accuracy.' : '',
        workflowContext,
        handoffContext ? `WORKFLOW_CONTEXT: Use the following previous synthesis as a base:\n${handoffContext}` : '',
      ].filter(Boolean).join('\n');

      const stream = geminiService.generatePedagogicalToolStream(
        effectiveTool,
        userInput.trim(),
        { id: activeDoc?.id },
        brain,
        user,
        isCurriculumEnabled ? activeDoc?.id : undefined,
        adaptiveContextOverride,
        effectiveTool === 'stream_project'
          ? {
              materials: streamMaterials.trim() || undefined,
              images: streamPhoto ? [{ mimeType: streamPhoto.mimeType, data: streamPhoto.data }] : undefined,
            }
          : undefined
      );

      let fullContent = '';
      let rafId: number | null = null;
      const flushArtifact = () => {
        rafId = null;
        const snapshot = fullContent;
        setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, content: snapshot } : m));
        setCanvasContent(snapshot);
      };

      for await (const chunk of stream) {
        if (chunk) {
          fullContent += chunk;
          if (typeof window !== 'undefined' && rafId === null) {
            rafId = window.requestAnimationFrame(flushArtifact);
          }
        }
      }

      if (rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId);
      }
      setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, content: fullContent } : m));
      setCanvasContent(fullContent);

      if (fullContent.trim()) {
        onQuery();
        if (effectiveTool === 'stream_project') {
          setStreamPhoto(null);
          void refreshQuotas();
        }
      }

      if (!isGuest) {
        void adaptiveService.captureGeneration(
          user.id, effectiveTool, fullContent,
          { tool: effectiveTool, document_id: activeDoc?.id, persona, isGlobalEnabled }
        );
      }

      logActivity({
        category: 'query_completion',
        action: `${getToolDisplayName(effectiveTool)} Completed`,
        summary: `Synthesized pedagogical plan for: "${displayPrompt.slice(0, 60)}${displayPrompt.length > 60 ? '...' : ''}"`,
        status: 'success',
        durationMs: Math.round(performance.now() - startTime),
        metadata: {
          toolName: effectiveTool,
          promptPreview: displayPrompt.slice(0, 250),
          persona,
          documentId: activeDoc?.id,
          documentName: activeDoc?.name,
          artifactLength: fullContent.length
        }
      });
      if (!isGuest) {
        trackProductEvent({
          action: 'tool_synthesis_completed',
          category: 'synthesis',
          label: effectiveTool,
          value: fullContent.length,
          toolType: effectiveTool,
          metadata: { persona, grounded: Boolean(isCurriculumEnabled && activeDoc) },
        });
      }

    } catch (err: any) {
      const errMessage = err?.message || 'Unable to synthesize right now. Please try again.';
      setMessages(prev => prev.map(m =>
        m.id === aiMsgId ? { ...m, content: `⚠️ ${errMessage}` } : m
      ));
      if (err?.code === 'STREAM_QUOTA_EXCEEDED' || err?.code === 'QUOTA_EXCEEDED') {
        void refreshQuotas();
      }
      logActivity({
        category: 'query_completion',
        action: `${getToolDisplayName(effectiveTool)} Failed`,
        summary: `Synthesis error: ${errMessage}`,
        status: 'failed',
        durationMs: Math.round(performance.now() - startTime),
        metadata: {
          toolName: effectiveTool,
          promptPreview: displayPrompt.slice(0, 250),
          errorMessage: errMessage
        }
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateRef = useRef(handleGenerate);
  handleGenerateRef.current = handleGenerate;

  useEffect(() => {
    if (!initialStarter?.prompt?.trim() || !canQuery || isGenerating) return;
    const starterKey = `${initialStarter.toolType || 'auto'}:${initialStarter.prompt.trim()}`;
    if (appliedStarterKeyRef.current === starterKey) return;
    appliedStarterKeyRef.current = starterKey;

    const targetTool: ToolType =
      initialStarter.toolType && isValidToolType(initialStarter.toolType)
        ? initialStarter.toolType
        : detectToolIntent(initialStarter.prompt).tool;

    setActiveTool(targetTool);
    onClearStarter?.();
    void handleGenerateRef.current(initialStarter.prompt.trim(), undefined, targetTool);
  }, [initialStarter, canQuery, isGenerating, onClearStarter]);

  const handleWorkflowTransition = () => {
    if (!workflowRecommendation || isGenerating) return;
    const rawArtifact = canvasContent.split('--- Workflow Recommendation')[0].trim();
    const MAX_HANDOFF_CHARS = 8000; // safe limit of ~2000 tokens
    const previousArtifact = rawArtifact.length > MAX_HANDOFF_CHARS
      ? rawArtifact.slice(0, MAX_HANDOFF_CHARS) + '\n\n[...truncated for context efficiency...]'
      : rawArtifact;
    const nextTool = workflowRecommendation.tool;
    const toolName = getToolDisplayName(nextTool);
    const previousToolName = getToolDisplayName(activeTool);
    setActiveTool(nextTool);
    void handleGenerate(`Based on the previous ${previousToolName}, synthesize a ${toolName}.`, previousArtifact, nextTool);
  };

  const cleanEnglishContent = canvasContent
    ? canvasContent.split('--- Workflow Recommendation')[0].trim()
    : '';
  const displayedContent =
    selectedLang === 'en'
      ? cleanEnglishContent
      : translations[selectedLang] || cleanEnglishContent;
  const isRtl = selectedLang !== 'en' && Boolean(translations[selectedLang]);
  const rtlFontClass =
    isRtl && selectedLang === 'ur'
      ? 'font-urdu artifact-rtl'
      : isRtl && selectedLang === 'sd'
        ? 'font-sindhi artifact-rtl'
        : '';

  const translateArtifactTo = useCallback(async (sourceText: string, lang: 'ur' | 'sd') => {
    setIsTranslating(true);
    setTranslatingLang(lang);
    setTranslationError(null);
    setQuotaUpgradePrompt(false);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) {
        throw new Error('Authentication session required to translate.');
      }

      const result = await translateContentStream({
        token,
        text: sourceText,
        targetLanguage: lang,
        onDraft: (draftText) => {
          setTranslations((prev) => ({
            ...prev,
            [lang]: draftText,
          }));
          setSelectedLang(lang);
        },
      });

      setTranslations((prev) => ({
        ...prev,
        [lang]: result.translatedText,
      }));
      if (result.quota) {
        setTranslationQuota(result.quota);
      }
      setSelectedLang(lang);
      trackProductEvent({
        action: 'artifact_translated',
        category: 'translation',
        label: lang,
        toolType: activeTool || 'master_plan',
      });
    } catch (err: any) {
      if (err instanceof TranslationQuotaError) {
        if (err.quota) setTranslationQuota(err.quota);
        setQuotaUpgradePrompt(err.quota?.period === 'month' || user.plan === SubscriptionPlan.FREE);
      }
      setTranslationError(err?.message || 'Translation failed. Please retry.');
    } finally {
      setIsTranslating(false);
      setTranslatingLang(null);
    }
  }, [user.plan, activeTool]);

  useEffect(() => {
    if (
      !isGenerating &&
      cleanEnglishContent &&
      selectedLang !== 'en' &&
      !translations[selectedLang] &&
      !isTranslating &&
      !translationError
    ) {
      translateArtifactTo(cleanEnglishContent, selectedLang);
    }
  }, [
    isGenerating,
    cleanEnglishContent,
    selectedLang,
    translations,
    isTranslating,
    translationError,
    translateArtifactTo,
  ]);

  const handleSelectLanguage = async (lang: ArtifactLanguage) => {
    if (isGenerating || isTranslating) return;
    setTranslationError(null);

    if (lang === 'en') {
      setSelectedLang('en');
      return;
    }

    if (isGuest) {
      setQuotaUpgradePrompt(true);
      setTranslationError('Urdu & Sindhi translations unlock with a free educator account.');
      return;
    }

    if (!cleanEnglishContent) {
      setSelectedLang(lang);
      return;
    }

    if (translations[lang]) {
      setSelectedLang(lang);
      return;
    }

    if (
      translationQuota &&
      !translationQuota.isDeveloper &&
      translationQuota.remaining !== null &&
      translationQuota.remaining <= 0
    ) {
      setQuotaUpgradePrompt(translationQuota.period === 'month');
      setTranslationError(
        translationQuota.period === 'day'
          ? `Daily translation limit reached (${translationQuota.used}/${translationQuota.limit} Urdu & Sindhi translations used today). Resets tomorrow (UTC).`
          : `Free plan translation limit reached (${translationQuota.used}/${translationQuota.limit} Urdu & Sindhi translations used this month). Upgrade for 5 translations/day.`
      );
      return;
    }

    await translateArtifactTo(cleanEnglishContent, lang);
  };

  const handleRichCopy = async () => {
    if (!displayedContent) return;
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const htmlContent = `<div dir="${isRtl ? 'rtl' : 'ltr'}">${markdownToHtml(displayedContent, isRtl ? 'rtl' : 'ltr')}</div>`;
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/plain': new Blob([displayedContent], { type: 'text/plain' }),
            'text/html': new Blob([htmlContent], { type: 'text/html' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(displayedContent);
      }
    } catch {
      await navigator.clipboard.writeText(displayedContent);
    }
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
    trackProductEvent({
      action: 'artifact_copied',
      category: 'export',
      label: selectedLang,
      toolType: activeTool || 'master_plan',
    });
  };

  const handleCreateShareLink = async () => {
    if (!displayedContent || isGenerating || isSharing) return;
    setShareError(null);
    setIsSharing(true);
    try {
      const token = await geminiService.getAuthToken();
      if (!token) {
        setShareError('Active session required to create a public share link.');
        return;
      }

      const toolUsed = activeTool || 'master_plan';
      const title = extractTitleFromMarkdown(displayedContent, getToolDisplayName(toolUsed));
      const res = await fetch('/api/share/create', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          content: displayedContent,
          contentType: toolUsed,
          metadata: {
            toolType: toolUsed,
            toolLabel: getToolDisplayName(toolUsed),
            language: selectedLang,
            documentName: activeDoc?.name,
            sharedBy: isGuest ? 'Guest Educator' : user.name,
          },
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || 'Could not create public share link.');
      }

      setShareResult({ shareId: data.shareId, url: data.url });
      setShareLinkCopied(false);
      try {
        await navigator.clipboard.writeText(data.url);
        setShareLinkCopied(true);
        setTimeout(() => setShareLinkCopied(false), 2500);
      } catch {
        // clipboard optional
      }

      if (!isGuest) {
        trackProductEvent({
          action: 'share_card_created',
          category: 'growth',
          label: toolUsed,
          toolType: toolUsed,
        });
      }
    } catch (err: any) {
      setShareError(err?.message || 'Unable to create public share link.');
    } finally {
      setIsSharing(false);
    }
  };

  const handleWhatsAppBrief = async () => {
    if (!displayedContent || isGenerating) return;
    const toolUsed = activeTool || 'master_plan';
    const brief = buildWhatsAppBrief({
      markdown: displayedContent,
      toolName: getToolDisplayName(toolUsed),
      documentName: activeDoc?.name,
      language: selectedLang,
      shareUrl: shareResult?.url,
    });

    let copied = false;
    try {
      await navigator.clipboard.writeText(brief);
      copied = true;
    } catch {
      copied = false;
    }

    setWhatsappBriefState({ brief, copied });
    if (!isGuest) {
      trackProductEvent({
        action: 'whatsapp_brief_prepared',
        category: 'export',
        label: selectedLang,
        toolType: toolUsed,
      });
    }
  };

  const handleDownload = async (format: 'docx' | 'pdf') => {
    if (!displayedContent || isGenerating || isTranslating || isExporting) return;
    setExportError(null);

    if (!isPro) {
      setShowUpgradeHint(true);
      return;
    }

    setIsExporting(format);
    try {
      const payload = {
        markdown: displayedContent,
        toolName: getToolDisplayName(activeTool || 'master_plan'),
        documentName: activeDoc?.name,
        userName: user.name,
        language: selectedLang,
      };
      if (format === 'docx') {
        await exportArtifactAsDocx(payload);
      } else {
        await exportArtifactAsPdf(payload);
      }
      if (!isGuest) {
        trackProductEvent({
          action: 'artifact_exported',
          category: 'export',
          label: `${format}_${selectedLang}`,
          toolType: activeTool || 'master_plan',
        });
      }
    } catch (err: any) {
      setExportError(err?.message || `Failed to export ${format.toUpperCase()} file.`);
    } finally {
      setIsExporting(null);
    }
  };

  const handleOpenEvidence = async () => {
    if (!cleanEnglishContent) return;
    setIsEvidenceOpen(true);
    setIsEvidenceLoading(true);
    setEvidenceError(null);
    try {
      const token = await geminiService.getAuthToken();
      if (!token) {
        setEvidenceError('Active session required to audit source alignment.');
        return;
      }
      const res = await fetch('/api/evidence', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          markdown: cleanEnglishContent,
          documentId: isCurriculumEnabled ? activeDoc?.id : null,
          targetOutcome: workflowSpec.targetOutcome || undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        throw new Error(data?.error || 'Could not retrieve alignment evidence.');
      }
      setEvidenceAudit(data as AlignmentAuditPayload);
    } catch (err: any) {
      setEvidenceError(err?.message || 'Unable to inspect source alignment right now.');
    } finally {
      setIsEvidenceLoading(false);
    }
  };

  const handleEditEvidenceMapping = (sloCode: string, sloText: string) => {
    const mappingNote = `${sloCode}${sloText ? `: ${sloText}` : ''}`;
    setWorkflowSpec((prev) => ({ ...prev, targetOutcome: mappingNote }));

    if (cleanEnglishContent) {
      const mappingHeader = `**Teacher-Confirmed Outcome Mapping:** \`${sloCode}\`${sloText ? ` — ${sloText}` : ''}`;
      const updated = cleanEnglishContent.includes('**Teacher-Confirmed Outcome Mapping:**')
        ? cleanEnglishContent.replace(/\*\*Teacher-Confirmed Outcome Mapping:\*\*[^\n]*/, mappingHeader)
        : `${mappingHeader}\n\n${cleanEnglishContent}`;
      setCanvasContent(updated);
      setTranslations({});
      setSelectedLang('en');
    }

    if (!isGuest) {
      trackProductEvent({
        action: 'alignment_mapping_edited',
        category: 'quality',
        label: sloCode,
        toolType: activeTool || 'master_plan',
      });
    }
    void handleOpenEvidence();
  };

  const handleSectionInlineUpdate = (updatedMarkdown: string, editedTitle: string) => {
    if (selectedLang === 'en') {
      setCanvasContent(updatedMarkdown);
      setTranslations({});
    } else {
      setTranslations((prev) => ({ ...prev, [selectedLang]: updatedMarkdown }));
    }
    if (!isGuest) {
      trackProductEvent({
        action: 'artifact_section_edited',
        category: 'quality',
        label: `${selectedLang}:${editedTitle.slice(0, 40)}`,
        toolType: activeTool || 'master_plan',
      });
    }
  };

  const handleRegenerateSingleSection = async (section: ArtifactSection, instruction: string) => {
    if (!canQuery || isGenerating || regeneratingSectionId) return;
    setRegeneratingSectionId(section.id);
    setExportError(null);
    try {
      const sourceDoc = selectedLang === 'en' ? cleanEnglishContent : displayedContent;
      const langNotice =
        selectedLang === 'ur'
          ? 'Write the revised section in natural academic Urdu (RTL).'
          : selectedLang === 'sd'
            ? 'Write the revised section in natural academic Sindhi (RTL).'
            : 'Write the revised section in clear English.';

      const regenPrompt = [
        `Regenerate ONLY the section titled "${section.title}" from the classroom artifact below.`,
        instruction ? `Teacher refinement instruction: ${instruction}` : 'Improve classroom clarity, practicality, and alignment while preserving the overall lesson flow.',
        langNotice,
        'Return ONLY the updated body Markdown for this single section (do NOT repeat the section heading line or other sections).',
        '',
        'Current section body:',
        section.body.slice(0, 2200),
        '',
        'Surrounding lesson context (summary):',
        sourceDoc.slice(0, 2600),
      ].join('\n');

      let regeneratedBody = '';
      const stream = geminiService.chatWithDocumentStream(
        regenPrompt,
        {},
        [],
        brain,
        user,
        isCurriculumEnabled ? activeDoc?.id : undefined
      );
      for await (const chunk of stream) {
        if (chunk) regeneratedBody += chunk;
      }

      const cleanedBody = regeneratedBody
        .replace(/^#{2,4}\s+[^\n]+\n+/, '')
        .trim();

      if (cleanedBody) {
        const updatedMarkdown = replaceArtifactSection(sourceDoc, section.id, cleanedBody);
        if (selectedLang === 'en') {
          setCanvasContent(updatedMarkdown);
          setTranslations({});
        } else {
          setTranslations((prev) => ({ ...prev, [selectedLang]: updatedMarkdown }));
        }
        onQuery();
        if (!isGuest) {
          trackProductEvent({
            action: 'artifact_section_regenerated',
            category: 'quality',
            label: `${selectedLang}:${section.title.slice(0, 40)}`,
            toolType: activeTool || 'master_plan',
          });
        }
      }
    } catch (err: any) {
      setExportError(err?.message || 'Unable to regenerate that section right now.');
    } finally {
      setRegeneratingSectionId(null);
    }
  };

  const handleApplyTeachabilityFix = (finding: TeachabilityFinding) => {
    if (!finding.fixPrompt || isGenerating) return;
    if (!isGuest) {
      trackProductEvent({
        action: 'teachability_fix_applied',
        category: 'quality',
        label: finding.id,
        toolType: activeTool || 'master_plan',
      });
    }
    const baseArtifact = cleanEnglishContent.slice(0, 7500);
    void handleGenerate(finding.fixPrompt, baseArtifact, activeTool || 'master_plan');
  };

  const handlePrint = () => {
    if (!isPro) {
      setShowUpgradeHint(true);
      return;
    }
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const toolDefinitions: { id: ToolType | 'chat', name: string, icon: any, desc: string, color: string, iconColor: string }[] = [
    { id: 'master_plan', name: 'Master Plan', icon: BookOpen, desc: 'Architecture of Instruction (5E, Madeline Hunter, UbD)', color: 'bg-indigo-600', iconColor: 'text-white' },
    { id: 'differentiated_worksheets', name: 'Three-Tier Worksheets', icon: FileSpreadsheet, desc: 'One-click Support, Core & Challenge printable student handouts + Answer Key from a single SLO', color: 'bg-teal-600', iconColor: 'text-white' },
    { id: 'neural_quiz', name: 'Neural Quiz', icon: ClipboardCheck, desc: 'Standards-Aligned Assessment (MCQ, CRQ, Bloom Scaling)', color: 'bg-emerald-600', iconColor: 'text-white' },
    { id: 'fidelity_rubric', name: 'Fidelity Rubric', icon: Layers, desc: 'Criterion-Based Assessment (Observable, Measurable Descriptors)', color: 'bg-amber-600', iconColor: 'text-white' },
    { id: 'audit_tagger', name: 'Audit Tagger', icon: SearchCode, desc: 'SLO Logic Mapping (Curriculum Analysis, DOK, Gap ID)', color: 'bg-cyan-600', iconColor: 'text-white' },
    { id: 'stream_project', name: 'STREAM Project Generator', icon: Compass, desc: 'Turn everyday materials & item lists into safe, maker-ready educational projects with automated safety & sensitivity filtering', color: 'bg-purple-600', iconColor: 'text-white' },
    { id: 'chat', name: 'Neural Chat', icon: BrainCircuit, desc: 'Conversational Pedagogical Assistant (General Q&A, Brainstorming)', color: 'bg-rose-600', iconColor: 'text-white' },
  ];

  if (!activeTool) {
    return (
      <div className="max-w-5xl mx-auto w-full pt-4 sm:pt-8 pb-20 px-2 sm:px-4 md:px-6 animate-in fade-in duration-500 relative z-10 text-left">
        <div className={`fixed inset-y-0 right-0 w-[min(20rem,calc(100vw-1rem))] bg-white dark:bg-slate-900 shadow-2xl z-[200] transform transition-transform duration-500 border-l border-slate-200 dark:border-slate-800 ${isSliderOpen ? 'translate-x-0' : 'translate-x-full'}`}>
           <div className="p-6 sm:p-8 flex flex-col h-full">
              <div className="flex items-center justify-between mb-6 sm:mb-8">
                 <div className="flex items-center gap-3">
                    <Library size={20} className="text-indigo-600 dark:text-indigo-400" />
                    <h3 className="font-black text-xs uppercase tracking-widest text-slate-900 dark:text-slate-100">Vault Selection</h3>
                 </div>
                 <button onClick={() => setIsSliderOpen(false)} aria-label="Close Vault Library" className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all"><X size={20}/></button>
              </div>
              <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar pr-2">
                 {localDocs.map(doc => (
                   <button key={doc.id} onClick={() => toggleDocContext(doc.id)} className={`w-full text-left p-5 rounded-2xl border transition-all flex flex-col gap-1.5 ${doc.isSelected ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg' : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'}`}>
                     <span className={`text-[10px] font-black uppercase tracking-widest ${doc.isSelected ? 'text-indigo-100' : 'text-slate-600 dark:text-slate-400'}`}>Standard Node</span>
                     <p className={`font-bold text-sm truncate ${doc.isSelected ? 'text-white' : 'text-slate-900 dark:text-slate-100'}`}>{doc.name}</p>
                     <p className={`text-[11px] font-medium uppercase tracking-tight ${doc.isSelected ? 'text-indigo-100' : 'text-slate-600 dark:text-slate-300'}`}>{doc.authority} • {doc.subject}</p>
                   </button>
                 ))}
              </div>
           </div>
        </div>
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 sm:gap-8 mb-8 sm:mb-12">
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <div className="p-3.5 sm:p-4 bg-indigo-600 rounded-2xl sm:rounded-[2rem] text-white shadow-2xl shrink-0"><Zap size={28} /></div>
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl md:text-5xl font-black text-slate-900 dark:text-slate-100 tracking-tighter uppercase">Synthesis Hub</h1>
              <div className="text-slate-600 dark:text-slate-300 font-medium text-xs md:text-base mt-1 flex items-center gap-2 min-w-0">
                {isCurriculumEnabled && activeDoc ? <><ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" /><span className="truncate">Context Linked: <span className="text-slate-900 dark:text-slate-100 font-bold">{activeDoc.name}</span></span></> : <><Globe size={14} className="shrink-0" /><span className="truncate">English, اردو (Urdu) &amp; سنڌي (Sindhi) Ready</span></>}
              </div>
            </div>
          </div>
          
          <div className="bg-white dark:bg-slate-900 p-2 rounded-[2rem] border border-slate-200 dark:border-slate-800 shadow-lg flex items-center gap-2 self-start md:self-auto no-print shrink-0">
            <button onClick={() => setIsCurriculumEnabled(!isCurriculumEnabled)} className={`min-h-[44px] flex items-center gap-3 px-5 py-2.5 rounded-full transition-all border ${isCurriculumEnabled ? 'bg-indigo-600 border-indigo-400 text-white shadow-lg' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'}`}><BookMarked size={16} /><div className="text-left"><p className="text-[9px] font-black uppercase leading-none mb-0.5 tracking-widest">Vault</p><p className="text-[11px] font-bold">Curriculum</p></div></button>
            <button onClick={() => setIsSliderOpen(true)} className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full transition-all shadow-inner ${isSliderOpen ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'}`} aria-label="Open Vault Library"><Library size={20} /></button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-8 no-print">
          {toolDefinitions.map((tool) => (
            <button key={tool.id} onClick={() => {
              if (tool.id === 'chat') {
                onViewChange?.('chat');
              } else {
                setActiveTool(tool.id as ToolType);
                setMessages([]);
                setCanvasContent('');
                setWorkflowRecommendation(null);
                setSelectedLang('en');
                setTranslations({});
                setTranslationError(null);
                setExportError(null);
                setShowUpgradeHint(false);
                setShareResult(null);
                setShareError(null);
                setShareLinkCopied(false);
                setWhatsappBriefState(null);
              }
            }} className={`p-6 sm:p-9 rounded-3xl sm:rounded-[3rem] border transition-all text-left flex flex-col gap-5 group bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-500 hover:shadow-xl`}>
              <div className={`w-12 h-12 sm:w-14 sm:h-14 ${tool.color} rounded-2xl flex items-center justify-center ${tool.iconColor} shadow-lg`}><tool.icon size={26} /></div>
              <div>
                <h3 className="font-black text-xl sm:text-2xl text-slate-900 dark:text-slate-100 uppercase tracking-tight">{tool.name}</h3>
                <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base mt-2 font-medium leading-relaxed">{tool.desc}</p>
              </div>
              <div className="flex items-center justify-between mt-auto">
                 <span className="text-[10px] font-black uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400 flex items-center gap-1"><Sparkles size={10} /> Specialized Neural Tool</span>
                 <ArrowRight size={22} className="text-indigo-600 dark:text-indigo-400 transition-transform group-hover:translate-x-1" />
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-120px)] lg:h-[calc(100vh-64px)] bg-slate-50 dark:bg-slate-950 relative overflow-hidden print:h-auto print:overflow-visible">
      {/* Vault Selection Slider accessible from both Hub and Tool Workspace */}
      <div className={`fixed inset-y-0 right-0 w-[min(20rem,calc(100vw-1rem))] bg-white dark:bg-slate-900 shadow-2xl z-[200] transform transition-transform duration-500 border-l border-slate-200 dark:border-slate-800 no-print ${isSliderOpen ? 'translate-x-0' : 'translate-x-full'}`}>
         <div className="p-6 sm:p-8 flex flex-col h-full">
            <div className="flex items-center justify-between mb-6 sm:mb-8">
               <div className="flex items-center gap-3">
                  <Library size={20} className="text-indigo-600 dark:text-indigo-400" />
                  <h3 className="font-black text-xs uppercase tracking-widest text-slate-900 dark:text-slate-100">Vault Selection</h3>
               </div>
               <button onClick={() => setIsSliderOpen(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-all" aria-label="Close Vault Slider"><X size={20}/></button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 custom-scrollbar pr-2">
               {localDocs.map(doc => (
                 <button key={doc.id} onClick={() => toggleDocContext(doc.id)} disabled={isSwitchingContext} className={`w-full text-left p-5 rounded-2xl border transition-all flex flex-col gap-1.5 ${doc.isSelected ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg' : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'}`}>
                   <span className={`text-[10px] font-black uppercase tracking-widest ${doc.isSelected ? 'text-indigo-100' : 'text-slate-600 dark:text-slate-400'}`}>Standard Node</span>
                   <p className={`font-bold text-sm truncate ${doc.isSelected ? 'text-white' : 'text-slate-900 dark:text-slate-100'}`}>{doc.name}</p>
                   <p className={`text-[11px] font-medium uppercase tracking-tight ${doc.isSelected ? 'text-indigo-100' : 'text-slate-600 dark:text-slate-300'}`}>{doc.authority} • {doc.subject}</p>
                 </button>
               ))}
               {localDocs.length === 0 && (
                 <p className="text-xs text-slate-500 dark:text-slate-400 italic">No ready curriculum documents in your Library yet.</p>
               )}
            </div>
         </div>
      </div>

      <div className="flex md:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 gap-2 no-print">
        <button
          type="button"
          onClick={() => setMobileActiveTab('logs')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            mobileActiveTab === 'logs'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          Prompt &amp; Logs
        </button>
        <button
          type="button"
          onClick={() => setMobileActiveTab('artifact')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition-all ${
            mobileActiveTab === 'artifact'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          Artifact &amp; Translate
        </button>
      </div>
      <div className="flex-1 flex overflow-hidden print:block print:overflow-visible">
        <div className={`flex flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 transition-all duration-300 no-print ${mobileActiveTab === 'artifact' ? 'hidden md:flex' : 'flex'} w-full md:w-[380px] shrink-0`}>
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900">
             <div className="flex items-center gap-3">
               <button onClick={() => {setActiveTool(null); setMessages([]); setCanvasContent(''); setSelectedLang('en'); setTranslations({}); setTranslationError(null); setExportError(null); setShowUpgradeHint(false); setStreamPhoto(null); setStreamPhotoError(null);}} className="p-2 -ml-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 transition-all" aria-label="Back to tool hub"><ChevronLeft size={22}/></button>
               <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-widest">{getToolDisplayName(activeTool)}</span>
             </div>
             <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button onClick={() => setPersona('architect')} title="Instructional Architect" className={`p-1.5 rounded-lg ${persona === 'architect' ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}><PenTool size={14}/></button>
                <button onClick={() => setPersona('creative')} title="Creative Designer" className={`p-1.5 rounded-lg ${persona === 'creative' ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-300 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}><Compass size={14}/></button>
                <button onClick={() => setPersona('auditor')} title="Curriculum Auditor" className={`p-1.5 rounded-lg ${persona === 'auditor' ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-300 shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}><SearchCode size={14}/></button>
             </div>
          </div>
          <div ref={scrollRef} className="flex-1 overflow-y-auto custom-scrollbar py-6 space-y-2">
            {messages.map((m, idx) => (
              <MessageItem
                key={m.id}
                id={m.id}
                role={m.role}
                content={m.content}
                timestamp={m.timestamp}
                metadata={m.metadata}
                isStreaming={isGenerating && idx === messages.length - 1}
              />
            ))}
          </div>
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
            {isStreamTool && (
              <div className="p-3 rounded-2xl bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/50 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-purple-800 dark:text-purple-200 flex items-center gap-1.5">
                    <ShieldCheck size={13} className="text-purple-600 dark:text-purple-400" />
                    STREAM Materials &amp; Photo Guard
                  </span>
                  {streamQuota && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300 tabular-nums">
                      {streamQuota.isDeveloper
                        ? 'Dev Unlimited'
                        : isGuest
                          ? 'Free Account Only'
                          : `${streamQuota.remaining}/${streamQuota.limit} today`}
                    </span>
                  )}
                </div>

                {isGuest ? (
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-purple-900 dark:text-purple-200">
                    <span>Create a free account for 1 STREAM project/day with materials photo safety screening.</span>
                    <button
                      type="button"
                      onClick={() => onUpgradeFromGuest?.()}
                      className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold uppercase text-[10px] whitespace-nowrap shrink-0"
                    >
                      Sign Up Free
                    </button>
                  </div>
                ) : (
                  <>
                    <textarea
                      value={streamMaterials}
                      onChange={(e) => setStreamMaterials(e.target.value)}
                      disabled={isGenerating || streamQuotaBlocked}
                      rows={2}
                      placeholder="List available classroom/home items (e.g., cardboard tubes, plastic bottles, LEDs, rubber bands)..."
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800/60 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-purple-500 resize-none"
                    />

                    {streamSafetyPreview?.hadHazards && (
                      <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-1.5">
                        <ShieldAlert size={14} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <span>
                          Safety Filter Active: {streamSafetyPreview.replacements.map(r => `${r.category} → ${r.replacement}`).join(', ')}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <input
                        ref={streamFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          handleSelectStreamPhoto(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={isGenerating || streamQuotaBlocked}
                        onClick={() => streamFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 text-[11px] font-bold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/60 disabled:opacity-50"
                      >
                        <ImageIcon size={13} />
                        {streamPhoto ? 'Change Photo' : 'Attach Materials Photo'}
                      </button>

                      {streamPhoto && (
                        <div className="flex items-center gap-2 min-w-0">
                          <img src={streamPhoto.previewUrl} alt="Selected STREAM materials" className="w-8 h-8 rounded-lg object-cover border border-purple-300 dark:border-purple-700" />
                          <span className="text-[10px] text-slate-600 dark:text-slate-300 truncate max-w-[100px]">{streamPhoto.name}</span>
                          <button
                            type="button"
                            onClick={() => setStreamPhoto(null)}
                            className="p-1 text-slate-500 hover:text-rose-600"
                            aria-label="Remove attached photo"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      )}
                    </div>

                    {streamPhotoError && (
                      <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">{streamPhotoError}</p>
                    )}

                    {streamQuotaBlocked && streamQuota && (
                      <div className="px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                        Daily STREAM limit reached ({streamQuota.used}/{streamQuota.limit} today). Resets tomorrow (UTC); other pedagogical tools remain active.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {activeTool === 'differentiated_worksheets' && messages.length === 0 && !isGenerating && (
              <div className="p-3 rounded-2xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/50 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-teal-800 dark:text-teal-200 flex items-center gap-1.5">
                    <FileSpreadsheet size={13} className="text-teal-600 dark:text-teal-400" />
                    Support + Core + Challenge + Answer Key
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    'Grade 5 Fractions: Equivalent fractions and comparing unlike denominators',
                    'Grade 8 Science: Balanced vs. unbalanced forces and Newton’s Second Law',
                    'Grade 6 English: Identifying main idea, supporting evidence, and tone',
                  ].map((samplePrompt) => (
                    <button
                      key={samplePrompt}
                      type="button"
                      disabled={!canQuery}
                      onClick={() => handleGenerate(samplePrompt)}
                      className="text-left px-2.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-teal-200/80 dark:border-teal-800/60 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors disabled:opacity-50"
                    >
                      {samplePrompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!isStreamTool && (
              <LessonWorkflowPanel
                spec={workflowSpec}
                onChange={setWorkflowSpec}
                disabled={isGenerating}
              />
            )}

            {!canQuery && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-[11px] font-semibold flex items-center justify-between gap-2">
                <span>
                  {isGuest
                    ? `Guest preview limit reached (${user.queriesUsed}/${user.queriesLimit}). Create a free account for 12 runs/day.`
                    : `Daily free synthesis limit reached (${user.queriesUsed}/${user.queriesLimit}). Resets tomorrow (UTC).`}
                </span>
                <button
                  type="button"
                  onClick={() => (isGuest && onUpgradeFromGuest ? onUpgradeFromGuest() : onViewChange?.('pricing'))}
                  className="text-indigo-700 dark:text-indigo-300 font-bold underline whitespace-nowrap"
                >
                  {isGuest ? 'Create Free Account' : 'Upcoming Plans'}
                </button>
              </div>
            )}
            <ChatInput
              onSend={handleGenerate}
              isLoading={isGenerating}
              disabled={!canQuery || streamQuotaBlocked}
              placeholder={isStreamTool ? 'Grade level or STEM/art focus (optional if materials/photo added)...' : `Describe topic or refine ${getToolDisplayName(activeTool)}...`}
              onAttachClick={isStreamTool ? () => streamFileInputRef.current?.click() : () => setIsSliderOpen(true)}
              attachTitle={isStreamTool ? 'Attach materials photo (PNG/JPEG/WEBP)' : 'Select curriculum document'}
              allowEmptyWithAttachment={isStreamTool && (streamMaterials.trim().length > 0 || Boolean(streamPhoto))}
            />
          </div>
        </div>

        <div className={`flex-1 min-w-0 flex flex-col bg-slate-50/70 dark:bg-slate-950 transition-all duration-300 ${mobileActiveTab === 'logs' ? 'hidden md:flex' : 'flex'} overflow-hidden print:block print:overflow-visible`}>
           <div className="px-4 md:px-8 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900 z-10 no-print">
              <div className="flex items-center gap-3 min-w-0">
                <BlinkingRobot size="sm" isThinking={isGenerating} />
                <span className="text-[10px] md:text-xs font-black uppercase tracking-widest text-slate-900 dark:text-slate-100 whitespace-nowrap">Neural Artifact Node</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Output language"
                  className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 shrink-0"
                >
                  <span className="px-2 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1" title="Google Translate (Urdu & Sindhi)">
                    {isTranslating ? <Loader2 size={13} className="animate-spin text-indigo-600 dark:text-indigo-400" /> : <Languages size={13} />}
                    <span className="text-[10px] font-bold uppercase tracking-wider hidden xl:inline">Translate</span>
                  </span>
                  {(
                    [
                      { id: 'en', label: 'English' },
                      { id: 'ur', label: 'اردو (Urdu)' },
                      { id: 'sd', label: 'سنڌي (Sindhi)' },
                    ] as const
                  ).map((langOpt) => {
                    const active = selectedLang === langOpt.id;
                    return (
                      <button
                        key={langOpt.id}
                        type="button"
                        disabled={isGenerating || isTranslating}
                        onClick={() => handleSelectLanguage(langOpt.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap shrink-0 disabled:opacity-50 ${
                          active
                            ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-sm'
                            : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {langOpt.label}
                      </button>
                    );
                  })}
                </div>

                {translationQuota && (
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wide whitespace-nowrap shrink-0 border ${
                      translationQuota.isDeveloper
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-700/50 text-amber-800 dark:text-amber-300'
                        : (translationQuota.remaining ?? 0) <= 0
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/50 text-rose-700 dark:text-rose-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {translationQuota.isDeveloper
                      ? 'Dev Unlimited'
                      : `${translationQuota.remaining}/${translationQuota.limit} left ${translationQuota.period === 'day' ? 'today' : 'this month'}`}
                  </span>
                )}

                {workflowRecommendation && !isGenerating && (
                  <button onClick={handleWorkflowTransition} className="px-3.5 py-2 bg-indigo-600 text-white hover:bg-indigo-700 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest shadow-sm whitespace-nowrap shrink-0">
                    <ArrowRightCircle size={14}/> Next: {getToolDisplayName(workflowRecommendation.tool)}
                  </button>
                )}

                <button
                  type="button"
                  disabled={!cleanEnglishContent || isGenerating}
                  onClick={handleOpenEvidence}
                  title="Inspect source excerpts, page references, and edit curriculum alignment mapping"
                  className="px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-500 text-slate-800 dark:text-slate-100 disabled:opacity-40"
                >
                  <FileSearch size={14} className="text-indigo-600 dark:text-indigo-400" />
                  Show Evidence
                </button>

                <button
                  type="button"
                  disabled={!displayedContent || isGenerating}
                  onClick={() => setIsSectionEditMode((prev) => !prev)}
                  title="Edit individual sections inline, regenerate one section, or report a section issue"
                  className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 border disabled:opacity-40 ${
                    isSectionEditMode
                      ? 'bg-indigo-600 border-indigo-500 text-white shadow-sm'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-indigo-500 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  <Edit3 size={14} />
                  {isSectionEditMode ? 'Done Editing' : 'Edit Sections'}
                </button>

                <button
                  type="button"
                  disabled={!displayedContent || isGenerating}
                  onClick={handleWhatsAppBrief}
                  title="Copy crisp parent/teacher WhatsApp brief and open WhatsApp send link"
                  className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 border disabled:opacity-40 ${
                    whatsappBriefState
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'border-emerald-300 dark:border-emerald-700/70 bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                  }`}
                >
                  <MessageCircle size={14} />
                  WhatsApp Brief
                </button>

                <button
                  type="button"
                  disabled={!displayedContent || isGenerating || isSharing}
                  onClick={handleCreateShareLink}
                  title="Publish a public Clone This Plan link"
                  className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 border disabled:opacity-40 ${
                    shareResult
                      ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                      : 'border-indigo-200 dark:border-indigo-700/70 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-800 dark:text-indigo-300'
                  }`}
                >
                  {isSharing ? <Loader2 size={14} className="animate-spin" /> : <Share2 size={14} />}
                  {shareResult ? 'Shared Link' : 'Share Link'}
                </button>

                <button
                  type="button"
                  disabled={!displayedContent}
                  onClick={handleRichCopy}
                  className={`px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 border disabled:opacity-40 ${
                    copySuccess
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {copySuccess ? <Check size={14}/> : <Copy size={14}/>}
                  {copySuccess ? 'Copied' : selectedLang === 'en' ? 'Copy Text' : selectedLang === 'ur' ? 'Copy Urdu' : 'Copy Sindhi'}
                </button>

                <button
                  type="button"
                  disabled={!displayedContent || isGenerating || isTranslating || isExporting !== null}
                  onClick={() => handleDownload('docx')}
                  title={isPro ? 'Download as Word (.docx)' : 'Paid feature: Upgrade to download DOCX'}
                  className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 border disabled:opacity-40 ${
                    isPro
                      ? 'border-indigo-200 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400 dark:hover:border-amber-500/50'
                  }`}
                >
                  {isExporting === 'docx' ? <Loader2 size={14} className="animate-spin" /> : isPro ? <FileDown size={14} /> : <Lock size={13} className="text-amber-600 dark:text-amber-400" />}
                  DOCX
                </button>

                <button
                  type="button"
                  disabled={!displayedContent || isGenerating || isTranslating || isExporting !== null}
                  onClick={() => handleDownload('pdf')}
                  title={isPro ? 'Download as PDF (.pdf)' : 'Paid feature: Upgrade to download PDF'}
                  className={`px-3 py-2 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 border disabled:opacity-40 ${
                    isPro
                      ? 'border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400 dark:hover:border-amber-500/50'
                  }`}
                >
                  {isExporting === 'pdf' ? <Loader2 size={14} className="animate-spin" /> : isPro ? <Download size={14} /> : <Lock size={13} className="text-amber-600 dark:text-amber-400" />}
                  PDF
                </button>

                {isPro && (
                  <button
                    type="button"
                    disabled={!displayedContent || isGenerating || isTranslating}
                    onClick={handlePrint}
                    className="px-3 py-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl transition-all flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    <Printer size={14}/> Print
                  </button>
                )}
              </div>
           </div>

            {(translationError || exportError || shareError || showUpgradeHint) && (
             <div className="px-4 md:px-8 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs no-print">
               {showUpgradeHint ? (
                   <>
                     <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium">
                       <Lock size={14} className="text-amber-600 dark:text-amber-400 shrink-0" />
                       <span>
                         {isGuest
                           ? 'Guest Preview supports English copy & paste. Create a free educator account to save curriculum assets and unlock Pro DOCX/PDF exports.'
                           : 'Free users can copy & paste translated Urdu/Sindhi content anytime. Paid plans (~$9/mo USD) with DOCX & PDF downloads will be available soon.'}
                       </span>
                     </div>
                     <div className="flex items-center gap-2 shrink-0">
                       <button
                         type="button"
                         onClick={() => (isGuest && onUpgradeFromGuest ? onUpgradeFromGuest() : onViewChange?.('pricing'))}
                         className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-black uppercase tracking-widest whitespace-nowrap"
                       >
                         {isGuest ? 'Create Free Account' : 'View Upcoming Plans'}
                       </button>
                       <button
                         type="button"
                         onClick={() => setShowUpgradeHint(false)}
                         className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                         aria-label="Dismiss upgrade message"
                       >
                         <X size={14} />
                       </button>
                     </div>
                   </>
                 ) : (
                   <>
                     <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-medium">
                       <AlertCircle size={14} className="shrink-0" />
                       <span>{translationError || exportError || shareError}</span>
                     </div>
                     <div className="flex items-center gap-2 shrink-0">
                       {quotaUpgradePrompt && (
                         <button
                           type="button"
                           onClick={() => (isGuest && onUpgradeFromGuest ? onUpgradeFromGuest() : onViewChange?.('pricing'))}
                           className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[10px] font-black uppercase tracking-widest whitespace-nowrap"
                         >
                           {isGuest ? 'Create Free Account' : 'Upcoming Plans'}
                         </button>
                       )}
                     <button
                       type="button"
                       onClick={() => { setTranslationError(null); setExportError(null); setShareError(null); setQuotaUpgradePrompt(false); }}
                       className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                       aria-label="Dismiss error"
                     >
                       <X size={14} />
                     </button>
                   </div>
                 </>
               )}
             </div>
           )}

           {(shareResult || whatsappBriefState) && (
             <div className="px-4 md:px-8 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 flex flex-col gap-2 text-xs no-print">
               {shareResult && (
                 <div className="flex flex-wrap items-center justify-between gap-2.5">
                   <div className="flex items-center gap-2 min-w-0">
                     <Share2 size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                     <span className="font-bold text-slate-800 dark:text-slate-200 shrink-0">
                       Public Clone Link Ready:
                     </span>
                     <span className="font-mono text-[11px] text-indigo-700 dark:text-indigo-300 truncate max-w-[260px] sm:max-w-md">
                       {shareResult.url}
                     </span>
                   </div>
                   <div className="flex items-center gap-2 shrink-0">
                     <button
                       type="button"
                       onClick={async () => {
                         try {
                           await navigator.clipboard.writeText(shareResult.url);
                           setShareLinkCopied(true);
                           setTimeout(() => setShareLinkCopied(false), 2200);
                         } catch {
                           // ignore
                         }
                       }}
                       className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold text-[11px] inline-flex items-center gap-1"
                     >
                       {shareLinkCopied ? <Check size={12} /> : <Copy size={12} />}
                       {shareLinkCopied ? 'Copied' : 'Copy URL'}
                     </button>
                     <a
                       href={shareResult.url}
                       target="_blank"
                       rel="noopener noreferrer"
                       className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] inline-flex items-center gap-1"
                     >
                       Open Public Card
                       <ArrowUpRight size={12} />
                     </a>
                     <button
                       type="button"
                       onClick={() => setShareResult(null)}
                       className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                       aria-label="Close share bar"
                     >
                       <X size={14} />
                     </button>
                   </div>
                 </div>
               )}

               {whatsappBriefState && (
                 <div className="flex flex-wrap items-center justify-between gap-2.5">
                   <div className="flex items-center gap-2 min-w-0">
                     <MessageCircle size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                     <span className="font-bold text-slate-800 dark:text-slate-200">
                       {whatsappBriefState.copied
                         ? 'WhatsApp Brief copied to clipboard!'
                         : 'WhatsApp Brief ready to send.'}
                     </span>
                   </div>
                   <div className="flex items-center gap-2 shrink-0">
                     <button
                       type="button"
                       onClick={async () => {
                         try {
                           await navigator.clipboard.writeText(whatsappBriefState.brief);
                           setWhatsappBriefState((prev) => (prev ? { ...prev, copied: true } : prev));
                         } catch {
                           // ignore
                         }
                       }}
                       className="px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] inline-flex items-center gap-1"
                     >
                       <Copy size={12} />
                       Copy Brief
                     </button>
                     <a
                       href={buildWhatsAppShareHref(whatsappBriefState.brief)}
                       target="_blank"
                       rel="noopener noreferrer"
                       className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1"
                     >
                       Send on WhatsApp
                       <ArrowUpRight size={12} />
                     </a>
                     <button
                       type="button"
                       onClick={() => setWhatsappBriefState(null)}
                       className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                       aria-label="Close WhatsApp brief bar"
                     >
                       <X size={14} />
                     </button>
                   </div>
                 </div>
               )}
             </div>
           )}
           
           <div className="flex-1 overflow-y-auto custom-scrollbar p-4 md:p-12 lg:p-20 bg-slate-100/60 dark:bg-slate-950 print:p-0 print:overflow-visible">
              {/* Print zone - hidden on screen, visible only when printing */}
              <div id="pm-print-zone" dir={isRtl ? 'rtl' : 'ltr'} className={`hidden ${rtlFontClass}`}>
                <table className="pm-print-container">
                  <thead>
                    <tr>
                      <td>
                        <div className="pm-print-header" dir="ltr">
                          <div>
                            <div style={{ fontSize: '18pt', fontWeight: 900, textTransform: 'uppercase', color: '#1e3a5f' }}>Pedagogy Master AI</div>
                            <div style={{ fontSize: '10pt', color: '#64748b', marginTop: '2pt' }}>{getToolDisplayName(activeTool || 'master_plan')} &bull; {activeDoc ? activeDoc.name : 'General Mode'}</div>
                          </div>
                          <div style={{ textAlign: 'right', fontSize: '9pt', color: '#94a3b8' }}>
                            <div style={{ fontWeight: 700, color: '#475569' }}>{user.name}</div>
                            <div>pedagogy-master.vercel.app</div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <div dangerouslySetInnerHTML={{ __html: markdownToHtml(displayedContent, isRtl ? 'rtl' : 'ltr') }} />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 p-6 md:p-16 lg:p-20 rounded-[3rem] shadow-2xl border border-slate-200 dark:border-slate-800 min-h-full print:shadow-none print:border-none print:rounded-none print:p-0 relative">
                {isTranslating && (
                  <div className="mb-6 px-4 py-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/50 flex items-center gap-3 text-xs font-semibold text-indigo-800 dark:text-indigo-200 no-print">
                    <Loader2 size={16} className="animate-spin shrink-0" />
                    <span>
                      {translatingLang === 'sd'
                        ? 'Translating & verifying Sindhi academic accuracy with contextual QA...'
                        : 'Translating artifact with Google Translate...'}
                    </span>
                  </div>
                )}
                {displayedContent ? (
                  <>
                    {!isGenerating && (
                      <TeachabilityCheckPanel
                        markdown={cleanEnglishContent}
                        declaredDuration={workflowSpec.durationMinutes}
                        declaredMaterials={workflowSpec.availableMaterials}
                        targetOutcome={workflowSpec.targetOutcome}
                        hasGroundedDocument={Boolean(isCurriculumEnabled && activeDoc)}
                        isBusy={isGenerating || Boolean(regeneratingSectionId)}
                        onApplyFix={handleApplyTeachabilityFix}
                        onDismissFinding={(findingId) => {
                          if (!isGuest) {
                            trackProductEvent({
                              action: 'teachability_check_dismissed',
                              category: 'quality',
                              label: findingId,
                              toolType: activeTool || 'master_plan',
                            });
                          }
                        }}
                      />
                    )}
                    {isSectionEditMode && !isGenerating ? (
                      <SectionEditorList
                        markdown={displayedContent}
                        isRtl={isRtl}
                        rtlFontClass={rtlFontClass}
                        toolType={activeTool || 'master_plan'}
                        language={selectedLang}
                        isBusy={isGenerating || isTranslating || Boolean(regeneratingSectionId)}
                        canRegenerate={canQuery}
                        regeneratingSectionId={regeneratingSectionId}
                        onUpdateMarkdown={handleSectionInlineUpdate}
                        onRegenerateSection={handleRegenerateSingleSection}
                      />
                    ) : (
                      <div
                        dir={isRtl ? 'rtl' : 'ltr'}
                        className={`prose pm-prose max-w-full text-sm md:text-base leading-relaxed animate-in fade-in duration-500 ${rtlFontClass}`}
                        dangerouslySetInnerHTML={{ __html: markdownToHtml(displayedContent, isRtl ? 'rtl' : 'ltr') }}
                      />
                    )}
                    {!isGenerating && !isGuest && (
                      <MicroFeedbackBar
                        key={`${activeTool}-${cleanEnglishContent.length}`}
                        toolType={activeTool || 'master_plan'}
                        language={selectedLang}
                        targetType="artifact"
                        preview={cleanEnglishContent.slice(0, 120)}
                      />
                    )}
                  </>
                ) : isGenerating ? (
                  <div className="flex flex-col items-center justify-center h-full py-32 text-center no-print space-y-5 animate-in fade-in">
                    <BlinkingRobot size="lg" isThinking />
                    <div className="space-y-1.5">
                      <h2 className="text-sm font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-widest">Synthesizing Artifact</h2>
                      <p className="text-xs text-slate-600 dark:text-slate-300">Streaming high-speed pedagogical structure...</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center h-full py-32 text-center no-print">
                    <div className="mb-6"><BlinkingRobot size="lg" /></div>
                    <h2 className="text-base font-black text-slate-700 dark:text-slate-200 uppercase tracking-widest">Ready to Synthesize</h2>
                    <p className="mt-3 max-w-md text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      Set your classroom context on the left (or skip unknowns to view explicit defaults), then generate. Switch output between <span className="font-semibold text-slate-900 dark:text-slate-100">English</span>, <span className="font-semibold text-slate-900 dark:text-slate-100">اردو (Urdu)</span>, and <span className="font-semibold text-slate-900 dark:text-slate-100">سنڌي (Sindhi)</span>.
                    </p>
                  </div>
                )}
              </div>
           </div>
        </div>
      </div>

      <EvidenceDrawer
        isOpen={isEvidenceOpen}
        isLoading={isEvidenceLoading}
        error={evidenceError}
        audit={evidenceAudit}
        onClose={() => setIsEvidenceOpen(false)}
        onEditMapping={handleEditEvidenceMapping}
        onOpenVault={() => setIsSliderOpen(true)}
      />
    </div>
  );
};

export default Tools;
