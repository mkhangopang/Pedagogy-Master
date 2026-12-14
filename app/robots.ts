import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'https://pedagogymaster.ai';

  // Prevent Vercel preview deployments from competing with production search indexing
  if (process.env.VERCEL_ENV === 'preview') {
    return {
      rules: [
        {
          userAgent: '*',
          disallow: '/',
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/samples', '/guides'],
        disallow: ['/api/', '/_next/', '/reset-password'],
      },
    ],
    sitemap: `${siteUrl.replace(/\/$/, '')}/sitemap.xml`,
  };
}
