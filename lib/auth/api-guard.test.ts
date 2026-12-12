import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHash } from 'crypto';
import { validateApiKey } from './api-guard';

const mockMaybeSingle = vi.fn();
const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn(() => ({ select: mockSelect }));
const mockIsSupabaseConfigured = vi.fn(() => true);

vi.mock('../supabase', () => ({
  isSupabaseConfigured: () => mockIsSupabaseConfigured(),
  getSupabaseAdminClient: () => ({
    from: mockFrom,
  }),
}));

describe('validateApiKey (Hardened B2B API Guard)', () => {
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSupabaseConfigured.mockReturnValue(true);
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key-secret';
  });

  afterEach(() => {
    if (originalServiceKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
    }
  });

  it('returns unauthorized when X-API-Key header is missing', async () => {
    const req = { headers: new Headers() } as any;
    const result = await validateApiKey(req);
    expect(result.authorized).toBe(false);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('rejects keys shorter than 16 characters before hitting the database', async () => {
    const req = { headers: new Headers({ 'X-API-Key': 'short-key' }) } as any;
    const result = await validateApiKey(req);
    expect(result.authorized).toBe(false);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('fails closed when SUPABASE_SERVICE_ROLE_KEY is missing', async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const req = {
      headers: new Headers({ 'X-API-Key': 'pm_live_1234567890abcdef1234567890' }),
    } as any;
    const result = await validateApiKey(req);
    expect(result.authorized).toBe(false);
    expect(result.error).toContain('not configured');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('authorizes an Enterprise institutional partner with matching SHA-256 hash', async () => {
    const rawKey = 'pm_live_enterprise_key_9876543210abcdef';
    const expectedHash = createHash('sha256').update(rawKey).digest('hex');

    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'inst-1',
        plan: 'enterprise',
        role: 'teacher',
        name: 'Beaconhouse District',
        tenant_config: { api_key_hash: expectedHash },
      },
      error: null,
    });

    const req = { headers: new Headers({ 'X-API-Key': rawKey }) } as any;
    const result = await validateApiKey(req);

    expect(result.authorized).toBe(true);
    expect(result.user?.id).toBe('inst-1');
    expect(mockEq).toHaveBeenCalledWith('tenant_config->>api_key_hash', expectedHash);
  });

  it('rejects a non-Enterprise user even with a matching hash', async () => {
    const rawKey = 'pm_live_free_user_key_1234567890abcdef';
    const expectedHash = createHash('sha256').update(rawKey).digest('hex');

    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'free-1',
        plan: 'free',
        role: 'teacher',
        name: 'Individual Teacher',
        tenant_config: { api_key_hash: expectedHash },
      },
      error: null,
    });

    const req = { headers: new Headers({ 'X-API-Key': rawKey }) } as any;
    const result = await validateApiKey(req);

    expect(result.authorized).toBe(false);
    expect(result.error).toContain('Enterprise Plan');
  });

  it('rejects if stored tenant_config hash does not match computed digest', async () => {
    const rawKey = 'pm_live_mismatch_key_1234567890abcdef';
    mockMaybeSingle.mockResolvedValueOnce({
      data: {
        id: 'inst-2',
        plan: 'enterprise',
        role: 'teacher',
        name: 'Tampered Record',
        tenant_config: { api_key_hash: '0'.repeat(64) },
      },
      error: null,
    });

    const req = { headers: new Headers({ 'X-API-Key': rawKey }) } as any;
    const result = await validateApiKey(req);

    expect(result.authorized).toBe(false);
  });
});
