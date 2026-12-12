
import React from 'react';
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
  Activity
} from 'lucide-react';
import { UserRole, UserProfile, StakeholderRole, SubscriptionPlan } from '../types';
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

const Sidebar: React.FC<SidebarProps> = ({ 
  currentView, 
  onViewChange, 
  userProfile, 
  isCollapsed,
  setIsCollapsed,
  onClose,
  theme,
  toggleTheme,
  onExitGuest
}) => {
  if (!userProfile) return null;

  const isGuest = Boolean(userProfile.isGuest);
  const isDev = !isGuest && userProfile.role === UserRole.APP_ADMIN;
  const isStakeholder = !!userProfile.stakeholderRole;

  type NavItem = { id: string; label: string; icon: React.ComponentType<{ size?: number; className?: string }> };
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

  // 🏛️ STAKEHOLDER LENS INJECTION (ZERO COST)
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
    if (isGuest) return { icon: <Eye size={18} />, color: 'bg-teal-600', label: 'Guest Preview' };
    if (userProfile.stakeholderRole === StakeholderRole.GOVT_AUDITOR) return { icon: <Scale size={18} />, color: 'bg-blue-600', label: 'Govt Auditor' };
    if (userProfile.stakeholderRole === StakeholderRole.NGO_OBSERVER) return { icon: <Eye size={18} />, color: 'bg-emerald-600', label: 'NGO Observer' };
    
    switch(userProfile.role) {
      case UserRole.APP_ADMIN: return { icon: <Shield size={18} />, color: 'bg-amber-500', label: 'Developer' };
      case UserRole.ENTERPRISE_ADMIN: return { icon: <Building2 size={18} />, color: 'bg-cyan-500', label: 'SME Node' };
      default: return { icon: <UserCircle size={18} />, color: 'bg-indigo-500', label: 'Educator' };
    }
  };

  const roleInfo = getRoleDisplay();

  return (
    <aside className={`h-full bg-indigo-950 dark:bg-slate-950 text-white flex flex-col transition-all duration-300 relative w-full border-r border-transparent dark:border-slate-800 shadow-2xl`}>
      <button onClick={(e) => { e.stopPropagation(); setIsCollapsed(!isCollapsed); }} aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="absolute -right-3 top-20 w-6 h-6 bg-indigo-600 dark:bg-slate-800 rounded-full flex items-center justify-center border-2 border-indigo-950 dark:border-slate-950 hover:bg-indigo-500 z-[110] hidden lg:flex shadow-xl">
        {isCollapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
      </button>

      <div className="px-4 py-4 sm:px-5 sm:py-5 flex items-center justify-between gap-2">
        <div className={`flex items-center min-w-0 ${isCollapsed ? 'justify-center w-full' : 'gap-2.5'}`}>
          <BrandMark size={34} className="shrink-0 shadow-lg shadow-indigo-950/30" />
          {!isCollapsed && <span className="text-[15px] font-black truncate tracking-tight uppercase leading-none">{APP_NAME}</span>}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation sidebar"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-indigo-300 hover:text-white transition-colors lg:hidden rounded-xl"
          >
            <X size={22} />
          </button>
        )}
      </div>

      <nav className="flex-1 px-3 pb-3 space-y-4 overflow-y-auto sidebar-scrollbar" aria-label="Workspace navigation">
        {navSections.map((section, sectionIdx) => (
          <div key={section.title || `section-${sectionIdx}`} className="space-y-1">
            {section.title && !isCollapsed && (
              <div className="px-3 pb-1 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-300/70 select-none">
                {section.title}
              </div>
            )}
            {section.title && isCollapsed && (
              <div className="mx-2 my-1 border-t border-white/10" aria-hidden="true" />
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={isCollapsed ? item.label : undefined}
                  onClick={() => { onViewChange(item.id); if (onClose) onClose(); }}
                  className={`w-full min-h-[40px] flex items-center gap-3 px-3 py-2 rounded-xl transition-all group ${isActive ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/40 font-bold' : 'text-indigo-100/85 hover:bg-white/10 hover:text-white'} ${isCollapsed ? 'justify-center px-0' : ''}`}
                >
                  <Icon size={18} className={`shrink-0 ${isActive ? 'text-white' : 'text-indigo-200/90 group-hover:text-white'}`} />
                  {!isCollapsed && <span className="font-semibold truncate text-[13px] tracking-tight">{item.label}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10 bg-black/15">
        <button onClick={toggleTheme} className={`w-full flex items-center gap-3 px-4 py-2.5 mb-2 text-indigo-200 hover:text-white hover:bg-white/5 rounded-xl transition-colors ${isCollapsed ? 'justify-center' : ''}`}>
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          {!isCollapsed && <span className="text-[10px] font-black uppercase tracking-widest">Theme: {theme}</span>}
        </button>

        <div className={`flex items-center gap-3 p-3 bg-white/10 rounded-xl mb-2 border border-white/10 ${isCollapsed ? 'justify-center' : ''}`}>
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${roleInfo.color} shadow-sm text-white`}>{roleInfo.icon}</div>
          {!isCollapsed && (
            <div className="overflow-hidden">
              <p className="text-[10px] font-black uppercase tracking-tighter text-indigo-200">{roleInfo.label}</p>
              <p className="text-[11px] font-medium truncate text-indigo-100/90">
                {isGuest ? 'Limited Sandbox' : userProfile.email}
              </p>
            </div>
          )}
        </div>

        {isGuest && !isCollapsed && (
          <button
            type="button"
            onClick={() => onExitGuest?.('signup')}
            className="w-full mb-2 py-2.5 px-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Zap size={14} />
            Create Free Account
          </button>
        )}
        
        <button onClick={handleSignOut} className={`w-full flex items-center gap-3 px-4 py-3 text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 rounded-xl transition-colors ${isCollapsed ? 'justify-center' : ''}`}>
          <LogOut size={18} />
          {!isCollapsed && <span className="text-xs font-black uppercase tracking-widest">{isGuest ? 'Exit Preview' : 'Sign Out'}</span>}
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
