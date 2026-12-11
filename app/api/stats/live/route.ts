import { NextRequest, NextResponse } from 'next/server';
import {
  getLivePlatformStats,
  recordLiveHeartbeat,
} from '../../../../lib/stats/live-presence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const sid = searchParams.get('sid');
    const view = searchParams.get('view');
    const isGuest = searchParams.get('guest') === '1';

    if (sid) {
      recordLiveHeartbeat({ sessionId: sid, view, isGuest });
    }

    const stats = await getLivePlatformStats();
    return NextResponse.json(stats, {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (err: any) {
    console.error('[Live Stats GET] Error:', err);
    return NextResponse.json(
      { error: 'Unable to load live platform stats' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : '';
    const view = typeof body?.view === 'string' ? body.view : 'landing';
    const isGuest = Boolean(body?.isGuest);

    const presence = recordLiveHeartbeat({ sessionId, view, isGuest });
    return NextResponse.json({ success: true, presence });
  } catch (err: any) {
    console.error('[Live Stats POST] Error:', err);
    return NextResponse.json(
      { error: 'Unable to record live heartbeat' },
      { status: 500 }
    );
  }
}
