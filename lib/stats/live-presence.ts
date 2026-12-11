import { createHash } from 'crypto';
import { kv } from '../kv';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../supabase';
import { getSynthesizer } from '../ai/synthesizer-core';
import { responseCache } from '../ai/response-cache';
import { embeddingCache } from '../rag/embedding-cache';

const ACTIVE_WINDOW_MS = 5 * 60 * 1000;
const PLATFORM_CACHE_KEY = 'live:platform:aggregates:v1';
const PLATFORM_CACHE_TTL_SEC = 60;
const MAX_SESSIONS = 5000;

export interface LiveSessionEntry {
  sessionIdHash: string;
  view: string;
  isGuest: boolean;
  lastSeenAt: number;
}

export interface LivePresenceSnapshot {
  activeNow: number;
  educatorsOnline: number;
  guestsOnline: number;
  activeViews: Array<{ view: string; count: number }>;
  windowMinutes: number;
}

export interface PlatformAggregateStats {
  totalEducators: number;
  syntheses24h: number;
  synthesesAllTime: number;
  translationsAllTime: number;
  sharedPlans: number;
  indexedDocuments: number;
  sloCount: number;
}

export interface LivePlatformStatsResponse {
  timestamp: string;
  presence: LivePresenceSnapshot;
  platform: PlatformAggregateStats;
  aiGrid: {
    totalProviders: number;
    activeProviders: number;
    saturatedProviders: number;
    totalRequests: number;
    cacheHits: number;
    estimatedTokensSaved: number;
    providers: Array<{
      id: string;
      name: string;
      tier: 1 | 2 | 3;
      status: string;
      requests: number;
      successRate: number;
      avgLatencyMs: number;
    }>;
  };
  cache: {
    responseCacheSize: number;
    embeddingCacheStatus: string;
    embeddingCacheTtlSec: number;
  };
}

const globalForPresence = globalThis as typeof globalThis & {
  __pmLiveSessions?: Map<string, LiveSessionEntry>;
};

function getSessionMap(): Map<string, LiveSessionEntry> {
  if (!globalForPresence.__pmLiveSessions) {
    globalForPresence.__pmLiveSessions = new Map<string, LiveSessionEntry>();
  }
  return globalForPresence.__pmLiveSessions;
}

function normalizeViewLabel(view: unknown): string {
  const raw = typeof view === 'string' ? view.trim().toLowerCase() : '';
  const safe = raw.replace(/[^a-z0-9_-]/g, '').slice(0, 32);
  return safe || 'landing';
}

function hashSessionId(rawId: string): string {
  return createHash('sha256').update(rawId.trim()).digest('hex').slice(0, 16);
}

export function pruneExpiredSessions(now: number = Date.now()): void {
  const map = getSessionMap();
  const cutoff = now - ACTIVE_WINDOW_MS;
  for (const [key, entry] of map.entries()) {
    if (entry.lastSeenAt < cutoff) {
      map.delete(key);
    }
  }
}

export function recordLiveHeartbeat(params: {
  sessionId?: string | null;
  view?: string | null;
  isGuest?: boolean;
  now?: number;
}): LivePresenceSnapshot {
  const now = params.now ?? Date.now();
  const map = getSessionMap();
  pruneExpiredSessions(now);

  const rawSession = typeof params.sessionId === 'string' ? params.sessionId.trim() : '';
  if (rawSession.length >= 4 && rawSession.length <= 128) {
    const hashed = hashSessionId(rawSession);
    map.set(hashed, {
      sessionIdHash: hashed,
      view: normalizeViewLabel(params.view),
      isGuest: Boolean(params.isGuest),
      lastSeenAt: now,
    });

    if (map.size > MAX_SESSIONS) {
      const oldestKey = map.keys().next().value;
      if (oldestKey) map.delete(oldestKey);
    }
  }

  return getLivePresenceSnapshot(now);
}

export function getLivePresenceSnapshot(now: number = Date.now()): LivePresenceSnapshot {
  const map = getSessionMap();
  pruneExpiredSessions(now);

  let educatorsOnline = 0;
  let guestsOnline = 0;
  const viewCounts: Record<string, number> = {};

  for (const entry of map.values()) {
    if (entry.isGuest) {
      guestsOnline++;
    } else {
      educatorsOnline++;
    }
    viewCounts[entry.view] = (viewCounts[entry.view] || 0) + 1;
  }

  const activeViews = Object.entries(viewCounts)
    .map(([view, count]) => ({ view, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return {
    activeNow: map.size,
    educatorsOnline,
    guestsOnline,
    activeViews,
    windowMinutes: 5,
  };
}

async function safeCount(queryPromise: PromiseLike<{ count: number | null; error: any }>): Promise<number> {
  try {
    const { count, error } = await queryPromise;
    if (error || typeof count !== 'number') return 0;
    return count;
  } catch {
    return 0;
  }
}

export async function getPlatformAggregateStats(): Promise<PlatformAggregateStats> {
  const cached = await kv.get<PlatformAggregateStats>(PLATFORM_CACHE_KEY);
  if (cached) return cached;

  const fallback: PlatformAggregateStats = {
    totalEducators: 0,
    syntheses24h: 0,
    synthesesAllTime: 0,
    translationsAllTime: 0,
    sharedPlans: 0,
    indexedDocuments: 0,
    sloCount: 0,
  };

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return fallback;
  }

  try {
    const admin = getSupabaseAdminClient();
    const oneDayAgoIso = new Date(Date.now() - 86400_000).toISOString();

    const [
      totalEducators,
      syntheses24h,
      synthesesAllTime,
      translationsAllTime,
      sharedPlans,
      indexedDocuments,
      sloCount,
    ] = await Promise.all([
      safeCount(admin.from('profiles').select('id', { count: 'exact', head: true })),
      safeCount(
        admin
          .from('improvement_signals')
          .select('id', { count: 'exact', head: true })
          .eq('signal_type', 'ai_quota_usage')
          .gte('created_at', oneDayAgoIso)
      ),
      safeCount(
        admin
          .from('improvement_signals')
          .select('id', { count: 'exact', head: true })
          .eq('signal_type', 'ai_quota_usage')
      ),
      safeCount(
        admin
          .from('improvement_signals')
          .select('id', { count: 'exact', head: true })
          .eq('signal_type', 'translation_usage')
      ),
      safeCount(admin.from('share_cards').select('id', { count: 'exact', head: true })),
      safeCount(
        admin
          .from('documents')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'ready')
      ),
      safeCount(admin.from('slo_database').select('id', { count: 'exact', head: true })),
    ]);

    const result: PlatformAggregateStats = {
      totalEducators,
      syntheses24h,
      synthesesAllTime,
      translationsAllTime,
      sharedPlans,
      indexedDocuments,
      sloCount,
    };

    await kv.set(PLATFORM_CACHE_KEY, result, PLATFORM_CACHE_TTL_SEC);
    return result;
  } catch {
    return fallback;
  }
}

export async function getLivePlatformStats(): Promise<LivePlatformStatsResponse> {
  const [platform, grid, respCache, embCache] = await Promise.all([
    getPlatformAggregateStats(),
    Promise.resolve(getSynthesizer().getGridTelemetry()),
    Promise.resolve(responseCache.getStats()),
    Promise.resolve(embeddingCache.getStats()),
  ]);

  const presence = getLivePresenceSnapshot();

  return {
    timestamp: new Date().toISOString(),
    presence,
    platform,
    aiGrid: {
      totalProviders: grid.providers.length,
      activeProviders: grid.providers.filter((p) => p.status === 'active').length,
      saturatedProviders: grid.providers.filter((p) => p.status === 'saturated').length,
      totalRequests: grid.totalRequests,
      cacheHits: grid.cacheHits,
      estimatedTokensSaved: grid.estimatedTokensSaved,
      providers: grid.providers.map((p) => ({
        id: p.id,
        name: p.name,
        tier: p.tier,
        status: p.status,
        requests: p.requests,
        successRate: p.successRate,
        avgLatencyMs: p.avgLatencyMs,
      })),
    },
    cache: {
      responseCacheSize: respCache.size,
      embeddingCacheStatus: embCache.status || 'active',
      embeddingCacheTtlSec: embCache.ttl || 0,
    },
  };
}
