export type AlignmentStatus = 'verified' | 'partial' | 'unverified';

export interface AlignmentEvidenceItem {
  id: string;
  sloCode: string;
  sloText: string;
  sourceDocument: string | null;
  pageOrSection: string | null;
  sourceExcerpt: string | null;
  status: AlignmentStatus;
  reasoning: string;
  mappedActivities: string[];
  mappedAssessments: string[];
}

export interface AlignmentAuditPayload {
  overallStatus: AlignmentStatus;
  documentLinked: boolean;
  documentName: string | null;
  summary: string;
  items: AlignmentEvidenceItem[];
  availableSlos?: Array<{ sloCode: string; sloText: string; domain?: string | null }>;
}

const SLO_CODE_RE = /\b(?:SLO[-:\s]+)?([A-Z]{1,6}(?:[-.][A-Z]{1,3})?[-.]?\d{1,4}(?:[-.][A-Z0-9]{1,4}){0,2})\b/g;

export function extractClaimedSloCodes(markdown: string, explicitOutcome?: string): string[] {
  const combined = `${explicitOutcome || ''}\n${markdown || ''}`;
  const found = new Set<string>();
  let match: RegExpExecArray | null;
  SLO_CODE_RE.lastIndex = 0;
  while ((match = SLO_CODE_RE.exec(combined)) !== null) {
    const raw = match[1].trim().replace(/\s+/g, '-');
    // Filter out obvious non-SLO tokens like "5E", "DOK-2", "2026", "45-MIN", "GRADE-8"
    if (/^(?:DOK|TIER|PART|STEP|PHASE|UNIT|GRADE|MIN|MAX|PDF|DOCX|RTL|API|HTTP|ISBN|20\d\d|BLOOM)/i.test(raw)) {
      continue;
    }
    if (raw.length >= 4 && /[A-Z]/.test(raw) && /\d/.test(raw)) {
      found.add(raw);
    }
    if (found.size >= 8) break;
  }
  return Array.from(found);
}

export function extractActivityAndAssessmentMappings(markdown: string): {
  activities: string[];
  assessments: string[];
} {
  const lines = (markdown || '').split('\n');
  const activities: string[] = [];
  const assessments: string[] = [];
  let mode: 'none' | 'activity' | 'assessment' = 'none';

  for (const line of lines) {
    if (/^#{2,4}\s+/.test(line)) {
      if (/instructional progression|5e|engage|explore|explain|elaborate|procedure|activities|i do|we do|you do/i.test(line)) {
        mode = 'activity';
      } else if (/exit ticket|assessment|evaluation|rubric|quiz|check for understanding/i.test(line)) {
        mode = 'assessment';
      } else {
        mode = 'none';
      }
      continue;
    }

    const bullet = line.match(/^\s*[-*•]\s+\*\*([^*]{4,90})\*\*/);
    if (bullet) {
      const label = bullet[1].replace(/[:—–-]+$/, '').trim();
      if (mode === 'activity' && activities.length < 5) activities.push(label);
      if (mode === 'assessment' && assessments.length < 4) assessments.push(label);
    }
  }

  return { activities, assessments };
}

export function buildUnverifiedFallbackAudit(
  markdown: string,
  options?: {
    documentName?: string | null;
    explicitOutcome?: string;
    reason?: string;
  }
): AlignmentAuditPayload {
  const claimedCodes = extractClaimedSloCodes(markdown, options?.explicitOutcome);
  const { activities, assessments } = extractActivityAndAssessmentMappings(markdown);
  const documentName = options?.documentName || null;

  const items: AlignmentEvidenceItem[] =
    claimedCodes.length > 0
      ? claimedCodes.slice(0, 4).map((code, idx) => ({
          id: `unverified-${idx}-${code}`,
          sloCode: code,
          sloText: options?.explicitOutcome || 'Outcome referenced in draft text (not matched against an uploaded syllabus file).',
          sourceDocument: documentName,
          pageOrSection: null,
          sourceExcerpt: null,
          status: 'unverified',
          reasoning:
            options?.reason ||
            'No uploaded syllabus PDF is currently linked, so this outcome reference has not been verified against an official source excerpt.',
          mappedActivities: activities,
          mappedAssessments: assessments,
        }))
      : [
          {
            id: 'unverified-general',
            sloCode: options?.explicitOutcome?.trim() ? 'Teacher-Entered Outcome' : 'General Draft (No SLO Code)',
            sloText:
              options?.explicitOutcome?.trim() ||
              'No specific curriculum outcome code was supplied or linked from the Curriculum Vault.',
            sourceDocument: documentName,
            pageOrSection: null,
            sourceExcerpt: null,
            status: 'unverified',
            reasoning:
              options?.reason ||
              'Generated in General Mode without an uploaded syllabus PDF. Attach a syllabus in Curriculum Vault or enter your board SLO code to audit exact alignment.',
            mappedActivities: activities,
            mappedAssessments: assessments,
          },
        ];

  return {
    overallStatus: 'unverified',
    documentLinked: Boolean(documentName),
    documentName,
    summary:
      options?.reason ||
      'Source alignment is unverified because no syllabus document excerpt is linked to this draft.',
    items,
  };
}
