import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Sparkles,
} from 'lucide-react';
import { BrandMark } from '../../../components/BrandMark';
import { APP_NAME } from '../../../constants';
import {
  PUBLIC_TEACHER_GUIDES,
  getPublicGuideBySlug,
} from '../../../lib/content/public-guides';
import { markdownToHtml } from '../../../lib/markdown-renderer';

const siteUrl = (
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://pedagogymaster.ai'
).replace(/\/$/, '');

export function generateStaticParams() {
  return PUBLIC_TEACHER_GUIDES.map((guide) => ({ slug: guide.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = getPublicGuideBySlug(slug);
  if (!guide) {
    return { title: `Guide Not Found – ${APP_NAME}` };
  }

  return {
    title: guide.metaTitle,
    description: guide.metaDescription,
    alternates: {
      canonical: `/guides/${guide.slug}`,
    },
    openGraph: {
      type: 'article',
      url: `${siteUrl}/guides/${guide.slug}`,
      title: guide.metaTitle,
      description: guide.metaDescription,
      modifiedTime: guide.updatedDate,
    },
    twitter: {
      card: 'summary_large_image',
      title: guide.metaTitle,
      description: guide.metaDescription,
    },
  };
}

export default async function PublicGuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = getPublicGuideBySlug(slug);
  if (!guide) {
    notFound();
  }

  const sampleHtml = markdownToHtml(guide.sampleMarkdown, 'ltr');

  // Structured data strictly mirrors visible page content (Article + FAQPage)
  const articleSchema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: guide.title,
    description: guide.metaDescription,
    dateModified: guide.updatedDate,
    author: {
      '@type': 'Organization',
      name: guide.reviewedBy,
    },
    publisher: {
      '@type': 'Organization',
      name: APP_NAME,
      url: siteUrl,
    },
    mainEntityOfPage: `${siteUrl}/guides/${guide.slug}`,
  };

  const faqSchema =
    guide.faqs.length > 0
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: guide.faqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        }
      : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(articleSchema).replace(/</g, '\\u003c'),
        }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(faqSchema).replace(/</g, '\\u003c'),
          }}
        />
      )}

      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BrandMark size={30} />
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {APP_NAME}
            </span>
          </Link>

          <nav aria-label="Guide navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Link href="/guides" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              All Guides
            </Link>
            <Link href="/samples" className="hover:text-slate-900 dark:hover:text-white whitespace-nowrap shrink-0">
              Sample Library
            </Link>
          </nav>

          <Link
            href="/"
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
          >
            Try Free Workspace
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
        <Link
          href="/guides"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          <ArrowLeft size={14} />
          Back to Teacher Guides
        </Link>

        {/* Title & Reviewer Metadata */}
        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{guide.gradeLevel}</span>
            <span aria-hidden="true">·</span>
            <span>{guide.subject}</span>
            <span aria-hidden="true">·</span>
            <span>{guide.languages}</span>
            <span aria-hidden="true">·</span>
            <span>Updated {guide.updatedDate}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 text-balance leading-tight">
            {guide.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Reviewed by <strong className="text-slate-700 dark:text-slate-200">{guide.reviewedBy}</strong> · Curriculum context: {guide.curriculumContext}
          </p>
        </header>

        {/* Plain-Language Direct Answer Summary (AEO + Busy Teacher Fast Scan) */}
        <section
          aria-label="Quick answer summary"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            At a Glance
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">Who it helps</dt>
              <dd className="text-slate-800 dark:text-slate-200 mt-0.5 leading-relaxed">{guide.directAnswer.whoItHelps}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">What it does</dt>
              <dd className="text-slate-800 dark:text-slate-200 mt-0.5 leading-relaxed">{guide.directAnswer.whatItDoes}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">Supported curricula &amp; languages</dt>
              <dd className="text-slate-800 dark:text-slate-200 mt-0.5 leading-relaxed">{guide.directAnswer.curriculaAndLanguages}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">What the output includes</dt>
              <dd className="text-slate-800 dark:text-slate-200 mt-0.5 leading-relaxed">{guide.directAnswer.outputIncludes}</dd>
            </div>
          </dl>
        </section>

        {/* Method Walkthrough */}
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Step-by-Step Method
          </h2>
          <ol className="space-y-4">
            {guide.methodSteps.map((m) => (
              <li
                key={m.step}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-1.5"
              >
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{m.step}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{m.detail}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Complete Worked Sample */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {guide.sampleTitle}
            </h2>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:underline"
            >
              <Sparkles size={14} />
              Customize in Workspace
            </Link>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
            <div
              className="prose pm-prose max-w-full text-sm sm:text-base leading-relaxed"
              dangerouslySetInnerHTML={{ __html: sampleHtml }}
            />
          </div>
        </section>

        {/* What Teachers Should Verify & Explicit Limitations */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <ClipboardCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
              <h2>Pre-Class Verification Checklist</h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {guide.teacherChecklist.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400" />
              <h2>Intended Context &amp; Limitations</h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              {guide.limitations.map((lim) => (
                <li key={lim} className="leading-relaxed">
                  • {lim}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Specific Teacher FAQ */}
        {guide.faqs.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Frequently Asked Questions
            </h2>
            <div className="space-y-3">
              {guide.faqs.map((faq) => (
                <div
                  key={faq.question}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-1.5"
                >
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {faq.question}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Next Step CTA */}
        <section className="bg-indigo-600 rounded-2xl p-6 sm:p-8 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold">Adapt This Workflow for Your Class</h2>
            <p className="text-sm text-indigo-100">
              Enter your grade, period length, materials, or upload your syllabus PDF—then inspect alignment evidence before printing.
            </p>
          </div>
          <Link
            href="/"
            className="px-5 py-3 rounded-xl bg-white text-indigo-950 font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 hover:bg-indigo-50 transition-colors"
          >
            Launch Workspace
            <ArrowRight size={16} />
          </Link>
        </section>
      </main>
    </div>
  );
}
