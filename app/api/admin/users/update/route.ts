import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient, getSupabaseServerClient, isSupabaseConfigured } from '../../../../../lib/supabase';
import { checkAdmin } from '../../../../../lib/auth/user-role';
import { SubscriptionPlan, StakeholderRole } from '../../../../../types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_PLANS = new Set<string>(Object.values(SubscriptionPlan));
const ALLOWED_STAKEHOLDER_ROLES = new Set<string>(Object.values(StakeholderRole));

export async function POST(req: NextRequest) {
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

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const targetUserId = typeof body.userId === 'string' ? body.userId.trim() : '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
      return NextResponse.json({ error: 'Valid target userId is required' }, { status: 400 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.plan !== undefined) {
      if (typeof body.plan !== 'string' || !ALLOWED_PLANS.has(body.plan)) {
        return NextResponse.json({ error: 'Invalid subscription plan' }, { status: 400 });
      }
      updates.plan = body.plan;
      updates.queries_limit =
        body.plan === SubscriptionPlan.PRO ? 200 :
        body.plan === SubscriptionPlan.ENTERPRISE ? 999999 :
        12;
      updates.queries_used = 0;
    }

    if (body.stakeholder_role !== undefined) {
      if (body.stakeholder_role === null) {
        updates.stakeholder_role = null;
      } else if (typeof body.stakeholder_role === 'string' && ALLOWED_STAKEHOLDER_ROLES.has(body.stakeholder_role)) {
        updates.stakeholder_role = body.stakeholder_role;
        updates.plan = SubscriptionPlan.ENTERPRISE;
        updates.queries_limit = 999999;
      } else {
        return NextResponse.json({ error: 'Invalid stakeholder role' }, { status: 400 });
      }
    }

    const adminSupabase = getSupabaseAdminClient();
    const { data: updated, error: updateErr } = await adminSupabase
      .from('profiles')
      .update(updates)
      .eq('id', targetUserId)
      .select('id, email, plan, role, stakeholder_role, queries_limit, queries_used')
      .maybeSingle();

    if (updateErr) {
      throw updateErr;
    }

    return NextResponse.json({ success: true, profile: updated });
  } catch (err: any) {
    console.error('❌ [Admin User Update Fault]:', err);
    return NextResponse.json({ error: 'Failed to update user privileges.' }, { status: 500 });
  }
}
