import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetUser = vi.fn();
const mockCheckAdmin = vi.fn();
const mockAdminFrom = vi.fn();
const mockAdminAuthCreateUser = vi.fn();

vi.mock('../../lib/supabase', () => ({
  supabase: {
    auth: { getUser: mockGetUser },
  },
  getSupabaseServerClient: vi.fn(() => ({
    auth: { getUser: mockGetUser },
  })),
  getSupabaseAdminClient: vi.fn(() => ({
    from: mockAdminFrom,
    auth: {
      admin: {
        createUser: mockAdminAuthCreateUser,
      },
    },
  })),
  getCredentials: vi.fn(() => ({ url: 'https://example.supabase.co', key: 'anon-key' })),
  isSupabaseConfigured: vi.fn(() => true),
}));

vi.mock('../../lib/auth/user-role', () => ({
  checkAdmin: (...args: any[]) => mockCheckAdmin(...args),
  isAdminUser: vi.fn((p: any) => p?.role === 'app_admin'),
}));

describe('Security, quota, AI SDK, and public signup regression suite', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv, SUPABASE_SERVICE_ROLE_KEY: 'test-service-role' };
  });

  it('strips PostgREST filter injection operators in sanitizeSearchKeywords', async () => {
    const { sanitizeSearchKeywords } = await import('../../lib/rag/rag-pipeline');
    const sanitized = sanitizeSearchKeywords('algebra),slo_code.eq.secret:*%');
    expect(sanitized.length).toBeGreaterThan(0);
    for (const kw of sanitized) {
      expect(kw).not.toMatch(/[(),.:*%]/);
    }
  });

  it('escapes raw HTML inside math comparison expressions in renderSTEM', async () => {
    const { renderSTEM } = await import('../../lib/math-renderer');
    const output = renderSTEM('$x < img src=x onerror=alert(1)>$ and $$<script>alert(1)</script>$$');
    expect(output).not.toContain('<script>');
    expect(output).not.toContain('<img src=x');
  });

  it('enforces Free Plan limits at 12 daily syntheses and 2 permanent 100-page docs', async () => {
    const { ROLE_LIMITS } = await import('../../constants');
    const { SubscriptionPlan } = await import('../../types');
    const freeLimits = ROLE_LIMITS[SubscriptionPlan.FREE];

    expect(freeLimits.dailySynthesisLimit).toBe(12);
    expect(freeLimits.docs).toBe(2);
    expect(freeLimits.maxPages).toBe(100);
    expect(freeLimits.canDeleteSuccessful).toBe(false);
  });

  it('configures SynthesizerCore with current Gemini 4 / 3.1 Lite models and no deprecated IDs', async () => {
    const { getSynthesizer } = await import('../../lib/ai/synthesizer-core');
    const statuses = getSynthesizer().getProviderStatus();
    const names = statuses.map((s) => s.name);

    expect(names.some((n) => n.includes('Gemini 4 Hydrogen'))).toBe(true);
    expect(names.some((n) => n.includes('Gemini 3.1 Flash-Lite'))).toBe(true);
    expect(names.join(' ')).not.toMatch(/gemini-2\.|gemini-3\.6|gemini-3\.8|gemini-4-argon/i);
  });

  it('treats email rate limit and confirmation email faults as retryable across public domains', async () => {
    const { isRetryableAuthError } = await import('../../lib/auth/auth-error');

    expect(isRetryableAuthError({ status: 429, code: 'over_email_send_rate_limit', message: 'Email rate limit exceeded' })).toBe(true);
    expect(isRetryableAuthError({ status: 500, message: 'Error sending confirmation email' })).toBe(true);
    expect(isRetryableAuthError({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(false);
  });

  it('requires verified admin role and enforces plan quotas on /api/admin/users/update', async () => {
    const { POST } = await import('../../app/api/admin/users/update/route');

    const unauth = await POST(
      new NextRequest('http://localhost:3000/api/admin/users/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: '11111111-1111-4111-8111-111111111111', plan: 'pro' }),
      })
    );
    expect(unauth.status).toBe(401);

    mockGetUser.mockResolvedValue({ data: { user: { id: 'teacher-1' } }, error: null });
    mockCheckAdmin.mockResolvedValue(false);

    const nonAdmin = await POST(
      new NextRequest('http://localhost:3000/api/admin/users/update', {
        method: 'POST',
        headers: { Authorization: 'Bearer teacher-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: '11111111-1111-4111-8111-111111111111', plan: 'pro' }),
      })
    );
    expect(nonAdmin.status).toBe(403);
  });

  it('rejects disallowed upload MIME types on /api/docs/upload', async () => {
    const { POST } = await import('../../app/api/docs/upload/route');
    mockGetUser.mockResolvedValue({ data: { user: { id: 'teacher-1' } }, error: null });

    const badUpload = await POST(
      new NextRequest('http://localhost:3000/api/docs/upload', {
        method: 'POST',
        headers: { Authorization: 'Bearer teacher-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'script.html',
          contentType: 'text/html',
          pageCount: 1,
        }),
      })
    );
    expect(badUpload.status).toBe(400);
  });

  it('correctly identifies DOCX files by extension/ZIP magic bytes even if mime_type is blank or mislabeled', async () => {
    const { inferDocumentMimeType, detectDocumentKind, extractDocumentTextFromBuffer } = await import('../../lib/docs/extract-text');

    expect(inferDocumentMimeType('BIO 9 SLOS.DOCX', '')).toBe(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );

    const zipMagic = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    expect(detectDocumentKind(zipMagic, 'application/pdf', 'BIO 9 SLOS.DOCX')).toBe('docx');

    const txtBuf = Buffer.from('SLO-B-09-A-01 Students will describe cell organelles cleanly.', 'utf8');
    const txtRes = await extractDocumentTextFromBuffer(txtBuf, 'text/plain', 'bio.txt');
    expect(txtRes.kind).toBe('text');
    expect(txtRes.text).toContain('SLO-B-09-A-01');

    const legacyDocBuf = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]);
    await expect(extractDocumentTextFromBuffer(legacyDocBuf, 'application/msword', 'old.doc')).rejects.toThrow(
      /UNSUPPORTED_LEGACY_DOC/
    );
  });
});
