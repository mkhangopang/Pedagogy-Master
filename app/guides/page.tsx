import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight, BookOpen, CheckCircle2, FileText } from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { APP_NAME } from '../../constants';
import { PUBLIC_TEACHER_GUIDES } from '../../lib/content/public-guides';

const siteUrl = (
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://pedagogymaster.ai'
).replace(/\/$/, '');

export const metadata: Metadata = {
  title: 'Teacher Lesson Planning Guides & SLO Templates – Pedagogy Master AI',
  description:
    'Practical, educator-reviewed guides for 5E lesson plans in Urdu and English, SLO alignment, three-tier differentiated worksheets, and lab rubrics.',
  alternates: {
    canonical: '/guides',
  },
  openGraph: {
    type: 'website',
    url: `${siteUrl}/guides`,
    title: 'Teacher Lesson Planning Guides & SLO Templates – Pedagogy Master AI',
    description:
      'Practical guides and worked classroom samples for 5E lessons, SLO alignment, differentiated worksheets, and observable rubrics.',
  },
};

export default function GuidesIndexPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandMark size={30} />
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {APP_NAME}
            </span>
          </Link>

          <nav aria-label="Public resources" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Link href="/" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Home
            </Link>
            <Link href="/samples" className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0">
              Sample Lessons
            </Link>
            <Link href="/guides" className="text-indigo-700 dark:text-indigo-300 font-semibold whitespace-nowrap shrink-0">
              Teacher Guides
            </Link>
          </nav>

          <Link
            href="/"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
          >
            Open Workspace
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
        <section className="space-y-4 max-w-3xl">
          <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            Educator Resource Hub · English, Urdu &amp; Sindhi
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Practical Guides for Standards-Aligned Lesson Design
          </h1>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            Every guide below is built around a real classroom task—complete with a worked sample, explicit curriculum context, verification checklist, and honest limitations. No login required to read or print.
          </p>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PUBLIC_TEACHER_GUIDES.map((guide) => (
            <article
              key={guide.slug}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-7 flex flex-col justify-between gap-5 hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{guide.gradeLevel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{guide.subject}</span>
                  <span aria-hidden="true">·</span>
                  <span>{guide.languages}</span>
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  <Link href={`/guides/${guide.slug}`} className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                    {guide.title}
                  </Link>
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {guide.directAnswer.whatItDoes}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Updated {guide.updatedDate}
                </span>
                <Link
                  href={`/guides/${guide.slug}`}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:underline whitespace-nowrap"
                >
                  Read guide &amp; sample
                  <ArrowRight size={15} />
                </Link>
              </div>
            </article>
          ))}
        </section>

        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <BookOpen size={15} />
              <span>Evidence-Backed Sample Library</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Inspect Complete Classroom Samples Before Signing Up
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Review full 5E lessons, three-tier worksheets, and lab rubrics with source SLO excerpts, reviewer notes, and classroom limitations.
            </p>
          </div>
          <Link
            href="/samples"
            className="px-5 py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <FileText size={16} />
            Browse Sample Library
          </Link>
        </section>

        <section className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400" />
            All guides reviewed for classroom feasibility and curriculum alignment clarity.
          </span>
          <Link href="/" className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline">
            Return to {APP_NAME}
          </Link>
        </section>
      </main>
    </div>
  );
}
