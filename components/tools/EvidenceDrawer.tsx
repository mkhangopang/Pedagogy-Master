'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Edit3,
  FileSearch,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import type { AlignmentAuditPayload } from '../../lib/pedagogy/alignment-evidence';

interface EvidenceDrawerProps {
  isOpen: boolean;
  isLoading: boolean;
  error: string | null;
  audit: AlignmentAuditPayload | null;
  onClose: () => void;
  onEditMapping: (sloCode: string, sloText: string) => void;
  onOpenVault: () => void;
}

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  isOpen,
  isLoading,
  error,
  audit,
  onClose,
  onEditMapping,
  onOpenVault,
}) => {
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');
  const [manualText, setManualText] = useState('');

  if (!isOpen) return null;

  const statusMeta =
    audit?.overallStatus === 'verified'
      ? {
          icon: <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />,
          label: 'Source Excerpt Verified',
          tone: 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/60',
        }
      : audit?.overallStatus === 'partial'
        ? {
            icon: <Info size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />,
            label: 'Partial Topic Match — Please Confirm',
            tone: 'text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60',
          }
        : {
            icon: <AlertTriangle size={16} className="text-slate-600 dark:text-slate-300 shrink-0" />,
            label: 'Unverified — No Source Excerpt Linked',
            tone: 'text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700',
          };

  return (
    <div
      className="fixed inset-0 z-[260] flex justify-end bg-slate-950/50 backdrop-blur-sm no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Curriculum alignment evidence inspector"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSearch size={18} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                Show Me the Evidence
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Auditable curriculum alignment &amp; source excerpts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence panel"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 size={24} className="animate-spin text-indigo-600 dark:text-indigo-400" />
              <p className="text-xs font-semibold">Inspecting source excerpts and SLO mappings...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs text-rose-800 dark:text-rose-200 font-medium">
              {error}
            </div>
          ) : audit ? (
            <>
              <div className={`p-4 rounded-2xl border space-y-1.5 ${statusMeta.tone}`}>
                <div className="flex items-center gap-2 text-xs font-bold">
                  {statusMeta.icon}
                  <span>{statusMeta.label}</span>
                </div>
                <p className="text-xs leading-relaxed opacity-90">{audit.summary}</p>
                {!audit.documentLinked && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVault();
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    <BookOpen size={13} />
                    Link a Syllabus PDF in Vault
                  </button>
                )}
              </div>

              <div className="space-y-4">
                {audit.items.map((item) => {
                  const isEditing = editingItemId === item.id;
                  return (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                              {item.sloCode}
                            </span>
                            {item.sourceDocument && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{item.sourceDocument}</span>
                              </>
                            )}
                            {item.pageOrSection && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.pageOrSection}</span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1 leading-snug">
                            {item.sloText}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingItemId(null);
                            } else {
                              setEditingItemId(item.id);
                              setManualCode(item.sloCode);
                              setManualText(item.sloText);
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 inline-flex items-center gap-1 shrink-0"
                        >
                          <Edit3 size={12} />
                          Edit Mapping
                        </button>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        <strong className="text-slate-800 dark:text-slate-100">Match reasoning:</strong>{' '}
                        {item.reasoning}
                      </p>

                      {item.sourceExcerpt ? (
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 space-y-1">
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Verbatim Source Excerpt
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                            &ldquo;{item.sourceExcerpt}&rdquo;
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs italic text-slate-500 dark:text-slate-400">
                          No verbatim syllabus excerpt available for this claim — verify against your textbook before printing.
                        </p>
                      )}

                      {(item.mappedActivities.length > 0 || item.mappedAssessments.length > 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                          {item.mappedActivities.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                Mapped Activities
                              </div>
                              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                                {item.mappedActivities.map((act) => (
                                  <li key={act}>• {act}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {item.mappedAssessments.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                Mapped Assessments
                              </div>
                              <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200">
                                {item.mappedAssessments.map((ass) => (
                                  <li key={ass}>• {ass}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      {isEditing && (
                        <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 space-y-2.5">
                          {audit.availableSlos && audit.availableSlos.length > 0 && (
                            <label className="block space-y-1">
                              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                Pick an SLO from {audit.documentName}
                              </span>
                              <select
                                onChange={(e) => {
                                  const picked = audit.availableSlos?.find((s) => s.sloCode === e.target.value);
                                  if (picked) {
                                    setManualCode(picked.sloCode);
                                    setManualText(picked.sloText);
                                  }
                                }}
                                defaultValue=""
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                              >
                                <option value="">Select indexed SLO...</option>
                                {audit.availableSlos.map((s) => (
                                  <option key={s.sloCode} value={s.sloCode}>
                                    {s.sloCode} — {s.sloText.slice(0, 80)}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}

                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Outcome Code
                            </span>
                            <input
                              type="text"
                              value={manualCode}
                              onChange={(e) => setManualCode(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100"
                            />
                          </div>
                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              Outcome Statement
                            </span>
                            <textarea
                              rows={2}
                              value={manualText}
                              onChange={(e) => setManualText(e.target.value)}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 resize-none"
                            />
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingItemId(null)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!manualCode.trim()) return;
                                onEditMapping(manualCode.trim(), manualText.trim());
                                setEditingItemId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                            >
                              Apply Mapping to Draft
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
