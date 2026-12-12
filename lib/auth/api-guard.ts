import { NextRequest } from 'next/server';
import { getSupabaseAdminClient, isSupabaseConfigured } from '../supabase';
import { createHash, timingSafeEqual } from 'crypto';

/**
 * B2B API GUARD (v2.0 - Hardened)
 * Validates X-API-Key for institutional partners using server-side admin lookup
 * and constant-time SHA-256 digest verification.
 */
export async function validateApiKey(req: NextRequest) {
  const rawKey = req.headers.get('X-API-Key') || req.headers.get('x-api-key');
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';

  if (!apiKey || apiKey.length < 16 || apiKey.length > 256) {
    return { authorized: false, error: 'Missing or invalid X-API-Key header' };
  }

  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return { authorized: false, error: 'Institutional API gateway is not configured' };
  }

  const hashedKey = createHash('sha256').update(apiKey).digest('hex');

  const adminSupabase = getSupabaseAdminClient();
  const { data: profile, error } = await adminSupabase
    .from('profiles')
    .select('id, plan, role, name, tenant_config')
    .eq('tenant_config->>api_key_hash', hashedKey)
    .maybeSingle();

  if (error || !profile) {
    return { authorized: false, error: 'Invalid or revoked API Key' };
  }

  const storedHash =
    typeof (profile as any)?.tenant_config?.api_key_hash === 'string'
      ? (profile as any).tenant_config.api_key_hash.trim().toLowerCase()
      : '';
  const a = Buffer.from(hashedKey, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (!storedHash || a.length !== b.length || !timingSafeEqual(a, b)) {
    return { authorized: false, error: 'Invalid or revoked API Key' };
  }

  const isEnterprise = profile.plan === 'enterprise' || profile.role === 'app_admin';
  if (!isEnterprise) {
    return { authorized: false, error: 'API access requires an Institutional Node (Enterprise Plan)' };
  }

  return {
    authorized: true,
    user: {
      id: profile.id,
      plan: profile.plan,
      role: profile.role,
      name: profile.name,
    },
  };
}
