import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function clampText(value: string | null, fallback: string, maxLen: number): string {
  const cleaned = (value || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1).trimEnd()}…` : cleaned;
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (lines.length >= maxLines) {
        current = '';
        break;
      }
      current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    if (!last.endsWith('…')) {
      lines[maxLines - 1] =
        last.length >= maxCharsPerLine
          ? `${last.slice(0, maxCharsPerLine - 1).trimEnd()}…`
          : `${last}…`;
    }
  }

  return lines.length > 0 ? lines : ['Pedagogy Master AI'];
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = clampText(searchParams.get('title'), 'Standards-Aligned Lesson Artifact', 110);
  const tool = clampText(searchParams.get('tool'), 'Lesson Plan', 36);
  const doc = clampText(searchParams.get('doc'), 'Curriculum SLO Aligned', 52);

  const titleLines = wrapLines(title, 34, 3);
  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="80" y="${260 + idx * 66}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="52" font-weight="800" fill="#F8FAFC">${escapeXml(line)}</text>`
    )
    .join('');

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${escapeXml(title)}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A" />
      <stop offset="55%" stop-color="#1E1B4B" />
      <stop offset="100%" stop-color="#312E81" />
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#6366F1" />
      <stop offset="100%" stop-color="#10B981" />
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)" />
  <circle cx="1060" cy="110" r="220" fill="#4F46E5" fill-opacity="0.16" />
  <circle cx="160" cy="570" r="240" fill="#10B981" fill-opacity="0.12" />
  <rect x="48" y="48" width="1104" height="534" rx="32" fill="#0F172A" fill-opacity="0.58" stroke="#6366F1" stroke-opacity="0.35" stroke-width="2" />
  <rect x="80" y="96" width="14" height="44" rx="7" fill="url(#accent)" />
  <text x="112" y="127" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="24" font-weight="800" letter-spacing="2" fill="#E0E7FF">PEDAGOGY MASTER AI</text>
  <rect x="80" y="168" width="${Math.min(520, Math.max(180, tool.length * 14 + 48))}" height="40" rx="20" fill="#4F46E5" fill-opacity="0.32" stroke="#818CF8" stroke-opacity="0.5" />
  <text x="104" y="194" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="18" font-weight="700" fill="#C7D2FE">${escapeXml(tool.toUpperCase())}</text>
  ${titleSvg}
  <line x1="80" y1="482" x2="1120" y2="482" stroke="#334155" stroke-width="1.5" />
  <text x="80" y="532" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="22" font-weight="600" fill="#94A3B8">${escapeXml(doc)}</text>
  <text x="1120" y="532" text-anchor="end" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="20" font-weight="700" fill="#34D399">Clone &amp; Adapt Free →</text>
</svg>`;

  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
