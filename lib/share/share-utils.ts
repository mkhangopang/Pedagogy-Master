export type ShareLanguage = 'en' | 'ur' | 'sd';

export interface ShareMetadata {
  toolType?: string;
  toolLabel?: string;
  language?: ShareLanguage;
  grade?: string;
  subject?: string;
  standard?: string;
  documentName?: string;
  sharedBy?: string;
}

export interface PublicShareRecord {
  id: string;
  title: string;
  content: string;
  contentType: string;
  metadata: ShareMetadata;
  viewCount: number;
  cloneCount: number;
  createdAt: string;
  expiresAt: string;
}

export interface PendingRemixPayload {
  shareId?: string;
  title?: string;
  toolType?: string;
  content: string;
  language?: ShareLanguage;
  createdAt?: string;
}

export const PENDING_REMIX_STORAGE_KEY = 'pm_pending_remix_v1';

const SHARE_ID_RE = /^[a-z0-9]{6,24}$/;

export function isValidShareId(id: string | undefined | null): id is string {
  return typeof id === 'string' && SHARE_ID_RE.test(id.trim());
}

export function sanitizeShareMetadata(raw: unknown): ShareMetadata {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const safeStr = (v: unknown, max = 120) =>
    typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : undefined;

  const lang = obj.language === 'ur' || obj.language === 'sd' ? obj.language : 'en';
  const rawSharedBy = safeStr(obj.sharedBy, 60);
  // Never leak email addresses in public cards
  const sharedBy = rawSharedBy && !rawSharedBy.includes('@') ? rawSharedBy : undefined;

  return {
    toolType: safeStr(obj.toolType, 64),
    toolLabel: safeStr(obj.toolLabel, 80),
    language: lang,
    grade: safeStr(obj.grade, 40),
    subject: safeStr(obj.subject, 80),
    standard: safeStr(obj.standard, 100),
    documentName: safeStr(obj.documentName, 120),
    sharedBy,
  };
}

export function stripInternalArtifactNoise(content: string): string {
  return content
    .replace(/\n*---\s*Workflow Recommendation:\s*[^\n]+---/gi, '')
    .trim();
}

export function extractTitleFromMarkdown(content: string, fallback: string): string {
  const lines = content.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch && headingMatch[1]) {
      const cleaned = headingMatch[1].replace(/[*_`]/g, '').trim();
      if (cleaned && !/institutional artifact|metadata/i.test(cleaned)) {
        return cleaned.slice(0, 140);
      }
    }
  }
  return fallback.slice(0, 140);
}
