import React from 'react';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

const plusJakarta = localFont({
  src: './fonts/plus-jakarta-sans-latin.woff2',
  weight: '400 800',
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = localFont({
  src: './fonts/jetbrains-mono-latin.woff2',
  weight: '400 600',
  variable: '--font-mono',
  display: 'swap',
  preload: false,
});

const notoNaskhArabic = localFont({
  src: './fonts/noto-naskh-arabic.woff2',
  weight: '400 700',
  variable: '--font-arabic',
  display: 'swap',
  preload: false,
});

const notoNastaliqUrdu = localFont({
  src: './fonts/noto-nastaliq-urdu.woff2',
  weight: '400 700',
  variable: '--font-urdu',
  display: 'swap',
  preload: false,
});

const siteUrl = (
  process.env.APP_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  'https://pedagogymaster.ai'
).replace(/\/$/, '');

const isPreviewDeployment = process.env.VERCEL_ENV === 'preview';

const SEO_TITLE = 'Pedagogy Master AI – Curriculum & Lesson Plan Engine';
const SEO_DESCRIPTION =
  'Design 5E lesson plans, differentiated worksheets, and Bloom rubrics grounded in your syllabus PDFs with auditable SLO alignment, teachability checks, and Urdu & Sindhi support.';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F8FAFC' },
    { media: '(prefers-color-scheme: dark)', color: '#020617' },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: SEO_TITLE,
  description: SEO_DESCRIPTION,
  alternates: {
    canonical: '/',
  },
  keywords: [
    'Curriculum Alignment',
    'EdTech AI',
    'Student Learning Outcomes',
    'SLO Audit',
    '5E Lesson Plan Generator',
    'Bloom Taxonomy Rubrics',
    'Instructional Architecture',
    'Pedagogy Master AI',
    'Urdu Sindhi Lesson Plan',
  ],
  authors: [{ name: 'Pedagogy Master AI Team' }],
  creator: 'Pedagogy Master AI',
  publisher: 'Pedagogy Master AI',
  icons: {
    icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'><rect x='2' y='2' width='36' height='36' rx='10' fill='%234F46E5'/><path d='M11 14.5C11 13.7 11.7 13 12.5 13H19V27.5C17.2 26.5 14.8 26.2 12.5 26.2C11.7 26.2 11 25.5 11 24.7V14.5Z' fill='white'/><path d='M29 14.5C29 13.7 28.3 13 27.5 13H21V27.5C22.8 26.5 25.2 26.2 27.5 26.2C28.3 26.2 29 25.5 29 24.7V14.5Z' fill='white' fill-opacity='0.85'/><path d='M20 10L22.5 12.5L20 15L17.5 12.5L20 10Z' fill='%2334D399'/></svg>",
  },
  robots: isPreviewDeployment
    ? {
        index: false,
        follow: false,
        googleBot: {
          index: false,
          follow: false,
        },
      }
    : {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          'max-video-preview': -1,
          'max-image-preview': 'large',
          'max-snippet': -1,
        },
      },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: '/',
    siteName: 'Pedagogy Master AI',
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
  },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@type': 'WebApplication',
  name: 'Pedagogy Master AI',
  url: siteUrl,
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'All',
  description: SEO_DESCRIPTION,
  inLanguage: ['en', 'ur', 'sd'],
  featureList: [
    'Guided Classroom Context Workflow with Reusable Class Profiles',
    'Auditable SLO Alignment Evidence with Syllabus PDF Citations',
    'Pre-Export Teachability Check for Timing, Materials & Goal Integrity',
    'Inline Section Editing & Single-Section Regeneration',
    '5E Lesson Plans, Three-Tier Differentiated Worksheets & Bloom Rubrics',
    'Bilingual English, Urdu & Sindhi RTL Print & Word (.docx) Export',
  ],
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

export default function RootLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`h-full ${plusJakarta.variable} ${jetbrainsMono.variable} ${notoNaskhArabic.variable} ${notoNastaliqUrdu.variable}`}
    >
      <body
        suppressHydrationWarning
        className="h-full antialiased bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans selection:bg-indigo-600 selection:text-white"
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}
        />
        <div id="root" className="min-h-full">
          {children}
        </div>
        <Analytics />
      </body>
    </html>
  );
}
