'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Cpu,
  Database,
  FileText,
  Globe,
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { APP_NAME } from '../constants';
import { BrandMark } from '../components/BrandMark';
import { SocialMediaLinks } from '../components/SocialMediaLinks';
import { LivePulseBanner } from '../components/LivePulseBanner';
import { LANDING_TEACHER_FAQS } from '../lib/content/public-guides';

export interface QuickTryStarter {
  prompt?: string;
  toolType?: string;
  title?: string;
}

interface LandingProps {
  onStart: (mode?: 'login' | 'signup') => void;
  onTryGuest?: (starter?: QuickTryStarter) => void;
  pendingRemixTitle?: string;
}

type PreviewTabId = 'lesson' | 'worksheet' | 'rubric' | 'slo';

const QUICK_TRY_PRESETS: Array<{
  id: PreviewTabId;
  chipLabel: string;
  toolType: string;
  prompt: string;
}> = [
  {
    id: 'lesson',
    chipLabel: 'Photosynthesis 5E (Gr 8)',
    toolType: 'master_plan',
    prompt: 'Create a 45-minute 5E lesson plan on Photosynthesis for Grade 8 Science with formative exit questions.',
  },
  {
    id: 'worksheet',
    chipLabel: 'Fractions 3-Tier Worksheet',
    toolType: 'differentiated_worksheets',
    prompt: 'Generate a Three-Tier Differentiated Worksheet (Support, Core, Challenge + Answer Key) on Grade 5 Equivalent Fractions.',
  },
  {
    id: 'rubric',
    chipLabel: 'IGCSE Lab Rubric',
    toolType: 'fidelity_rubric',
    prompt: 'Build a 4-level Cambridge IGCSE Physics Lab Investigation rubric with measurable scoring criteria.',
  },
  {
    id: 'slo',
    chipLabel: 'SLO Coverage Audit',
    toolType: 'audit_tagger',
    prompt: 'Run a Grade 9 Science SLO coverage & Bloom cognitive balance audit highlighting key student misconceptions.',
  },
];

const PREVIEW_TABS: Record<
  PreviewTabId,
  {
    label: string;
    standardCode: string;
    framework: string;
    title: string;
    summary: string;
    toolType: string;
    starterPrompt: string;
    metrics: { label: string; value: string }[];
    items: { code: string; title: string; detail: string }[];
  }
> = {
  lesson: {
    label: '5E Lesson',
    standardCode: 'SLO-P9.04',
    framework: 'Sindh Board • Grade 9 Physics',
    title: 'Newton’s Second Law & Net Force Vectors',
    summary:
      '45-minute inquiry sequence scaffolded from hands-on cart acceleration labs to algebraic modeling.',
    toolType: 'master_plan',
    starterPrompt: 'Create a 45-minute 5E lesson plan on Newton’s Second Law and Net Force Vectors for Grade 9 Physics.',
    metrics: [
      { label: 'Duration', value: '45 min' },
      { label: 'Bloom Level', value: 'Apply / Analyze' },
      { label: 'Languages', value: 'EN / UR / SD' },
    ],
    items: [
      {
        code: '01 Engage',
        title: 'Dual-cart pulley demonstration',
        detail: 'Students predict acceleration ratio before releasing unequal suspended masses.',
      },
      {
        code: '02 Explore',
        title: 'Ticker-tape velocity measurement',
        detail: 'Measure displacement intervals across 3 mass steps using F = m·a tables.',
      },
      {
        code: '03 Evaluate',
        title: 'Exit diagnostic (4 items)',
        detail: 'Auto-checked numerical and free-body diagram reasoning prompts.',
      },
    ],
  },
  worksheet: {
    label: '3-Tier Sheet',
    standardCode: 'MATH-G5.3',
    framework: 'Mixed-Ability • Support / Core / Challenge',
    title: 'Equivalent Fractions & Unlike Denominators',
    summary:
      'Ready-to-print three-tier classroom handout plus complete teacher answer key in one run.',
    toolType: 'differentiated_worksheets',
    starterPrompt: 'Generate a Three-Tier Differentiated Worksheet (Support, Core, Challenge + Answer Key) on Grade 5 Equivalent Fractions.',
    metrics: [
      { label: 'Tiers', value: 'Support / Core / + ' },
      { label: 'Answer Key', value: 'Included' },
      { label: 'Prep Time', value: '~20 sec' },
    ],
    items: [
      {
        code: 'Tier 1 Support',
        title: 'Visual fraction bars & guided step boxes',
        detail: 'Sentence starters and visual shading models for foundational learners.',
      },
      {
        code: 'Tier 2 Core',
        title: 'Standard procedural & word problems',
        detail: '6 curriculum-aligned equivalence & comparison tasks with workspace lines.',
      },
      {
        code: 'Tier 3 Challenge',
        title: 'Multi-step error analysis & reasoning',
        detail: 'Open-ended justification problems plus full teacher answer key.',
      },
    ],
  },
  rubric: {
    label: 'Bloom Rubric',
    standardCode: 'IGCSE-0625',
    framework: 'Cambridge IGCSE • Lab Investigation',
    title: 'Experimental Method & Error Analysis Rubric',
    summary:
      'Four-level observable criterion scale calibrated for laboratory notebooks and practical assessments.',
    toolType: 'fidelity_rubric',
    starterPrompt: 'Build a 4-level Cambridge IGCSE Physics Lab Investigation rubric with measurable scoring criteria.',
    metrics: [
      { label: 'Criteria', value: '4 Domains' },
      { label: 'Max Score', value: '16 pts' },
      { label: 'Scale', value: 'Exemplary → Emerging' },
    ],
    items: [
      {
        code: '4 pts',
        title: 'Variable isolation & control',
        detail: 'Identifies independent, dependent, and three controlled parameters explicitly.',
      },
      {
        code: '4 pts',
        title: 'Uncertainty & unit fidelity',
        detail: 'Records instrument resolution (±0.01 s) and converts SI units without loss.',
      },
      {
        code: '4 pts',
        title: 'Evidence-backed conclusion',
        detail: 'Cites gradient error bounds directly when evaluating linear proportionality.',
      },
    ],
  },
  slo: {
    label: 'SLO Audit',
    standardCode: 'KSA-V2030',
    framework: 'Curriculum Coverage • Term 2',
    title: 'Term Coverage & Cognitive Balance Report',
    summary:
      'Cross-references uploaded PDF syllabus chapters against completed assessments and lesson plans.',
    toolType: 'audit_tagger',
    starterPrompt: 'Run a Grade 9 Science SLO coverage & Bloom cognitive balance audit highlighting key student misconceptions.',
    metrics: [
      { label: 'SLOs Mapped', value: '24 / 28' },
      { label: 'Coverage', value: '86%' },
      { label: 'Gaps Flagged', value: '4 Units' },
    ],
    items: [
      {
        code: 'Covered',
        title: 'Kinematics & Force Equilibrium (10/10 SLOs)',
        detail: 'Verified across 3 lesson plans, 2 quizzes, and 1 practical rubric.',
      },
      {
        code: 'Partial',
        title: 'Thermal Energy Transfer (6/8 SLOs)',
        detail: 'Missing formative check for specific heat capacity misconceptions.',
      },
      {
        code: 'Action',
        title: 'Generate targeted review quiz',
        detail: 'Synthesize 6 Bloom-Analyze questions anchored to the remaining 2 SLOs.',
      },
    ],
  },
};

const Landing: React.FC<LandingProps> = ({ onStart, onTryGuest, pendingRemixTitle }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activePreview, setActivePreview] = useState<PreviewTabId>('lesson');
  const [quickPrompt, setQuickPrompt] = useState('');
  const [quickToolType, setQuickToolType] = useState<string>('master_plan');
  const [launchingQuick, setLaunchingQuick] = useState(false);
  const currentYear = new Date().getFullYear();

  const currentTab = PREVIEW_TABS[activePreview];

  const closeMobileMenu = () => setMobileMenuOpen(false);

  const handleHeroQuickTry = async (overridePrompt?: string, overrideTool?: string) => {
    const promptToRun = (overridePrompt ?? quickPrompt).trim() || currentTab.starterPrompt;
    const toolToRun = overrideTool || quickToolType || currentTab.toolType;
    if (onTryGuest) {
      setLaunchingQuick(true);
      try {
        await onTryGuest({
          prompt: promptToRun,
          toolType: toolToRun,
          title: promptToRun.slice(0, 80),
        });
      } finally {
        setLaunchingQuick(false);
      }
      return;
    }
    onStart('signup');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden selection:bg-indigo-600 selection:text-white font-sans scroll-smooth">
      {/* Skip Navigation Link for Accessibility & SEO */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[250] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-indigo-600 focus:text-white focus:font-bold focus:text-sm focus:shadow-xl"
      >
        Skip to main content
      </a>

      {/* Subtle architectural background grid (lightweight CSS only, zero heavy GPU blur) */}
      <div
        className="fixed inset-0 z-0 pointer-events-none opacity-[0.035] dark:opacity-[0.055]"
        aria-hidden="true"
        style={{
          backgroundImage: 'radial-gradient(#4f46e5 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Sticky 3-Zone Top Bar */}
      <header className="sticky top-0 z-[150] bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto h-16 md:h-[68px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Left: Brand Monogram + Wordmark */}
          <a
            href="#main-content"
            className="flex items-center gap-2.5 sm:gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-xl py-1 shrink-0"
          >
            <BrandMark size={36} className="shrink-0 transition-transform duration-200 group-hover:scale-105" />
            <span className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100 tracking-tight whitespace-nowrap">
              {APP_NAME}
            </span>
          </a>

          {/* Center: Single-line Primary Navigation Links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-6">
            <a
              href="#capabilities"
              className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0 py-2"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0 py-2"
            >
              Workflow
            </a>
            <Link
              href="/samples"
              className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0 py-2"
            >
              Samples
            </Link>
            <Link
              href="/guides"
              className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0 py-2"
            >
              Guides
            </Link>
            <a
              href="#faq"
              className="text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0 py-2"
            >
              FAQ
            </a>
          </nav>

          {/* Right: Desktop Actions */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            {onTryGuest && (
              <button
                type="button"
                onClick={() => onTryGuest()}
                className="px-3.5 py-2 text-sm font-semibold text-teal-700 dark:text-teal-300 hover:text-teal-800 dark:hover:text-teal-200 transition-colors whitespace-nowrap shrink-0"
              >
                Try Free (No Sign-Up)
              </button>
            )}
            <button
              type="button"
              onClick={() => onStart('login')}
              className="px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onStart('signup')}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-sm shadow-indigo-600/20 transition-all whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
          </div>

          {/* Mobile Action + Drawer Toggle */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onStart('login')}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-indigo-500 transition-colors whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div
            id="mobile-nav-drawer"
            className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2 shadow-xl"
          >
            <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-2">
              <a
                href="#capabilities"
                onClick={closeMobileMenu}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center"
              >
                Capabilities
              </a>
              <a
                href="#workflow"
                onClick={closeMobileMenu}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center"
              >
                Workflow
              </a>
              <Link
                href="/samples"
                onClick={closeMobileMenu}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center"
              >
                Sample Lessons
              </Link>
              <Link
                href="/guides"
                onClick={closeMobileMenu}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 flex items-center"
              >
                Teacher Guides
              </Link>
            </nav>
            <div className="pt-2 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  onStart('signup');
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition-colors"
              >
                Create Free Account
              </button>
              {onTryGuest && (
                <button
                  type="button"
                  onClick={() => {
                    closeMobileMenu();
                    onTryGuest();
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm transition-colors"
                >
                  Try Free (No Sign-Up)
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="relative z-10">
        {pendingRemixTitle && (
          <div className="bg-indigo-600 text-white border-b border-indigo-500">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-semibold truncate">
                Ready to clone &amp; customize: <span className="font-extrabold">{pendingRemixTitle}</span>
              </p>
              <div className="flex items-center gap-2 shrink-0">
                {onTryGuest && (
                  <button
                    type="button"
                    onClick={() => onTryGuest()}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs whitespace-nowrap"
                  >
                    Open in Guest Preview
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onStart('signup')}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-white text-indigo-950 hover:bg-indigo-50 font-extrabold text-xs whitespace-nowrap"
                >
                  Create Free Account
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Hero Section */}
        <section
          aria-labelledby="hero-heading"
          className="pt-10 pb-16 sm:pt-14 sm:pb-20 lg:pt-20 lg:pb-24 px-4 sm:px-6 lg:px-8"
        >
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-6 sm:space-y-7 text-center lg:text-left">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-indigo-700 dark:text-indigo-300">
                AI Lesson &amp; Curriculum Studio • EN / اردو / سنڌي
              </p>

              <h1
                id="hero-heading"
                className="text-[clamp(2.25rem,4.5vw,4.1rem)] font-extrabold text-slate-900 dark:text-slate-100 tracking-tight leading-[1.06] text-balance"
              >
                Lesson Plans, Worksheets &amp; Rubrics{' '}
                <span className="text-indigo-600 dark:text-indigo-400">
                  Built in 20 Seconds.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed font-medium max-w-xl mx-auto lg:mx-0">
                Type any topic or upload your syllabus PDF to generate 5E lesson plans, 3-tier worksheets, Bloom quizzes, and SLO audits — free to try in 1 click, no sign-up required.
              </p>

              {/* Zero-Friction Instant Quick-Try Bar */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-3.5 shadow-lg shadow-slate-200/60 dark:shadow-none max-w-xl mx-auto lg:mx-0 space-y-2.5 text-left">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleHeroQuickTry();
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={quickPrompt}
                    onChange={(e) => setQuickPrompt(e.target.value)}
                    aria-label="Enter a topic or grade level to try free"
                    placeholder="e.g. Grade 8 Photosynthesis 5E or Fractions Worksheet..."
                    className="flex-1 min-h-[46px] px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={launchingQuick}
                    className="min-h-[46px] px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-sm shadow-md shadow-indigo-600/20 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {launchingQuick ? 'Opening...' : 'Try Free Now'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                    Instant examples:
                  </span>
                  {QUICK_TRY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setActivePreview(preset.id);
                        setQuickPrompt(preset.prompt);
                        setQuickToolType(preset.toolType);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                        activePreview === preset.id && quickPrompt === preset.prompt
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-400'
                      }`}
                    >
                      {preset.chipLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center lg:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => onStart('signup')}
                  className="min-h-[46px] px-6 py-3 bg-slate-900 dark:bg-slate-100 hover:opacity-90 text-white dark:text-slate-950 rounded-2xl font-bold text-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                  Create Free Account (12 runs/day)
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStart('login')}
                  className="min-h-[46px] px-5 py-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-2xl font-bold text-sm hover:border-indigo-500 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  Sindh Board, IGCSE &amp; KSA Vision 2030
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  Word (.docx), PDF &amp; WhatsApp Brief
                </span>
              </div>
            </div>

            {/* Interactive Curriculum Artifact Preview */}
            <div className="lg:col-span-6">
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
                {/* Preview Header + Interactive Mode Switcher */}
                <div className="px-4 sm:px-6 py-4 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-xs font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 rounded-lg shrink-0">
                      {currentTab.standardCode}
                    </span>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                      {currentTab.framework}
                    </span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Sample instructional artifact modes"
                    className="grid grid-cols-4 gap-1 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-xl shrink-0"
                  >
                    {(['lesson', 'worksheet', 'rubric', 'slo'] as PreviewTabId[]).map((tabId) => {
                      const active = activePreview === tabId;
                      return (
                        <button
                          key={tabId}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActivePreview(tabId)}
                          className={`min-h-[36px] px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap ${
                            active
                              ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {PREVIEW_TABS[tabId].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Preview Body */}
                <div className="p-5 sm:p-6 space-y-5">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                      {currentTab.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                      {currentTab.summary}
                    </p>
                  </div>

                  {/* Tabular Metrics Strip */}
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                    {currentTab.metrics.map((m) => (
                      <div
                        key={m.label}
                        className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800"
                      >
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {m.label}
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums truncate">
                          {m.value}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Structured Output Rows */}
                  <div className="space-y-2.5">
                    {currentTab.items.map((row) => (
                      <div
                        key={row.code}
                        className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex items-start gap-3"
                      >
                        <span className="font-mono text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-1 rounded-lg shrink-0 mt-0.5">
                          {row.code}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {row.title}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                            {row.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800">
                    <Link
                      href="/samples"
                      className="text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1"
                    >
                      Inspect full reviewed sample lessons (no login)
                      <ArrowUpRight size={13} />
                    </Link>
                    <button
                      type="button"
                      disabled={launchingQuick}
                      onClick={() => void handleHeroQuickTry(currentTab.starterPrompt, currentTab.toolType)}
                      className="min-h-[40px] px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      Customize This Sample Free
                      <ArrowUpRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Platform Activity Pulse */}
        <LivePulseBanner variant="landing" currentView="landing" />

        {/* Capabilities Bento Grid */}
        <section
          id="capabilities"
          aria-labelledby="capabilities-heading"
          className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 border-t border-slate-200/70 dark:border-slate-800/70"
        >
          <div className="max-w-7xl mx-auto space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-indigo-700 dark:text-indigo-300">
                Core Capabilities
              </p>
              <h2
                id="capabilities-heading"
                className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight"
              >
                Built for Real Classroom Workflows.
              </h2>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                From permanent syllabus indexing to multilingual lesson export, every tool focuses on accuracy, speed, and institutional standards.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6">
              <BentoNode
                index="01"
                span="md:col-span-5"
                icon={<Database className="text-indigo-600 dark:text-indigo-400" />}
                title="Curriculum Vault"
                desc="Upload textbook PDFs and scheme documents once. Index key chapters and select them as grounded context for any generation run."
              />
              <BentoNode
                index="02"
                span="md:col-span-7"
                icon={<Zap className="text-emerald-600 dark:text-emerald-400" />}
                title="5E, Quiz & Rubric Engine"
                desc="Produce complete 5E or Madeline Hunter lesson plans, Bloom-balanced quizzes, and observable criterion rubrics ready for Word or PDF download."
                accent="bg-emerald-500/[0.03]"
              />
              <BentoNode
                index="03"
                span="md:col-span-7"
                icon={<Target className="text-amber-600 dark:text-amber-400" />}
                title="SLO Coverage Tracker"
                desc="Audit student learning objectives across subjects and grades, flag uncovered topics, and track term completion in real time."
                accent="bg-amber-500/[0.03]"
              />
              <BentoNode
                index="04"
                span="md:col-span-5"
                icon={<Compass className="text-purple-600 dark:text-purple-400" />}
                title="STREAM Maker Projects"
                desc="Turn everyday classroom materials or lab photos into safe, hands-on interdisciplinary projects with built-in sensitivity filtering."
              />
            </div>
          </div>
        </section>

        {/* Workflow & Regional Standards Section */}
        <section
          id="workflow"
          aria-labelledby="workflow-heading"
          className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-slate-100/80 dark:bg-slate-900/50 border-y border-slate-200/70 dark:border-slate-800/70"
        >
          <div
            id="standards"
            className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center"
          >
            <div className="lg:col-span-6 space-y-6">
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-indigo-700 dark:text-indigo-300">
                Standards &amp; Multilingual Hub
              </p>
              <h2
                id="workflow-heading"
                className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-tight"
              >
                One Hub for English, Urdu &amp; Sindhi Pedagogy.
              </h2>
              <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                Stop rewriting lesson templates from scratch. Anchor plans directly to Sindh Textbook Board, KSA Vision 2030, or Cambridge IGCSE frameworks, then translate artifacts cleanly while preserving RTL layout and mathematical notation.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                <FeaturePoint text="Markdown & LaTeX Equation Support" />
                <FeaturePoint text="Bloom’s Taxonomy Cognitive Tagging" />
                <FeaturePoint text="RTL Urdu & Sindhi Export Fidelity" />
                <FeaturePoint text="Differentiated Learner Scaffolds" />
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onStart('signup')}
                  className="min-h-[44px] inline-flex items-center gap-2 text-sm font-bold text-indigo-700 dark:text-indigo-300 hover:text-indigo-800 dark:hover:text-indigo-200 group transition-colors"
                >
                  Start Building Lesson Plans
                  <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              <AppCard
                label="01 · Set Class Context"
                icon={<FileText size={20} />}
                desc="Choose grade, duration, materials, and language—skipped fields show explicit assumptions"
              />
              <AppCard
                label="02 · Link Syllabus or SLO"
                icon={<BookOpen size={20} />}
                desc="Select a curriculum PDF or target outcome, or draft clearly marked as unverified"
              />
              <AppCard
                label="03 · Audit & Teachability"
                icon={<ClipboardCheck size={20} />}
                desc="Inspect source citations, fix pacing or assessment mismatches, and edit one section at a time"
              />
              <AppCard
                label="04 · Export Cleanly"
                icon={<Globe size={20} />}
                desc="Download classroom-ready Word (.docx) or print PDF with clean English, Urdu, and Sindhi RTL layout"
              />
            </div>
          </div>
        </section>

        {/* Teacher FAQ & Direct Answers (AEO + Educator Clarity) */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-b border-slate-200/70 dark:border-slate-800/70"
        >
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'FAQPage',
                mainEntity: LANDING_TEACHER_FAQS.map((item) => ({
                  '@type': 'Question',
                  name: item.question,
                  acceptedAnswer: {
                    '@type': 'Answer',
                    text: item.answer,
                  },
                })),
              }).replace(/</g, '\\u003c'),
            }}
          />
          <div className="max-w-7xl mx-auto space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2.5">
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-indigo-700 dark:text-indigo-300">
                  Straight Answers for Educators
                </p>
                <h2
                  id="faq-heading"
                  className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight"
                >
                  How Alignment, Languages &amp; Privacy Work.
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm font-bold">
                <Link
                  href="/samples"
                  className="text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1"
                >
                  Browse Sample Library <ArrowUpRight size={14} />
                </Link>
                <Link
                  href="/guides"
                  className="text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
                >
                  Read Teacher Guides <ArrowUpRight size={14} />
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {LANDING_TEACHER_FAQS.map((item) => (
                <article
                  key={item.question}
                  className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
                >
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {item.question}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.answer}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Free Public Access & Social Sharing Section */}
        <section
          id="pricing-access"
          aria-labelledby="access-heading"
          className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8"
        >
          <div className="max-w-7xl mx-auto bg-gradient-to-br from-indigo-700 via-indigo-600 to-slate-900 rounded-3xl sm:rounded-[2.5rem] p-7 sm:p-12 lg:p-16 text-white shadow-2xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-10 lg:gap-14">
              <div className="flex-1 space-y-5 max-w-2xl">
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-300">
                  Public Free Access Open ($0 / Month)
                </p>
                <h2
                  id="access-heading"
                  className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight"
                >
                  Elevate Your Instruction Today.
                </h2>
                <p className="text-base sm:text-lg text-indigo-100 font-medium leading-relaxed">
                  Every educator receives immediate access on the active Free Plan with fair daily synthesis limits. Share {APP_NAME} with teachers, coordinators, and schools in your network.
                </p>
                <div className="flex flex-wrap gap-6 pt-1 text-xs font-semibold text-indigo-100">
                  <span className="inline-flex items-center gap-2">
                    <Lock size={15} className="text-emerald-300 shrink-0" />
                    Private Workspace Documents
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck size={15} className="text-emerald-300 shrink-0" />
                    Zero Credit Card Required
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <Layers size={15} className="text-emerald-300 shrink-0" />
                    5-Run Guest Preview Available
                  </span>
                </div>
              </div>

              <div className="shrink-0 flex flex-col items-stretch sm:items-start lg:items-end gap-5">
                <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => onStart('signup')}
                    className="min-h-[48px] px-8 py-4 bg-white text-indigo-950 rounded-2xl font-extrabold text-base shadow-xl hover:bg-indigo-50 transition-colors whitespace-nowrap"
                  >
                    Get Started Free
                  </button>
                  {onTryGuest && (
                    <button
                      type="button"
                      onClick={() => onTryGuest()}
                      className="min-h-[48px] px-6 py-4 bg-white/10 hover:bg-white/20 border border-white/25 text-white rounded-2xl font-bold text-sm transition-colors whitespace-nowrap"
                    >
                      Try Guest Preview
                    </button>
                  )}
                </div>

                <div className="space-y-2 w-full sm:w-auto">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-indigo-200 lg:text-right">
                    Share with fellow educators
                  </span>
                  <SocialMediaLinks variant="dark-surface" showLabelsOnDesktop={false} />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Semantic Footer with BrandMark, Responsive Links & Social Media Bar */}
      <footer className="py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 relative z-10">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            {/* Brand & Social Column */}
            <div className="lg:col-span-5 space-y-5">
              <div className="flex items-center gap-3">
                <BrandMark size={38} className="shrink-0" />
                <span className="text-xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                  {APP_NAME}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed max-w-md">
                Standards-aligned curriculum workspace for lesson planning, assessment design, bilingual Urdu and Sindhi translation, and SLO mastery tracking.
              </p>
              <div className="space-y-2.5 pt-1">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Connect &amp; Share
                </p>
                <SocialMediaLinks variant="default" />
              </div>
            </div>

            {/* Footer Link Columns (using H3 to preserve strict H1 -> H2 -> H3 hierarchy) */}
            <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
              <div className="space-y-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Platform
                </h3>
                <ul className="space-y-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                  <li>
                    <a href="#capabilities" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      Curriculum Vault
                    </a>
                  </li>
                  <li>
                    <a href="#capabilities" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      5E &amp; Rubric Tools
                    </a>
                  </li>
                  <li>
                    <a href="#capabilities" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      SLO Tracker
                    </a>
                  </li>
                  <li>
                    <a href="#capabilities" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      STREAM Generator
                    </a>
                  </li>
                </ul>
              </div>

              <div className="space-y-4">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Guides &amp; Samples
                </h3>
                <ul className="space-y-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                  <li>
                    <Link href="/samples" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      Reviewed Sample Lessons
                    </Link>
                  </li>
                  <li>
                    <Link href="/guides" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      All Teacher Guides
                    </Link>
                  </li>
                  <li>
                    <Link href="/guides/5e-lesson-plan-urdu" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      5E Lesson Plan in Urdu
                    </Link>
                  </li>
                  <li>
                    <Link href="/guides/map-lesson-to-slo" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      Map Lessons to SLOs
                    </Link>
                  </li>
                </ul>
              </div>

              <div className="space-y-4 col-span-2 sm:col-span-1">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-slate-100">
                  Workspace Access
                </h3>
                <ul className="space-y-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                  <li>
                    <button
                      type="button"
                      onClick={() => onStart('signup')}
                      className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors text-left"
                    >
                      Create Free Account
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => onStart('login')}
                      className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors text-left"
                    >
                      Educator Sign In
                    </button>
                  </li>
                  {onTryGuest && (
                    <li>
                      <button
                        type="button"
                        onClick={() => onTryGuest()}
                        className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors text-left"
                      >
                        Try Guest Preview
                      </button>
                    </li>
                  )}
                  <li>
                    <a href="#pricing-access" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                      Free Access Overview
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs font-medium text-slate-500 dark:text-slate-400">
            <p>
              &copy; {currentYear} {APP_NAME}. Built for educators, coordinators, and schools.
            </p>
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold">
              <Cpu size={14} aria-hidden="true" />
              <span>Standards-Grounded Curriculum Engine</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

interface BentoNodeProps {
  index: string;
  span: string;
  icon: React.ReactElement<{ size?: number }>;
  title: string;
  desc: string;
  accent?: string;
}

const BentoNode: React.FC<BentoNodeProps> = ({ index, span, icon, title, desc, accent }) => (
  <article
    className={`${span} p-7 sm:p-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-sm hover:shadow-lg hover:border-indigo-500/40 transition-all duration-300 relative overflow-hidden`}
  >
    {accent && <div className={`absolute inset-0 ${accent} pointer-events-none`} aria-hidden="true" />}
    <div className="flex items-center justify-between gap-4 mb-6 relative z-10">
      <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center shrink-0">
        {React.cloneElement(icon, { size: 24 })}
      </div>
      <span className="font-mono text-xs font-bold text-slate-400 dark:text-slate-500 tabular-nums">
        {index}
      </span>
    </div>
    <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2.5 tracking-tight relative z-10">
      {title}
    </h3>
    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-medium relative z-10">
      {desc}
    </p>
  </article>
);

const FeaturePoint = ({ text }: { text: string }) => (
  <div className="flex items-center gap-2.5">
    <CheckCircle2 size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{text}</span>
  </div>
);

interface AppCardProps {
  label: string;
  desc: string;
  icon: React.ReactNode;
}

const AppCard: React.FC<AppCardProps> = ({ label, desc, icon }) => (
  <div className="bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
    <div className="w-10 h-10 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded-xl flex items-center justify-center mb-4">
      {icon}
    </div>
    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1 tracking-tight">
      {label}
    </h3>
    <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">{desc}</p>
  </div>
);

export default Landing;
