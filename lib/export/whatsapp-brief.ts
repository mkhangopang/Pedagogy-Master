import { extractTitleFromMarkdown, stripInternalArtifactNoise } from '../share/share-utils';

export type BriefLanguage = 'en' | 'ur' | 'sd';

export interface WhatsAppBriefOptions {
  markdown: string;
  toolName: string;
  documentName?: string;
  language?: BriefLanguage;
  shareUrl?: string;
}

const BRIEF_LABELS: Record<
  BriefLanguage,
  {
    header: string;
    topic: string;
    tool: string;
    source: string;
    highlights: string;
    linkPrompt: string;
    footer: string;
  }
> = {
  en: {
    header: '*Pedagogy Master AI — Classroom Brief*',
    topic: 'Topic',
    tool: 'Format',
    source: 'Standards',
    highlights: '*Key Takeaways & Prep*',
    linkPrompt: '*View or Clone Full Plan:*',
    footer: 'Prepared with Pedagogy Master AI',
  },
  ur: {
    header: '*پیڈاگوجی ماسٹر AI — تعلیمی خلاصہ*',
    topic: 'عنوان',
    tool: 'فارمیٹ',
    source: 'نصاب',
    highlights: '*اہم نکات اور تیاری*',
    linkPrompt: '*مکمل منصوبہ دیکھیں یا کلون کریں:*',
    footer: 'Pedagogy Master AI سے تیار کردہ',
  },
  sd: {
    header: '*پيڊاگوجي ماسٽر AI — تدريسي خلاصو*',
    topic: 'موضوع',
    tool: 'فارميٽ',
    source: 'نصاب',
    highlights: '*اهم نقطا ۽ تياري*',
    linkPrompt: '*مڪمل منصوبو ڏسو يا ڪلون ڪريو:*',
    footer: 'Pedagogy Master AI ذريعي تيار ڪيل',
  },
};

function cleanPlainLine(line: string): string {
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s*/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildWhatsAppBrief(options: WhatsAppBriefOptions): string {
  const lang: BriefLanguage =
    options.language === 'ur' || options.language === 'sd' ? options.language : 'en';
  const labels = BRIEF_LABELS[lang];

  const cleaned = stripInternalArtifactNoise(options.markdown || '');
  const title = extractTitleFromMarkdown(cleaned, options.toolName || 'Classroom Plan');

  const lines = cleaned.split('\n');
  const highlights: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of lines) {
    if (highlights.length >= 5) break;
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    // Skip markdown tables, horizontal rules, headings matching title
    if (trimmed.startsWith('|') || /^[-=_*]{3,}$/.test(trimmed)) continue;

    const isBulletOrStep =
      /^[-*+]\s+/.test(trimmed) ||
      /^\d+\.\s+/.test(trimmed) ||
      trimmed.startsWith('>');

    const plain = cleanPlainLine(trimmed);
    if (!plain || plain.length < 18 || plain === title) continue;
    if (/^(subject|grade|pacing|curriculum document|slo|bloom|dok):?$/i.test(plain)) continue;

    if (isBulletOrStep || (trimmed.length < 180 && !trimmed.startsWith('#'))) {
      const clipped = plain.length > 155 ? `${plain.slice(0, 152).trim()}...` : plain;
      const key = clipped.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        highlights.push(`• ${clipped}`);
      }
    }
  }

  const sections: string[] = [
    labels.header,
    `📌 *${labels.topic}:* ${title}`,
    `📘 *${labels.tool}:* ${options.toolName}${options.documentName ? ` (${options.documentName})` : ''}`,
  ];

  if (highlights.length > 0) {
    sections.push('');
    sections.push(labels.highlights);
    sections.push(...highlights);
  }

  if (options.shareUrl) {
    sections.push('');
    sections.push(`${labels.linkPrompt}\n${options.shareUrl}`);
  } else {
    sections.push('');
    sections.push(`_${labels.footer}_`);
  }

  const output = sections.join('\n').trim();
  return output.length > 1500 ? `${output.slice(0, 1490).trim()}...` : output;
}

export function buildWhatsAppShareHref(briefText: string): string {
  return `https://wa.me/?text=${encodeURIComponent(briefText)}`;
}
