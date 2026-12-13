'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import 'katex/dist/katex.min.css';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Check,
  Copy,
  CopyPlus,
  Eye,
  MessageCircle,
  Share2,
  Sparkles,
} from 'lucide-react';
import {
  PENDING_REMIX_STORAGE_KEY,
  type PublicShareRecord,
} from '../lib/share/share-utils';
import { BrandMark } from './BrandMark';
import { SocialMediaLinks } from './SocialMediaLinks';
import { APP_NAME } from '../constants';
import { buildWhatsAppBrief, buildWhatsAppShareHref } from '../lib/export/whatsapp-brief';

export { PENDING_REMIX_STORAGE_KEY };

interface PublicShareClientProps {
  record: PublicShareRecord;
  renderedHtml: string;
}

export const PublicShareClient: React.FC<PublicShareClientProps> = ({
  record,
  renderedHtml,
}) => {
  const router = useRouter();
  const [copiedPlan, setCopiedPlan] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [whatsappCopied, setWhatsappCopied] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [cloneCount, setCloneCount] = useState(record.cloneCount || 0);

  const lang = record.metadata?.language || 'en';
  const isRtl = lang === 'ur' || lang === 'sd';
  const rtlClass =
    lang === 'ur'
      ? 'font-urdu artifact-rtl'
      : lang === 'sd'
        ? 'font-sindhi artifact-rtl'
        : '';

  const toolLabel = record.metadata?.toolLabel || 'Lesson Artifact';

  const [origin, setOrigin] = useState('https://pedagogymaster.ai');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const shareUrl = useMemo(() => `${origin}/s/${record.id}`, [origin, record.id]);

  const whatsappBrief = useMemo(
    () =>
      buildWhatsAppBrief({
        markdown: record.content,
        toolName: toolLabel,
        documentName: record.metadata?.documentName,
        language: lang,
        shareUrl,
      }),
    [record.content, toolLabel, record.metadata?.documentName, lang, shareUrl]
  );

  const whatsappHref = useMemo(
    () => buildWhatsAppShareHref(whatsappBrief),
    [whatsappBrief]
  );

  const handleCopyPlan = async () => {
    try {
      await navigator.clipboard.writeText(record.content);
      setCopiedPlan(true);
      setTimeout(() => setCopiedPlan(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyWhatsAppBrief = async () => {
    try {
      await navigator.clipboard.writeText(whatsappBrief);
      setWhatsappCopied(true);
      setTimeout(() => setWhatsappCopied(false), 2600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleClonePlan = async () => {
    if (cloning) return;
    setCloning(true);
    try {
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(
          PENDING_REMIX_STORAGE_KEY,
          JSON.stringify({
            shareId: record.id,
            title: record.title,
            toolType: record.metadata?.toolType || record.contentType || 'master_plan',
            content: record.content,
            language: lang,
            createdAt: record.createdAt,
          })
        );
      }

      const res = await fetch(`/api/share/${record.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clone' }),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        if (typeof json?.cloneCount === 'number') {
          setCloneCount(json.cloneCount);
        }
      }
    } catch {
      // non-fatal analytics failure
    } finally {
      router.push(`/?remix=${encodeURIComponent(record.id)}`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-slate-900 dark:text-slate-100 hover:opacity-90 transition-opacity min-w-0"
          >
            <BrandMark size={34} className="shrink-0" />
            <span className="font-extrabold text-sm sm:text-base tracking-tight truncate">
              {APP_NAME}
            </span>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="hidden sm:inline-flex min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-500 items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft size={14} />
              Home
            </Link>
            <button
              type="button"
              onClick={handleClonePlan}
              disabled={cloning}
              className="min-h-[44px] sm:min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm shadow-sm shadow-indigo-600/20 flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <CopyPlus size={15} />
              <span>{cloning ? 'Preparing...' : 'Clone This Plan'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
        {/* Shared Header Summary Card */}
        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-wider">
              <BookOpen size={14} />
              <span>{toolLabel}</span>
              {record.metadata?.documentName && (
                <>
                  <span className="text-slate-400">•</span>
                  <span className="text-slate-600 dark:text-slate-300 normal-case font-semibold">
                    {record.metadata.documentName}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-4 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Eye size={14} />
                {record.viewCount} views
              </span>
              <span className="inline-flex items-center gap-1">
                <CopyPlus size={14} />
                {cloneCount} clones
              </span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight text-balance">
            {record.title}
          </h1>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleClonePlan}
              disabled={cloning}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-md shadow-indigo-600/20 whitespace-nowrap"
            >
              <CopyPlus size={15} />
              Clone &amp; Customize in Workspace
            </button>

            <button
              type="button"
              onClick={handleCopyWhatsAppBrief}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-wider flex items-center gap-2 whitespace-nowrap transition-colors ${
                whatsappCopied
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
              }`}
            >
              {whatsappCopied ? <Check size={15} /> : <MessageCircle size={15} />}
              {whatsappCopied ? 'WhatsApp Brief Copied' : '1-Tap WhatsApp Brief'}
            </button>

            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              Send on WhatsApp
              <ArrowUpRight size={14} />
            </a>

            <button
              type="button"
              onClick={handleCopyPlan}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copiedPlan ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              {copiedPlan ? 'Copied Text' : 'Copy Full Text'}
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copiedLink ? <Check size={14} className="text-emerald-600" /> : <Share2 size={14} />}
              {copiedLink ? 'Link Copied' : 'Copy Link'}
            </button>
          </div>
        </section>

        {/* Rendered Curriculum Artifact */}
        <article className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-10 lg:p-14 shadow-sm overflow-x-auto">
          <div
            dir={isRtl ? 'rtl' : 'ltr'}
            className={`prose pm-prose max-w-full text-sm sm:text-base leading-relaxed ${rtlClass}`}
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        </article>

        {/* Bottom Viral CTA Banner */}
        <section className="bg-gradient-to-br from-indigo-700 to-slate-900 rounded-3xl p-6 sm:p-10 text-white flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-300 flex items-center gap-1.5">
              <Sparkles size={13} />
              Free Public Access Active ($0)
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Adapt this plan for your own classroom in seconds.
            </h2>
            <p className="text-sm text-indigo-100 leading-relaxed">
              Clone into {APP_NAME} to translate into Urdu or Sindhi, add Three-Tier Worksheets, or ground against Sindh Board, Cambridge IGCSE, and KSA Vision 2030 standards.
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-4 shrink-0">
            <button
              type="button"
              onClick={handleClonePlan}
              disabled={cloning}
              className="min-h-[48px] px-7 py-3.5 rounded-2xl bg-white text-indigo-950 font-extrabold text-sm hover:bg-indigo-50 transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-xl"
            >
              <CopyPlus size={16} />
              Remix in Workspace
            </button>
            <SocialMediaLinks variant="dark-surface" showCopyButton={false} />
          </div>
        </section>
      </main>
    </div>
  );
};
