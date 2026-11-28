import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient, getSupabaseServerClient, isSupabaseConfigured, supabase } from '../../../lib/supabase';
import { r2Client, R2_BUCKET, isR2Configured } from '../../../lib/r2';
import { ListObjectsV2Command } from '@aws-sdk/client-s3';
import { SchemaManager } from '../../../lib/cache/schema-manager';
import { resolveApiKey } from '../../../lib/env-server';
import { checkAdmin } from '../../../lib/auth/user-role';

export const dynamic = 'force-dynamic';

/**
 * Global Health Monitor (v2.2)
 * Diagnoses critical infrastructure dependencies cleanly without throwing on R2 faults
 * or leaking schema diagnostics to unauthenticated callers.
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
      const { data: { user } } = await userClient.auth.getUser(token);
      if (user) {
        isAdminCaller = await checkAdmin(userClient, user.id);
      }
    } catch {
      isAdminCaller = false;
    }
  }

  const [syncState, supabaseRes, r2Res] = await Promise.all([
    schemaManager.validateSyncState().catch(() => ({ inSync: false, details: 'Validation error' })),
    Promise.resolve(dbClient.from('profiles').select('id').limit(1)).catch((err: any) => ({ error: err })),
    isR2Configured() && r2Client
      ? r2Client.send(new ListObjectsV2Command({ Bucket: R2_BUCKET, MaxKeys: 1 })).catch(() => null)
      : Promise.resolve(null),
  ]);

  const supabaseOk = !supabaseRes?.error;
  const r2Ok = Boolean(r2Res);
  const isHealthy = Boolean(syncState?.inSync) && supabaseOk && (!isR2Configured() || r2Ok);

  const publicServices = {
    supabase: { status: supabaseOk ? 'operational' : 'error' },
    r2: { status: r2Ok ? 'operational' : isR2Configured() ? 'degraded' : 'unconfigured' },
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
