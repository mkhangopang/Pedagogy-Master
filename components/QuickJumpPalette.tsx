'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  LayoutDashboard,
  Wrench,
  BrainCircuit,
  FileText,
  SearchCheck,
  ClipboardCheck,
  Activity,
  CreditCard,
  Sun,
  Moon,
  PanelLeft,
  ArrowRight,
  Clock,
  X,
} from 'lucide-react';

export interface QuickJumpAction {
  id: string;
  label: string;
  hint: string;
  section: 'Recent' | 'Navigate' | 'Preferences';
  icon: React.ComponentType<{ size?: number; className?: string }>;
  onSelect: () => void;
}

interface QuickJumpPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  currentView: string;
  recentViews: string[];
  onNavigate: (view: string) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  isAdmin: boolean;
}

const VIEW_CATALOG: Array<{
  id: string;
  label: string;
  hint: string;
  keywords: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  adminOnly?: boolean;
}> = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    hint: 'Overview, stats & quick actions',
    keywords: 'home overview stats analytics',
    icon: LayoutDashboard,
  },
  {
    id: 'tools',
    label: 'Neural Tools',
    hint: '5E lessons, 3-tier worksheets, quizzes & rubrics',
    keywords: 'lesson plan worksheet quiz rubric stream generate create',
    icon: Wrench,
  },
  {
    id: 'chat',
    label: 'Neural Chat',
    hint: 'Interactive AI pedagogy coach & Q&A',
    keywords: 'tutor assistant ask conversation chat',
    icon: BrainCircuit,
  },
  {
    id: 'documents',
    label: 'Curriculum Vault',
    hint: 'Upload & select syllabus PDFs',
    keywords: 'pdf syllabus files upload documents library',
    icon: FileText,
  },
  {
    id: 'standards',
    label: 'Standards Browser',
    hint: 'Browse mapped SLOs & competencies',
    keywords: 'slo standards sindh igcse ksa benchmarks',
    icon: SearchCheck,
  },
  {
    id: 'tracker',
    label: 'Progress Tracker',
    hint: 'Track SLO coverage across terms',
    keywords: 'mastery progress tracker coverage term',
    icon: ClipboardCheck,
  },
  {
    id: 'activity_log',
    label: 'Activity Log',
    hint: 'Recent generations & session history',
    keywords: 'history logs recent outputs',
    icon: Activity,
  },
  {
    id: 'pricing',
    label: 'Pricing Tiers',
    hint: 'Plans, limits & upcoming Pro features',
    keywords: 'plans pro upgrade billing quota',
    icon: CreditCard,
  },
];

export const QuickJumpPalette: React.FC<QuickJumpPaletteProps> = ({
  isOpen,
  onClose,
  currentView,
  recentViews,
  onNavigate,
  theme,
  onToggleTheme,
  onToggleSidebar,
  isAdmin,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [isOpen]);

  const actions = useMemo<QuickJumpAction[]>(() => {
    const q = query.trim().toLowerCase();
    const visibleViews = VIEW_CATALOG.filter((item) => {
      if (item.id === 'pricing' && isAdmin) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.keywords.includes(q)
      );
    });

    const list: QuickJumpAction[] = [];

    if (!q && recentViews.length > 0) {
      for (const viewId of recentViews) {
        if (viewId === currentView) continue;
        const match = visibleViews.find((v) => v.id === viewId);
        if (match) {
          list.push({
            id: `recent-${match.id}`,
            label: match.label,
            hint: `Return to ${match.label}`,
            section: 'Recent',
            icon: Clock,
            onSelect: () => {
              onNavigate(match.id);
              onClose();
            },
          });
        }
      }
    }

    for (const item of visibleViews) {
      list.push({
        id: `nav-${item.id}`,
        label: item.label,
        hint: item.hint,
        section: 'Navigate',
        icon: item.icon,
        onSelect: () => {
          onNavigate(item.id);
          onClose();
        },
      });
    }

    const prefMatches = (text: string) => !q || text.toLowerCase().includes(q);
    if (prefMatches('toggle theme dark light mode appearance')) {
      list.push({
        id: 'pref-theme',
        label: theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode',
        hint: 'Adjust display contrast for eye comfort',
        section: 'Preferences',
        icon: theme === 'light' ? Moon : Sun,
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      });
    }
    if (prefMatches('toggle sidebar menu collapse expand navigation')) {
      list.push({
        id: 'pref-sidebar',
        label: 'Toggle Navigation Menu',
        hint: 'Open or collapse sidebar (Ctrl+B)',
        section: 'Preferences',
        icon: PanelLeft,
        onSelect: () => {
          onToggleSidebar();
          onClose();
        },
      });
    }

    return list;
  }, [query, recentViews, currentView, isAdmin, theme, onNavigate, onClose, onToggleTheme, onToggleSidebar]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (actions.length ? (prev + 1) % actions.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (actions.length ? (prev - 1 + actions.length) % actions.length : 0));
    } else if (e.key === 'Enter' && actions[selectedIndex]) {
      e.preventDefault();
      actions[selectedIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[220] flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-sm pm-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Quick jump navigation"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden pm-view-enter"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search size={18} className="text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to lesson tools, vault, standards, or settings..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick jump"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2 custom-scrollbar">
          {actions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching workspace destination for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            actions.map((action, idx) => {
              const Icon = action.icon;
              const isSelected = idx === selectedIndex;
              const showHeader = idx === 0 || actions[idx - 1].section !== action.section;
              return (
                <React.Fragment key={action.id}>
                  {showHeader && (
                    <div className="px-3 pt-2 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      {action.section}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={action.onSelect}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-900 dark:text-indigo-100'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        size={17}
                        className={`shrink-0 ${
                          isSelected
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{action.label}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {action.hint}
                        </div>
                      </div>
                    </div>
                    {isSelected && (
                      <ArrowRight size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Use ↑↓ to select · Enter to open</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};
