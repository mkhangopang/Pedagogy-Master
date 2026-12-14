export interface GuideFaqItem {
  question: string;
  answer: string;
}

export interface PublicTeacherGuide {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  directAnswer: {
    whoItHelps: string;
    whatItDoes: string;
    curriculaAndLanguages: string;
    outputIncludes: string;
  };
  gradeLevel: string;
  subject: string;
  curriculumContext: string;
  languages: string;
  reviewedBy: string;
  updatedDate: string;
  limitations: string[];
  methodSteps: Array<{ step: string; detail: string }>;
  sampleTitle: string;
  sampleMarkdown: string;
  teacherChecklist: string[];
  faqs: GuideFaqItem[];
  workspaceStarter: {
    toolType: string;
    prompt: string;
  };
}

export interface ReviewedSampleLesson {
  id: string;
  title: string;
  grade: string;
  subject: string;
  curriculum: string;
  pedagogy: string;
  languages: string;
  duration: string;
  reviewer: string;
  reviewDate: string;
  intendedContext: string;
  limitations: string;
  evidenceCitation: {
    sloCode: string;
    source: string;
    excerpt: string;
    mappingNote: string;
  };
  markdown: string;
  starterPrompt: string;
  toolType: string;
}

export const LANDING_TEACHER_FAQS: GuideFaqItem[] = [
  {
    question: 'Do I have to upload a syllabus PDF to generate a lesson plan?',
    answer:
      'No. You can generate a complete 5E lesson plan, three-tier worksheet, quiz, or rubric immediately in General Mode. Uploading a syllabus PDF in Curriculum Vault unlocks verbatim SLO citation checks and page-level source excerpts.',
  },
  {
    question: 'How does Pedagogy Master AI cite curriculum outcomes and prevent fake alignment?',
    answer:
      'Every generated plan includes a "Show Evidence" inspector. When a syllabus PDF is linked, it displays the exact matched SLO code, document section, and verbatim excerpt; when no document is attached, it explicitly labels the draft as unverified rather than claiming alignment.',
  },
  {
    question: 'Which languages and right-to-left (RTL) exports are supported?',
    answer:
      'Lesson plans, worksheets, quizzes, and rubrics can be generated in English and translated into academic Urdu and Sindhi with proper right-to-left layout, Nastaliq/Naskh font support, clean browser printing, and Word (.docx) / PDF export.',
  },
  {
    question: 'What should teachers verify before using an AI-generated plan in class?',
    answer:
      'Always review local textbook chapter numbering, confirm that phase timings match your school period length, check lab or classroom material availability, and verify Urdu or Sindhi technical terminology for your grade level. The built-in Teachability Check flags timing, materials, and alignment gaps before export.',
  },
  {
    question: 'Can I edit or regenerate just one section without replacing the whole lesson?',
    answer:
      'Yes. Toggle "Edit Sections" on any draft to edit text directly inline, regenerate a single section such as the Exit Ticket or Differentiation tier, or report an issue on that specific section.',
  },
  {
    question: 'What is stored when I save a Class Profile, and how can I delete it?',
    answer:
      'Reusable Class Profiles (grade, subject, period length, class size, materials, and learner needs) are stored locally in your browser storage only and are never uploaded to external servers. You can delete any profile in one click from the Classroom Context panel.',
  },
];

export const PUBLIC_TEACHER_GUIDES: PublicTeacherGuide[] = [
  {
    slug: '5e-lesson-plan-urdu',
    title: '5E Science Lesson Plan in Urdu & English (Grade 8 Photosynthesis)',
    metaTitle: '5E Lesson Plan in Urdu & English – Grade 8 Science Sample',
    metaDescription:
      'Step-by-step Grade 8 Photosynthesis 5E lesson plan with bilingual Urdu terms, verbatim teacher script, timed phases, and exit ticket.',
    directAnswer: {
      whoItHelps: 'Middle-school Science teachers (Grades 6–9) teaching bilingual English/Urdu classrooms in Pakistan and international schools.',
      whatItDoes: 'Structures a 45-minute 5E inquiry lesson (Engage, Explore, Explain, Elaborate, Evaluate) with explicit Urdu key terms and realistic low-cost lab materials.',
      curriculaAndLanguages: 'Aligned to Sindh Textbook Board (STBB) / SNC Grade 8 Science; supports English and RTL Urdu (اردو) or Sindhi (سنڌي).',
      outputIncludes: 'Timed 5E phases, verbatim teacher questions, common student misconceptions, 3-tier differentiation, and a 3-item exit ticket with answer key.',
    },
    gradeLevel: 'Grade 8',
    subject: 'General Science / Biology',
    curriculumContext: 'Sindh Textbook Board (STBB) & Single National Curriculum (SNC)',
    languages: 'English & Urdu (اردو)',
    reviewedBy: 'Pedagogy Master Curriculum Review Team (Secondary Science Focus)',
    updatedDate: '2026-12-10',
    limitations: [
      'Assumes a 45-minute period and 35–40 students without individual microscopes; adjust timing if your school runs 35-minute periods.',
      'Urdu scientific terms (e.g., ضیائی تالیف for photosynthesis) should be checked against your specific provincial textbook glossary.',
    ],
    methodSteps: [
      {
        step: '1. Anchor the observable phenomenon (Engage — 5 min)',
        detail: 'Start with a real green leaf and a yellowed leaf kept in darkness for 48 hours. Ask students to predict what changed before introducing formal vocabulary.',
      },
      {
        step: '2. Run a low-cost hands-on check (Explore — 12 min)',
        detail: 'In pairs, students compare sunlight, water, and carbon dioxide inputs using a leaf diagram and a simple table—no wet-lab ethanol boiling required for large classes.',
      },
      {
        step: '3. Connect evidence to the word equation (Explain — 10 min)',
        detail: 'Introduce the bilingual equation: Carbon Dioxide + Water → Glucose + Oxygen (کاربن ڈائی آکسائیڈ + پانی ← گلوکوز + آکسیجن) in the presence of sunlight and chlorophyll.',
      },
      {
        step: '4. Address misconceptions & differentiate (Elaborate — 10 min)',
        detail: 'Challenge the common belief that "plants get their food from soil." Provide sentence frames in English/Urdu for Support learners and greenhouse light-intensity questions for Challenge learners.',
      },
      {
        step: '5. Verify mastery before dismissal (Evaluate — 8 min)',
        detail: 'Use a 3-question exit ticket testing conceptual recall, word-equation completion, and reasoning on why a plant kept in a sealed dark box stops producing starch.',
      },
    ],
    sampleTitle: 'Worked Sample: Grade 8 Photosynthesis (45-Minute Bilingual 5E Plan)',
    sampleMarkdown: `### 1. Lesson Overview & Assumptions
- **Grade & Subject:** Grade 8 General Science (Biology)
- **Duration:** 45 Minutes (Assumed class size: 35–40 students)
- **Materials:** Two plant leaves (one sunlit, one kept in dark 48h), chalkboard, student notebooks, bilingual vocabulary strip
- **Target Outcome:** Explain the process of photosynthesis, identify required raw materials and products, and write the word equation.

### 2. Bilingual Core Vocabulary (English / اردو)
| English Term | Urdu Term (اردو) | Classroom Meaning |
| :--- | :--- | :--- |
| Photosynthesis | ضیائی تالیف | Process by which green plants make glucose using sunlight |
| Chlorophyll | کلوروفل (سبز مادہ) | Green pigment in leaves that absorbs light energy |
| Stomata | اسٹومیٹا (مسام) | Tiny openings under leaves that exchange gases |

### 3. Timed 5E Sequence (Total: 45 Minutes)
- **Engage (5 min):** Hold up a healthy green leaf and a pale leaf kept in darkness. Ask: *"If both plants received water from soil, why did one lose its green vigor?"*
- **Explore (12 min):** Pairs examine a 3-column input/output chart (Light, Water, Air) and sort cards into *Needed for Food-Making* vs. *Produced*.
- **Explain (10 min):** Model the word equation aloud and write on board: \`Carbon Dioxide + Water --(Sunlight / Chlorophyll)--> Glucose + Oxygen\`.
- **Elaborate (10 min):** **Support:** Fill-in word equation with Urdu/English word bank. **Core:** Explain what happens to oxygen output on a cloudy day. **Challenge:** Design a fair test to compare light distance on pondweed bubbles.
- **Evaluate (8 min):** 3-item Exit Ticket: (1) Name two raw materials of photosynthesis; (2) Identify the role of chlorophyll; (3) Explain why soil alone is not "plant food."`,
    teacherChecklist: [
      'Verify chapter and SLO code against your school’s current Grade 8 Science edition.',
      'Confirm total phase timings match your bell schedule (35, 40, or 45 min).',
      'Check Urdu script legibility on printed handouts using right-to-left PDF or print preview.',
    ],
    faqs: [
      {
        question: 'Can I generate a 5E lesson plan in Urdu without typing Urdu myself?',
        answer:
          'Yes. Enter your grade, topic, and classroom constraints in English, generate the structured 5E draft, and switch the output language bar to Urdu (اردو) or Sindhi (سنڌي) with RTL formatting preserved.',
      },
      {
        question: 'How does the 5E plan work in large classes with limited lab equipment?',
        answer:
          'Use the Classroom Context panel to enter your actual class size and available materials (for example, "40 students, chalkboard and textbook only"). The lesson adapts activities so no unavailable lab apparatus is assumed.',
      },
    ],
    workspaceStarter: {
      toolType: 'master_plan',
      prompt: 'Create a 45-minute bilingual English/Urdu 5E lesson plan on Grade 8 Photosynthesis for 35 students using low-cost classroom materials and a 3-item exit ticket.',
    },
  },
  {
    slug: 'map-lesson-to-slo',
    title: 'How to Map a Lesson Plan to Student Learning Outcomes (SLOs) with Evidence',
    metaTitle: 'How to Map a Lesson to Curriculum SLOs – Alignment Guide',
    metaDescription:
      'Learn how to audit lesson activities and exit tickets against Student Learning Outcomes (SLOs) with verifiable source excerpts.',
    directAnswer: {
      whoItHelps: 'Teachers, academic coordinators, and department heads responsible for proving syllabus coverage and SLO fidelity.',
      whatItDoes: 'Demonstrates how to trace each instructional phase and assessment item directly back to a verbatim curriculum SLO and document excerpt.',
      curriculaAndLanguages: 'Works with Sindh Board, SNC, Cambridge IGCSE, KSA Vision 2030, or any uploaded PDF syllabus in English, Urdu, or Sindhi.',
      outputIncludes: 'An outcome-to-activity-to-assessment alignment matrix, Bloom cognitive verb check, and an auditable evidence workflow.',
    },
    gradeLevel: 'Grades 1–12',
    subject: 'Cross-Curricular / Academic Coordination',
    curriculumContext: 'SLO-Based Curricula (STBB, SNC, IGCSE, KSA)',
    languages: 'English, Urdu & Sindhi',
    reviewedBy: 'Pedagogy Master Curriculum Review Team (Assessment & Standards Focus)',
    updatedDate: '2026-12-10',
    limitations: [
      'Automatic excerpt matching requires an uploaded text-selectable PDF or Markdown syllabus in Curriculum Vault; scanned image-only PDFs may require manual SLO entry.',
      'AI alignment suggestions accelerate drafting, but final sign-off for exam-board compliance remains the educator’s responsibility.',
    ],
    methodSteps: [
      {
        step: '1. Identify the exact cognitive verb in the SLO',
        detail: 'Check whether the outcome asks students to Define (Remember), Compare (Understand), Calculate (Apply), or Evaluate. Your exit ticket must match that exact verb level.',
      },
      {
        step: '2. Link the syllabus document before generating',
        detail: 'Select one focused syllabus PDF in Curriculum Vault so the generator retrieves actual outcome codes instead of inventing generic code numbers.',
      },
      {
        step: '3. Audit with "Show Me the Evidence"',
        detail: 'Open the Evidence panel to inspect the matched SLO code, source document excerpt, and which activities/assessments address it. If the match is partial or unlinked, edit the mapping inline.',
      },
      {
        step: '4. Close the objective-to-assessment loop',
        detail: 'Ensure every item in the exit ticket tests the stated SLO—not a side topic or a lower recall fact.',
      },
    ],
    sampleTitle: 'Worked Alignment Matrix: Grade 9 Physics (SLO-P9.04)',
    sampleMarkdown: `### Verifiable SLO-to-Lesson Alignment Map
| Component | Evidence in Lesson | Alignment Check |
| :--- | :--- | :--- |
| **Target SLO** | \`SLO-P9.04\`: Apply Newton's Second Law ($F = ma$) to solve single-axis net force problems. | Cognitive Verb: **Apply** (Bloom Level 3) |
| **Guided Practice (We Do)** | Pairs draw free-body diagrams and compute acceleration for 2 kg and 4 kg carts. | Matches **Apply** — students calculate using net force, not just recite the law. |
| **Formative Exit Ticket** | Item 2 gives opposing forces ($18\\text{ N}$ right, $6\\text{ N}$ left on $3\\text{ kg}$) and asks for acceleration. | Directly assesses net force + $a = F_{\\text{net}}/m$ without lowering rigor. |
| **Support Scaffold** | Formula triangle and step-1 net-force arrow checklist. | Scaffolds process while keeping the exact same \`SLO-P9.04\` goal. |`,
    teacherChecklist: [
      'Does the Exit Ticket cognitive verb match the SLO verb (e.g., Apply vs. Recall)?',
      'Is the SLO code confirmed against your official syllabus document rather than assumed?',
      'Do Tier 1 Support learners still work toward the same core outcome with scaffolds?',
    ],
    faqs: [
      {
        question: 'What happens if my uploaded PDF does not contain an exact SLO match?',
        answer:
          'Instead of fabricating a citation, the Show Evidence panel flags the status as "Partial" or "Unverified" and lets you pick an indexed SLO from your document or enter your own mapping directly.',
      },
      {
        question: 'Can coordinators track which SLOs have been taught across a term?',
        answer:
          'Yes. After uploading a curriculum document, the Progress Tracker organizes extracted SLOs by grade, subject, and domain so teachers can mark each objective as Plan, Teach, or Done.',
      },
    ],
    workspaceStarter: {
      toolType: 'audit_tagger',
      prompt: 'Audit a Grade 9 Physics lesson on Newton’s Second Law (F = ma) for SLO alignment, Bloom cognitive verb match, and exit-ticket fidelity.',
    },
  },
  {
    slug: 'differentiated-worksheet-grade-5',
    title: 'Three-Tier Differentiated Worksheet for Grade 5 Equivalent Fractions',
    metaTitle: 'Differentiated Worksheet Grade 5 Fractions – Support, Core & Challenge',
    metaDescription:
      'Printable three-tier differentiated worksheet (Support, Core, Challenge + Answer Key) for Grade 5 Equivalent Fractions without lowering learning goals.',
    directAnswer: {
      whoItHelps: 'Primary and upper-elementary Mathematics teachers managing wide readiness gaps inside one classroom.',
      whatItDoes: 'Generates Support, Core, and Challenge student handouts targeting the exact same fraction objective, plus a complete Teacher Answer Key in one run.',
      curriculaAndLanguages: 'Aligned to Grade 5 Mathematics (SNC, STBB, Cambridge Primary); printable in English, Urdu, or Sindhi.',
      outputIncludes: 'Visual fraction bar scaffolds for Support, standard fluency items for Core, error-analysis reasoning for Challenge, and step-by-step answers.',
    },
    gradeLevel: 'Grade 5',
    subject: 'Mathematics',
    curriculumContext: 'Primary Mathematics (Grade 5 Fractions)',
    languages: 'English, Urdu & Sindhi',
    reviewedBy: 'Pedagogy Master Curriculum Review Team (Primary Math Focus)',
    updatedDate: '2026-12-10',
    limitations: [
      'Visual fraction bars are represented using clean text/table grids for print compatibility; teachers can also let Support learners shade paper strips.',
      'Review problem count (4–6 per tier) so slower writers can complete within 15 minutes of independent practice.',
    ],
    methodSteps: [
      {
        step: '1. Keep one shared learning goal across all three tiers',
        detail: 'All students work on identifying and generating equivalent fractions. Differentiation changes the visual scaffold and complexity—never the core standard.',
      },
      {
        step: '2. Build Tier 1 (Support) with worked first steps',
        detail: 'Show one completed equivalence example with multiplication arrows (multiply numerator and denominator by the same number) and a visual shaded bar.',
      },
      {
        step: '3. Build Tier 2 (Core) around grade-level fluency and short word problems',
        detail: 'Include missing-numerator tasks and a familiar sharing context (e.g., cutting a flatbread or ribbon into equal parts).',
      },
      {
        step: '4. Build Tier 3 (Challenge) around error analysis and justification',
        detail: 'Ask students to spot why adding 2 to both numerator and denominator fails to create an equivalent fraction and prove it with a counterexample.',
      },
    ],
    sampleTitle: 'Worked Sample: Grade 5 Equivalent Fractions (3-Tier Handout Excerpt)',
    sampleMarkdown: `### Shared Target: Generate and justify equivalent fractions ($\\frac{a}{b} = \\frac{a \\times k}{b \\times k}$)

#### Tier 1 — Support (Guided Scaffolds)
- **Worked Example:** $\\frac{1}{2} = \\frac{1 \\times 3}{2 \\times 3} = \\frac{3}{6}$ *(Both top and bottom multiplied by 3)*
- **Q1:** Multiply top and bottom by 2: $\\frac{2}{3} = \\frac{\\square}{6}$
- **Q2:** Shade half of a 4-part bar and half of an 8-part bar. Write the two equivalent fractions.

#### Tier 2 — Core (Grade-Level Mastery)
- **Q1:** Find the missing number: $\\frac{3}{4} = \\frac{\\square}{12}$ and $\\frac{5}{6} = \\frac{15}{\\square}$.
- **Q2:** Bilal ate $\\frac{2}{3}$ of a roti and Sara ate $\\frac{4}{6}$ of an identical roti. Did they eat the same amount? Show your steps.

#### Tier 3 — Challenge (Reasoning & Error Analysis)
- **Q1:** A student writes $\\frac{2}{5} = \\frac{4}{7}$ because they added 2 to both top and bottom. Explain why this is incorrect using a diagram or common denominator.
- **Q2:** Write three fractions equivalent to $\\frac{3}{4}$ whose denominators are between 10 and 30.

#### Teacher Answer Key
- **Support:** Q1: $4$; Q2: $\\frac{2}{4} = \\frac{4}{8}$
- **Core:** Q1: $9$ and $18$; Q2: Yes, $\\frac{2 \\times 2}{3 \\times 2} = \\frac{4}{6}$
- **Challenge:** Q1: Adding changes the ratio ($\\frac{2}{5} = \\frac{14}{35}$ while $\\frac{4}{7} = \\frac{20}{35}$); Q2: $\\frac{9}{12}, \\frac{12}{16}, \\frac{15}{20}, \\frac{18}{24}, \\frac{21}{28}$`,
    teacherChecklist: [
      'Confirm Support tier scaffolds the process instead of switching to an easier unrelated topic.',
      'Check that every question has a matching answer in the Teacher Answer Key.',
      'Verify fraction formatting renders clearly before printing or sharing as PDF/DOCX.',
    ],
    faqs: [
      {
        question: 'Does Three-Tier Worksheets generate an answer key automatically?',
        answer:
          'Yes. Every worksheet run includes Support, Core, and Challenge student sections followed by a complete Teacher Answer Key so grading takes minutes.',
      },
      {
        question: 'Can I edit just the Challenge questions without regenerating Support and Core?',
        answer:
          'Yes. Click "Edit Sections" in Neural Tools to tweak any tier directly or click "Regenerate Section" on just the Challenge tier.',
      },
    ],
    workspaceStarter: {
      toolType: 'differentiated_worksheets',
      prompt: 'Generate a Three-Tier Differentiated Worksheet (Support, Core, Challenge + Answer Key) on Grade 5 Equivalent Fractions with worked Support examples.',
    },
  },
  {
    slug: 'assessment-rubric-lab-investigation',
    title: 'Observable 4-Level Assessment Rubric for Classroom Lab Investigations',
    metaTitle: '4-Level Classroom Lab Assessment Rubric – Observable Criteria',
    metaDescription:
      'Build a fair, observable 4-level scoring rubric for science lab investigations without vague descriptors like "good" or "nice".',
    directAnswer: {
      whoItHelps: 'Secondary Science and IGCSE/O-Level teachers grading practical notebooks, lab reports, and inquiry projects.',
      whatItDoes: 'Replaces subjective grading words with observable, measurable 4-level performance descriptors and student self-check statements.',
      curriculaAndLanguages: 'Calibrated for Cambridge IGCSE Practicals, Sindh Board Practicals, and STEM inquiry tasks in English, Urdu, or Sindhi.',
      outputIncludes: 'GRASPS task overview, 4-level analytic rubric table (Exemplary to Beginning), point conversion guide, and student "I Can" self-check.',
    },
    gradeLevel: 'Grades 8–10',
    subject: 'Physics / Chemistry / Biology',
    curriculumContext: 'Cambridge IGCSE & Secondary Practical Assessments',
    languages: 'English, Urdu & Sindhi',
    reviewedBy: 'Pedagogy Master Curriculum Review Team (Practical Assessment Focus)',
    updatedDate: '2026-12-10',
    limitations: [
      'Adjust total point weighting if your school examination board mandates a fixed practical marking scheme (e.g., 15 vs. 20 marks).',
      'Share the rubric with students before the lab begins—rubrics work best as instructional guides, not surprise grading sheets.',
    ],
    methodSteps: [
      {
        step: '1. Remove vague qualifiers ("good", "neat", "appropriate")',
        detail: 'Replace "Good data table" with observable evidence: "Records all 5 trials with SI column headers and consistent decimal precision (±0.1 s)."',
      },
      {
        step: '2. Separate process skills from final numerical accuracy',
        detail: 'Score variable control, measurement/units, data representation, and evidence-based conclusion as distinct rows so one calculation slip does not zero out strong experimental design.',
      },
      {
        step: '3. Add a 2-minute student self-assessment',
        detail: 'Include 3 plain-language "I Can" statements students check before submitting their lab sheet.',
      },
    ],
    sampleTitle: 'Worked Sample: 4-Level Science Lab Investigation Rubric (16 Points)',
    sampleMarkdown: `| Dimension | Exemplary (4) | Proficient (3) | Developing (2) | Beginning (1) |
| :--- | :--- | :--- | :--- | :--- |
| **Variables & Fair Test** | Correctly names independent, dependent, and 3+ controlled variables with how each is held constant. | Names independent, dependent, and 2 controlled variables accurately. | Identifies independent/dependent variables but misses control conditions. | Variables are missing or confused. |
| **Data & SI Units** | Records complete trials in a titled table with SI units and consistent precision. | Records complete trials with SI units; minor precision inconsistency. | Table missing units or at least one trial measurement. | Raw numbers recorded without table structure or units. |
| **Evidence-Based Conclusion** | Directly answers the research question citing numeric trends and one specific source of experimental error. | Answers the question using data trends; mentions error generally. | States a conclusion with weak or partial link to recorded data. | Conclusion contradicts data or is omitted. |
| **Lab Safety & Teamwork** | Follows all stated safety rules proactively and documents shared role duties. | Follows all stated safety rules with standard participation. | Needs 1 verbal reminder on procedure or safety rules. | Requires repeated intervention to maintain safe practice. |`,
    teacherChecklist: [
      'Can two teachers grade the same student notebook with this rubric and land within 1 point?',
      'Are all four levels written in observable behavior rather than vague adjectives?',
      'Does each rubric row map to an outcome actually taught before the practical?',
    ],
    faqs: [
      {
        question: 'Can I convert an existing lesson plan into a matching rubric automatically?',
        answer:
          'Yes. After generating a Master Plan, use the workflow transition button or switch to Fidelity Rubric so the scoring criteria mirror the exact objective and task from your lesson.',
      },
      {
        question: 'Can I edit just one rubric row or change the point scale before printing?',
        answer:
          'Yes. Switch to Edit Sections inside Neural Tools to modify any single rubric dimension inline or regenerate only the scoring table without rewriting the rest of your lesson.',
      },
    ],
    workspaceStarter: {
      toolType: 'fidelity_rubric',
      prompt: 'Build an observable 4-level Classroom Lab Investigation rubric (16 points) covering variables, SI units, evidence-based conclusion, and lab safety.',
    },
  },
  {
    slug: 'lesson-plan-from-syllabus-pdf',
    title: 'How to Plan a Standards-Aligned Lesson Directly from a Syllabus PDF',
    metaTitle: 'How to Plan a Lesson from a Syllabus PDF – Step-by-Step Guide',
    metaDescription:
      'Turn any official syllabus PDF into indexed SLOs, verifiable lesson plans, differentiated worksheets, and term coverage tracking.',
    directAnswer: {
      whoItHelps: 'Teachers and schools working with official board syllabus PDFs (Sindh Board, SNC, IGCSE, KSA, or institutional pacing guides).',
      whatItDoes: 'Extracts Student Learning Outcomes (SLOs) from your PDF inside Curriculum Vault so every generated plan cites real syllabus text instead of generic web assumptions.',
      curriculaAndLanguages: 'Accepts text-selectable curriculum PDFs and Markdown documents; outputs in English, Urdu, or Sindhi.',
      outputIncludes: 'Indexed SLO list, single-document focused grounding, verifiable source excerpts in "Show Evidence", and automatic Progress Tracker rows.',
    },
    gradeLevel: 'Grades 1–12',
    subject: 'All Subjects',
    curriculumContext: 'Institutional & Board Syllabus PDFs',
    languages: 'English, Urdu & Sindhi',
    reviewedBy: 'Pedagogy Master Curriculum Review Team (Curriculum Engineering Focus)',
    updatedDate: '2026-12-10',
    limitations: [
      'Large multi-hundred-page textbook PDFs work best when uploaded per subject or term chapter so retrieval stays fast and exact.',
      'Always spot-check extracted SLO codes in the Progress Tracker; you can edit any extracted code inline if a PDF had unusual formatting.',
    ],
    methodSteps: [
      {
        step: '1. Upload your syllabus PDF to Curriculum Vault',
        detail: 'Create a free account, open Curriculum Vault, and upload your official syllabus PDF (e.g., Grade 9 Biology Syllabus). Your document stays private to your workspace.',
      },
      {
        step: '2. Lock context to one document',
        detail: 'Select that syllabus as your active grounding node. Locking to one document prevents cross-grade bleed (such as Grade 11 objectives leaking into a Grade 9 lesson).',
      },
      {
        step: '3. Specify classroom realities & generate',
        detail: 'Set your period duration, class size, and available materials in Classroom Context, then generate your 5E plan, worksheet, or quiz.',
      },
      {
        step: '4. Audit evidence, run Teachability Check, and export',
        detail: 'Click "Show Evidence" to verify the verbatim excerpt from your PDF, resolve any Teachability Check flags, edit sections if needed, and copy or export.',
      },
    ],
    sampleTitle: 'Quick Reference: 4-Step PDF-to-Classroom Checklist',
    sampleMarkdown: `### Syllabus PDF to Ready Lesson in Under 3 Minutes
1. **Vault Upload:** Upload one subject syllabus PDF → wait for \`Ready\` status.
2. **Guided Context:** Enter Grade, Duration (e.g. 40 min), Class Size, and Available Materials (or save a reusable Class Profile).
3. **Verify Before Printing:**
   - Open **Show Evidence** to confirm the exact SLO code and source excerpt.
   - Review **Teachability Check** for pacing overruns or missing materials.
   - Use **Edit Sections** to adjust tone or regenerate a single section.
4. **Deliver & Track:** Share a WhatsApp parent/teacher brief, print in English/Urdu/Sindhi, and mark the SLO as *Teach* or *Done* in Progress Tracker.`,
    teacherChecklist: [
      'Use a text-selectable syllabus PDF (not blurry camera photos) for highest SLO accuracy.',
      'Select only the single relevant syllabus document before generating.',
      'Verify any unlinked or partial matches in "Show Evidence" before formal submission.',
    ],
    faqs: [
      {
        question: 'Are uploaded syllabus PDFs shared with other users?',
        answer:
          'No. Uploaded documents in Curriculum Vault are scoped to your private educator account via row-level access controls and are not exposed to other workspaces.',
      },
      {
        question: 'Can I test the workflow before uploading a PDF?',
        answer:
          'Yes. Use the 5-run Guest Preview right from the home page or inspect the complete educator-reviewed samples in the Sample Library without creating an account.',
      },
    ],
    workspaceStarter: {
      toolType: 'master_plan',
      prompt: 'Design a 40-minute standards-aligned lesson plan for Grade 9 Biology on Cell Organelles with explicit SLO mapping, misconceptions table, and exit ticket.',
    },
  },
];

export const REVIEWED_SAMPLE_LESSONS: ReviewedSampleLesson[] = [
  {
    id: 'sample-stbb-science-g8',
    title: 'Photosynthesis & Leaf Gas Exchange (5E Inquiry Plan)',
    grade: 'Grade 8',
    subject: 'General Science',
    curriculum: 'Sindh Textbook Board (STBB) / SNC',
    pedagogy: '5E Inquiry Model',
    languages: 'English + Urdu Vocabulary',
    duration: '45 minutes',
    reviewer: 'Secondary Science Review Desk (Pedagogy Master Curriculum Team)',
    reviewDate: '2026-12-10',
    intendedContext: '35–40 student classroom with chalkboard, textbooks, and two fresh plant leaves (no wet lab required).',
    limitations: 'Does not include the ethanol starch-boiling demonstration due to open-flame safety constraints in large classrooms; teachers with a supervised lab can add it during Explore.',
    evidenceCitation: {
      sloCode: 'STBB-S8-U1.2',
      source: 'Sindh Grade 8 General Science Syllabus · Unit 1: Plant Systems',
      excerpt: 'Explain the process of photosynthesis, identify raw materials (carbon dioxide, water) and products (glucose, oxygen), and state the role of sunlight and chlorophyll.',
      mappingNote: 'Explore sorting task maps raw materials/products; Explain models the word equation; Exit Ticket items 1–3 directly test all three clauses of the SLO.',
    },
    markdown: PUBLIC_TEACHER_GUIDES[0].sampleMarkdown,
    starterPrompt: PUBLIC_TEACHER_GUIDES[0].workspaceStarter.prompt,
    toolType: 'master_plan',
  },
  {
    id: 'sample-math-g5-fractions',
    title: 'Equivalent Fractions Three-Tier Differentiated Worksheet + Key',
    grade: 'Grade 5',
    subject: 'Mathematics',
    curriculum: 'SNC / STBB / Cambridge Primary Math',
    pedagogy: 'Singapore Math CPA + 3-Tier Differentiation',
    languages: 'English (Urdu & Sindhi translatable)',
    duration: '20 minutes independent practice',
    reviewer: 'Primary Mathematics Review Desk (Pedagogy Master Curriculum Team)',
    reviewDate: '2026-12-10',
    intendedContext: 'Mixed-ability Grade 5 class needing simultaneous Support, Core, and Challenge practice sheets on one shared standard.',
    limitations: 'Assumes students have already completed a 10-minute concrete paper-folding warm-up before attempting the worksheet independently.',
    evidenceCitation: {
      sloCode: 'MATH-G5-N3.1',
      source: 'Primary Mathematics Competency Framework · Numbers & Fractions',
      excerpt: 'Generate equivalent fractions by multiplying or dividing numerator and denominator by the same non-zero whole number and justify equivalence visually.',
      mappingNote: 'Support uses visual bar models + worked step; Core tests procedural equivalence and word context; Challenge probes the common additive-error misconception.',
    },
    markdown: PUBLIC_TEACHER_GUIDES[2].sampleMarkdown,
    starterPrompt: PUBLIC_TEACHER_GUIDES[2].workspaceStarter.prompt,
    toolType: 'differentiated_worksheets',
  },
  {
    id: 'sample-igcse-lab-rubric',
    title: 'Experimental Method & Error Analysis Lab Rubric (4-Level)',
    grade: 'Grades 9–10',
    subject: 'Physics / General Science',
    curriculum: 'Cambridge IGCSE (0625) & Secondary Practicals',
    pedagogy: 'Observable Analytic Rubric',
    languages: 'English (Urdu & Sindhi translatable)',
    duration: 'Practical Lab Assessment',
    reviewer: 'Secondary Assessment Review Desk (Pedagogy Master Curriculum Team)',
    reviewDate: '2026-12-10',
    intendedContext: 'Laboratory practical notebooks and guided investigations scored out of 16 marks.',
    limitations: 'Point scale is 16 marks (4 dimensions × 4 points); scale weights if your board requires a 15-mark or 20-mark practical total.',
    evidenceCitation: {
      sloCode: 'IGCSE-0625-AO3',
      source: 'Cambridge IGCSE Physics Assessment Objective 3 · Experimental Skills',
      excerpt: 'Plan experiments and investigations, make and record observations/measurements with appropriate precision and units, and evaluate methods and suggest possible improvements.',
      mappingNote: 'Row 1 scores fair-test variable control, Row 2 scores SI units & precision, Row 3 scores data-backed conclusions & error evaluation.',
    },
    markdown: PUBLIC_TEACHER_GUIDES[3].sampleMarkdown,
    starterPrompt: PUBLIC_TEACHER_GUIDES[3].workspaceStarter.prompt,
    toolType: 'fidelity_rubric',
  },
];

export function getPublicGuideBySlug(slug: string): PublicTeacherGuide | undefined {
  return PUBLIC_TEACHER_GUIDES.find((g) => g.slug === slug);
}
