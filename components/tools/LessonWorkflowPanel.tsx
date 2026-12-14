'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Save,
  Trash2,
  FolderOpen,
  Info,
  RotateCcw,
} from 'lucide-react';
import {
  DEFAULT_WORKFLOW_SPEC,
  LessonWorkflowSpec,
  SavedClassProfile,
  computeWorkflowAssumptions,
  loadSavedClassProfiles,
  saveClassProfiles,
} from '../../lib/pedagogy/lesson-workflow';

interface LessonWorkflowPanelProps {
  spec: LessonWorkflowSpec;
  onChange: (next: LessonWorkflowSpec) => void;
  disabled?: boolean;
}

const BOARD_OPTIONS = [
  '',
  'Sindh Textbook Board (STBB)',
  'Single National Curriculum (SNC)',
  'Cambridge IGCSE / O-Level',
  'KSA Vision 2030 Curriculum',
  'Punjab / Federal Board (FBISE)',
  'Custom / Uploaded Syllabus PDF',
];

export const LessonWorkflowPanel: React.FC<LessonWorkflowPanelProps> = ({
  spec,
  onChange,
  disabled = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [profiles, setProfiles] = useState<SavedClassProfile[]>([]);
  const [profileName, setProfileName] = useState('');
  const [showProfileSave, setShowProfileSave] = useState(false);

  useEffect(() => {
    setProfiles(loadSavedClassProfiles());
  }, []);

  const assumptions = useMemo(() => computeWorkflowAssumptions(spec), [spec]);

  const filledSummary = useMemo(() => {
    const parts: string[] = [];
    if (spec.grade.trim()) parts.push(spec.grade.trim());
    if (spec.subject.trim()) parts.push(spec.subject.trim());
    if (spec.durationMinutes.trim()) parts.push(`${spec.durationMinutes.replace(/\s*min.*$/i, '').trim()} min`);
    if (spec.curriculumBoard.trim()) parts.push(spec.curriculumBoard.trim());
    if (spec.targetOutcome.trim()) parts.push(spec.targetOutcome.trim().slice(0, 28));
    return parts;
  }, [spec]);

  const updateField = <K extends keyof LessonWorkflowSpec>(key: K, value: LessonWorkflowSpec[K]) => {
    onChange({ ...spec, [key]: value });
  };

  const handleSaveProfile = () => {
    const cleanName =
      profileName.trim() ||
      [spec.grade.trim(), spec.subject.trim()].filter(Boolean).join(' ') ||
      `Class Profile ${profiles.length + 1}`;
    const newProfile: SavedClassProfile = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: cleanName.slice(0, 48),
      spec: { ...spec },
      updatedAt: new Date().toISOString(),
    };
    const next = [newProfile, ...profiles.filter((p) => p.name.toLowerCase() !== cleanName.toLowerCase())].slice(0, 12);
    setProfiles(next);
    saveClassProfiles(next);
    setProfileName('');
    setShowProfileSave(false);
  };

  const handleDeleteProfile = (id: string) => {
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    saveClassProfiles(next);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 text-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
          <div className="min-w-0">
            <span className="font-bold text-slate-800 dark:text-slate-100 block truncate">
              Classroom Context &amp; Class Profiles
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
              {filledSummary.length > 0
                ? filledSummary.join(' · ')
                : 'Optional: set grade, timing, materials & SLO (defaults shown transparently)'}
            </span>
          </div>
        </div>
        {expanded ? (
          <ChevronUp size={15} className="text-slate-500 shrink-0" />
        ) : (
          <ChevronDown size={15} className="text-slate-500 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-white dark:bg-slate-900">
          {/* Saved Class Profiles Row */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <FolderOpen size={12} className="text-indigo-600 dark:text-indigo-400" />
                Saved Class Profiles
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setShowProfileSave((s) => !s)}
                  className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                >
                  <Save size={11} />
                  Save Current
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange({ ...DEFAULT_WORKFLOW_SPEC })}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1"
                >
                  <RotateCcw size={11} />
                  Reset
                </button>
              </div>
            </div>

            {showProfileSave && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="e.g., Grade 8B Science (40 min)"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleSaveProfile}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold whitespace-nowrap"
                >
                  Save
                </button>
              </div>
            )}

            {profiles.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-2 pr-1 py-1"
                  >
                    <button
                      type="button"
                      onClick={() => onChange({ ...DEFAULT_WORKFLOW_SPEC, ...p.spec })}
                      className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-300"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteProfile(p.id)}
                      aria-label={`Delete class profile ${p.name}`}
                      className="p-0.5 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Profiles stay stored locally in this browser only. Click the trash icon anytime to delete.
            </p>
          </div>

          {/* Structured Classroom Fields */}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Grade</span>
              <input
                type="text"
                disabled={disabled}
                value={spec.grade}
                onChange={(e) => updateField('grade', e.target.value)}
                placeholder="e.g., Grade 8"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Subject</span>
              <input
                type="text"
                disabled={disabled}
                value={spec.subject}
                onChange={(e) => updateField('subject', e.target.value)}
                placeholder="e.g., General Science"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Duration (min)</span>
              <input
                type="text"
                disabled={disabled}
                value={spec.durationMinutes}
                onChange={(e) => updateField('durationMinutes', e.target.value)}
                placeholder="45"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Class Size</span>
              <input
                type="text"
                disabled={disabled}
                value={spec.classSize}
                onChange={(e) => updateField('classSize', e.target.value)}
                placeholder="e.g., 38 students"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500 tabular-nums"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Curriculum / Board</span>
            <select
              disabled={disabled}
              value={spec.curriculumBoard}
              onChange={(e) => updateField('curriculumBoard', e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
            >
              {BOARD_OPTIONS.map((b) => (
                <option key={b || 'none'} value={b}>
                  {b || 'Select curriculum framework (optional)'}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Target Outcome / SLO Code</span>
            <input
              type="text"
              disabled={disabled}
              value={spec.targetOutcome}
              onChange={(e) => updateField('targetOutcome', e.target.value)}
              placeholder="e.g., SLO-S8-B02: Explain photosynthesis word equation"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Available Materials</span>
            <input
              type="text"
              disabled={disabled}
              value={spec.availableMaterials}
              onChange={(e) => updateField('availableMaterials', e.target.value)}
              placeholder="e.g., Chalkboard, textbooks, chart paper (no projector)"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Prior Knowledge</span>
              <input
                type="text"
                disabled={disabled}
                value={spec.priorKnowledge}
                onChange={(e) => updateField('priorKnowledge', e.target.value)}
                placeholder="e.g., Basic plant parts"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">Learner Needs</span>
              <input
                type="text"
                disabled={disabled}
                value={spec.learnerNeeds}
                onChange={(e) => updateField('learnerNeeds', e.target.value)}
                placeholder="e.g., Bilingual Urdu glossaries, ESL"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </label>
          </div>

          {/* Transparent AI Assumptions Notice */}
          {assumptions.length > 0 && (
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <Info size={12} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>Skipped fields — AI will assume:</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {assumptions.map((a) => `${a.label}: ${a.assumedValue}`).join(' · ')}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
