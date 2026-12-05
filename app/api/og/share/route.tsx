import { NextRequest } from 'next/server';
import { ImageResponse } from 'next/og';

export const runtime = 'edge';

function cleanAscii(input: string, fallback: string, maxLen: number): string {
  const cleaned = input
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || fallback).slice(0, maxLen);
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const title = cleanAscii(sp.get('title') || '', 'Shared Classroom Plan', 92);
  const toolLabel = cleanAscii(sp.get('tool') || '', 'Instructional Artifact', 44);
  const docName = cleanAscii(sp.get('doc') || '', 'Standards-Aligned Resource', 68);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 58%, #064E3B 100%)',
          color: '#F8FAFC',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #4F46E5 0%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '28px',
                fontWeight: 800,
                color: '#FFFFFF',
                border: '2px solid rgba(255,255,255,0.2)',
              }}
            >
              PM
            </div>
            <div style={{ fontSize: '28px', fontWeight: 700, letterSpacing: '-0.02em' }}>
              Pedagogy Master AI
            </div>
          </div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: '#6EE7B7' }}>
            {toolLabel}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '920px' }}>
          <div
            style={{
              fontSize: '54px',
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: '-0.03em',
            }}
          >
            {title}
          </div>
          <div style={{ fontSize: '26px', color: '#CBD5E1', lineHeight: 1.4 }}>
            {`${docName} | Clone and customize free in your classroom workspace.`}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255,255,255,0.16)',
            paddingTop: '24px',
            fontSize: '20px',
            color: '#94A3B8',
          }}
        >
          <div>5E Lesson Plans · Worksheets · Bloom Rubrics</div>
          <div style={{ color: '#34D399', fontWeight: 700 }}>English · Urdu · Sindhi</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
