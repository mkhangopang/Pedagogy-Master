import { NextRequest, NextResponse } from 'next/server';
import {
  getPublicShareRecord,
  isValidShareId,
  recordShareClone,
} from '../../../../lib/share/share-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  if (!isValidShareId(shareId)) {
    return NextResponse.json({ error: 'Invalid share link identifier' }, { status: 400 });
  }

  const isPreview = req.nextUrl.searchParams.get('preview') === '1';
  const record = await getPublicShareRecord(shareId, { incrementView: !isPreview });
  if (!record) {
    return NextResponse.json({ error: 'Shared plan not found or expired' }, { status: 404 });
  }

  return NextResponse.json(
    { card: record },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ shareId: string }> }
) {
  const { shareId } = await context.params;
  if (!isValidShareId(shareId)) {
    return NextResponse.json({ error: 'Invalid share link identifier' }, { status: 400 });
  }

  let body: any = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  if (body?.action !== 'clone') {
    return NextResponse.json({ error: 'Unsupported action' }, { status: 400 });
  }

  const cloneCount = await recordShareClone(shareId);
  if (cloneCount === null) {
    return NextResponse.json({ error: 'Shared plan not found or expired' }, { status: 404 });
  }

  return NextResponse.json({ cloneCount });
}
