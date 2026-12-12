/**
 * NEXT.JS EDGE MIDDLEWARE — Per-User Rate Limiting
 *
 * BUG-05 FIX: The previous codebase had no HTTP-level rate limiting.
 * The only rate limiting was per AI provider (shared across ALL users),
 * meaning one heavy user could exhaust the free Gemini quota for everyone.
 *
 * This middleware enforces per-user limits on the expensive API routes:
 *   - /api/chat          — 30 req/min  (conversational AI)
 *   - /api/query         — 20 req/min  (RAG search)
 *   - /api/docs/process  — 5 req/min   (ingestion — already slow by design)
 *
 * Implementation uses the edge runtime's built-in Request IP as the key
 * combined with the Authorization token prefix (first 16 chars of JWT) so
 * that different users on the same IP are tracked separately.
 *
 * Storage: In-memory Map on the edge worker. This is intentionally simple —
 * for multi-region deployments replace with an Upstash Redis KV call.
 *
 * NOTE: Vercel Edge Middleware runs before any route handler, adding <1ms overhead.
 */

import { NextRequest, NextResponse } from 'next/server';

export const config = {
  matcher: [
    '/api/ai',
    '/api/chat',
    '/api/query',
    '/api/translate',
    '/api/feedback',
    '/api/slo/feedback',
    '/api/auth/reset-password',
    '/api/auth/signup',
    '/api/auth/guest-quick',
    '/api/auth/guest-verify',
    '/api/auth/guest-captcha',
    '/api/docs/upload',
    '/api/docs/delete',
    '/api/uploads',
    '/api/uploads/:path*',
    '/api/reindex',
    '/api/documents/index',
    '/api/share/create',
    '/api/docs/process/:path*',
    '/api/v1/:path*',
  ],
};

interface RateWindow {
  count: number;
  resetAt: number;
}

const MAX_RATE_LIMIT_ENTRIES = 10_000;

// In-memory store — resets on cold start (DB/KV quota guards enforce persistent daily limits)
const rateLimitStore = new Map<string, RateWindow>();

const LIMITS: Record<string, { rpm: number }> = {
  '/api/ai':                  { rpm: 12 },
  '/api/chat':                { rpm: 15 },
  '/api/query':               { rpm: 15 },
  '/api/translate':           { rpm: 10 },
  '/api/feedback':            { rpm: 30 },
  '/api/slo/feedback':        { rpm: 15 },
  '/api/docs/upload':         { rpm: 6 },
  '/api/docs/delete':         { rpm: 10 },
  '/api/uploads':             { rpm: 6 },
  '/api/docs/process':        { rpm: 4 },
  '/api/reindex':             { rpm: 6 },
  '/api/documents/index':     { rpm: 6 },
  '/api/share/create':        { rpm: 15 },
  '/api/auth/reset-password': { rpm: 5 },
  '/api/auth/signup':         { rpm: 6 },
  '/api/auth/guest-quick':    { rpm: 6 },
  '/api/auth/guest-verify':   { rpm: 10 },
  '/api/auth/guest-captcha':  { rpm: 20 },
  '/api/v1':                  { rpm: 30 },
};

function getLimitForPath(pathname: string): number {
  for (const [prefix, cfg] of Object.entries(LIMITS)) {
    if (pathname.startsWith(prefix)) return cfg.rpm;
  }
  return 60; // default
}

function getRateLimitKey(req: NextRequest): string {
  // Use trailing JWT signature slice (unique per token/user) instead of leading header bytes
  const authHeader = req.headers.get('Authorization') ?? '';
  const rawToken = authHeader.replace(/^Bearer\s+/i, '').trim();
  const tokenSuffix = rawToken ? rawToken.slice(-16) : 'anon';
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  return `${ip}:${tokenSuffix}`;
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const rpm = getLimitForPath(pathname);
  const key = `${getRateLimitKey(req)}:${pathname.split('/').slice(0, 4).join('/')}`;
  const now = Date.now();

  let window = rateLimitStore.get(key);

  if (!window || now > window.resetAt) {
    if (!window && rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
      for (const [k, entry] of rateLimitStore.entries()) {
        if (now > entry.resetAt) rateLimitStore.delete(k);
        if (rateLimitStore.size < MAX_RATE_LIMIT_ENTRIES) break;
      }
      if (rateLimitStore.size >= MAX_RATE_LIMIT_ENTRIES) {
        const oldestKey = rateLimitStore.keys().next().value;
        if (oldestKey) rateLimitStore.delete(oldestKey);
      }
    }
    window = { count: 0, resetAt: now + 60_000 };
  }

  window.count++;
  rateLimitStore.set(key, window);

  const remaining = Math.max(0, rpm - window.count);
  const resetIn = Math.ceil((window.resetAt - now) / 1000);

  if (window.count > rpm) {
    return new NextResponse(
      JSON.stringify({
        error: 'Rate limit exceeded. Please slow down.',
        retryAfter: resetIn,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'X-RateLimit-Limit': String(rpm),
          'X-RateLimit-Remaining': '0',
          'X-RateLimit-Reset': String(Math.ceil(window.resetAt / 1000)),
          'Retry-After': String(resetIn),
        },
      }
    );
  }

  const res = NextResponse.next();
  res.headers.set('X-RateLimit-Limit', String(rpm));
  res.headers.set('X-RateLimit-Remaining', String(remaining));
  res.headers.set('X-RateLimit-Reset', String(Math.ceil(window.resetAt / 1000)));
  return res;
}
