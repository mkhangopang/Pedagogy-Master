'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import {
  TeachabilityFinding,
  runTeachabilityCheck,
} from '../../lib/pedagogy/teachability-check';

interface TeachabilityCheckPanelProps {
  markdown: string;
  declaredDuration?: string;
  declaredMaterials?: string;
  targetOutcome?: string;
  hasGroundedDocument: boolean;
  isBusy: boolean;
  onApplyFix: (finding: TeachabilityFinding) => void;
  onDismissFinding?: (findingId: string) => void;
}

export const TeachabilityCheckPanel: React.FC<TeachabilityCheckPanelProps> = ({
  markdown,
  declaredDuration,
  declaredMaterials,
  targetOutcome,
  hasGroundedDocument,
  isBusy,
  onApplyFix,
  onDismissFinding,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const report = useMemo(
    () =>
      runTeachabilityCheck(markdown, {
        declaredDuration,
        declaredMaterials,
        targetOutcome,
        hasGroundedDocument,
      }),
    [markdown, declaredDuration, declaredMaterials, targetOutcome, hasGroundedDocument]
  );

  const visibleFindings = report.findings.filter((f) => !dismissedIds.includes(f.id));
  const activeWarnings = visibleFindings.filter((f) => f.severity === 'warning');
  const activeSuggestions = visibleFindings.filter((f) => f.severity === 'suggestion');
  const activePasses = visibleFindings.filter((f) => f.severity === 'ok');

  if (!markdown.trim()) return null;

  const handleDismiss = (id: string) => {
    setDismissedIds((prev) => [...prev, id]);
    onDismissFinding?.(id);
  };

  return (
    <div className="mb-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 no-print overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {activeWarnings.length > 0 ? (
            <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0">
            <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
              Pre-Export Teachability Check
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-300 ml-2 tabular-nums">
              {activeWarnings.length > 0
                ? `${activeWarnings.length} classroom flag${activeWarnings.length === 1 ? '' : 's'} to review`
                : 'Classroom pacing, materials & alignment look sound'}
              {activeSuggestions.length > 0 ? ` · ${activeSuggestions.length} suggestion${activeSuggestions.length === 1 ? '' : 's'}` : ''}
              {report.estimatedMinutes ? ` · ${report.estimatedMinutes} min estimated` : ''}
            </span>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
          {expanded ? 'Hide details' : 'Review check'}
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900">
          {[...activeWarnings, ...activeSuggestions, ...activePasses].map((finding) => {
            const isWarning = finding.severity === 'warning';
            const isSuggestion = finding.severity === 'suggestion';

            return (
              <div
                key={finding.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                  isWarning
                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60'
                    : isSuggestion
                      ? 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      : 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-800/40'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {isWarning ? (
                    <AlertTriangle size={15} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : isSuggestion ? (
                    <Info size={15} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {finding.title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {finding.detail}
                    </p>
                  </div>
                </div>

                {(isWarning || isSuggestion) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {finding.fixPrompt && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onApplyFix(finding)}
                        className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                      >
                        <Sparkles size={11} />
                        Accept Fix
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDismiss(finding.id)}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <X size={11} />
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
