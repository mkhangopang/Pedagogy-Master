import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient, isSupabaseConfigured } from '../../../../lib/supabase';
import { isGuestToken, verifyGuestToken } from '../../../../lib/auth/guest-token';
import {
  cacheShareRecord,
  generateShareId,
  PublicShareRecord,
  sanitizeShareMetadata,
  stripInternalArtifactNoise,
} from '../../../../lib/share/share-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function resolveBaseUrl(req: NextRequest): string {
  const configured =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    req.headers.get('origin') ||
    req.nextUrl.origin;
  return String(configured || 'https://pedagogymaster.ai').replace(/\/+$/, '');
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || token.length < 10) {
      return NextResponse.json({ error: 'Auth Required' }, { status: 401 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 200) : '';
    const rawContent = typeof body?.content === 'string' ? body.content.trim().slice(0, 100_000) : '';
    const content = stripInternalArtifactNoise(rawContent);
    const contentType = typeof body?.contentType === 'string' ? body.contentType.trim().slice(0, 64) : '';
    const metadata = sanitizeShareMetadata(body?.metadata);

    if (!title || !content || !contentType) {
      return NextResponse.json({ error: 'title, content, contentType required' }, { status: 400 });
    }

    const shareId = generateShareId();
    const nowIso = new Date().toISOString();

    if (isGuestToken(token)) {
      const guestPayload = verifyGuestToken(token);
      if (!guestPayload) {
        return NextResponse.json({ error: 'Guest preview session expired' }, { status: 401 });
      }
      const ttlSeconds = 7 * 24 * 60 * 60;
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
      const record: PublicShareRecord = {
        id: shareId,
        title,
        content,
        contentType,
        metadata: { ...metadata, sharedBy: metadata.sharedBy || 'Guest Educator' },
        viewCount: 0,
        cloneCount: 0,
        createdAt: nowIso,
        expiresAt,
      };
      await cacheShareRecord(record, ttlSeconds);

      const baseUrl = resolveBaseUrl(req);
      return NextResponse.json({
        shareId,
        url: `${baseUrl}/s/${shareId}`,
        expiresAt,
      });
    }

    const supabase = getSupabaseServerClient(token);
    const {
      data: { user },
    } = await supabase.auth.getUser(token);
    if (!user) return NextResponse.json({ error: 'Invalid Session' }, { status: 401 });

    const ttlSeconds = 30 * 24 * 60 * 60;
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();

    if (isSupabaseConfigured()) {
      const { error } = await supabase.from('share_cards').insert({
        id: shareId,
        user_id: user.id,
        title,
        content,
        content_type: contentType,
        metadata,
        view_count: 0,
        signup_conversions: 0,
        expires_at: expiresAt,
        created_at: nowIso,
      });
      if (error) {
        console.warn('[Share Create] Database insert warning, using KV cache fallback:', error.message);
      }
    }

    const record: PublicShareRecord = {
      id: shareId,
      title,
      content,
      contentType,
      metadata,
      viewCount: 0,
      cloneCount: 0,
      createdAt: nowIso,
      expiresAt,
    };
    await cacheShareRecord(record, ttlSeconds);

    const baseUrl = resolveBaseUrl(req);
    return NextResponse.json({
      shareId,
      url: `${baseUrl}/s/${shareId}`,
      expiresAt,
    });
  } catch (err: any) {
    console.error('[Share Create] Internal error:', err);
    return NextResponse.json({ error: 'Unable to create share card' }, { status: 500 });
  }
}
