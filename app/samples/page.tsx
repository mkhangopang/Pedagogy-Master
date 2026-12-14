import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  FileSearch,
} from 'lucide-react';
import { BrandMark } from '../../components/BrandMark';
import { APP_NAME } from '../../constants';
import { REVIEWED_SAMPLE_LESSONS } from '../../lib/content/public-guides';
import { markdownToHtml } from '../../lib/markdown-renderer';

const siteUrl = (
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://pedagogymaster.ai'
).replace(/\/$/, '');

export const metadata: Metadata = {
  title: 'Educator-Reviewed Sample Lessons & Worksheets – Pedagogy Master AI',
  description:
    'Inspect complete 5E lesson plans, three-tier differentiated worksheets, and 4-level lab rubrics with source SLO excerpts and limitations before signing up.',
  alternates: {
    canonical: '/samples',
  },
  openGraph: {
    type: 'website',
    url: `${siteUrl}/samples`,
    title: 'Educator-Reviewed Sample Lessons & Worksheets – Pedagogy Master AI',
    description:
      'Complete inspectable classroom samples for Sindh Board, SNC, and Cambridge IGCSE in English, Urdu, and Sindhi.',
  },
};

export default function PublicSamplesPage() {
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
            <Link href="/" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              Home
            </Link>
            <Link href="/samples" className="text-indigo-700 dark:text-indigo-300 font-semibold whitespace-nowrap shrink-0">
              Sample Lessons
            </Link>
            <Link href="/guides" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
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
            Evidence-Backed Exemplars · No Sign-Up Required
          </p>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Inspect Complete Classroom Samples Before Signing Up
          </h1>
          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
            Each sample below lists its curriculum context, reviewer desk, review date, verbatim SLO evidence excerpt, and classroom limitations—so you can judge instructional quality firsthand.
          </p>
        </section>

        <div className="space-y-10">
          {REVIEWED_SAMPLE_LESSONS.map((sample) => {
            const html = markdownToHtml(sample.markdown, 'ltr');
            return (
              <article
                key={sample.id}
                id={sample.id}
                className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden"
              >
                <div className="p-6 sm:p-8 border-b border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{sample.grade}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.pedagogy}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.duration}</span>
                    <span aria-hidden="true">·</span>
                    <span>{sample.languages}</span>
                  </div>

                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                        {sample.title}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Reviewed by <strong className="text-slate-700 dark:text-slate-200">{sample.reviewer}</strong> · Reviewed {sample.reviewDate} · {sample.curriculum}
                      </p>
                    </div>
                    <Link
                      href="/"
                      className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start"
                    >
                      Customize in Workspace
                      <ArrowRight size={14} />
                    </Link>
                  </div>

                  {/* Evidence Excerpt & Limitations Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                        <FileSearch size={14} />
                        <span>Alignment Evidence ({sample.evidenceCitation.sloCode})</span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{sample.evidenceCitation.source}</p>
                      <p className="text-xs text-slate-800 dark:text-slate-200 italic leading-relaxed">
                        &ldquo;{sample.evidenceCitation.excerpt}&rdquo;
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {sample.evidenceCitation.mappingNote}
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                        <AlertTriangle size={14} className="text-amber-600 dark:text-amber-400" />
                        <span>Intended Context &amp; Limitations</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                        <strong>Context:</strong> {sample.intendedContext}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        <strong>Limitations:</strong> {sample.limitations}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-6 sm:p-8">
                  <div
                    className="prose pm-prose max-w-full text-sm sm:text-base leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                </div>
              </article>
            );
          })}
        </div>

        <section className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen size={14} className="text-indigo-600 dark:text-indigo-400" />
            Looking for step-by-step walkthroughs and checklists?
          </span>
          <Link href="/guides" className="font-semibold text-indigo-700 dark:text-indigo-300 hover:underline">
            Explore Teacher Guides →
          </Link>
        </section>
      </main>
    </div>
  );
}
