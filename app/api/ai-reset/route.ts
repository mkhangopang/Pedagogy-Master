import { NextResponse } from 'next/server';
import { getSupabaseServerClient } from '../../../lib/supabase';
import { checkAdmin } from '../../../lib/auth/user-role';
import { getSynthesizer } from '../../../lib/ai/synthesizer-core';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const supabase = getSupabaseServerClient(token);
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!await checkAdmin(supabase, user.id)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    getSynthesizer().realignGrid();

    return NextResponse.json({
      success: true,
      message: 'Neural grid re-aligned. All segments ready for synthesis.',
      timestamp: new Date().toISOString()
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Grid reset failed' }, { status: 500 });
  }
}