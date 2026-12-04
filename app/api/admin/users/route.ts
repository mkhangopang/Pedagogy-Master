import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient, getSupabaseServerClient, isSupabaseConfigured } from '../../../../lib/supabase';
import { checkAdmin } from '../../../../lib/auth/user-role';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json({ error: 'Database admin service is not configured.' }, { status: 503 });
    }

    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userClient = getSupabaseServerClient(token);
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    if (!await checkAdmin(userClient, user.id)) {
      return NextResponse.json({ error: 'Founder admin privileges required' }, { status: 403 });
    }

    const adminSupabase = getSupabaseAdminClient();
    const { data: profiles, error } = await adminSupabase
      .from('profiles')
      .select('id, email, name, role, plan, stakeholder_role, queries_used, queries_limit, created_at')
      .order('created_at', { ascending: false })
      .limit(500);

    if (error) {
      throw error;
    }

    return NextResponse.json({ users: profiles || [] });
  } catch (err: any) {
    console.error('❌ [Admin Users Fetch Fault]:', err);
    return NextResponse.json({ error: 'Failed to load user directory.' }, { status: 500 });
  }
}
