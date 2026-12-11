import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  getLivePresenceSnapshot,
  pruneExpiredSessions,
  recordLiveHeartbeat,
} from './live-presence';
import {
  normalizeHistoryForProvider,
  SynthesizerCore,
} from '../ai/synthesizer-core';

describe('Live presence stats and balanced multi-LLM routing', () => {
  beforeEach(() => {
    // Prune everything far in the future to clear in-memory sessions cleanly
    pruneExpiredSessions(Date.now() + 60 * 60 * 1000);
  });

  it('tracks live active educators and guests, deduplicates sessions, and prunes expired entries', () => {
    const t0 = 1_700_000_000_000;
    recordLiveHeartbeat({ sessionId: 'teacher-session-1', view: 'tools', isGuest: false, now: t0 });
    recordLiveHeartbeat({ sessionId: 'teacher-session-1', view: 'dashboard', isGuest: false, now: t0 + 1000 });
    recordLiveHeartbeat({ sessionId: 'guest-session-2', view: 'landing', isGuest: true, now: t0 + 2000 });

    const snap = getLivePresenceSnapshot(t0 + 5000);
    expect(snap.activeNow).toBe(2);
    expect(snap.educatorsOnline).toBe(1);
    expect(snap.guestsOnline).toBe(1);
    expect(snap.activeViews.some((v) => v.view === 'dashboard')).toBe(true);

    // After 6 minutes, sessions expire cleanly
    const expiredSnap = getLivePresenceSnapshot(t0 + 6 * 60 * 1000);
    expect(expiredSnap.activeNow).toBe(0);
  });

  it('trims oversized conversation turns and caps total history character budget to conserve tokens', () => {
    const hugeTurn = 'A'.repeat(3500);
    const history = [
      { role: 'user', content: 'Old turn 1 ' + 'B'.repeat(2500) },
      { role: 'assistant', content: 'Old reply 1 ' + 'C'.repeat(2500) },
      { role: 'user', content: hugeTurn },
      { role: 'assistant', content: 'Recent concise response' },
    ];

    const normalized = normalizeHistoryForProvider(history);
    const totalChars = normalized.reduce((sum, m) => sum + m.content.length, 0);
    expect(totalChars).toBeLessThanOrEqual(6200);
    expect(normalized[normalized.length - 1].content).toBe('Recent concise response');
  });

  it('tracks cache token savings and exposes grid telemetry for all configured providers', () => {
    const core = new SynthesizerCore();
    core.recordCacheHit(4000);
    const telemetry = core.getGridTelemetry();

    expect(telemetry.cacheHits).toBe(1);
    expect(telemetry.estimatedTokensSaved).toBeGreaterThanOrEqual(1000);
    expect(telemetry.providers.length).toBeGreaterThanOrEqual(8);
  });

  it('serves GET and POST /api/stats/live with active presence counts', async () => {
    const { GET, POST } = await import('../../app/api/stats/live/route');

    const postReq = new NextRequest('http://localhost:3000/api/stats/live', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'unit-test-live-sess-1',
        view: 'tools',
        isGuest: false,
      }),
    });
    const postRes = await POST(postReq);
    expect(postRes.status).toBe(200);
    const postJson = await postRes.json();
    expect(postJson.success).toBe(true);
    expect(postJson.presence.activeNow).toBeGreaterThanOrEqual(1);

    const getReq = new NextRequest(
      'http://localhost:3000/api/stats/live?sid=unit-test-live-sess-2&view=landing&guest=1'
    );
    const getRes = await GET(getReq);
    expect(getRes.status).toBe(200);
    const getJson = await getRes.json();
    expect(getJson.presence.activeNow).toBeGreaterThanOrEqual(2);
    expect(getJson.aiGrid.totalProviders).toBeGreaterThanOrEqual(8);
  });
});
