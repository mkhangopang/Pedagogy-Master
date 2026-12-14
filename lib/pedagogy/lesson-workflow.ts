export type WorkflowLanguage = 'en' | 'ur' | 'sd';

export interface LessonWorkflowSpec {
  grade: string;
  subject: string;
  durationMinutes: string;
  classSize: string;
  priorKnowledge: string;
  availableMaterials: string;
  learnerNeeds: string;
  curriculumBoard: string;
  targetOutcome: string;
  language: WorkflowLanguage;
}

export interface SavedClassProfile {
  id: string;
  name: string;
  spec: LessonWorkflowSpec;
  updatedAt: string;
}

export const CLASS_PROFILES_STORAGE_KEY = 'pm_class_profiles_v1';

export const DEFAULT_WORKFLOW_SPEC: LessonWorkflowSpec = {
  grade: '',
  subject: '',
  durationMinutes: '',
  classSize: '',
  priorKnowledge: '',
  availableMaterials: '',
  learnerNeeds: '',
  curriculumBoard: '',
  targetOutcome: '',
  language: 'en',
};

export interface WorkflowAssumption {
  field: keyof LessonWorkflowSpec;
  label: string;
  assumedValue: string;
}

export interface BuiltWorkflowPrompt {
  promptBlock: string;
  assumptions: WorkflowAssumption[];
  filledCount: number;
}

const ASSUMPTION_DEFAULTS: Array<{
  field: keyof LessonWorkflowSpec;
  label: string;
  assumedValue: string;
}> = [
  { field: 'durationMinutes', label: 'Duration', assumedValue: '45 minutes' },
  { field: 'classSize', label: 'Class Size', assumedValue: '30–35 students (mixed-ability)' },
  { field: 'availableMaterials', label: 'Materials', assumedValue: 'Whiteboard, notebooks, printed handouts' },
  { field: 'learnerNeeds', label: 'Learner Needs', assumedValue: '3-tier Support / Core / Challenge scaffolds' },
  { field: 'priorKnowledge', label: 'Prior Knowledge', assumedValue: 'Grade-level prerequisite concepts' },
];

export function computeWorkflowAssumptions(spec: LessonWorkflowSpec): WorkflowAssumption[] {
  const assumptions: WorkflowAssumption[] = [];
  for (const item of ASSUMPTION_DEFAULTS) {
    const val = String(spec[item.field] || '').trim();
    if (!val) {
      assumptions.push({
        field: item.field,
        label: item.label,
        assumedValue: item.assumedValue,
      });
    }
  }
  return assumptions;
}

export function buildWorkflowContext(spec: LessonWorkflowSpec): BuiltWorkflowPrompt {
  const lines: string[] = [];
  let filledCount = 0;

  const addField = (label: string, val: string) => {
    const clean = val.trim();
    if (clean) {
      filledCount += 1;
      lines.push(`- ${label}: ${clean}`);
    }
  };

  addField('Grade Level', spec.grade);
  addField('Subject', spec.subject);
  addField('Lesson Duration', spec.durationMinutes ? `${spec.durationMinutes.replace(/\s*min.*$/i, '')} minutes` : '');
  addField('Class Size', spec.classSize);
  addField('Curriculum / Board', spec.curriculumBoard);
  addField('Target Outcome / SLO', spec.targetOutcome);
  addField('Prior Knowledge', spec.priorKnowledge);
  addField('Available Classroom Materials', spec.availableMaterials);
  addField('Learner Needs & Accommodations', spec.learnerNeeds);

  if (spec.language === 'ur') {
    lines.push('- Target Language Preference: Urdu-ready academic phrasing (keep English structure clear for RTL Urdu translation)');
  } else if (spec.language === 'sd') {
    lines.push('- Target Language Preference: Sindhi-ready academic phrasing (keep English structure clear for RTL Sindhi translation)');
  }

  const assumptions = computeWorkflowAssumptions(spec);

  if (filledCount === 0 && spec.language === 'en') {
    return { promptBlock: '', assumptions, filledCount: 0 };
  }

  const assumptionLines = assumptions.map(
    (a) => `  • ${a.label}: assumed "${a.assumedValue}" (teacher skipped this field)`
  );

  const promptBlock = [
    'CLASSROOM_WORKFLOW_SPECIFICATIONS:',
    ...lines,
    ...(assumptionLines.length > 0
      ? [
          'EXPLICIT_AI_ASSUMPTIONS (acknowledge transparently in Metadata and keep realistic):',
          ...assumptionLines,
        ]
      : []),
    'ALIGNMENT_HONESTY_RULE: Only cite specific document pages or verbatim SLO codes when provided in the uploaded curriculum context or specified above. If no source document is attached, state clearly that alignment should be verified against the local textbook/syllabus.',
  ].join('\n');

  return { promptBlock, assumptions, filledCount };
}

export function loadSavedClassProfiles(): SavedClassProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CLASS_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) => p && typeof p.id === 'string' && typeof p.name === 'string' && p.spec && typeof p.spec === 'object'
    );
  } catch {
    return [];
  }
}

export function saveClassProfiles(profiles: SavedClassProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLASS_PROFILES_STORAGE_KEY, JSON.stringify(profiles.slice(0, 12)));
  } catch {
    // ignore storage quota errors
  }
}
