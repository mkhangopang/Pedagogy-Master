import { randomBytes } from 'crypto';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../supabase';
import { kv } from '../kv';
import {
  extractTitleFromMarkdown,
  isValidShareId,
  PublicShareRecord,
  sanitizeShareMetadata,
  ShareLanguage,
  ShareMetadata,
  stripInternalArtifactNoise,
} from './share-utils';

export {
  extractTitleFromMarkdown,
  isValidShareId,
  sanitizeShareMetadata,
  stripInternalArtifactNoise,
};
export type { PublicShareRecord, ShareLanguage, ShareMetadata };

const DEFAULT_TTL_SECONDS = 30 * 24 * 60 * 60;

export function generateShareId(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = randomBytes(12);
  let id = '';
  for (let i = 0; i < 12; i++) {
    id += chars[bytes[i] % chars.length];
  }
  return id;
}

function cacheKey(id: string): string {
  return `share:card:${id}`;
}

export async function cacheShareRecord(
  record: PublicShareRecord,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): Promise<void> {
  await kv.set(cacheKey(record.id), record, ttlSeconds);
}

export async function getPublicShareRecord(
  rawId: string,
  options: { incrementView?: boolean } = {}
): Promise<PublicShareRecord | null> {
  if (!isValidShareId(rawId)) return null;
  const shareId = rawId.trim();

  let record = await kv.get<PublicShareRecord>(cacheKey(shareId));

  if (!record && isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = getSupabaseAdminClient();
      const { data, error } = await admin
        .from('share_cards')
        .select('id, title, content, content_type, metadata, view_count, signup_conversions, created_at, expires_at')
        .eq('id', shareId)
        .maybeSingle();

      if (!error && data) {
        const expiresAt = data.expires_at || new Date(Date.now() + DEFAULT_TTL_SECONDS * 1000).toISOString();
        if (new Date(expiresAt).getTime() <= Date.now()) {
          return null;
        }
        record = {
          id: data.id,
          title: String(data.title || 'Shared Lesson Artifact'),
          content: String(data.content || ''),
          contentType: String(data.content_type || 'master_plan'),
          metadata: sanitizeShareMetadata(data.metadata),
          viewCount: Number(data.view_count || 0),
          cloneCount: Number(data.signup_conversions || 0),
          createdAt: data.created_at || new Date().toISOString(),
          expiresAt,
        };
        const remainingSeconds = Math.max(
          60,
          Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)
        );
        await cacheShareRecord(record, remainingSeconds);
      }
    } catch (err) {
      console.warn('[ShareStore] Admin lookup skipped:', err);
    }
  }

  if (!record) return null;

  if (record.expiresAt && new Date(record.expiresAt).getTime() <= Date.now()) {
    await kv.delete(cacheKey(shareId));
    return null;
  }

  if (options.incrementView) {
    const nextViews = (record.viewCount || 0) + 1;
    record = { ...record, viewCount: nextViews };
    const remainingSeconds = Math.max(
      60,
      Math.floor((new Date(record.expiresAt).getTime() - Date.now()) / 1000)
    );
    void cacheShareRecord(record, remainingSeconds);

    if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const admin = getSupabaseAdminClient();
      Promise.resolve(
        admin
          .from('share_cards')
          .update({ view_count: nextViews })
          .eq('id', shareId)
      ).catch(() => {});
    }
  }

  return record;
}

export async function recordShareClone(rawId: string): Promise<number | null> {
  if (!isValidShareId(rawId)) return null;
  const shareId = rawId.trim();
  const record = await getPublicShareRecord(shareId, { incrementView: false });
  if (!record) return null;

  const nextClones = (record.cloneCount || 0) + 1;
  const updated: PublicShareRecord = { ...record, cloneCount: nextClones };
  const remainingSeconds = Math.max(
    60,
    Math.floor((new Date(record.expiresAt).getTime() - Date.now()) / 1000)
  );
  await cacheShareRecord(updated, remainingSeconds);

  if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const admin = getSupabaseAdminClient();
    Promise.resolve(
      admin
        .from('share_cards')
        .update({ signup_conversions: nextClones })
        .eq('id', shareId)
    ).catch(() => {});
  }

  return nextClones;
}
