/**
 * NEURAL TOOL ROUTER (v4.0 - EXPERT EDITION)
 * Logic: Weighted keyword signal analysis to route queries to specialized expert nodes.
 */

export type ToolType =
  | 'master_plan'
  | 'neural_quiz'
  | 'fidelity_rubric'
  | 'audit_tagger'
  | 'stream_project'
  | 'differentiated_worksheets';

export const VALID_TOOL_TYPES: readonly ToolType[] = [
  'master_plan',
  'neural_quiz',
  'fidelity_rubric',
  'audit_tagger',
  'stream_project',
  'differentiated_worksheets',
];

export function isValidToolType(value: unknown): value is ToolType {
  return typeof value === 'string' && (VALID_TOOL_TYPES as readonly string[]).includes(value);
}

interface ToolRoute {
  tool: ToolType;
  confidence: number;
  reasoning: string;
}

export function detectToolIntent(userQuery: string): ToolRoute {
  const query = userQuery.toLowerCase();
  
  const toolSignatures = {
    master_plan: {
      score: 0,
      keywords: ['lesson', 'plan', 'teach', 'activity', 'instruction', '5e', 'madeline hunter', 'ubd', 'class', 'pedagogy', 'architecture', 'curriculum map'],
      phrases: ['how to teach', 'create a plan', 'instructional architecture', 'design a lesson']
    },
    neural_quiz: {
      score: 0,
      keywords: ['quiz', 'test', 'question', 'assessment', 'mcq', 'exam', 'crq', 'formative', 'summative', 'check for understanding', 'answer key', 'evaluating learning', 'standardized', 'multiple choice'],
      phrases: ['generate questions', 'make a quiz', 'test items', 'standards-aligned quiz', 'create a test', 'knowledge check']
    },
    fidelity_rubric: {
      score: 0,
      keywords: ['rubric', 'scoring', 'grading', 'criteria', 'descriptor', 'performance task', 'success criteria', 'marking', 'criterion', 'evaluation grid'],
      phrases: ['create a rubric', 'grade this', 'analytical rubric', 'fidelity rubric', 'performance scoring']
    },
    audit_tagger: {
      score: 0,
      keywords: ['analyze', 'bloom', 'slo', 'curriculum', 'cognitive', 'dok', 'audit', 'mapping', 'gap analysis', 'tagger', 'logic mapping', 'standard alignment', 'taxonomy'],
      phrases: ['tag this', 'align to standards', 'audit report', 'curriculum analysis', 'verify alignment']
    },
    stream_project: {
      score: 0,
      keywords: ['stream', 'stem', 'materials', 'project', 'craft', 'recycle', 'hands-on', 'item', 'list', 'build', 'maker', 'sensor', 'sanitizer'],
      phrases: ['make a stream project', 'stream project from materials', 'hands on project', 'recycle project', 'build a project']
    },
    differentiated_worksheets: {
      score: 0,
      keywords: ['worksheet', 'worksheets', 'differentiated', 'three-tier', '3-tier', 'tier 1', 'tier 2', 'tier 3', 'scaffolded', 'handout', 'remedial', 'enrichment', 'extension', 'mixed-ability'],
      phrases: ['three-tier worksheet', '3-tier worksheet', 'differentiated worksheet', 'leveled worksheet', 'tier 1 tier 2 tier 3', 'printable handout']
    }
  };

  Object.entries(toolSignatures).forEach(([, sig]) => {
    sig.keywords.forEach(kw => { if (query.includes(kw)) sig.score += 2; });
    sig.phrases.forEach(ph => { if (query.includes(ph)) sig.score += 5; });
  });

  const sorted = Object.entries(toolSignatures).sort((a, b) => b[1].score - a[1].score);
  const bestTool = (sorted[0][1].score > 0 ? sorted[0][0] : 'master_plan') as ToolType;
  const bestScore = sorted[0][1].score;
  
  const totalScore = Object.values(toolSignatures).reduce((acc, s) => acc + s.score, 0);
  const confidence = totalScore > 0 ? bestScore / totalScore : 0.5;

  return {
    tool: bestTool,
    confidence: bestScore > 0 ? confidence : 0.5,
    reasoning: `Routed to ${bestTool} via Brain v4.0 Signal Logic.`
  };
}

export function getToolDisplayName(toolId: ToolType | string | null): string {
  if (!toolId) return 'Synthesis Engine';
  const names: Record<string, string> = {
    master_plan: 'Master Plan',
    neural_quiz: 'Neural Quiz',
    fidelity_rubric: 'Fidelity Rubric',
    audit_tagger: 'Audit Tagger',
    stream_project: 'STREAM Project Generator',
    differentiated_worksheets: 'Three-Tier Worksheets',
  };
  return names[toolId as string] || 'Expert Node';
}
