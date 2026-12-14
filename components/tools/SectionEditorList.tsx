'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Flag,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ArtifactSection,
  parseArtifactSections,
  replaceArtifactSection,
} from '../../lib/pedagogy/section-editor';
import { markdownToHtml } from '../../lib/markdown-renderer';
import { geminiService } from '../../services/geminiService';

interface SectionEditorListProps {
  markdown: string;
  isRtl: boolean;
  rtlFontClass: string;
  toolType: string;
  language: 'en' | 'ur' | 'sd';
  isBusy: boolean;
  canRegenerate: boolean;
  regeneratingSectionId: string | null;
  onUpdateMarkdown: (updatedMarkdown: string, editedTitle: string) => void;
  onRegenerateSection: (section: ArtifactSection, instruction: string) => Promise<void>;
}

const REPORT_REASONS = [
  'Inaccurate curriculum / SLO alignment',
  'Unrealistic classroom timing or materials',
  'Language, Urdu/Sindhi phrasing, or RTL issue',
  'Age appropriateness or differentiation issue',
  'Factual or subject-matter error',
];

export const SectionEditorList: React.FC<SectionEditorListProps> = ({
  markdown,
  isRtl,
  rtlFontClass,
  toolType,
  language,
  isBusy,
  canRegenerate,
  regeneratingSectionId,
  onUpdateMarkdown,
  onRegenerateSection,
}) => {
  const sections = useMemo(() => parseArtifactSections(markdown), [markdown]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftBody, setDraftBody] = useState('');

  const [regenPromptId, setRegenPromptId] = useState<string | null>(null);
  const [regenInstruction, setRegenInstruction] = useState('');

  const [reportSectionId, setReportSectionId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportNote, setReportNote] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportedSectionIds, setReportedSectionIds] = useState<Record<string, boolean>>({});

  const handleSaveEdit = (section: ArtifactSection) => {
    const next = replaceArtifactSection(markdown, section.id, draftBody);
    onUpdateMarkdown(next, section.title);
    setEditingId(null);
  };

  const handleSubmitSectionReport = async (section: ArtifactSection) => {
    setReportSubmitting(true);
    try {
      const token = await geminiService.getAuthToken();
      if (token) {
        await fetch('/api/feedback', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            category: 'section_issue',
            rating: 2,
            message: `[Section: ${section.title}] ${reportReason}${reportNote.trim() ? ` — ${reportNote.trim()}` : ''}`,
            toolType,
            language,
            context: {
              sectionTitle: section.title,
              sectionExcerpt: section.body.slice(0, 280),
              reason: reportReason,
            },
          }),
        });
      }
      setReportedSectionIds((prev) => ({ ...prev, [section.id]: true }));
      setReportSectionId(null);
      setReportNote('');
    } catch {
      // keep non-blocking
    } finally {
      setReportSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {sections.map((section) => {
        const isEditing = editingId === section.id;
        const isRegenPromptOpen = regenPromptId === section.id;
        const isRegeneratingThis = regeneratingSectionId === section.id;
        const isReportOpen = reportSectionId === section.id;
        const wasReported = Boolean(reportedSectionIds[section.id]);

        return (
          <section
            key={section.id}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/40 overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-slate-100/70 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 no-print">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                {section.title}
              </h3>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    if (isEditing) {
                      setEditingId(null);
                    } else {
                      setEditingId(section.id);
                      setDraftBody(section.body);
                      setRegenPromptId(null);
                      setReportSectionId(null);
                    }
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 inline-flex items-center gap-1 disabled:opacity-50"
                >
                  <Edit3 size={12} />
                  {isEditing ? 'Close' : 'Edit'}
                </button>

                <button
                  type="button"
                  disabled={isBusy || !canRegenerate}
                  title={canRegenerate ? 'Regenerate only this section' : 'Regeneration unavailable right now'}
                  onClick={() => {
                    setRegenPromptId(isRegenPromptOpen ? null : section.id);
                    setRegenInstruction('');
                    setEditingId(null);
                    setReportSectionId(null);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-indigo-200 dark:border-indigo-700/60 bg-indigo-50/70 dark:bg-indigo-950/40 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 inline-flex items-center gap-1 disabled:opacity-40"
                >
                  {isRegeneratingThis ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                  Regenerate Section
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReportSectionId(isReportOpen ? null : section.id);
                    setEditingId(null);
                    setRegenPromptId(null);
                  }}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                    wasReported
                      ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-rose-600'
                  }`}
                >
                  {wasReported ? <Check size={12} /> : <Flag size={12} />}
                  {wasReported ? 'Reported' : 'Report Issue'}
                </button>
              </div>
            </div>

            {isRegenPromptOpen && (
              <div className="px-4 py-3 bg-indigo-50/50 dark:bg-indigo-950/20 border-b border-indigo-100 dark:border-indigo-900/40 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 no-print">
                <input
                  type="text"
                  value={regenInstruction}
                  onChange={(e) => setRegenInstruction(e.target.value)}
                  placeholder={`Optional tweak for "${section.title}" (e.g., shorter timing, more visual examples)...`}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      setRegenPromptId(null);
                      await onRegenerateSection(section, regenInstruction.trim());
                    }}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    Regenerate Only This
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegenPromptId(null)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    aria-label="Cancel section regeneration"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            {isReportOpen && (
              <div className="px-4 py-3 bg-rose-50/50 dark:bg-rose-950/20 border-b border-rose-200/70 dark:border-rose-900/40 space-y-2.5 no-print">
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {REPORT_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    placeholder="Optional educator note (what should be improved)..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 outline-none"
                  />
                  <button
                    type="button"
                    disabled={reportSubmitting}
                    onClick={() => handleSubmitSectionReport(section)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                  >
                    {reportSubmitting ? 'Sending...' : 'Submit Report'}
                  </button>
                </div>
              </div>
            )}

            <div className="p-4 sm:p-5">
              {isEditing ? (
                <div className="space-y-3">
                  <textarea
                    rows={Math.min(18, Math.max(5, draftBody.split('\n').length + 2))}
                    value={draftBody}
                    onChange={(e) => setDraftBody(e.target.value)}
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`w-full p-3 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500 ${rtlFontClass}`}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(section)}
                      className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Check size={13} />
                      Save Section
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className={`prose pm-prose max-w-full text-sm md:text-base leading-relaxed ${rtlFontClass}`}
                  dangerouslySetInnerHTML={{
                    __html: markdownToHtml(
                      section.body || '_Empty section — click Edit to add content._',
                      isRtl ? 'rtl' : 'ltr'
                    ),
                  }}
                />
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
