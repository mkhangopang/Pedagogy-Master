import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getPublicShareRecord, isValidShareId } from '../../../lib/share/share-store';
import { markdownToHtml } from '../../../lib/markdown-renderer';
import { PublicShareClient } from '../../../components/PublicShareClient';
import { BrandMark } from '../../../components/BrandMark';
import { APP_NAME } from '../../../constants';

export const dynamic = 'force-dynamic';

interface SharePageProps {
  params: Promise<{ shareId: string }>;
}

export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const { shareId } = await params;
  if (!isValidShareId(shareId)) {
    return {
      title: `Shared Plan Not Found | ${APP_NAME}`,
      robots: { index: false, follow: false },
    };
  }

  const record = await getPublicShareRecord(shareId, { incrementView: false });
  if (!record) {
    return {
      title: `Shared Plan Expired | ${APP_NAME}`,
      robots: { index: false, follow: false },
    };
  }

  const toolLabel = record.metadata?.toolLabel || 'Lesson Plan';
  const docName = record.metadata?.documentName || 'Standards-Aligned Resource';
  const title = `${record.title.slice(0, 48)} | ${APP_NAME}`;
  const description = `${toolLabel} created with ${APP_NAME}. View, copy a 1-tap WhatsApp summary, or clone and adapt it free in your classroom workspace.`.slice(
    0,
    160
  );
  const ogParams = new URLSearchParams({
    title: record.title.slice(0, 96),
    tool: toolLabel.slice(0, 48),
    doc: docName.slice(0, 72),
  });
  const ogImageUrl = `/api/og/share?${ogParams.toString()}`;

  return {
    title,
    description,
    alternates: {
      canonical: `/s/${record.id}`,
    },
    openGraph: {
      type: 'article',
      title,
      description,
      url: `/s/${record.id}`,
      siteName: APP_NAME,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${record.title} – ${APP_NAME}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function SharedPlanPage({ params }: SharePageProps) {
  const { shareId } = await params;

  if (!isValidShareId(shareId)) {
    return <MissingShareState />;
  }

  const record = await getPublicShareRecord(shareId, { incrementView: true });
  if (!record) {
    return <MissingShareState />;
  }

  const lang = record.metadata?.language || 'en';
  const dir = lang === 'ur' || lang === 'sd' ? 'rtl' : 'ltr';
  const renderedHtml = markdownToHtml(record.content, dir);

  return <PublicShareClient record={record} renderedHtml={renderedHtml} />;
}

function MissingShareState() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-5 shadow-lg">
        <div className="flex justify-center">
          <BrandMark size={52} />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight">Shared Plan Unavailable</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          This lesson link has expired or could not be found. Create your own standards-aligned lesson plans and worksheets for free.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-[44px] px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm transition-colors"
        >
          Open {APP_NAME}
        </Link>
      </div>
    </div>
  );
}
