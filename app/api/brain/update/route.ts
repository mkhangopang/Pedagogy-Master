import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient, getSupabaseServerClient, isSupabaseConfigured } from '../../../../lib/supabase';
import { checkAdmin } from '../../../../lib/auth/user-role';

export const runtime = 'nodejs';

/**
 * NEURAL BRAIN UPDATE GATEWAY (v11.3 - ATOMIC UPSERT)
 * Logic: Atomic upsert with verified Founder role and strict input validation.
 */
export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: 'Database service is not configured.' }, { status: 503 });
    }

    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return NextResponse.json({ error: 'Unauthorized: Gateway closed.' }, { status: 401 });

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
    }

    const masterPrompt = typeof body.master_prompt === 'string' ? body.master_prompt : '';
    const blueprintSql = typeof body.blueprint_sql === 'string' ? body.blueprint_sql : '';
    if (masterPrompt.length > 100_000 || blueprintSql.length > 250_000) {
      return NextResponse.json({ error: 'Payload exceeds maximum allowed length.' }, { status: 400 });
    }

    const userClient = getSupabaseServerClient(token);
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: 'Session Invalid.' }, { status: 401 });

    if (!await checkAdmin(userClient, user.id)) {
      return NextResponse.json({ error: 'Access Denied: Founder privileges required.' }, { status: 403 });
    }

    const adminSupabase = getSupabaseAdminClient();
    const { data: existing } = await adminSupabase
      .from('neural_brain')
      .select('version')
      .eq('id', 'system-brain')
      .maybeSingle();

    const nextVersion = typeof existing?.version === 'number' ? existing.version + 1 : 1;

    const result = await adminSupabase
      .from('neural_brain')
      .upsert({
        id: 'system-brain',
        master_prompt: masterPrompt,
        blueprint_sql: blueprintSql,
        version: nextVersion,
        is_active: true,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' })
      .select()
      .maybeSingle();

    if (result.error) {
      const isTypeMismatch = result.error.message.includes('uuid');
      const isMissingCol = result.error.message.includes('blueprint_sql');

      if (isTypeMismatch || isMissingCol) {
        console.error('❌ Schema Conflict:', result.error.message);
        return NextResponse.json({
          error: isTypeMismatch
            ? "SCHEMA CONFLICT: The 'id' column is UUID but should be TEXT. Copy the script from Blueprint tab and run it in Supabase."
            : "SCHEMA CONFLICT: Column 'blueprint_sql' missing. Use repair script."
        }, { status: 400 });
      }
      throw result.error;
    }

    return NextResponse.json({
      success: true,
      message: 'Neural Brain re-aligned.',
      brain: result.data
    });
  } catch (error: any) {
    console.error('❌ [Brain Update Fault]:', error);
    return NextResponse.json({
      error: 'Unable to persist Neural Brain configuration.'
    }, { status: 500 });
  }
}