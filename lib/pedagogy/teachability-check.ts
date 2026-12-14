export type TeachabilitySeverity = 'warning' | 'suggestion' | 'ok';

export interface TeachabilityFinding {
  id: string;
  category: 'timing' | 'materials' | 'alignment' | 'differentiation' | 'readiness';
  severity: TeachabilitySeverity;
  title: string;
  detail: string;
  fixPrompt?: string;
  targetSectionHint?: string;
}

export interface TeachabilityReport {
  checkedAt: string;
  estimatedMinutes: number | null;
  targetMinutes: number | null;
  findings: TeachabilityFinding[];
  passedCount: number;
  warningCount: number;
}

const CLASSROOM_MATERIAL_KEYWORDS = [
  'microscope',
  'beaker',
  'thermometer',
  'stopwatch',
  'ticker-tape',
  'pulley',
  'prism',
  'magnet',
  'litmus',
  'protractor',
  'compass',
  'fraction tiles',
  'base-ten blocks',
  'geoboard',
  'algebra tiles',
  'projector',
  'chart paper',
  'scissors',
  'cardboard',
  'battery',
  'led',
  'multimeter',
  'graph paper',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'will', 'able',
  'students', 'student', 'learner', 'learners', 'using', 'about', 'their', 'they',
  'have', 'what', 'when', 'where', 'which', 'lesson', 'grade', 'class', 'explain',
  'understand', 'demonstrate', 'identify', 'objective', 'content', 'standard',
]);

function extractKeyTerms(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
    )
  );
}

function extractSection(markdown: string, pattern: RegExp): string {
  const lines = markdown.split('\n');
  let capturing = false;
  const captured: string[] = [];

  for (const line of lines) {
    const isHeading = /^#{1,4}\s+/.test(line);
    if (isHeading) {
      if (pattern.test(line)) {
        capturing = true;
        continue;
      }
      if (capturing) break;
    }
    if (capturing) {
      captured.push(line);
    }
  }
  return captured.join('\n').trim();
}

function parsePhaseMinutes(markdown: string): { total: number | null; phases: number } {
  const progression = extractSection(markdown, /instructional progression|lesson sequence|5e|procedure|phases/i) || markdown;
  // Match explicit phase timings like "(10 minutes)", "[12 min]", "— 5 mins"
  const regex = /(?:\(|\[|—|-|:)\s*(\d{1,2})\s*(?:min(?:ute)?s?)\b/gi;
  let total = 0;
  let phases = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(progression)) !== null) {
    const val = parseInt(match[1], 10);
    if (val > 0 && val <= 90) {
      total += val;
      phases += 1;
    }
  }
  return { total: phases > 0 ? total : null, phases };
}

function parseTargetDuration(markdown: string, declaredDuration?: string): number | null {
  if (declaredDuration) {
    const m = declaredDuration.match(/(\d{2,3})/);
    if (m) return parseInt(m[1], 10);
  }
  const metaMatch = markdown.match(/(?:pacing|duration|total\s+time)[^\n]*?(\d{2,3})\s*(?:min(?:ute)?s?)/i);
  if (metaMatch) return parseInt(metaMatch[1], 10);
  return null;
}

/**
 * Deterministic, zero-token "Teachability Check" before export.
 * Flags practical classroom issues teachers can accept (one-click refine) or dismiss.
 */
export function runTeachabilityCheck(
  markdown: string,
  options?: {
    declaredDuration?: string;
    declaredMaterials?: string;
    targetOutcome?: string;
    hasGroundedDocument?: boolean;
  }
): TeachabilityReport {
  const findings: TeachabilityFinding[] = [];
  const lower = markdown.toLowerCase();

  // 1. Time-budget & pacing check
  const targetMinutes = parseTargetDuration(markdown, options?.declaredDuration);
  const { total: estimatedMinutes, phases } = parsePhaseMinutes(markdown);

  if (targetMinutes && estimatedMinutes) {
    const diff = estimatedMinutes - targetMinutes;
    if (diff > 5) {
      findings.push({
        id: 'timing-overrun',
        category: 'timing',
        severity: 'warning',
        title: `Activities total ${estimatedMinutes} min for a ${targetMinutes}-min period`,
        detail: `Timed phases exceed your ${targetMinutes}-minute class window by ${diff} minutes. Trim transitions or shorten independent practice before printing.`,
        fixPrompt: `Tighten the timed instructional progression so all phases strictly add up to ${targetMinutes} minutes including transitions.`,
        targetSectionHint: 'Instructional Progression',
      });
    } else if (diff < -10) {
      findings.push({
        id: 'timing-underallocated',
        category: 'timing',
        severity: 'suggestion',
        title: `Only ${estimatedMinutes} min scheduled out of ${targetMinutes} min`,
        detail: `${Math.abs(diff)} minutes are unaccounted for. Consider expanding guided practice or closure review.`,
        fixPrompt: `Rebalance the timed instructional progression so all phases meaningfully use the full ${targetMinutes} minutes.`,
        targetSectionHint: 'Instructional Progression',
      });
    } else {
      findings.push({
        id: 'timing-balanced',
        category: 'timing',
        severity: 'ok',
        title: `Pacing fits ${targetMinutes}-min window (${estimatedMinutes} min across ${phases} phases)`,
        detail: 'Phase timings align closely with the stated lesson duration.',
      });
    }
  } else if (phases >= 7) {
    findings.push({
      id: 'timing-crowded',
      category: 'timing',
      severity: 'warning',
      title: `${phases} separate timed segments may feel rushed`,
      detail: 'Packing 7 or more distinct transitions into a single period often leaves little time for student practice.',
      fixPrompt: 'Consolidate the instructional progression into 4–5 smooth, classroom-feasible phases with realistic transition buffers.',
      targetSectionHint: 'Instructional Progression',
    });
  }

  // 2. Materials completeness check
  const materialsSection =
    extractSection(markdown, /metadata|materials|resources|supplies/i).toLowerCase() +
    ' ' +
    (options?.declaredMaterials || '').toLowerCase();

  const missingMaterials: string[] = [];
  for (const item of CLASSROOM_MATERIAL_KEYWORDS) {
    if (lower.includes(item) && !materialsSection.includes(item)) {
      missingMaterials.push(item);
    }
  }

  if (missingMaterials.length > 0) {
    findings.push({
      id: 'materials-missing',
      category: 'materials',
      severity: 'warning',
      title: `Materials mentioned in activities but missing from Materials list`,
      detail: `Activities reference ${missingMaterials.slice(0, 4).join(', ')} without listing them upfront in the Metadata / Materials manifest.`,
      fixPrompt: `Update the Metadata & Materials section to explicitly list: ${missingMaterials.slice(0, 5).join(', ')}, or offer low-cost classroom substitutes.`,
      targetSectionHint: 'Metadata',
    });
  } else {
    findings.push({
      id: 'materials-consistent',
      category: 'materials',
      severity: 'ok',
      title: 'Materials list matches activity references',
      detail: 'No unlisted specialized lab or classroom supplies detected in the activities.',
    });
  }

  // 3. Objective-to-Assessment alignment check
  const objectiveText =
    extractSection(markdown, /objective|standards alignment|learning outcome/i) ||
    options?.targetOutcome ||
    '';
  const assessmentText = extractSection(markdown, /exit ticket|assessment|evaluation|quiz|rubric/i);

  if (objectiveText && assessmentText) {
    const objTerms = extractKeyTerms(objectiveText).slice(0, 12);
    const assessLower = assessmentText.toLowerCase();
    const matchedTerms = objTerms.filter((t) => assessLower.includes(t));

    if (objTerms.length >= 3 && matchedTerms.length === 0) {
      findings.push({
        id: 'alignment-gap',
        category: 'alignment',
        severity: 'warning',
        title: 'Assessment may not directly test the stated objective',
        detail:
          'Key domain terms from your stated objective did not appear in the exit ticket or rubric section. Verify that every assessment item measures the target outcome.',
        fixPrompt:
          'Revise the Exit Ticket and Evaluation Rubric so every item explicitly assesses the stated learning objective and SLO.',
        targetSectionHint: 'Assessment',
      });
    } else {
      findings.push({
        id: 'alignment-checked',
        category: 'alignment',
        severity: 'ok',
        title: 'Assessment reflects core objective terminology',
        detail:
          matchedTerms.length > 0
            ? `Shared focus terms verified: ${matchedTerms.slice(0, 4).join(', ')}.`
            : 'Objective and assessment sections are both present.',
      });
    }
  } else if (!assessmentText) {
    findings.push({
      id: 'assessment-missing',
      category: 'alignment',
      severity: 'warning',
      title: 'No formative assessment or exit ticket detected',
      detail: 'Add a brief 2–3 item check for understanding with expected answers before using in class.',
      fixPrompt: 'Add a classroom-ready 3-item Formative Exit Ticket with an Answer Key aligned directly to the lesson objective.',
      targetSectionHint: 'Assessment',
    });
  }

  // 4. Differentiation integrity check (support vs. lowering learning goal)
  const diffText = extractSection(markdown, /differentiation|tier|scaffold|support/i);
  if (diffText) {
    const lowersGoalRe = /\b(skip the objective|different topic|easier standard|lower the objective|omit the standard|do not assess)\b/i;
    const hasSupportCues = /\b(scaffold|sentence stem|sentence frame|visual|worked example|word bank|manipulative|guided|chunk|partner)\b/i.test(diffText);

    if (lowersGoalRe.test(diffText)) {
      findings.push({
        id: 'diff-goal-drift',
        category: 'differentiation',
        severity: 'warning',
        title: 'Differentiation may lower the learning goal instead of adding support',
        detail:
          'Tier 1 support should keep the same target outcome while adding visual scaffolds, sentence frames, or worked examples.',
        fixPrompt:
          'Revise the Differentiation section so Tier 1 keeps the exact same learning objective while adding concrete scaffolds (worked examples, word banks, visual steps).',
        targetSectionHint: 'Differentiation',
      });
    } else if (!hasSupportCues) {
      findings.push({
        id: 'diff-vague-support',
        category: 'differentiation',
        severity: 'suggestion',
        title: 'Differentiation could name more concrete scaffolds',
        detail:
          'Consider specifying sentence frames, visual organizers, or worked examples for learners needing support.',
        fixPrompt:
          'Add concrete classroom scaffolds (sentence frames, visual cues, and a worked first step) to the Support tier while keeping the conceptual goal intact.',
        targetSectionHint: 'Differentiation',
      });
    } else {
      findings.push({
        id: 'diff-sound',
        category: 'differentiation',
        severity: 'ok',
        title: 'Differentiation scaffolds support without dropping rigor',
        detail: 'Concrete instructional supports detected across learner tiers.',
      });
    }
  }

  // 5. Source grounding transparency check
  if (!options?.hasGroundedDocument) {
    findings.push({
      id: 'grounding-unlinked',
      category: 'readiness',
      severity: 'suggestion',
      title: 'No syllabus PDF linked — verify local textbook alignment',
      detail:
        'This draft was generated in General Mode. Attach a syllabus PDF in Curriculum Vault to inspect verbatim source excerpts and page citations.',
    });
  }

  const warningCount = findings.filter((f) => f.severity === 'warning').length;
  const passedCount = findings.filter((f) => f.severity === 'ok').length;

  return {
    checkedAt: new Date().toISOString(),
    estimatedMinutes,
    targetMinutes,
    findings,
    passedCount,
    warningCount,
  };
}
