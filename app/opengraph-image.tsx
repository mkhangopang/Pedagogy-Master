import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt = 'Pedagogy Master AI – Curriculum & Lesson Plan Engine';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpenGraphImage() {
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '920px' }}>
          <div
            style={{
              fontSize: '62px',
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: '-0.03em',
            }}
          >
            Standards-Aligned Instruction, Built from Your Curriculum.
          </div>
          <div style={{ fontSize: '26px', color: '#CBD5E1', lineHeight: 1.4 }}>
            Index official syllabus PDFs, generate 5E lesson plans and Bloom rubrics, and track student SLO mastery.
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
          <div>5E Lesson Plans · Bloom Assessments · SLO Mastery Tracker</div>
          <div style={{ color: '#34D399', fontWeight: 700 }}>English · Urdu · Sindhi</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
