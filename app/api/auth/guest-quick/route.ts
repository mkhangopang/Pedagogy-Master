import { NextRequest, NextResponse } from 'next/server';
import {
  extractRequestIp,
  getGuestQuotaStatus,
  hashClientIp,
  mintGuestToken,
} from '../../../../lib/auth/guest-token';
import { kv } from '../../../../lib/kv';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GUEST_QUICK_IP_DAILY_LIMIT = 2;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const hp = body && typeof body === 'object' ? (body as { hp?: unknown }).hp : '';
    if (typeof hp === 'string' && hp.trim().length > 0) {
      return NextResponse.json(
        { error: 'Verification failed.', requiresCaptcha: true },
        { status: 400 }
      );
    }

    const ip = extractRequestIp(req.headers);
    const ipHash = hashClientIp(ip);
    const dayKey = new Date().toISOString().slice(0, 10);
    const quickKey = `auth:guest_quick:v1:ip:${ipHash}:${dayKey}`;

    const quickCount = await kv.incr(quickKey, 86400).catch(() => 1);
    if (quickCount > GUEST_QUICK_IP_DAILY_LIMIT) {
      return NextResponse.json(
        {
          requiresCaptcha: true,
          error:
            'Please solve a quick human check to open another guest preview session from this network.',
        },
        {
          status: 429,
          headers: { 'Cache-Control': 'no-store, max-age=0' },
        }
      );
    }

    const minted = mintGuestToken();
    const quota = await getGuestQuotaStatus({
      guestId: minted.guestId,
      clientIp: ip,
    });

    if (!quota.allowed) {
      return NextResponse.json(
        {
          error:
            'Daily guest preview allowance reached from this network. Create a free educator account to continue with 12 daily syntheses.',
          code: 'QUOTA_EXCEEDED',
          requiresCaptcha: false,
          quota,
        },
        {
          status: 429,
          headers: { 'Cache-Control': 'no-store, max-age=0' },
        }
      );
    }

    return NextResponse.json(
      {
        guestToken: minted.guestToken,
        guestId: minted.guestId,
        expiresAt: minted.expiresAt,
        quota,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (err: any) {
    console.error('❌ [GuestQuick]:', err?.message || err);
    return NextResponse.json(
      { error: 'Unable to start guest preview right now.', requiresCaptcha: true },
      { status: 500 }
    );
  }
}
