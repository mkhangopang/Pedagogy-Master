'use client';

import React, { useState, useEffect, Suspense, lazy, useCallback, useRef } from 'react';
import { supabase, getSupabaseHealth, getOrCreateProfile, isSupabaseConfigured, getCredentials, refreshSupabaseInstance } from '../lib/supabase';
import Landing, { type QuickTryStarter } from '../views/Landing';
import { UserRole, SubscriptionPlan, UserProfile, NeuralBrain, Document, StakeholderRole } from '../types';
import { DEFAULT_MASTER_PROMPT, DEFAULT_BLOOM_RULES } from '../constants';
import {
  Loader2,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquarePlus,
  Share2,
  Check,
  Search,
  LayoutDashboard,
  Wrench,
  BrainCircuit,
} from 'lucide-react';
import { trackProductEvent } from '../lib/analytics';
import { normalizeAuthEntryMode } from '../lib/auth/auth-mode';
import { formatAuthError } from '../lib/auth/auth-error';
import { parseAuthHashParams } from '../lib/auth/hash-params';
import { BlinkingRobot } from '../components/BlinkingRobot';
import type { VerifiedGuestSession } from '../components/GuestCaptchaModal';
import { isAdminUser } from '../lib/auth/user-role';
import { detectToolIntent, isValidToolType, type ToolType } from '../lib/ai/tool-router';
import {
  isValidShareId,
  PENDING_REMIX_STORAGE_KEY,
  type PendingRemixPayload,
} from '../lib/share/share-utils';

// Code-split heavy views and drawers to keep the landing page compile & bundle minimal
const Sidebar = lazy(() => import('../components/Sidebar'));
const QuickJumpPalette = lazy(() =>
  import('../components/QuickJumpPalette').then((m) => ({ default: m.QuickJumpPalette }))
);
const Policy = lazy(() => import('../views/Policy'));
const ProviderStatusBar = lazy(() =>
  import('../components/ProviderStatusBar').then((m) => ({ default: m.ProviderStatusBar }))
);
const PilotFeedbackDrawer = lazy(() =>
  import('../components/PilotFeedbackDrawer').then((m) => ({ default: m.PilotFeedbackDrawer }))
);
const GuestCaptchaModal = lazy(() =>
  import('../components/GuestCaptchaModal').then((m) => ({ default: m.GuestCaptchaModal }))
);
const Dashboard = lazy(() => import('../views/Dashboard'));
const Login = lazy(() => import('../views/Login'));
const DocumentsView = lazy(() => import('../views/Documents'));
const ChatView = lazy(() => import('../views/Chat'));
const ToolsView = lazy(() => import('../views/Tools'));
const BrainControlView = lazy(() => import('../views/BrainControl'));
const PricingView = lazy(() => import('../views/Pricing'));
const TrackerView = lazy(() => import('../views/Tracker'));
const AuditView = lazy(() => import('../views/AuditDashboard'));
const MissionView = lazy(() => import('../views/MissionControl'));
const OnboardingView = lazy(() => import('../views/Onboarding'));
const StandardsBrowserView = lazy(() => import('../views/StandardsBrowser'));
const ActivityLogView = lazy(() => import('../views/ActivityLog'));
import { logActivity } from '../lib/activity-logger';

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [isAuthResolving, setIsAuthResolving] = useState(true);
  const [currentView, setCurrentView] = useState('landing');
  const [infraError, setInfraError] = useState<string | null>(null);
  const [showRuntimeDebug, setShowRuntimeDebug] = useState(false);
  const [bypassHandshake, setBypassHandshake] = useState(false);
  const initStarted = useRef(false);
  
  const [documents, setDocuments] = useState<Document[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [healthStatus, setHealthStatus] = useState({ status: 'checking', message: 'Syncing...' });
  const [brain, setBrain] = useState<NeuralBrain>({
    id: 'system-brain', masterPrompt: DEFAULT_MASTER_PROMPT,
    bloomRules: DEFAULT_BLOOM_RULES, version: 1, isActive: true,
    updatedAt: '2024-01-01T00:00:00.000Z'
  });

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isQuickJumpOpen, setIsQuickJumpOpen] = useState(false);
  const [recentViews, setRecentViews] = useState<string[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [isViewHydrated, setIsViewHydrated] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot-password' | 'update-password'>('login');
  const [urlAuthError, setUrlAuthError] = useState<string | null>(null);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [guestSession, setGuestSession] = useState<VerifiedGuestSession | null>(null);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [pendingRemix, setPendingRemix] = useState<PendingRemixPayload | null>(null);
  const pendingRemixRef = useRef<PendingRemixPayload | null>(null);
  pendingRemixRef.current = pendingRemix;
  const [pendingStarter, setPendingStarter] = useState<{ prompt: string; toolType?: ToolType } | null>(null);
  const pendingStarterRef = useRef<{ prompt: string; toolType?: ToolType } | null>(null);
  pendingStarterRef.current = pendingStarter;
  const authModeRef = useRef(authMode);
  authModeRef.current = authMode;

  const GUEST_STORAGE_KEY = 'pm_guest_session_v1';
  const SIDEBAR_COLLAPSED_KEY = 'pm_sidebar_collapsed_v1';

  const navigateToView = useCallback((nextView: string) => {
    setCurrentView((prev) => {
      if (prev && prev !== nextView && prev !== 'landing' && prev !== 'login') {
        setRecentViews((history) => [prev, ...history.filter((v) => v !== prev && v !== nextView)].slice(0, 3));
      }
      return nextView;
    });
    setIsSidebarOpen(false);
  }, []);

  const handleSetCollapsed = useCallback((collapsed: boolean) => {
    setIsCollapsed(collapsed);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const handleToggleMenu = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
      handleSetCollapsed(!isCollapsed);
    } else {
      setIsSidebarOpen((prev) => !prev);
    }
  }, [isCollapsed, handleSetCollapsed]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const savedCollapsed = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (savedCollapsed === '1') {
        setIsCollapsed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!session && !guestSession) return;
        e.preventDefault();
        setIsQuickJumpOpen((prev) => !prev);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !isTyping) {
        if (!session && !guestSession) return;
        e.preventDefault();
        handleToggleMenu();
        return;
      }

      if (e.key === 'Escape') {
        if (isQuickJumpOpen) {
          setIsQuickJumpOpen(false);
        } else if (isSidebarOpen) {
          setIsSidebarOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [session, guestSession, isQuickJumpOpen, isSidebarOpen, handleToggleMenu]);

  const handleClearStarter = useCallback(() => {
    setPendingStarter(null);
    pendingStarterRef.current = null;
  }, []);

  const handleClearRemix = useCallback(() => {
    setPendingRemix(null);
    pendingRemixRef.current = null;
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(PENDING_REMIX_STORAGE_KEY);
        const url = new URL(window.location.href);
        if (url.searchParams.has('remix')) {
          url.searchParams.delete('remix');
          window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
        }
      } catch {
        // ignore history or storage errors
      }
    }
  }, []);

  const clearGuestSession = useCallback(() => {
    void import('../services/geminiService').then((m) => m.setGuestAuthToken(null)).catch(() => {});
    setGuestSession(null);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(GUEST_STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const handleGuestVerified = useCallback((verified: VerifiedGuestSession) => {
    void import('../services/geminiService').then((m) => m.setGuestAuthToken(verified.guestToken, verified.expiresAt)).catch(() => {});
    setGuestSession(verified);
    setUserProfile({
      id: verified.guestId,
      email: 'guest@preview',
      name: 'Guest Educator',
      role: UserRole.TEACHER,
      plan: SubscriptionPlan.FREE,
      queriesUsed: verified.used,
      queriesLimit: verified.limit,
      generationCount: 0,
      successRate: 0,
      isGuest: true,
    });
    setHealthStatus({ status: 'connected', message: 'Preview Ready' });
    setShowGuestModal(false);
    setCurrentView('tools');
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(verified));
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const handleTryGuest = useCallback(
    async (starter?: QuickTryStarter) => {
      if (starter?.prompt?.trim()) {
        const cleanPrompt = starter.prompt.trim().slice(0, 800);
        const resolvedTool: ToolType = isValidToolType(starter.toolType)
          ? starter.toolType
          : detectToolIntent(cleanPrompt).tool;
        const nextStarter = { prompt: cleanPrompt, toolType: resolvedTool };
        pendingStarterRef.current = nextStarter;
        setPendingStarter(nextStarter);
      }

      try {
        const res = await fetch('/api/auth/guest-quick', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hp: '' }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data?.guestToken && data?.guestId) {
          handleGuestVerified({
            guestToken: data.guestToken,
            guestId: data.guestId,
            expiresAt: data.expiresAt || Date.now() + 6 * 3600 * 1000,
            limit: typeof data?.quota?.limit === 'number' ? data.quota.limit : 5,
            used: typeof data?.quota?.used === 'number' ? data.quota.used : 0,
          });
          return;
        }
        if (res.status === 429 && data?.code === 'QUOTA_EXCEEDED' && data?.requiresCaptcha === false) {
          setAuthMode('signup');
          authModeRef.current = 'signup';
          setUrlAuthError(
            data.error ||
              'Guest preview allowance reached on this network. Create a free account for 12 daily runs.'
          );
          setCurrentView('login');
          return;
        }
      } catch {
        // Fall through to interactive verification modal
      }

      setShowGuestModal(true);
    },
    [handleGuestVerified]
  );

  const handleExitGuest = useCallback((targetMode: 'login' | 'signup' = 'signup') => {
    clearGuestSession();
    setUserProfile(null);
    setAuthMode(targetMode);
    authModeRef.current = targetMode;
    setUrlAuthError(null);
    setCurrentView('login');
  }, [clearGuestSession]);

  useEffect(() => {
    // Consolidated client-side hydration for theme, saved view, and auth URL parameters
    try {
      const savedTheme = localStorage.getItem('theme') as 'light' | 'dark';
      if (savedTheme) {
        setTheme(savedTheme);
        document.documentElement.classList.toggle('dark', savedTheme === 'dark');
      }

      // Check for password recovery or auth tokens/errors in URL
      if (typeof window !== 'undefined') {
        const hash = window.location.hash || '';
        const search = window.location.search || '';
        const combined = hash + '&' + search;
        const params = new URLSearchParams(search);

        const cleanAuthUrlParams = () => {
          try {
            window.history.replaceState({}, '', window.location.pathname);
          } catch {
            // ignore history restriction
          }
        };

        const hashParams = parseAuthHashParams(hash);

        // 1. Check for error parameters (e.g. link expired, already used)
        const rawErr =
          hashParams.errorDescription ||
          hashParams.error ||
          params.get('error_description') ||
          params.get('error');
        if (rawErr) {
          const desc = formatAuthError(rawErr, 'Authentication link failed.');
          setUrlAuthError(desc);
          setCurrentView('login');
        }

        // 2. Check for password recovery flow or tokens
        const isRecovery = 
          hashParams.type === 'recovery' ||
          combined.includes('type=recovery') || 
          combined.includes('recovery=true') ||
          search.includes('mode=update-password');

        if (isRecovery) {
          console.log("🔑 [Auth] Detected password recovery URL parameters.");
          setAuthMode('update-password');
          authModeRef.current = 'update-password';
          setCurrentView('login');
        }

        // 3. Extract access_token if provided in hash (decoded via URLSearchParams)
        if (hashParams.accessToken) {
          supabase.auth.setSession({
            access_token: hashParams.accessToken,
            refresh_token: hashParams.refreshToken || ''
          }).then(({ data, error }) => {
            if (data?.session) {
              setSession(data.session);
              cleanAuthUrlParams();
              if (!isRecovery) {
                fetchAppData(data.session.user.id, data.session.user.email, data.session);
                setCurrentView('dashboard');
              }
            }
            if (error) console.warn("Hash setSession notice:", error.message);
          }).catch(e => console.warn("Hash setSession error:", e));
        }

        // 4. PKCE code in query params (guard against double-exchange with detectSessionInUrl)
        const codeParam = params.get('code');
        if (codeParam) {
          (async () => {
            try {
              const { data: existingData } = await supabase.auth.getSession();
              let activeSession = existingData?.session || null;
              let exchangeErr: any = null;

              if (!activeSession) {
                const { data, error } = await supabase.auth.exchangeCodeForSession(codeParam);
                activeSession = data?.session || null;
                exchangeErr = error;
              }

              if (activeSession) {
                setSession(activeSession);
                cleanAuthUrlParams();
                if (isRecovery || params.get('type') === 'recovery') {
                  setAuthMode('update-password');
                  authModeRef.current = 'update-password';
                  setCurrentView('login');
                } else {
                  fetchAppData(activeSession.user.id, activeSession.user.email, activeSession);
                  setCurrentView('dashboard');
                }
              } else if (exchangeErr) {
                console.warn("Code exchange notice:", exchangeErr.message);
                setUrlAuthError(formatAuthError(exchangeErr, 'Verification link expired or already used.'));
                setCurrentView('login');
              }
            } catch (e: any) {
              console.warn("Code exchange error:", e);
            }
          })();
        }

        // 5. Token hash in query params (supports signup confirmation, email change, magiclink, and recovery)
        const tokenHashParam = params.get('token_hash');
        if (tokenHashParam) {
          const otpType = params.get('type') || 'recovery';
          const isTokenRecovery = otpType === 'recovery' || isRecovery;
          supabase.auth.verifyOtp({
            token_hash: tokenHashParam,
            type: otpType as any
          }).then(({ data, error }) => {
            if (data?.session) {
              setSession(data.session);
              cleanAuthUrlParams();
              if (isTokenRecovery) {
                setAuthMode('update-password');
                authModeRef.current = 'update-password';
                setCurrentView('login');
              } else {
                setAuthMode('login');
                authModeRef.current = 'login';
                fetchAppData(data.session.user.id, data.session.user.email, data.session);
                setCurrentView('dashboard');
              }
            } else if (error) {
              console.warn("Token hash notice:", error.message);
              setUrlAuthError(formatAuthError(error, 'Email verification link is invalid or expired.'));
              setCurrentView('login');
            }
          }).catch(e => console.warn("Token hash error:", e));
        }
      }

      // Try cookie first, then localStorage
      const cookies = document.cookie.split('; ');
      const cookie = cookies.find(c => c.startsWith('currentView='));
      let saved = cookie ? decodeURIComponent(cookie.split('=')[1]) : null;
      if (!saved) {
        saved = localStorage.getItem('currentView');
      }
      if (saved && saved !== 'login' && saved !== 'landing' && authModeRef.current !== 'update-password') {
        setCurrentView(saved);
      }

      // Restore ephemeral guest preview session if unexpired and verified by backend
      if (typeof window !== 'undefined') {
        try {
          const rawRemix = sessionStorage.getItem(PENDING_REMIX_STORAGE_KEY);
          const remixParam = new URLSearchParams(window.location.search).get('remix');
          if (rawRemix) {
            const parsedRemix = JSON.parse(rawRemix) as PendingRemixPayload;
            if (parsedRemix?.content) {
              setPendingRemix(parsedRemix);
              pendingRemixRef.current = parsedRemix;
            }
          } else if (remixParam && isValidShareId(remixParam)) {
            fetch(`/api/share/${encodeURIComponent(remixParam)}`)
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (data?.card?.content) {
                  const loaded: PendingRemixPayload = {
                    shareId: data.card.id,
                    title: data.card.title,
                    toolType: data.card.metadata?.toolType || data.card.contentType || 'master_plan',
                    content: data.card.content,
                    language: data.card.metadata?.language || 'en',
                    createdAt: data.card.createdAt,
                  };
                  setPendingRemix(loaded);
                  pendingRemixRef.current = loaded;
                  try {
                    sessionStorage.setItem(PENDING_REMIX_STORAGE_KEY, JSON.stringify(loaded));
                  } catch {
                    // ignore storage errors
                  }
                }
              })
              .catch(() => {});
          }
        } catch {
          // ignore remix parse errors
        }

        const rawGuest = sessionStorage.getItem(GUEST_STORAGE_KEY);
        if (rawGuest) {
          const parsed = JSON.parse(rawGuest) as VerifiedGuestSession;
          if (parsed?.guestToken && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
            void import('../services/geminiService').then((m) => m.setGuestAuthToken(parsed.guestToken, parsed.expiresAt)).catch(() => {});
            setGuestSession(parsed);
            fetch('/api/quota', {
              headers: { Authorization: `Bearer ${parsed.guestToken}` },
            })
              .then(async (res) => {
                if (!res.ok) {
                  clearGuestSession();
                  return;
                }
                const data = await res.json().catch(() => null);
                if (data?.quota) {
                  const synced: VerifiedGuestSession = {
                    ...parsed,
                    used: data.quota.used ?? parsed.used,
                    limit: data.quota.limit ?? parsed.limit,
                  };
                  setGuestSession(synced);
                  sessionStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(synced));
                }
              })
              .catch(() => {});
          } else {
            sessionStorage.removeItem(GUEST_STORAGE_KEY);
          }
        }
      }
    } catch (e) {}

    setIsViewHydrated(true);
    // Mount-once URL auth token & guest session hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearGuestSession]);

  useEffect(() => {
    if (isViewHydrated && currentView !== 'login' && currentView !== 'landing') {
      try {
        localStorage.setItem('currentView', currentView);
        const expires = new Date();
        expires.setFullYear(expires.getFullYear() + 1);
        const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
        const sameSiteAttr = isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
        document.cookie = `currentView=${encodeURIComponent(currentView)}; expires=${expires.toUTCString()}; path=/; ${sameSiteAttr}`;
      } catch (e) {}
      if (session) {
        trackProductEvent({
          action: 'view_opened',
          category: 'navigation',
          label: currentView,
          toolType: currentView,
        });
      }
    }
  }, [currentView, isViewHydrated, session]);

  const toggleTheme = () => {
    const newTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(newTheme);
    localStorage.setItem('theme', newTheme);
    document.documentElement.classList.toggle('dark', newTheme === 'dark');
    logActivity({
      category: 'setting_adjustment',
      action: 'Platform Theme Toggled',
      summary: `Switched visual appearance to ${newTheme} mode`,
      status: 'success',
      metadata: { settingKey: 'theme', previousValue: theme, newValue: newTheme }
    });
  };

  const fetchAppData = useCallback(async (userId: string, email?: string, providedSession?: any) => {
    // 0. Instant sessionStorage hydration so reload renders profile/quota at 0ms
    if (typeof window !== 'undefined') {
      try {
        const cachedRaw = sessionStorage.getItem(`pm_profile_v1_${userId}`);
        if (cachedRaw) {
          const cachedProfile = JSON.parse(cachedRaw) as UserProfile;
          setUserProfile(prev => prev || cachedProfile);
        }
      } catch {
        // ignore storage errors
      }
    }

    getSupabaseHealth().then(setHealthStatus);

    const currentSession = providedSession || (await supabase.auth.getSession()).data.session;

    // 1. Fetch Profile, Quota, and Documents in parallel (Brain config loaded only for APP_ADMIN)
    const quotaPromise = currentSession?.access_token
      ? fetch('/api/quota', {
          headers: { Authorization: `Bearer ${currentSession.access_token}` },
        })
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null)
      : Promise.resolve(null);

    Promise.all([getOrCreateProfile(userId, email), quotaPromise]).then(([profile, qData]) => {
      if (profile) {
        let dailyUsed = profile.queries_used || 0;
        let dailyLimit = profile.queries_limit || 12;

        if (qData?.quota) {
          dailyUsed = qData.quota.isDeveloper ? 0 : qData.quota.used;
          dailyLimit = qData.quota.isDeveloper ? 999999 : (qData.quota.limit || 12);
        }

        const mappedProfile: UserProfile = {
          id: profile.id, email: profile.email || '',
          name: profile.name || email?.split('@')[0] || 'Educator',
          role: profile.role as UserRole, plan: profile.plan as SubscriptionPlan,
          workspaceName: profile.workspace_name || undefined,
          stakeholderRole: profile.stakeholder_role as StakeholderRole | undefined,
          queriesUsed: dailyUsed, queriesLimit: dailyLimit,
          generationCount: profile.generation_count || 0, successRate: profile.success_rate || 0,
          onboarding_completed: profile.onboarding_completed
        };
        setUserProfile(mappedProfile);
        if (mappedProfile.role === UserRole.APP_ADMIN && currentSession?.access_token) {
          fetch('/api/brain/get', {
            headers: { 'Authorization': `Bearer ${currentSession.access_token}` }
          })
          .then(res => (res.ok ? res.json() : null))
          .then(data => {
            if (data?.brain) {
              setBrain({
                id: data.brain.id,
                masterPrompt: data.brain.master_prompt,
                bloomRules: DEFAULT_BLOOM_RULES,
                version: data.brain.version || 1,
                isActive: data.brain.is_active,
                updatedAt: data.brain.updated_at
              });
            }
          })
          .catch(e => console.error("Neural Brain Fetch Error:", e));
        }
        if (typeof window !== 'undefined') {
          try {
            sessionStorage.setItem(`pm_profile_v1_${userId}`, JSON.stringify(mappedProfile));
          } catch {
            // ignore quota errors
          }
        }

        if (pendingRemixRef.current || pendingStarterRef.current) {
          setCurrentView('tools');
        }
      }
    });

    supabase.from('documents').select('*').eq('user_id', userId).order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) {
          setDocuments(data.map(d => ({
            id: d.id, userId: d.user_id, name: d.name, status: d.status as any,
            curriculumName: d.curriculum_name || d.name, authority: d.authority || 'General',
            subject: d.subject || 'General', gradeLevel: d.grade_level || 'Auto',
            versionYear: d.version_year || '2024', version: d.version || 1,
            geminiProcessed: d.rag_indexed, isSelected: d.is_selected,
            sourceType: d.source_type as any || 'markdown', extractedText: d.extracted_text,
            createdAt: d.created_at, isApproved: d.is_approved,
            documentSummary: d.document_summary,
            errorMessage: d.error_message
          })));
        }
      });
  }, []);

  useEffect(() => {
    if (!isViewHydrated) return;

    let isCancelled = false;
    let authSubscription: { unsubscribe: () => void } | null = null;

    const initializeAuth = async () => {
      try {
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, currentSession) => {
          if (isCancelled) return;
          console.log(`📡 [Auth] Event: ${event}`, currentSession ? "Session Active" : "No Session");
          
          if (event === 'PASSWORD_RECOVERY' || authModeRef.current === 'update-password') {
            console.log("🔑 [Auth] PASSWORD_RECOVERY event active. Staying in update-password mode.");
            setSession(currentSession);
            setAuthMode('update-password');
            authModeRef.current = 'update-password';
            setCurrentView('login');
            return;
          }

          if (currentSession) {
            clearGuestSession();
            setSession(currentSession);
            fetchAppData(currentSession.user.id, currentSession.user.email, currentSession);
            // If in password recovery flow, do not auto-route to dashboard
            setCurrentView(prev => {
              if (authModeRef.current === 'update-password') return 'login';
              if (pendingRemixRef.current) return 'tools';
              return (prev === 'landing' || prev === 'login') ? 'dashboard' : prev;
            });
          } else if (event === 'SIGNED_OUT') {
            console.warn("📡 [Auth] Explicit SIGNED_OUT event received");
            setSession(null);
            setAuthMode('login');
            authModeRef.current = 'login';
            setCurrentView('landing');
            localStorage.removeItem('currentView');
          } else if (event === 'INITIAL_SESSION' && !currentSession) {
            setSession((prev: any) => prev || null);
          }
        });
        if (isCancelled) {
          subscription.unsubscribe();
          return false;
        }
        authSubscription = subscription;

        const { data: { session: existingSession } } = await supabase.auth.getSession();
        if (isCancelled) return false;
        if (existingSession) {
          console.log("📡 [Auth] Existing session found via getSession");
          clearGuestSession();
          setSession(existingSession);
          fetchAppData(existingSession.user.id, existingSession.user.email, existingSession);
          setCurrentView(prev => {
            if (authModeRef.current === 'update-password') return 'login';
            if (pendingRemixRef.current) return 'tools';
            return (prev === 'landing' || prev === 'login') ? 'dashboard' : prev;
          });
        }
        return Boolean(existingSession);
      } catch (err) {
        console.error('📡 [System] Auth initialization failed:', err);
        return false;
      } finally {
        if (!isCancelled) {
          setIsAuthResolving(false);
        }
      }
    };

    initializeAuth().then((hasSession) => {
      if (isCancelled) return;
      // Prefetch core workspace views once for active sessions to keep landing load minimal
      if (hasSession && !initStarted.current && typeof window !== 'undefined') {
        initStarted.current = true;
        const prefetchCore = () => {
          void import('../views/Dashboard');
          void import('../views/Tools');
          void import('../views/Chat');
          void import('../views/Documents');
        };
        if ('requestIdleCallback' in window) {
          (window as any).requestIdleCallback(prefetchCore, { timeout: 600 });
        } else {
          setTimeout(prefetchCore, 150);
        }
      }
    });

    return () => {
      isCancelled = true;
      if (authSubscription) authSubscription.unsubscribe();
    };
  }, [fetchAppData, isViewHydrated, clearGuestSession]);

  useEffect(() => {
    if (pendingRemix && (session || guestSession) && authModeRef.current !== 'update-password') {
      setCurrentView('tools');
    }
  }, [pendingRemix, session, guestSession]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let sid = '';
    try {
      sid = window.sessionStorage.getItem('pm_live_presence_sid') || '';
      if (!sid) {
        sid =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        window.sessionStorage.setItem('pm_live_presence_sid', sid);
      }
    } catch {
      sid = `sess_${Date.now()}`;
    }

    const sendHeartbeat = () => {
      fetch('/api/stats/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          sessionId: sid,
          view: currentView,
          isGuest: Boolean(!session && guestSession),
        }),
      }).catch(() => {});
    };

    sendHeartbeat();
    const timer = setInterval(sendHeartbeat, 90_000);
    return () => clearInterval(timer);
  }, [currentView, session, guestSession]);

  // Only show full-screen auth resolving if the user is trying to view a protected workspace view
  const isProtectedView = currentView !== 'landing' && currentView !== 'login';
  if (isAuthResolving && isProtectedView && !bypassHandshake) return (
    <div className="h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950">
      <div className="bg-white dark:bg-slate-900 p-12 rounded-[4rem] shadow-2xl border dark:border-white/5 flex flex-col items-center">
        <BlinkingRobot size="lg" isThinking className="mb-6" />
        <div className="flex gap-2">
          <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]" />
          <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]" />
          <div className="w-2 h-2 bg-indigo-600 rounded-full animate-bounce" />
        </div>
      </div>
      <p className="mt-8 text-indigo-700 dark:text-indigo-300 font-black uppercase tracking-[0.4em] text-[10px]">Syncing Grid</p>
    </div>
  );
  
  if ((!session && !guestSession) || authMode === 'update-password' || currentView === 'login') {
    if (currentView === 'login' || authMode === 'update-password') {
      return (
        <>
          <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950"><Loader2 className="animate-spin text-indigo-600" size={32} /></div>}>
            <Login 
              initialMode={authMode} 
              initialError={urlAuthError}
              onTryGuest={() => void handleTryGuest()}
              onSession={(newSession) => {
                clearGuestSession();
                setSession(newSession);
                setAuthMode('login');
                authModeRef.current = 'login';
                setUrlAuthError(null);
                fetchAppData(newSession.user.id, newSession.user.email, newSession);
                setCurrentView(pendingRemixRef.current || pendingStarterRef.current ? 'tools' : 'dashboard');
              }} 
              onBack={() => {
                setAuthMode('login');
                authModeRef.current = 'login';
                setUrlAuthError(null);
                setCurrentView(session ? 'dashboard' : guestSession ? 'tools' : 'landing');
              }} 
            />
          </Suspense>
          {showGuestModal && (
            <Suspense fallback={null}>
              <GuestCaptchaModal
                isOpen={showGuestModal}
                onClose={() => setShowGuestModal(false)}
                onVerified={handleGuestVerified}
                onSwitchToSignup={() => {
                  setAuthMode('signup');
                  authModeRef.current = 'signup';
                  setCurrentView('login');
                }}
              />
            </Suspense>
          )}
        </>
      );
    }
    return (
      <>
        <Landing 
          onStart={(mode?: 'login' | 'signup') => { 
            const safeMode = normalizeAuthEntryMode(mode, 'login');
            setAuthMode(safeMode); 
            authModeRef.current = safeMode;
            setUrlAuthError(null);
            setCurrentView('login'); 
          }}
          onTryGuest={handleTryGuest}
          pendingRemixTitle={pendingRemix?.title}
        />
        {showGuestModal && (
          <Suspense fallback={null}>
            <GuestCaptchaModal
              isOpen={showGuestModal}
              onClose={() => setShowGuestModal(false)}
              onVerified={handleGuestVerified}
              onSwitchToSignup={() => {
                setAuthMode('signup');
                authModeRef.current = 'signup';
                setCurrentView('login');
              }}
            />
          </Suspense>
        )}
      </>
    );
  }

  const isGuestMode = !session && Boolean(guestSession);
  const fallbackIsAdmin = !isGuestMode && isAdminUser({
    email: session?.user?.email || '',
    role: UserRole.TEACHER,
  } as UserProfile);

  const safeProfile: UserProfile = isGuestMode
    ? {
        id: guestSession!.guestId,
        email: 'guest@preview',
        name: 'Guest Educator',
        role: UserRole.TEACHER,
        plan: SubscriptionPlan.FREE,
        queriesUsed: guestSession!.used,
        queriesLimit: guestSession!.limit,
        generationCount: 0,
        successRate: 0,
        isGuest: true,
      }
    : (userProfile || {
        id: session.user.id,
        email: session.user.email || '',
        name: 'Educator',
        role: fallbackIsAdmin ? UserRole.APP_ADMIN : UserRole.TEACHER,
        plan: fallbackIsAdmin ? SubscriptionPlan.ENTERPRISE : SubscriptionPlan.FREE,
        queriesUsed: 0,
        queriesLimit: fallbackIsAdmin ? 999999 : 12,
        generationCount: 0,
        successRate: 0,
      });

  const handleSelectDocument = (docId: string | null) => {
    setDocuments(prev => prev.map(d => ({ ...d, isSelected: docId ? d.id === docId : false })));
  };

  const handleRecordQueryUsage = () => {
    if (isGuestMode && guestSession) {
      const nextUsed = guestSession.used + 1;
      const updated = { ...guestSession, used: nextUsed };
      setGuestSession(updated);
      try {
        sessionStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // ignore storage errors
      }
      setUserProfile(p => (p ? { ...p, queriesUsed: nextUsed } : null));
      return;
    }
    setUserProfile(p => (p ? { ...p, queriesUsed: p.queriesUsed + 1 } : null));
  };

  const VIEW_TITLES: Record<string, string> = {
    dashboard: 'Dashboard',
    tools: 'Neural Tools',
    chat: 'Neural Chat',
    documents: 'Curriculum Vault',
    standards: 'Standards Browser',
    tracker: 'Progress Tracker',
    activity_log: 'Activity Log',
    pricing: 'Pricing Tiers',
    policy: 'Policy & Terms',
    brain: 'Master Recipe',
    audit: 'System Audit',
    mission: 'Mission Control',
    onboarding: 'Educator Setup',
  };
  const currentViewTitle = VIEW_TITLES[currentView] || currentView.replace(/[-_]/g, ' ');
  const remainingRuns = Math.max(0, safeProfile.queriesLimit - safeProfile.queriesUsed);

  return (
    <div className={`flex h-screen bg-[#F8FAFC] dark:bg-[#0B1120] overflow-hidden print:h-auto print:overflow-visible ${theme === 'dark' ? 'dark' : ''}`}>
      {/* Mobile / tablet backdrop — clicking anywhere outside closes the menu smoothly */}
      <div
        aria-hidden="true"
        onClick={() => setIsSidebarOpen(false)}
        className={`fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-[90] lg:hidden transition-opacity duration-200 ${
          isSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Responsive Sidebar Container (compositor-only slide on mobile, smooth width rail on desktop) */}
      <div
        className={`fixed inset-y-0 left-0 z-[100] lg:relative transition-[transform,width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] no-print ${
          isSidebarOpen ? 'translate-x-0 w-72' : '-translate-x-full w-72 lg:translate-x-0'
        } ${isCollapsed ? 'lg:w-[72px]' : 'lg:w-64'}`}
      >
        <Suspense fallback={<div className="w-64 h-full bg-slate-900 border-r border-slate-800" />}>
          <Sidebar
            currentView={currentView}
            onViewChange={navigateToView}
            userProfile={safeProfile}
            isCollapsed={isCollapsed}
            setIsCollapsed={handleSetCollapsed}
            onClose={() => setIsSidebarOpen(false)}
            theme={theme}
            toggleTheme={toggleTheme}
            onExitGuest={handleExitGuest}
          />
        </Suspense>
      </div>

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden print:overflow-visible">
        {!isGuestMode && safeProfile.role === UserRole.APP_ADMIN && (
          <Suspense fallback={null}>
            <ProviderStatusBar />
          </Suspense>
        )}

        {/* Ergonomic Workspace Header: Unified Menu Toggle + Breadcrumb + Quick Jump + Primary Action */}
        <header className="h-14 flex items-center justify-between gap-2 sm:gap-4 px-3 sm:px-5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800 z-40 shrink-0 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Unified Click-to-Open / Click-to-Close Menu Toggle (both Mobile & Desktop) */}
            <button
              type="button"
              onClick={handleToggleMenu}
              aria-label={isSidebarOpen || !isCollapsed ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isSidebarOpen || !isCollapsed}
              title="Toggle menu (Ctrl+B)"
              className="min-w-[42px] min-h-[42px] lg:min-w-[38px] lg:min-h-[38px] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-95"
            >
              <span className="lg:hidden">
                {isSidebarOpen ? <X size={20} /> : <Menu size={20} />}
              </span>
              <span className="hidden lg:inline-flex">
                {isCollapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
              </span>
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 text-sm">
              <button
                type="button"
                onClick={() => navigateToView('dashboard')}
                className="hidden sm:inline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium transition-colors whitespace-nowrap"
              >
                Workspace
              </button>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-600 select-none" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 tracking-tight truncate">
                {currentViewTitle}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Quick Jump trigger (Cmd+K / Ctrl+K) */}
            <button
              type="button"
              onClick={() => setIsQuickJumpOpen(true)}
              aria-label="Open quick jump navigation"
              className="hidden md:inline-flex items-center gap-2 min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Search size={14} />
              <span>Quick jump</span>
              <kbd className="font-mono text-[10px] text-slate-400 dark:text-slate-500 ml-1">Ctrl K</kbd>
            </button>

            {safeProfile.role !== UserRole.APP_ADMIN && (
              <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {isGuestMode
                  ? `Preview · ${remainingRuns}/${safeProfile.queriesLimit} left`
                  : `${remainingRuns}/${safeProfile.queriesLimit} runs today`}
              </span>
            )}

            <button
              type="button"
              onClick={async () => {
                if (typeof window === 'undefined') return;
                try {
                  await navigator.clipboard.writeText(window.location.origin);
                  setShareCopied(true);
                  setTimeout(() => setShareCopied(false), 2200);
                  if (!isGuestMode) {
                    trackProductEvent({
                      action: 'share_link_copied',
                      category: 'growth',
                      label: currentView,
                      toolType: currentView,
                    });
                  }
                } catch {
                  // ignore clipboard restriction
                }
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-[0.98]"
              title="Copy link to invite fellow educators"
            >
              {shareCopied ? <Check size={14} className="text-emerald-600 dark:text-emerald-400" /> : <Share2 size={14} />}
              <span className="hidden sm:inline">{shareCopied ? 'Copied' : 'Share'}</span>
            </button>

            {isGuestMode ? (
              <button
                type="button"
                onClick={() => handleExitGuest('signup')}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 active:scale-[0.98]"
              >
                <span>Create Free Account</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsFeedbackOpen(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 active:scale-[0.98]"
              >
                <MessageSquarePlus size={14} />
                <span>Feedback</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 pb-20 md:p-7 md:pb-20 lg:pb-8 custom-scrollbar print:overflow-visible print:p-0">
          <div key={currentView} className="max-w-6xl mx-auto w-full pm-view-enter">
            <Suspense fallback={<div className="flex justify-center p-20"><Loader2 className="animate-spin text-indigo-600" size={30} /></div>}>
              {(() => {
                const props = {
                  user: safeProfile,
                  documents: isGuestMode ? [] : documents,
                  onProfileUpdate: setUserProfile,
                  health: healthStatus as any,
                  onCheckHealth: () =>
                    isGuestMode ? Promise.resolve(true) : getSupabaseHealth().then(setHealthStatus).then(() => true),
                  onViewChange: navigateToView,
                };
                switch (currentView) {
                  case 'dashboard': return <Dashboard {...props} onExitGuest={handleExitGuest} />;
                  case 'chat': return <ChatView user={safeProfile} brain={brain} documents={isGuestMode ? [] : documents} onQuery={handleRecordQueryUsage} canQuery={safeProfile.queriesUsed < safeProfile.queriesLimit} onViewChange={navigateToView} onUpgradeFromGuest={() => handleExitGuest('signup')} onSelectDocument={handleSelectDocument} />;
                  case 'documents': return <DocumentsView documents={isGuestMode ? [] : documents} userProfile={safeProfile} onAddDocument={async () => { if (!isGuestMode) await fetchAppData(safeProfile.id, safeProfile.email); }} onUpdateDocument={async(id, u) => setDocuments(d => d.map(x => x.id === id ? {...x,...u}:x))} onDeleteDocument={async (id) => setDocuments(d => d.filter(x => x.id !== id))} isConnected={healthStatus.status === 'connected'} onUpgradeFromGuest={() => handleExitGuest('signup')} />;
                  case 'tools': return <ToolsView user={safeProfile} brain={brain} documents={isGuestMode ? [] : documents} onQuery={handleRecordQueryUsage} canQuery={safeProfile.queriesUsed < safeProfile.queriesLimit} onViewChange={navigateToView} onUpgradeFromGuest={() => handleExitGuest('signup')} onSelectDocument={handleSelectDocument} initialRemix={pendingRemix} onClearRemix={handleClearRemix} initialStarter={pendingStarter} onClearStarter={handleClearStarter} />;
                  case 'tracker': return <TrackerView user={safeProfile} documents={isGuestMode ? [] : documents} onUpgradeFromGuest={() => handleExitGuest('signup')} />;
                  case 'standards': return <StandardsBrowserView user={safeProfile} documents={isGuestMode ? [] : documents} />;
                  case 'activity_log': return <ActivityLogView user={safeProfile} documents={isGuestMode ? [] : documents} onViewChange={navigateToView} />;
                  case 'onboarding': return isGuestMode ? <ToolsView user={safeProfile} brain={brain} documents={[]} onQuery={handleRecordQueryUsage} canQuery={safeProfile.queriesUsed < safeProfile.queriesLimit} onViewChange={navigateToView} onUpgradeFromGuest={() => handleExitGuest('signup')} onSelectDocument={handleSelectDocument} initialRemix={pendingRemix} onClearRemix={handleClearRemix} initialStarter={pendingStarter} onClearStarter={handleClearStarter} /> : <OnboardingView user={safeProfile} onComplete={(p) => { setUserProfile(p); navigateToView('dashboard'); }} />;
                  case 'brain': return !isGuestMode && safeProfile.role === UserRole.APP_ADMIN ? <BrainControlView brain={brain} onUpdate={setBrain} /> : <Dashboard {...props} onExitGuest={handleExitGuest} />;
                  case 'audit': return !isGuestMode && safeProfile.role === UserRole.APP_ADMIN ? <AuditView user={safeProfile} /> : <Dashboard {...props} onExitGuest={handleExitGuest} />;
                  case 'mission': return !isGuestMode && safeProfile.role === UserRole.APP_ADMIN ? <MissionView /> : <Dashboard {...props} onExitGuest={handleExitGuest} />;
                  case 'pricing': return <PricingView currentPlan={safeProfile.plan} onUpgrade={() => isGuestMode ? handleExitGuest('signup') : navigateToView('dashboard')} />;
                  case 'policy': return <Policy onBack={() => navigateToView('pricing')} />;
                  default: return <Dashboard {...props} onExitGuest={handleExitGuest} />;
                }
              })()}
            </Suspense>
          </div>
        </main>

        {/* Thumb-Zone Mobile Bottom Quick Bar (56px height, <15% viewport cap) */}
        <nav
          aria-label="Quick mobile navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 z-40 grid grid-cols-4 px-2 no-print"
        >
          {[
            { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
            { id: 'tools', label: 'Tools', icon: Wrench },
            { id: 'chat', label: 'Chat', icon: BrainCircuit },
          ].map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors active:scale-95 ${
                  active
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsSidebarOpen((prev) => !prev)}
            aria-expanded={isSidebarOpen}
            aria-label={isSidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors active:scale-95 ${
              isSidebarOpen
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {isSidebarOpen ? <X size={18} /> : <Menu size={18} />}
            <span>{isSidebarOpen ? 'Close' : 'Menu'}</span>
          </button>
        </nav>
      </div>

      {isQuickJumpOpen && (
        <Suspense fallback={null}>
          <QuickJumpPalette
            isOpen={isQuickJumpOpen}
            onClose={() => setIsQuickJumpOpen(false)}
            currentView={currentView}
            recentViews={recentViews}
            onNavigate={navigateToView}
            theme={theme}
            onToggleTheme={toggleTheme}
            onToggleSidebar={handleToggleMenu}
            isAdmin={!isGuestMode && safeProfile.role === UserRole.APP_ADMIN}
          />
        </Suspense>
      )}

      {!isGuestMode && isFeedbackOpen && (
        <Suspense fallback={null}>
          <PilotFeedbackDrawer
            isOpen={isFeedbackOpen}
            onClose={() => setIsFeedbackOpen(false)}
            currentView={currentView}
          />
        </Suspense>
      )}
    </div>
  );
}
