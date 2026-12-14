import { describe, it, expect } from 'vitest';
import {
  DEFAULT_WORKFLOW_SPEC,
  buildWorkflowContext,
  computeWorkflowAssumptions,
} from './lesson-workflow';
import { runTeachabilityCheck } from './teachability-check';
import {
  parseArtifactSections,
  replaceArtifactSection,
  serializeArtifactSections,
} from './section-editor';
import {
  buildUnverifiedFallbackAudit,
  extractActivityAndAssessmentMappings,
  extractClaimedSloCodes,
} from './alignment-evidence';
import {
  LANDING_TEACHER_FAQS,
  PUBLIC_TEACHER_GUIDES,
  REVIEWED_SAMPLE_LESSONS,
} from '../content/public-guides';

describe('Pedagogy Quality Moat & Public Guides', () => {
  describe('Guided classroom workflow & transparent assumptions', () => {
    it('lists explicit assumptions for skipped optional fields', () => {
      const assumptions = computeWorkflowAssumptions({
        ...DEFAULT_WORKFLOW_SPEC,
        grade: 'Grade 8',
        subject: 'Science',
      });
      const fields = assumptions.map((a) => a.field);
      expect(fields).toContain('durationMinutes');
      expect(fields).toContain('classSize');
      expect(fields).toContain('availableMaterials');
      expect(fields).toContain('learnerNeeds');
      expect(fields).toContain('priorKnowledge');
    });

    it('builds structured prompt block including honesty rule and filled fields', () => {
      const built = buildWorkflowContext({
        ...DEFAULT_WORKFLOW_SPEC,
        grade: 'Grade 9',
        subject: 'Physics',
        durationMinutes: '45',
        curriculumBoard: 'Sindh Textbook Board',
        targetOutcome: 'SLO-P9.04',
        language: 'ur',
      });
      expect(built.filledCount).toBe(5);
      expect(built.promptBlock).toContain('CLASSROOM_WORKFLOW_SPECIFICATIONS');
      expect(built.promptBlock).toContain('Grade Level: Grade 9');
      expect(built.promptBlock).toContain('45 minutes');
      expect(built.promptBlock).toContain('Urdu-ready academic phrasing');
      expect(built.promptBlock).toContain('EXPLICIT_AI_ASSUMPTIONS');
      expect(built.promptBlock).toContain('ALIGNMENT_HONESTY_RULE');
    });

    it('returns empty prompt block when no fields are filled and language is English', () => {
      const built = buildWorkflowContext(DEFAULT_WORKFLOW_SPEC);
      expect(built.promptBlock).toBe('');
      expect(built.filledCount).toBe(0);
    });
  });

  describe('Pre-export Teachability Check', () => {
    it('flags timing overrun, missing materials, assessment gap, and differentiation goal drift', () => {
      const flawedDraft = [
        '## Metadata & Materials',
        '- Duration: 40 minutes',
        '- Materials: Whiteboard, notebooks',
        '',
        '## Learning Objectives',
        'Students will balance chemical stoichiometry equations and calculate molar masses.',
        '',
        '## Instructional Progression (5E)',
        '- **Engage** (15 min): Use a microscope and beaker to inspect crystals.',
        '- **Explore** (25 min): Group lab using a stopwatch and thermometer.',
        '- **Explain** (20 min): Whole-class synthesis.',
        '',
        '## Differentiation',
        'For struggling learners, skip the objective and give them an easier standard.',
        '',
        '## Exit Ticket & Assessment',
        '1. Draw your favorite animal habitat and color the trees.',
      ].join('\n');

      const report = runTeachabilityCheck(flawedDraft, {
        declaredDuration: '40',
        hasGroundedDocument: false,
      });

      const ids = report.findings.map((f) => f.id);
      expect(ids).toContain('timing-overrun');
      expect(ids).toContain('materials-missing');
      expect(ids).toContain('alignment-gap');
      expect(ids).toContain('diff-goal-drift');
      expect(ids).toContain('grounding-unlinked');
      expect(report.warningCount).toBeGreaterThanOrEqual(4);
    });

    it('passes clean, realistic, well-aligned classroom drafts', () => {
      const strongDraft = [
        '## Metadata & Materials',
        '- Duration: 45 minutes',
        '- Materials: Whiteboard, fraction tiles, printed handouts',
        '',
        '## Learning Objectives',
        'Students will generate equivalent fractions using visual fraction tiles and multiplication.',
        '',
        '## Instructional Progression (5E)',
        '- **Engage** (8 min): Fraction bar comparison warm-up.',
        '- **Explore** (15 min): Build equivalent fractions using fraction tiles in pairs.',
        '- **Explain** (12 min): Connect shaded models to multiplying numerator and denominator.',
        '- **Evaluate** (10 min): Independent exit ticket.',
        '',
        '## Differentiation',
        'Support tier uses visual worked examples and sentence frames to meet the same objective.',
        '',
        '## Exit Ticket & Assessment',
        '1. Write two equivalent fractions for 2/3 using your fraction tiles.',
      ].join('\n');

      const report = runTeachabilityCheck(strongDraft, {
        declaredDuration: '45',
        hasGroundedDocument: true,
      });

      expect(report.warningCount).toBe(0);
      expect(report.findings.map((f) => f.id)).toContain('timing-balanced');
      expect(report.findings.map((f) => f.id)).toContain('materials-consistent');
      expect(report.findings.map((f) => f.id)).toContain('alignment-checked');
      expect(report.findings.map((f) => f.id)).toContain('diff-sound');
    });
  });

  describe('Section-level editing & partial regeneration', () => {
    it('parses headings cleanly and replaces one section without altering siblings', () => {
      const md = [
        '## Objectives',
        'Understand photosynthesis inputs and outputs.',
        '',
        '## Instructional Progression',
        '- Engage (10 min): Leaf starch demonstration.',
        '',
        '## Exit Ticket',
        '1. What gas do plants release?',
      ].join('\n');

      const sections = parseArtifactSections(md);
      expect(sections).toHaveLength(3);
      expect(sections[0].title).toBe('Objectives');
      expect(sections[2].title).toBe('Exit Ticket');

      const replaced = replaceArtifactSection(
        md,
        sections[2].id,
        '1. Write the word equation for photosynthesis.\n2. Predict what happens without light.'
      );
      expect(replaced).toContain('Understand photosynthesis inputs and outputs.');
      expect(replaced).toContain('Leaf starch demonstration.');
      expect(replaced).toContain('Write the word equation for photosynthesis.');
      expect(replaced).not.toContain('What gas do plants release?');

      expect(serializeArtifactSections(sections)).toContain('## Objectives');
    });
  });

  describe('Auditable alignment evidence', () => {
    it('extracts valid SLO codes while filtering non-SLO tokens', () => {
      const md =
        'Aligned to SLO-P9.04 and MATH-G5.3 in a 45-MIN DOK-2 5E lesson for GRADE-8 during 2026.';
      const codes = extractClaimedSloCodes(md);
      expect(codes).toContain('P9.04');
      expect(codes).toContain('MATH-G5.3');
      expect(codes.join(' ')).not.toContain('DOK-2');
      expect(codes.join(' ')).not.toContain('2026');
    });

    it('marks drafts honestly as unverified when no syllabus PDF is linked', () => {
      const md = [
        '## Instructional Progression',
        '- **Engage (5 min)**: Predict net force on a toy cart.',
        '- **Explore (15 min)**: Measure acceleration across 3 masses.',
        '',
        '## Exit Ticket & Assessment',
        '- **Diagram Check**: Label all forces on a sliding box.',
      ].join('\n');

      const mappings = extractActivityAndAssessmentMappings(md);
      expect(mappings.activities.length).toBeGreaterThanOrEqual(2);
      expect(mappings.assessments.length).toBeGreaterThanOrEqual(1);

      const audit = buildUnverifiedFallbackAudit(md, {
        explicitOutcome: 'SLO-P9.04',
      });
      expect(audit.overallStatus).toBe('unverified');
      expect(audit.documentLinked).toBe(false);
      expect(audit.items[0].status).toBe('unverified');
      expect(audit.items[0].sourceExcerpt).toBeNull();
    });
  });

  describe('Public Teacher Guides & Reviewed Sample Library integrity', () => {
    it('exposes unique guide slugs with direct answers, verification checklists, limitations, and FAQs', () => {
      const slugs = new Set(PUBLIC_TEACHER_GUIDES.map((g) => g.slug));
      expect(slugs.size).toBe(PUBLIC_TEACHER_GUIDES.length);
      expect(PUBLIC_TEACHER_GUIDES.length).toBeGreaterThanOrEqual(5);

      for (const guide of PUBLIC_TEACHER_GUIDES) {
        expect(guide.directAnswer.whatItDoes.length).toBeGreaterThan(20);
        expect(guide.directAnswer.whoItHelps.length).toBeGreaterThan(10);
        expect(guide.methodSteps.length).toBeGreaterThanOrEqual(3);
        expect(guide.teacherChecklist.length).toBeGreaterThanOrEqual(3);
        expect(guide.limitations.length).toBeGreaterThanOrEqual(1);
        expect(guide.faqs.length).toBeGreaterThanOrEqual(2);
      }
    });

    it('exposes reviewed sample lessons with reviewer transparency and landing FAQs', () => {
      expect(REVIEWED_SAMPLE_LESSONS.length).toBeGreaterThanOrEqual(3);
      for (const sample of REVIEWED_SAMPLE_LESSONS) {
        expect(sample.reviewer.length).toBeGreaterThan(5);
        expect(sample.limitations.length).toBeGreaterThan(15);
        expect(sample.evidenceCitation.excerpt.length).toBeGreaterThan(15);
        expect(sample.markdown.length).toBeGreaterThan(100);
      }
      expect(LANDING_TEACHER_FAQS.length).toBeGreaterThanOrEqual(4);
    });
  });
});
