'use client';

import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  Wrench,
  BrainCircuit,
  LogOut,
  UserCircle,
  Shield,
  Building2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CreditCard,
  Zap,
  X,
  Sun,
  Moon,
  ClipboardCheck,
  Scale,
  ShieldAlert,
  SearchCheck,
  BarChart3,
  Eye,
  Activity,
} from 'lucide-react';
import { UserRole, UserProfile, StakeholderRole } from '../types';
import { supabase } from '../lib/supabase';
import { APP_NAME } from '../constants';
import { BrandMark } from './BrandMark';

interface SidebarProps {
  currentView: string;
  onViewChange: (view: string) => void;
  userProfile: UserProfile;
  isCollapsed: boolean;
  setIsCollapsed: (v: boolean) => void;
  onClose?: () => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  onExitGuest?: (targetMode?: 'login' | 'signup') => void;
}

const SECTIONS_STORAGE_KEY = 'pm_sidebar_sections_v1';

const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onViewChange,
  userProfile,
  isCollapsed,
  setIsCollapsed,
  onClose,
  theme,
  toggleTheme,
  onExitGuest,
}) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    Curriculum: true,
    Workspace: true,
    Admin: true,
  });

  // Restore saved section disclosure preferences once on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem(SECTIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          setOpenSections((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Adaptively expand whichever section owns the currently active view
  useEffect(() => {
    const viewToSection: Record<string, string> = {
      documents: 'Curriculum',
      standards: 'Curriculum',
      tracker: 'Curriculum',
      activity_log: 'Workspace',
      audit_logs: 'Workspace',
      impact_metrics: 'Workspace',
      pricing: 'Workspace',
      brain: 'Admin',
      audit: 'Admin',
      mission: 'Admin',
    };
    const owner = viewToSection[currentView];
    if (!owner) return;
    setOpenSections((prev) => (prev[owner] ? prev : { ...prev, [owner]: true }));
  }, [currentView]);

  if (!userProfile) return null;

  const isGuest = Boolean(userProfile.isGuest);
  const isDev = !isGuest && userProfile.role === UserRole.APP_ADMIN;

  type NavItem = {
    id: string;
    label: string;
    icon: React.ComponentType<{ size?: number; className?: string }>;
  };
  type NavSection = { title?: string; items: NavItem[] };

  const navSections: NavSection[] = [
    {
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'tools', label: 'Neural Tools', icon: Wrench },
        { id: 'chat', label: 'Neural Chat', icon: BrainCircuit },
      ],
    },
    {
      title: 'Curriculum',
      items: [
        { id: 'documents', label: 'Curriculum Vault', icon: FileText },
        { id: 'standards', label: 'Standards Browser', icon: SearchCheck },
        { id: 'tracker', label: 'Progress Tracker', icon: ClipboardCheck },
      ],
    },
  ];

  const workspaceItems: NavItem[] = [
    { id: 'activity_log', label: 'Activity Log', icon: Activity },
  ];

  if (userProfile.stakeholderRole === StakeholderRole.GOVT_AUDITOR) {
    workspaceItems.push({ id: 'audit_logs', label: 'Alignment Registry', icon: SearchCheck });
  }
  if (userProfile.stakeholderRole === StakeholderRole.NGO_OBSERVER) {
    workspaceItems.push({ id: 'impact_metrics', label: 'Impact Narrative', icon: BarChart3 });
  }
  if (userProfile.role !== UserRole.APP_ADMIN) {
    workspaceItems.push({ id: 'pricing', label: 'Pricing Tiers', icon: CreditCard });
  }

  navSections.push({
    title: 'Workspace',
    items: workspaceItems,
  });

  if (isDev) {
    navSections.push({
      title: 'Admin',
      items: [
        { id: 'brain', label: 'Master Recipe', icon: BrainCircuit },
        { id: 'audit', label: 'System Audit', icon: Scale },
        { id: 'mission', label: 'Mission Control', icon: ShieldAlert },
      ],
    });
  }

  const toggleSection = (title: string) => {
    setOpenSections((prev) => {
      const next = { ...prev, [title]: !(prev[title] ?? true) };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage errors
        }
      }
      return next;
    });
  };

  const handleSignOut = async () => {
    if (isGuest) {
      onExitGuest?.('login');
      return;
    }
    try {
      await supabase.auth.signOut();
    } catch {
      if (typeof window !== 'undefined') {
        Object.keys(window.localStorage).forEach((key) => {
          if (key.startsWith('sb-') || key.includes('supabase')) {
            window.localStorage.removeItem(key);
          }
        });
      }
      onExitGuest?.('login');
    }
  };

  const getRoleDisplay = () => {
    if (isGuest) return { icon: <Eye size={16} />, color: 'bg-teal-600', label: 'Guest Preview' };
    if (userProfile.stakeholderRole === StakeholderRole.GOVT_AUDITOR) {
      return { icon: <Scale size={16} />, color: 'bg-blue-600', label: 'Govt Auditor' };
    }
    if (userProfile.stakeholderRole === StakeholderRole.NGO_OBSERVER) {
      return { icon: <Eye size={16} />, color: 'bg-emerald-600', label: 'NGO Observer' };
    }

    switch (userProfile.role) {
      case UserRole.APP_ADMIN:
        return { icon: <Shield size={16} />, color: 'bg-amber-500', label: 'Developer' };
      case UserRole.ENTERPRISE_ADMIN:
        return { icon: <Building2 size={16} />, color: 'bg-cyan-500', label: 'Institution Admin' };
      default:
        return { icon: <UserCircle size={16} />, color: 'bg-indigo-500', label: 'Educator' };
    }
  };

  const roleInfo = getRoleDisplay();

  return (
    <aside className="h-full bg-slate-900 dark:bg-[#0B1120] text-slate-100 flex flex-col transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] relative w-full border-r border-slate-800/80 shadow-xl lg:shadow-none select-none">
      {/* Desktop rail collapse/expand affordance (Fitts's Law friendly 28px hit target) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setIsCollapsed(!isCollapsed);
        }}
        aria-label={isCollapsed ? 'Expand navigation menu' : 'Collapse navigation menu'}
        title={isCollapsed ? 'Expand menu (Ctrl+B)' : 'Collapse menu (Ctrl+B)'}
        className="absolute -right-3.5 top-16 w-7 h-7 bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white rounded-full flex items-center justify-center border border-slate-700 hover:border-indigo-400 z-[110] hidden lg:flex shadow-md transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 active:scale-95"
      >
        {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
      </button>

      {/* Brand Header */}
      <div className="px-4 py-4 flex items-center justify-between gap-2 border-b border-white/[0.06]">
        <button
          type="button"
          onClick={() => {
            if (isCollapsed) {
              setIsCollapsed(false);
            } else {
              onViewChange('dashboard');
              onClose?.();
            }
          }}
          title={isCollapsed ? 'Expand menu' : 'Go to Dashboard'}
          className={`flex items-center min-w-0 rounded-xl py-0.5 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
            isCollapsed ? 'justify-center w-full' : 'gap-2.5 text-left'
          }`}
        >
          <BrandMark size={32} className="shrink-0" />
          {!isCollapsed && (
            <span className="text-[14px] font-bold truncate tracking-tight text-white leading-none">
              {APP_NAME}
            </span>
          )}
        </button>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors lg:hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 active:scale-95"
          >
            <X size={20} />
          </button>
        )}
      </div>

      {/* Adaptive Collapsible Navigation */}
      <nav
        className="flex-1 px-2.5 py-3 space-y-3 overflow-y-auto sidebar-scrollbar"
        aria-label="Workspace navigation"
      >
        {navSections.map((section, sectionIdx) => {
          const sectionKey = section.title || `section-${sectionIdx}`;
          const isOpen = section.title ? (openSections[section.title] ?? true) : true;
          const panelId = `sidebar-section-${sectionIdx}`;

          return (
            <div key={sectionKey} className="space-y-1">
              {section.title && !isCollapsed && (
                <button
                  type="button"
                  onClick={() => toggleSection(section.title!)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-[11px] font-semibold tracking-wide text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                      isOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>
              )}

              {section.title && isCollapsed && (
                <div className="mx-2 my-1.5 border-t border-white/[0.08]" aria-hidden="true" />
              )}

              <div
                id={panelId}
                className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                  isCollapsed || isOpen
                    ? 'grid-rows-[1fr] opacity-100'
                    : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                }`}
              >
                <div className="overflow-hidden space-y-0.5">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentView === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        title={isCollapsed ? item.label : undefined}
                        onClick={() => {
                          onViewChange(item.id);
                          onClose?.();
                        }}
                        className={`w-full min-h-[42px] flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 active:scale-[0.985] ${
                          isActive
                            ? 'bg-indigo-600 text-white shadow-sm font-semibold'
                            : 'text-slate-300 hover:bg-white/[0.07] hover:text-white font-medium'
                        } ${isCollapsed ? 'justify-center px-0' : ''}`}
                      >
                        <Icon
                          size={18}
                          className={`shrink-0 transition-transform duration-150 ${
                            isActive
                              ? 'text-white'
                              : 'text-slate-400 group-hover:text-white group-hover:scale-105'
                          }`}
                        />
                        {!isCollapsed && (
                          <span className="truncate text-[13.5px] leading-snug tracking-tight">
                            {item.label}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom Controls & Account */}
      <div className="p-3 border-t border-white/[0.08] bg-slate-950/40 space-y-2">
        <button
          type="button"
          onClick={toggleTheme}
          title={isCollapsed ? `Switch to ${theme === 'light' ? 'dark' : 'light'} mode` : undefined}
          className={`w-full min-h-[40px] flex items-center gap-3 px-3 py-2 text-slate-300 hover:text-white hover:bg-white/[0.07] rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 active:scale-[0.985] ${
            isCollapsed ? 'justify-center px-0' : ''
          }`}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
          {!isCollapsed && (
            <span className="text-xs font-medium text-slate-200">
              {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            </span>
          )}
        </button>

        <div
          className={`flex items-center gap-2.5 p-2.5 bg-white/[0.05] rounded-xl border border-white/[0.07] ${
            isCollapsed ? 'justify-center p-2' : ''
          }`}
        >
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${roleInfo.color} text-white`}
          >
            {roleInfo.icon}
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-200 truncate">{roleInfo.label}</p>
              <p className="text-[11px] text-slate-400 truncate">
                {isGuest ? '5-Run Preview' : userProfile.email}
              </p>
            </div>
          )}
        </div>

        {isGuest && !isCollapsed && (
          <button
            type="button"
            onClick={() => onExitGuest?.('signup')}
            className="w-full min-h-[40px] py-2 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 active:scale-[0.985]"
          >
            <Zap size={14} />
            Create Free Account
          </button>
        )}

        <button
          type="button"
          onClick={handleSignOut}
          title={isCollapsed ? (isGuest ? 'Exit Preview' : 'Sign Out') : undefined}
          className={`w-full min-h-[40px] flex items-center gap-3 px-3 py-2 text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 active:scale-[0.985] ${
            isCollapsed ? 'justify-center px-0' : ''
          }`}
        >
          <LogOut size={17} />
          {!isCollapsed && (
            <span className="text-xs font-semibold">{isGuest ? 'Exit Preview' : 'Sign Out'}</span>
          )}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
