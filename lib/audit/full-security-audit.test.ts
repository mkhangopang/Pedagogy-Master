import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHmac } from 'crypto';
import { NextRequest } from 'next/server';
import { markdownToHtml } from '../markdown-renderer';
import { renderSTEM } from '../math-renderer';

// Shared mocks for route tests
const mockKvStore = new Map<string, any>();

vi.mock('../kv', () => ({
  kv: {
    get: vi.fn(async (key: string) => mockKvStore.get(key) ?? null),
    set: vi.fn(async (key: string, value: any) => {
      mockKvStore.set(key, value);
    }),
  },
}));

const mockValidateApiKey = vi.fn();
vi.mock('../auth/api-guard', () => ({
  validateApiKey: (...args: any[]) => mockValidateApiKey(...args),
}));

const mockExecuteTask = vi.fn();
vi.mock('../ai/model-orchestrator', () => ({
  orchestrator: {
    executeTask: (...args: any[]) => mockExecuteTask(...args),
  },
}));

const mockCheckAdmin = vi.fn();
vi.mock('../auth/user-role', () => ({
  checkAdmin: (...args: any[]) => mockCheckAdmin(...args),
}));

const mockGetAiQuotaStatus = vi.fn();
const mockCheckAndConsumeAiQuota = vi.fn();
vi.mock('../rate-limit/free-tier-guard', () => ({
  getAiQuotaStatus: (...args: any[]) => mockGetAiQuotaStatus(...args),
  checkAndConsumeAiQuota: (...args: any[]) => mockCheckAndConsumeAiQuota(...args),
  buildAiQuotaExceededMessage: () => 'Quota exceeded',
}));

const mockBuildGroundedContext = vi.fn();
vi.mock('../rag/rag-pipeline', () => ({
  RAGPipeline: {
    buildGroundedContext: (...args: any[]) => mockBuildGroundedContext(...args),
  },
}));

const mockSupabaseState = {
  configured: false,
  serverClientFactory: null as null | ((token?: string) => any),
  adminClientFactory: null as null | (() => any),
};

vi.mock('../supabase', () => ({
  isSupabaseConfigured: () => mockSupabaseState.configured,
  getCredentials: () => ({ url: 'https://example.supabase.co', key: 'anon-key' }),
  getSupabaseServerClient: (token?: string) => mockSupabaseState.serverClientFactory?.(token),
  getSupabaseAdminClient: () => mockSupabaseState.adminClientFactory?.(),
}));

describe('Full Security & Bug Audit Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockKvStore.clear();
    mockSupabaseState.configured = false;
    mockSupabaseState.serverClientFactory = null;
    mockSupabaseState.adminClientFactory = null;
  });

  describe('1. OAuth Callback Self-Recursion & Redirect Hardening', () => {
    it('delegates /api/auth/callback cleanly without stack overflow and blocks external next redirects', async () => {
      const { GET } = await import('../../app/api/auth/callback/route');
      const req = new NextRequest(
        'https://pedagogymaster.ai/api/auth/callback?next=//evil.example.com/phish&code=secret_pkce_code&token_hash=secret_tok'
      );

      const res = await GET(req);
      expect(res.status).toBe(307);

      const location = res.headers.get('location') || '';
      const parsed = new URL(location);
      expect(parsed.origin).toBe('https://pedagogymaster.ai');
      expect(parsed.pathname).toBe('/');
      expect(parsed.searchParams.has('code')).toBe(false);
      expect(parsed.searchParams.has('token_hash')).toBe(false);
      expect(parsed.searchParams.has('next')).toBe(false);
    });
  });

  describe('2. Leaderboard Cross-User Cache Isolation', () => {
    it('computes isCurrentUser per requester and strips internal memberId on cache hits', async () => {
      mockSupabaseState.configured = true;
      mockSupabaseState.serverClientFactory = (token?: string) => {
        const userId = token === 'token-teacher-a-valid' ? 'teacher-a' : 'teacher-b';
        return {
          auth: {
            getUser: vi.fn().mockResolvedValue({ data: { user: { id: userId } } }),
          },
          from: (table: string) => {
            if (table === 'profiles') {
              return {
                select: () => ({
                  eq: (col: string) => {
                    if (col === 'id') {
                      return {
                        single: vi.fn().mockResolvedValue({
                          data: { workspace_id: 'ws-school-1', name: userId },
                        }),
                      };
                    }
                    return {
                      eq: () => ({
                        order: () => ({
                          limit: vi.fn().mockResolvedValue({
                            data: [
                              {
                                id: 'teacher-a',
                                name: 'Alice',
                                show_on_leaderboard: false,
                                generation_count: 42,
                                success_rate: 0.92,
                                subject_area: 'Math',
                                grade_level: 'Grade 9',
                              },
                              {
                                id: 'teacher-b',
                                name: 'Bob',
                                show_on_leaderboard: true,
                                generation_count: 15,
                                success_rate: 0.85,
                                subject_area: 'Science',
                                grade_level: 'Grade 8',
                              },
                            ],
                          }),
                        }),
                      }),
                    };
                  },
                }),
              };
            }
            return {
              select: () => ({
                in: () => ({
                  eq: vi.fn().mockResolvedValue({ data: [] }),
                }),
              }),
            };
          },
        };
      };
      mockSupabaseState.adminClientFactory = () => mockSupabaseState.serverClientFactory!('admin');

      const { GET } = await import('../../app/api/leaderboard/route');

      const reqA = new NextRequest('https://pedagogymaster.ai/api/leaderboard', {
        headers: { Authorization: 'Bearer token-teacher-a-valid' },
      });
      const resA = await GET(reqA);
      expect(resA.status).toBe(200);
      const bodyA = await resA.json();
      expect(bodyA.leaderboard[0].name).toBe('Anonymous Teacher');
      expect(bodyA.leaderboard[0].isCurrentUser).toBe(true);
      expect(bodyA.leaderboard[1].isCurrentUser).toBe(false);
      expect('memberId' in bodyA.leaderboard[0]).toBe(false);

      const reqB = new NextRequest('https://pedagogymaster.ai/api/leaderboard', {
        headers: { Authorization: 'Bearer token-teacher-b-valid' },
      });
      const resB = await GET(reqB);
      expect(resB.status).toBe(200);
      const bodyB = await resB.json();
      expect(bodyB.fromCache).toBe(true);
      expect(bodyB.leaderboard[0].name).toBe('Anonymous Teacher');
      expect(bodyB.leaderboard[0].isCurrentUser).toBe(false);
      expect(bodyB.leaderboard[1].isCurrentUser).toBe(true);
      expect('memberId' in bodyB.leaderboard[0]).toBe(false);
    });
  });

  describe('3. /api/query Document Access & Validation', () => {
    it('rejects malformed documentId with 400 and denies unauthorized private document access with 403', async () => {
      mockCheckAdmin.mockResolvedValue(false);
      mockSupabaseState.serverClientFactory = () => ({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: 'user-attacker', email: 'attacker@example.com' } },
          }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: '11111111-1111-4111-8111-111111111111',
                  user_id: 'user-victim',
                  is_public: false,
                },
              }),
            }),
          }),
        }),
      });

      const { POST } = await import('../../app/api/query/route');

      const badReq = new NextRequest('https://pedagogymaster.ai/api/query', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-session-token-123',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: 'algebra', documentId: 'not-a-uuid' }),
      });
      const badRes = await POST(badReq);
      expect(badRes.status).toBe(400);

      const forbiddenReq = new NextRequest('https://pedagogymaster.ai/api/query', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-session-token-123',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: 'algebra',
          documentId: '11111111-1111-4111-8111-111111111111',
        }),
      });
      const forbiddenRes = await POST(forbiddenReq);
      expect(forbiddenRes.status).toBe(403);
      expect(mockBuildGroundedContext).not.toHaveBeenCalled();
    });
  });

  describe('4. PostgREST Filter Sanitization in RAG Retriever', () => {
    it('strips PostgREST operator characters from keyword tokens in Tier 6 fallback', async () => {
      const capturedOrClauses: string[] = [];
      const mockSupabase: any = {
        rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
        from: () => ({
          select: () => ({
            in: () => ({
              or: (clause: string) => {
                capturedOrClauses.push(clause);
                return {
                  limit: vi.fn().mockResolvedValue({ data: [] }),
                };
              },
              not: () => ({
                limit: vi.fn().mockResolvedValue({ data: [] }),
              }),
            }),
          }),
        }),
      };

      const { retrieveRelevantChunks } = await import('../rag/retriever');
      await retrieveRelevantChunks({
        query: 'fractions,document_id.eq.other),chunk_text.ilike.%secret%',
        documentIds: ['11111111-1111-4111-8111-111111111111'],
        supabase: mockSupabase,
        matchCount: 5,
      });

      expect(capturedOrClauses.length).toBeGreaterThan(0);
      for (const clause of capturedOrClauses) {
        expect(clause).not.toContain('(');
        expect(clause).not.toContain(')');
        expect(clause).not.toContain('.eq.');
        expect(clause).toMatch(/^chunk_text\.ilike\.%[a-z0-9-]+%(,chunk_text\.ilike\.%[a-z0-9-]+%)*$/i);
      }
    });
  });

  describe('5. Lemon Squeezy Billing Webhook Logic & Idempotency', () => {
    const origSecret = process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;
    const origPro = process.env.LS_VARIANT_PRO;
    const origSrv = process.env.SUPABASE_SERVICE_ROLE_KEY;

    beforeEach(() => {
      process.env.LEMON_SQUEEZY_WEBHOOK_SECRET = 'whsec_test_billing_secret_123';
      process.env.LS_VARIANT_PRO = 'var_pro_100';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
      mockSupabaseState.configured = true;
    });

    afterEach(() => {
      if (origSecret === undefined) delete process.env.LEMON_SQUEEZY_WEBHOOK_SECRET;
      else process.env.LEMON_SQUEEZY_WEBHOOK_SECRET = origSecret;
      if (origPro === undefined) delete process.env.LS_VARIANT_PRO;
      else process.env.LS_VARIANT_PRO = origPro;
      if (origSrv === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = origSrv;
    });

    function signedWebhookReq(payload: object) {
      const raw = JSON.stringify(payload);
      const sig = createHmac('sha256', process.env.LEMON_SQUEEZY_WEBHOOK_SECRET!)
        .update(raw)
        .digest('hex');
      return new NextRequest('https://pedagogymaster.ai/api/webhooks/lemon-squeezy', {
        method: 'POST',
        headers: { 'X-Signature': sig, 'Content-Type': 'application/json' },
        body: raw,
      });
    }

    it('downgrades plan to free on subscription_updated with status expired and does not reset queries_used on active updates', async () => {
      const updates: any[] = [];
      mockSupabaseState.adminClientFactory = () => ({
        from: (table: string) => {
          if (table === 'webhook_events') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                }),
              }),
              insert: vi.fn().mockResolvedValue({ error: null }),
            };
          }
          return {
            update: (data: any) => {
              updates.push(data);
              return { eq: vi.fn().mockResolvedValue({ error: null }) };
            },
          };
        },
      });

      const { POST } = await import('../../app/api/webhooks/lemon-squeezy/route');

      const activeRes = await POST(
        signedWebhookReq({
          meta: { event_id: 'evt_active_1', event_name: 'subscription_updated' },
          data: {
            id: 'sub_1',
            attributes: {
              user_email: 'teacher@school.edu',
              variant_id: 'var_pro_100',
              status: 'active',
            },
          },
        })
      );
      expect(activeRes.status).toBe(200);
      expect(updates[0].plan).toBe('pro');
      expect('queries_used' in updates[0]).toBe(false);

      const expiredRes = await POST(
        signedWebhookReq({
          meta: { event_id: 'evt_expired_2', event_name: 'subscription_updated' },
          data: {
            id: 'sub_1',
            attributes: {
              user_email: 'teacher@school.edu',
              variant_id: 'var_pro_100',
              status: 'expired',
            },
          },
        })
      );
      expect(expiredRes.status).toBe(200);
      expect(updates[1].plan).toBe('free');
      expect(updates[1].queries_limit).toBe(12);
    });

    it('handles concurrent duplicate webhook_events insert (23505) without re-applying updates', async () => {
      const updates: any[] = [];
      mockSupabaseState.adminClientFactory = () => ({
        from: (table: string) => {
          if (table === 'webhook_events') {
            return {
              select: () => ({
                eq: () => ({
                  maybeSingle: vi.fn().mockResolvedValue({ data: null }),
                }),
              }),
              insert: vi.fn().mockResolvedValue({ error: { code: '23505' } }),
            };
          }
          return {
            update: (data: any) => {
              updates.push(data);
              return { eq: vi.fn().mockResolvedValue({ error: null }) };
            },
          };
        },
      });

      const { POST } = await import('../../app/api/webhooks/lemon-squeezy/route');
      const res = await POST(
        signedWebhookReq({
          meta: { event_id: 'evt_dup_race', event_name: 'subscription_created' },
          data: {
            id: 'sub_race',
            attributes: {
              user_email: 'teacher@school.edu',
              variant_id: 'var_pro_100',
              status: 'active',
            },
          },
        })
      );

      expect(res.status).toBe(200);
      expect(updates).toHaveLength(0);
    });
  });

  describe('6. B2B /api/v1 Input Validation', () => {
    it('rejects non-string and oversized parameters with 400 on /api/v1/audit/alignment and /api/v1/pedagogy/synthesize', async () => {
      mockValidateApiKey.mockResolvedValue({ authorized: true, user: { id: 'ent-1' } });

      const { POST: postAudit } = await import('../../app/api/v1/audit/alignment/route');
      const { POST: postSynth } = await import('../../app/api/v1/pedagogy/synthesize/route');

      const badAuditRes = await postAudit(
        new NextRequest('https://pedagogymaster.ai/api/v1/audit/alignment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content_transcript: { malicious: true }, target_slo: 'M09A01' }),
        })
      );
      expect(badAuditRes.status).toBe(400);

      const oversizedSynthRes = await postSynth(
        new NextRequest('https://pedagogymaster.ai/api/v1/pedagogy/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slo_code: 'A'.repeat(600) }),
        })
      );
      expect(oversizedSynthRes.status).toBe(400);
      expect(mockExecuteTask).not.toHaveBeenCalled();
    });
  });

  describe('7. Markdown & STEM Math Rendering Safety', () => {
    it('renders comparison math without double-escaping and resists null-byte placeholder forging', () => {
      const comparisonHtml = markdownToHtml('Compare $52 > 25$ and use $<, >, =$ signs.');
      expect(comparisonHtml).toContain('52 &gt; 25');
      expect(comparisonHtml).toContain('&lt;, &gt;, =');
      expect(comparisonHtml).not.toContain('&amp;gt;');
      expect(comparisonHtml).not.toContain('&amp;lt;');

      const forgedPlaceholderHtml = markdownToHtml(
        'Test \u0000MATH_SLOT_0\u0000 and <script>alert(1)</script> with $x^2$'
      );
      expect(forgedPlaceholderHtml).not.toContain('<script>');
      expect(forgedPlaceholderHtml).toContain('&lt;script&gt;');
    });

    it('blocks unsafe protocols including mailto: on markdown images in renderSTEM', () => {
      const mailtoImg = renderSTEM('![avatar](mailto:test@example.com)');
      expect(mailtoImg).not.toContain('<img');
      expect(mailtoImg).toContain('avatar');

      const jsImg = renderSTEM('![xss](javascript:alert(1))');
      expect(jsImg).not.toContain('<img');
      expect(jsImg).not.toContain('javascript:');

      const safeImg = renderSTEM('![diagram](/assets/diagram.png)');
      expect(safeImg).toContain('<img src="/assets/diagram.png"');
    });
  });
});
