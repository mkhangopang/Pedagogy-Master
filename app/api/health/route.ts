import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient, getSupabaseServerClient, isSupabaseConfigured, supabase } from '../../../lib/supabase';
import { SchemaManager } from '../../../lib/cache/schema-manager';
import { resolveApiKey } from '../../../lib/env-server';
import { checkAdmin } from '../../../lib/auth/user-role';

export const dynamic = 'force-dynamic';

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(fallback);
      });
  });
}

/**
 * Global Health Monitor (v2.3)
 * Bounded 3s timeouts + lazy S3 import so health probes never stall on cold dev start or network latency.
 */
export async function GET(req: NextRequest) {
  const timestamp = new Date().toISOString();
  const dbClient = process.env.SUPABASE_SERVICE_ROLE_KEY ? getSupabaseAdminClient() : supabase;
  const schemaManager = new SchemaManager(dbClient);

  let isAdminCaller = false;
  const authHeader = req.headers.get('Authorization');
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (token && isSupabaseConfigured()) {
    try {
      const userClient = getSupabaseServerClient(token);
      const { data: { user } } = await withTimeout(
        userClient.auth.getUser(token),
        2500,
        { data: { user: null } } as any
      );
      if (user) {
        isAdminCaller = await withTimeout(checkAdmin(userClient, user.id), 2500, false);
      }
    } catch {
      isAdminCaller = false;
    }
  }

  const checkR2 = async () => {
    const { r2Client, R2_BUCKET, isR2Configured } = await import('../../../lib/r2');
    if (!isR2Configured() || !r2Client) return { configured: false, ok: false };
    const { ListObjectsV2Command } = await import('@aws-sdk/client-s3');
    const res = await withTimeout(
      r2Client.send(new ListObjectsV2Command({ Bucket: R2_BUCKET, MaxKeys: 1 })),
      3000,
      null
    );
    return { configured: true, ok: Boolean(res) };
  };

  const [syncState, supabaseRes, r2Status] = await Promise.all([
    withTimeout(
      schemaManager.validateSyncState(),
      3000,
      { inSync: false, details: 'Health check timeout' } as any
    ),
    withTimeout(
      Promise.resolve(dbClient.from('profiles').select('id').limit(1)),
      3000,
      { error: { message: 'Supabase health timeout' } } as any
    ),
    withTimeout(checkR2(), 3200, { configured: true, ok: false }),
  ]);

  const supabaseOk = !supabaseRes?.error;
  const r2Ok = r2Status.ok;
  const isHealthy = Boolean(syncState?.inSync) && supabaseOk && (!r2Status.configured || r2Ok);

  const publicServices = {
    supabase: { status: supabaseOk ? 'operational' : 'error' },
    r2: { status: r2Ok ? 'operational' : r2Status.configured ? 'degraded' : 'unconfigured' },
  };

  if (!isAdminCaller) {
    return NextResponse.json(
      {
        status: isHealthy ? 'healthy' : 'unstable',
        timestamp,
        services: publicServices,
      },
      { status: isHealthy ? 200 : 503 }
    );
  }

  const envCheck = {
    supabaseUrl: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    geminiKey: !!resolveApiKey(),
    r2AccountId: !!process.env.R2_ACCOUNT_ID,
    schemaSynced: syncState.inSync,
  };

  return NextResponse.json(
    {
      status: isHealthy ? 'healthy' : 'unstable',
      timestamp,
      environment_checks: envCheck,
      services: {
        supabase: { status: supabaseOk ? 'operational' : 'error', message: supabaseRes?.error?.message || 'Interface responsive.' },
        r2: { status: r2Ok ? 'operational' : 'degraded', message: r2Ok ? 'Storage online.' : 'Storage unreachable or unconfigured.' },
      },
      schema_diagnostic: syncState,
    },
    { status: isHealthy ? 200 : 503 }
  );
}
