/**
 * TABLE-AWARE SLO EXTRACTOR (v2.0 - Pure TypeScript & Node.js Engine)
 *
 * Handles Pakistan & international multi-grade progression grids
 * without relying on external python/pdfplumber binaries.
 * Uses pdfjs-dist coordinate-aware text item positioning to accurately
 * resolve horizontal tables and columns without cross-grade text blending.
 */

import * as pdfjs from 'pdfjs-dist';

// ── Domain / Competency mapping ───────────────────────────────────────────────
export const ENGLISH_COMPETENCY_DOMAIN: Record<string, string> = {
  '1': 'A',  // Reading and Critical Thinking Skills
  '2': 'B',  // Writing Skills
  '3': 'C',  // Oral Communication Skills
  '4': 'D',  // Vocabulary & Grammar
};

export const ENGLISH_DOMAIN_NAMES: Record<string, string> = {
  'A': 'Reading and Critical Thinking Skills',
  'B': 'Writing Skills',
  'C': 'Oral Communication Skills',
  'D': 'Vocabulary & Grammar',
};

export const MATH_DOMAIN_NAMES: Record<string, string> = {
  'A': 'Numbers and Operations',
  'B': 'Algebra',
  'C': 'Measurement and Geometry',
  'D': 'Information Handling',
};

export const SCIENCE_DOMAIN_NAMES: Record<string, string> = {
  'A': 'Life Science',
  'B': 'Physical Science',
  'C': 'Earth and Space Science',
};

export const SUBJECT_DOMAINS: Record<string, Record<string, string>> = {
  'E': ENGLISH_DOMAIN_NAMES,
  'M': MATH_DOMAIN_NAMES,
  'S': SCIENCE_DOMAIN_NAMES,
  'B': {
    'A': 'Cell Biology', 'B': 'Genetics', 'C': 'Evolution', 'D': 'Ecology',
    'E': 'Human Physiology', 'F': 'Plant Physiology', 'G': 'Microbiology', 'H': 'Biotechnology'
  },
  'C': {
    'A': 'Atomic Structure', 'B': 'Chemical Bonding', 'C': 'States of Matter',
    'D': 'Chemical Thermodynamics', 'E': 'Chemical Equilibrium', 'F': 'Acids, Bases and Salts',
    'G': 'Chemical Kinetics', 'H': 'Solutions', 'I': 'Electrochemistry',
    'J': 'S & p Block Elements', 'K': 'd & f Block Elements'
  },
  'P': {
    'A': 'Nature of Science', 'B': 'Measurement', 'C': 'Mechanics',
    'D': 'Heat & Thermodynamics', 'E': 'Waves', 'F': 'Electricity and Magnetism',
    'G': 'Digital Electronics', 'H': 'Modern Physics', 'I': 'Earth Space Science',
    'J': 'Medical Physics'
  }
};

export interface ExtractedSLORecord {
  slo_code: string;
  raw_slo_num: string;
  slo_full_text: string;
  grade_level: string;
  domain: string;
  domain_name: string;
  competency: string;
  subject: string;
  bloom_level: string | null;
  page: number;
  char_offset?: number;
}

const NON_SLO_PATTERNS = [
  /(?:committee|review\s+committee)\s+shall/i,
  /^(?:note:|s\.\s*no\.|ethical\s+and\s+social)/i,
  /(?:directorate|government\s+of\s+sindh|school\s+education)/i,
  /(?:textbook\s+(?:should|development|writing|evaluation))/i,
  /^\d+\s*\|\s*page/i,
  /(?:approaches|methods\s+and\s+strategies)/i,
  /(?:glossary|acknowledgement|minutes\s+of\s+meeting|preamble)/i,
  /^(?:apposition|appropriate|aspect|aside|authentic|autonomy):/i,
  /(?:bench\s*mark:|standard:)/i,
  /^table\s+of\s+contents/i,
  /^notification/i,
];

const BLOOM_VERBS: Record<string, string[]> = {
  Remember: [
    'identify', 'recognize', 'read', 'write', 'name', 'list', 'recall',
    'state', 'count', 'repeat', 'record', 'match', 'copy', 'trace'
  ],
  Understand: [
    'describe', 'explain', 'compare', 'contrast', 'distinguish', 'discuss',
    'interpret', 'express', 'comprehend', 'differentiate', 'classify', 'round'
  ],
  Apply: [
    'solve', 'calculate', 'apply', 'demonstrate', 'use', 'measure',
    'perform', 'add', 'subtract', 'multiply', 'divide', 'convert',
    'find', 'simplify', 'practice', 'produce', 'construct'
  ],
  Analyze: [
    'analyze', 'investigate', 'examine', 'categorize', 'infer', 'deduce',
    'differentiate', 'factor', 'expand', 'prove'
  ],
  Evaluate: [
    'evaluate', 'judge', 'assess', 'justify', 'verify', 'critique', 'select'
  ],
  Create: [
    'create', 'design', 'compose', 'formulate', 'develop', 'devise', 'synthesize'
  ]
};

export function detectBloomLevel(text: string): string {
  const lower = text.toLowerCase();
  for (const [level, verbs] of Object.entries(BLOOM_VERBS)) {
    for (const verb of verbs) {
      const reg = new RegExp(`\\b${verb}\\b`, 'i');
      if (reg.test(lower)) {
        return level;
      }
    }
  }
  return 'Apply';
}

function isNonSlo(text: string): boolean {
  if (!text || text.trim().length < 12) return true;
  const trimmed = text.trim();
  for (const pat of NON_SLO_PATTERNS) {
    if (pat.test(trimmed)) return true;
  }
  // Check if it has any educational action verb
  const lower = trimmed.toLowerCase();
  const allVerbs = Object.values(BLOOM_VERBS).flat();
  const hasVerb = allVerbs.some(v => lower.includes(v));
  return !hasVerb;
}

const SUBJECT_NAMES: Record<string, string> = {
  B: 'Biology',
  C: 'Chemistry',
  P: 'Physics',
  M: 'Mathematics',
  E: 'English',
  U: 'Urdu',
  S: 'General Science',
  CS: 'Computer Science',
  GEO: 'Geography',
  ECO: 'Economics',
  PST: 'Pakistan Studies',
  ISL: 'Islamic Studies',
  HIS: 'History',
};

const ROMAN_GRADE_MAP: Record<string, string> = {
  I: '01', II: '02', III: '03', IV: '04', V: '05', VI: '06',
  VII: '07', VIII: '08', IX: '09', X: '10', XI: '11', XII: '12',
  XIII: '13', XIV: '14', XV: '15',
};

const GRADE_ALIASES: Record<string, string> = {
  'katchi': '00', 'k': '00', 'kg': '00', 'prep': '00', 'nursery': '00', 'ece': '00',
  'class i': '01', 'class 1': '01', 'grade i': '01', 'grade 1': '01',
  'class ii': '02', 'class 2': '02', 'grade ii': '02', 'grade 2': '02',
  'class iii': '03', 'class 3': '03', 'grade iii': '03', 'grade 3': '03',
  'class iv': '04', 'class 4': '04', 'grade iv': '04', 'grade 4': '04',
  'class v': '05', 'class 5': '05', 'grade v': '05', 'grade 5': '05',
  'class vi': '06', 'class 6': '06', 'grade vi': '06', 'grade 6': '06',
  'class vii': '07', 'class 7': '07', 'grade vii': '07', 'grade 7': '07',
  'class viii': '08', 'class 8': '08', 'grade viii': '08', 'grade 8': '08',
  'class ix': '09', 'class 9': '09', 'grade ix': '09', 'grade 9': '09',
  'class x': '10', 'class 10': '10', 'grade x': '10', 'grade 10': '10',
  'class xi': '11', 'class 11': '11', 'grade xi': '11', 'grade 11': '11',
  'class xii': '12', 'class 12': '12', 'grade xii': '12', 'grade 12': '12',
};

const SLO_INLINE_CODE_RE = /(?:\[\s*)?(?:5L0|SL[O0]|LO|SW)\s*:\s*([^\]\r\n]{4,35})\]?/gi;

interface ColumnHeader {
  grade: string;
  key: string;
  isRange: boolean;
  xLeft: number;
  xRight: number;
  xCenter: number;
  xStart: number;
  xEnd: number;
}

interface PdfTextAtom {
  str: string;
  x: number;
  y: number;
  w: number;
}

function parseGradeColumnHeader(rawText: string): { grade: string; isRange: boolean } | null {
  const clean = rawText
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return null;

  const lower = clean.toLowerCase();
  if (GRADE_ALIASES[lower]) {
    return { grade: GRADE_ALIASES[lower], isRange: false };
  }

  const m = clean.match(
    /^(?:Grade|Class)\s*[-:]?\s*(XIII|XIV|XV|XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I|\d{1,2})(?:\s*[-]\s*(XIII|XIV|XV|XII|XI|IX|X|VIII|VII|VI|IV|V|III|II|I|\d{1,2}))?$/i
  );
  if (!m) return null;

  const tok = m[1].toUpperCase();
  let grade: string | null = ROMAN_GRADE_MAP[tok] || null;
  if (!grade) {
    const n = parseInt(tok, 10);
    if (!isNaN(n) && n >= 0 && n <= 15) {
      grade = String(n).padStart(2, '0');
    }
  }
  if (!grade) return null;

  return { grade, isRange: Boolean(m[2]) };
}

function joinHorizontalAtoms(atoms: PdfTextAtom[]): string {
  const sorted = [...atoms].sort((a, b) => a.x - b.x);
  let out = '';
  let prevEnd = -9999;
  for (const it of sorted) {
    if (!out) {
      out = it.str;
    } else {
      const gap = it.x - prevEnd;
      out += (gap <= 1.5 ? '' : ' ') + it.str;
    }
    prevEnd = Math.max(prevEnd, it.x + it.w);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function groupAtomsIntoRows(atoms: PdfTextAtom[], yTolerance: number = 3.5): { y: number; items: PdfTextAtom[] }[] {
  const sorted = [...atoms].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: { y: number; items: PdfTextAtom[] }[] = [];
  for (const it of sorted) {
    let row = rows.find((r) => Math.abs(r.y - it.y) <= yTolerance);
    if (!row) {
      row = { y: it.y, items: [] };
      rows.push(row);
    }
    row.items.push(it);
  }
  return rows;
}

function appendWrappedLine(lines: string[], nextLine: string): void {
  const cleanLine = nextLine.replace(/\s+/g, ' ').trim();
  if (!cleanLine) return;
  if (lines.length > 0) {
    const prev = lines[lines.length - 1];
    if (/[A-Za-z]-$/.test(prev) && /^[a-z]/.test(cleanLine)) {
      lines[lines.length - 1] = prev + cleanLine;
      return;
    }
  }
  lines.push(cleanLine);
}

function parseRawSloCodeSegments(
  rawCodeBody: string,
  fallbackSubject: string,
  fallbackGrade: string,
  fallbackDomain: string
): {
  subject: string;
  grade: string;
  domain: string;
  num: string;
  candidateGrades?: string[];
} {
  let codeStr = rawCodeBody
    .trim()
    .replace(/[\[\]]/g, '')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/^(?:5L0|SL[O0]|LO|SW)\s*:\s*/i, '')
    .replace(/\s+/g, '')
    .toUpperCase();

  if (codeStr === 'P-11-X15') codeStr = 'P-11-X-15';
  if (codeStr === 'P-11-X16') codeStr = 'P-11-X-16';
  if (codeStr.startsWith('P-110-')) codeStr = 'P-11-' + codeStr.substring(6);

  // Split on hyphen, underscore, or internal colon (e.g., B:09-I-04 -> ['B','09','I','04'])
  const parts = codeStr.split(/[-_:]+/).filter(Boolean);
  let grade = fallbackGrade || '09';
  let domain = fallbackDomain || 'A';
  let num = '01';
  let subject = fallbackSubject;
  let candidateGrades: string[] | undefined;

  if (parts.length === 4) {
    subject = parts[0] || fallbackSubject;
    grade = parts[1];
    domain = parts[2];
    num = parts[3];
  } else if (parts.length === 5) {
    subject = parts[0] || fallbackSubject;
    const g1 = parts[1].replace(/\D/g, '').padStart(2, '0');
    const g2 = parts[2].replace(/\D/g, '').padStart(2, '0');
    candidateGrades = [g1, g2];
    grade = g1;
    domain = parts[3];
    num = parts[4];
  } else if (parts.length === 3) {
    if (/^[A-Z]$/i.test(parts[0]) && /^\d{1,2}$/.test(parts[1])) {
      domain = parts[0];
      grade = parts[1];
      num = parts[2];
    } else if (/^\d{1,2}$/.test(parts[0]) && /^[A-Z]$/i.test(parts[1])) {
      grade = parts[0];
      domain = parts[1];
      num = parts[2];
    } else {
      domain = parts[0].slice(0, 1) || fallbackDomain;
      grade = /^\d{1,2}$/.test(parts[1]) ? parts[1] : fallbackGrade;
      num = parts[2];
    }
  } else if (parts.length === 1) {
    const compact = parts[0].match(/^([A-Z]{1,4})(\d{1,2})([A-Z])(\d{1,4})$/i);
    if (compact) {
      subject = compact[1].toUpperCase();
      grade = compact[2];
      domain = compact[3].toUpperCase();
      num = compact[4];
    }
  }

  const gNum = parseInt(grade.replace(/\D/g, ''), 10);
  if (!isNaN(gNum)) {
    grade = gNum.toString().padStart(2, '0');
  } else {
    grade = fallbackGrade || '09';
  }

  domain = (domain || fallbackDomain || 'A').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1) || fallbackDomain || 'A';
  const numDigits = num.replace(/\D/g, '');
  const numPadded = numDigits ? numDigits.padStart(2, '0') : '01';

  return { subject, grade, domain, num: numPadded, candidateGrades };
}

/**
 * Extract SLOs from a curriculum PDF buffer using coordinate-aware column detection.
 * Pure TypeScript execution without external python dependencies.
 */
export async function extractSLOsFromPDFBuffer(
  pdfBuffer: Buffer,
  subjectCode: string = 'M'
): Promise<ExtractedSLORecord[]> {
  try {
    const domainNames = SUBJECT_DOMAINS[subjectCode] || {};
    const subjectFullName = SUBJECT_NAMES[subjectCode] || subjectCode;
    const uint8Array = new Uint8Array(pdfBuffer);

    const loadingTask = pdfjs.getDocument({
      data: uint8Array,
      useSystemFonts: true,
      disableFontFace: true,
    });

    const pdf = await loadingTask.promise;

    interface OpenColumnSlo {
      rawMatch: string;
      rawCodeBody: string;
      domain: string;
      domainName: string;
      colGrade: string;
      isRangeCol: boolean;
      page: number;
      lines: string[];
      inBenchmarkBlock: boolean;
    }

    const records: ExtractedSLORecord[] = [];
    const seenTexts = new Set<string>();
    const seenCanonCodes = new Set<string>();
    const openByCol = new Map<string, OpenColumnSlo>();

    let currentDomain = 'A';
    let currentDomainName = domainNames['A'] || 'Domain A';
    let hadGridPages = false;
    let charSeq = 0;

    const flushOpenSlo = (colKey: string) => {
      const open = openByCol.get(colKey);
      openByCol.delete(colKey);
      if (!open || !open.rawCodeBody) return;

      const joinedText = cleanSloStatementText(open.lines.join(' '));
      if (!joinedText || joinedText.length < 4) return;

      const parsed = parseRawSloCodeSegments(
        open.rawCodeBody,
        subjectCode,
        open.colGrade,
        open.domain
      );
      const resolvedGrade =
        open.isRangeCol && parsed.candidateGrades
          ? parsed.candidateGrades[0]
          : parsed.grade || open.colGrade;

      const sloCode = `SLO:${subjectCode}-${resolvedGrade}-${parsed.domain}-${parsed.num}`;
      if (seenCanonCodes.has(sloCode)) {
        // Still allow unique statement if editorial collision, otherwise skip exact dupe
        const fp = `${sloCode}|${joinedText.toLowerCase().slice(0, 60)}`;
        if (seenTexts.has(fp)) return;
        seenTexts.add(fp);
      } else {
        seenCanonCodes.add(sloCode);
      }

      records.push({
        slo_code: sloCode,
        raw_slo_num: open.rawMatch,
        slo_full_text: joinedText,
        grade_level: resolvedGrade,
        domain: parsed.domain,
        domain_name: open.domainName || domainNames[parsed.domain] || `Domain ${parsed.domain}`,
        competency: parsed.domain,
        subject: subjectFullName,
        bloom_level: detectBloomLevel(joinedText),
        page: open.page,
        char_offset: charSeq++,
      });
    };

    const flushAllColumns = () => {
      for (const k of [...openByCol.keys()]) {
        flushOpenSlo(k);
      }
    };

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const vp = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      const rawAtoms: PdfTextAtom[] = (textContent.items as any[])
        .filter((it) => it.str && it.str.trim().length > 0)
        .map((it) => ({
          str: it.str as string,
          x: Number(it.transform?.[4] ?? 0),
          y: Number(it.transform?.[5] ?? 0),
          w: Number(it.width ?? 0),
        }))
        .filter((it) => {
          // Strip top running headers/furniture & bottom page number footers
          if (it.y > vp.height - 55) return false;
          if (it.y < 52 && /^(?:\d{1,4}|page\s*\d+)$/i.test(it.str.trim())) return false;
          return true;
        });

      if (rawAtoms.length === 0) continue;

      const rows = groupAtomsIntoRows(rawAtoms, 3.5);

      // Scan rows for horizontal multi-grade header band (>= 2 distinct grade columns)
      let headerRowIdx = -1;
      let columns: ColumnHeader[] = [];

      for (let rIdx = 0; rIdx < rows.length; rIdx++) {
        const rowAtoms = [...rows[rIdx].items].sort((a, b) => a.x - b.x);
        const cells: { xLeft: number; xRight: number; atoms: PdfTextAtom[] }[] = [];
        for (const it of rowAtoms) {
          const last = cells[cells.length - 1];
          if (!last || it.x - last.xRight > 18) {
            cells.push({ xLeft: it.x, xRight: it.x + it.w, atoms: [it] });
          } else {
            last.atoms.push(it);
            last.xRight = Math.max(last.xRight, it.x + it.w);
          }
        }

        const detected: ColumnHeader[] = [];
        for (const cell of cells) {
          const cellText = joinHorizontalAtoms(cell.atoms);
          const parsedHeader = parseGradeColumnHeader(cellText);
          if (parsedHeader) {
            if (!detected.some((c) => c.grade === parsedHeader.grade && !parsedHeader.isRange)) {
              detected.push({
                grade: parsedHeader.grade,
                key: parsedHeader.isRange ? `${parsedHeader.grade}-RANGE` : parsedHeader.grade,
                isRange: parsedHeader.isRange,
                xLeft: cell.xLeft,
                xRight: cell.xRight,
                xCenter: (cell.xLeft + cell.xRight) / 2,
                xStart: 0,
                xEnd: vp.width + 60,
              });
            }
          }
        }

        if (detected.length >= 2) {
          headerRowIdx = rIdx;
          columns = detected;
          break;
        }
      }

      if (headerRowIdx === -1) {
        // Not a horizontal multi-grade grid page (e.g. TOC, Intro, or Section 5 Contents).
        // Close open column continuations so post-grid chapters never bleed into the last grid SLO.
        if (hadGridPages) {
          flushAllColumns();
        }
        continue;
      }

      hadGridPages = true;
      const yHeader = rows[headerRowIdx].y;

      // Update active Domain from rows above the Grade Header row
      for (let rIdx = 0; rIdx < headerRowIdx; rIdx++) {
        const lineStr = joinHorizontalAtoms(rows[rIdx].items);
        const dMatch = lineStr.match(/^DOMAIN\s+([A-Z])\s*[:\-–]\s*(.+)$/i);
        if (dMatch) {
          const nextDom = dMatch[1].toUpperCase();
          const cleanedTitle = cleanDomainHeadingTitle(dMatch[2]);
          if (nextDom !== currentDomain) {
            flushAllColumns();
            currentDomain = nextDom;
          }
          if (cleanedTitle) {
            currentDomainName = cleanedTitle;
          } else if (domainNames[currentDomain]) {
            currentDomainName = domainNames[currentDomain];
          }
        }
      }

      const bodyAtoms = rawAtoms.filter((it) => it.y < yHeader - 4);
      if (bodyAtoms.length === 0) continue;

      // Resolve column horizontal boundaries using widest whitespace valley between headers
      for (let c = 0; c < columns.length - 1; c++) {
        const leftCol = columns[c];
        const rightCol = columns[c + 1];
        const searchMin = leftCol.xCenter;
        const searchMax = rightCol.xLeft + 5;

        const intervals = bodyAtoms
          .filter((it) => it.x + it.w > searchMin && it.x < searchMax)
          .map((it) => [Math.max(searchMin, it.x), Math.min(searchMax, it.x + it.w)] as [number, number])
          .sort((a, b) => a[0] - b[0]);

        let bestMid = (leftCol.xRight + rightCol.xLeft) / 2;
        let bestGapWidth = 0;
        let curEnd = searchMin;

        for (const [s, e] of intervals) {
          if (s > curEnd) {
            const w = s - curEnd;
            const mid = (curEnd + s) / 2;
            if (w > bestGapWidth && mid >= leftCol.xRight - 5) {
              bestGapWidth = w;
              bestMid = mid;
            }
          }
          curEnd = Math.max(curEnd, e);
        }

        if (searchMax > curEnd) {
          const w = searchMax - curEnd;
          if (w > bestGapWidth) {
            bestGapWidth = w;
            bestMid = (curEnd + searchMax) / 2;
          }
        }

        const splitX = bestGapWidth >= 6 ? bestMid : (leftCol.xRight + rightCol.xLeft) / 2;
        leftCol.xEnd = splitX;
        rightCol.xStart = splitX;
      }

      // Flush any open column from an earlier page that is NOT present on this page's grid layout
      const activeKeys = new Set(columns.map((c) => c.key));
      for (const existingKey of [...openByCol.keys()]) {
        if (!activeKeys.has(existingKey)) {
          flushOpenSlo(existingKey);
        }
      }

      // Check whether this grid page uses explicit [SLO:...] markers
      const allBodyLinesHasExplicitCodes = (() => {
        for (const col of columns) {
          const cAtoms = bodyAtoms.filter((it) => it.x >= col.xStart && it.x < col.xEnd);
          for (const r of groupAtomsIntoRows(cAtoms, 3.5)) {
            SLO_INLINE_CODE_RE.lastIndex = 0;
            if (SLO_INLINE_CODE_RE.test(joinHorizontalAtoms(r.items))) {
              return true;
            }
          }
        }
        return openByCol.size > 0;
      })();

      for (const col of columns) {
        const colAtoms = bodyAtoms.filter((it) => it.x >= col.xStart && it.x < col.xEnd);
        if (colAtoms.length === 0) continue;

        const colRows = groupAtomsIntoRows(colAtoms, 3.5);

        if (allBodyLinesHasExplicitCodes) {
          for (const r of colRows) {
            const line = joinHorizontalAtoms(r.items);
            if (!line) continue;

            if (/^N\/A$/i.test(line)) {
              flushOpenSlo(col.key);
              continue;
            }

            if (/^Benchmark(?:\s*\d+)?\s*:/i.test(line)) {
              flushOpenSlo(col.key);
              openByCol.set(col.key, {
                rawMatch: '',
                rawCodeBody: '',
                domain: currentDomain,
                domainName: currentDomainName,
                colGrade: col.grade,
                isRangeCol: col.isRange,
                page: pageNum,
                lines: [],
                inBenchmarkBlock: true,
              });
              continue;
            }

            SLO_INLINE_CODE_RE.lastIndex = 0;
            const matches = [...line.matchAll(SLO_INLINE_CODE_RE)];

            if (matches.length > 0) {
              for (let mi = 0; mi < matches.length; mi++) {
                const m = matches[mi];
                const nextM = matches[mi + 1];
                const afterCode = m.index! + m[0].length;
                const sliceEnd = nextM ? nextM.index! : line.length;

                flushOpenSlo(col.key);
                const remainder = line.slice(afterCode, sliceEnd).trim();
                openByCol.set(col.key, {
                  rawMatch: m[0].trim(),
                  rawCodeBody: m[1].trim(),
                  domain: currentDomain,
                  domainName: currentDomainName,
                  colGrade: col.grade,
                  isRangeCol: col.isRange,
                  page: pageNum,
                  lines: remainder ? [remainder] : [],
                  inBenchmarkBlock: false,
                });
              }
            } else {
              const open = openByCol.get(col.key);
              if (open && !open.inBenchmarkBlock && open.rawCodeBody) {
                appendWrappedLine(open.lines, line);
              }
            }
          }
        } else {
          // Legacy un-coded multi-grade progression tables (vertical-gap chunking per column)
          let curLines: string[] = [];
          let lastY = -1;

          const flushUncodedBlock = () => {
            const blockText = cleanSloStatementText(curLines.join(' '));
            curLines = [];
            if (blockText.length > 15 && !isNonSlo(blockText)) {
              const normKey = blockText.toLowerCase().replace(/[^a-z0-9]/g, '');
              if (!seenTexts.has(normKey)) {
                seenTexts.add(normKey);
                const bloom = detectBloomLevel(blockText);
                const seq = records.filter((r) => r.grade_level === col.grade && r.domain === currentDomain).length + 1;
                const sloCode = `SLO:${subjectCode}-${col.grade}-${currentDomain}-${String(seq).padStart(2, '0')}`;
                const codeMatch = blockText.match(/\b([A-Z]\d{2}[A-Z]\d{2})\b/);
                const rawNum = codeMatch ? codeMatch[1] : `${currentDomain}.${seq}`;

                records.push({
                  slo_code: sloCode,
                  raw_slo_num: rawNum,
                  slo_full_text: blockText,
                  grade_level: col.grade,
                  domain: currentDomain,
                  domain_name: currentDomainName,
                  competency: currentDomain,
                  subject: subjectFullName,
                  bloom_level: bloom,
                  page: pageNum,
                  char_offset: charSeq++,
                });
              }
            }
          };

          for (const r of colRows) {
            const line = joinHorizontalAtoms(r.items);
            if (!line) continue;
            if (lastY !== -1 && Math.abs(r.y - lastY) > 22) {
              flushUncodedBlock();
            }
            appendWrappedLine(curLines, line);
            lastY = r.y;
          }
          flushUncodedBlock();
        }
      }
    }

    flushAllColumns();

    console.log(`[TableExtractor] Extracted ${records.length} coordinate-aligned SLOs without column bleed.`);
    return records;
  } catch (err: any) {
    console.warn('[TableExtractor] Pure TS table extraction encountered error:', err.message);
    return [];
  }
}

/**
 * Detect if a PDF is likely a multi-column SLO table document
 */
export function likelyHasMultiGradeTable(extractedText: string): boolean {
  const patterns = [
    /Class\s*[-–]?\s*(I{1,3}|IV|VI{0,3}|IX|X{0,3})\b/i,
    /Grade\s*[-–]?\s*(I{1,3}|IV|VI{0,3}|IX|X{0,3})\b/i,
    /Katchi/i,
    /Class\s+\d\s/i,
    /Grade\s+\d\s/i,
    /\bK-II\b|\bIII-V\b|\bVI-VIII\b/i,
    /\bI-VIII\b|\bIX-XII\b/i,
  ];
  let matches = 0;
  for (const p of patterns) {
    if (p.test(extractedText)) matches++;
  }
  return matches >= 2;
}

export interface DocumentDomainHeading {
  domain: string;
  name: string;
  start: number;
  end: number;
}

export function cleanDomainHeadingTitle(raw: string): string {
  if (!raw) return '';
  let title = raw.replace(/\s+/g, ' ').trim();
  title = title
    .replace(/\bSLO\s+Code\b[\s\S]*$/i, '')
    .replace(/\bStudent\s+Learning\s+Outcome(?:\s+Statement)?\b[\s\S]*$/i, '')
    .replace(/\bGrade\s*[-–]?\s*[IXV0-9]+(?:\s+Student\s+Learning\s+Outcomes)?[\s\S]*$/i, '')
    .replace(/\bPage\s+\d+(?:\s+of\s+\d+)?[\s\S]*$/i, '')
    .replace(/\bStandard\s*:[\s\S]*$/i, '')
    .replace(/\bBench\s*mark(?:\s*\d+)?\s*:[\s\S]*$/i, '')
    .replace(/\s+\d{1,3}$/, '')
    .replace(/[\s|:;\-]+$/, '')
    .trim();
  return title;
}

export function extractDocumentDomainHeadings(text: string): DocumentDomainHeading[] {
  if (!text) return [];
  const headings: DocumentDomainHeading[] = [];
  const re = /(?:^|[\r\n])\s*Domain\s+([A-Z])\s*[:\-–]\s*([^\r\n]{2,160})/gi;
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    const domain = m[1].toUpperCase();
    const cleaned = cleanDomainHeadingTitle(m[2]);
    if (cleaned.length >= 2) {
      headings.push({
        domain,
        name: cleaned,
        start: m.index,
        end: m.index + m[0].length,
      });
    }
  }

  return headings;
}

export function extractDomainMapFromText(text: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const h of extractDocumentDomainHeadings(text)) {
    if (!map[h.domain]) {
      map[h.domain] = h.name;
    }
  }
  return map;
}

export function cleanSloStatementText(rawText: string): string {
  if (!rawText) return '';
  let cleaned = rawText
    .replace(/`+/g, '')
    .replace(/[\r\n\t ]+/g, ' ')
    .trim();

  cleaned = cleaned
    .replace(/\s+Domain\s+[A-Z]\s*[:\-–]\s*[A-Z][^\r\n]*$/i, '')
    .replace(/\s+(?:N\/A\s+)?Benchmark(?:\s*\d+)?\s*:[\s\S]*$/i, '');

  cleaned = cleaned
    .replace(/\bSLO\s+Code\s+Student\s+Learning\s+Outcome(?:\s+Statement)?\b/gi, '')
    .replace(/\bStudent\s+Learning\s+Outcome\s+Statement\b/gi, '')
    .replace(
      /(?:Sindh|National|Punjab|Federal|KPK|Balochistan|AJK)\s+[A-Za-z\s]{0,30}Curriculum\s*(?:Framework)?(?:\s*\([^)]*\))?(?:\s*\|\s*Student\s+Learning\s+Outcomes\s*\(SLOs\))?(?:\s*(?:for\s+Sindh\s+)?Grades?\s*[IVXLCDM\d–-]+)?(?:\s+\d{1,3})?/gi,
      ''
    )
    .replace(/Curriculum of [^\n\r]+Grades [IVXLCDM\d–-]+(?:\s+\d{1,3})?/gi, '')
    .replace(/\bGrade\s+[IXV0-9]+\s+Student\s+Learning\s+Outcomes(?:\s*\|\s*Page\s*\d+(?:\s+of\s*\d+)?)?/gi, '')
    .replace(/(?:Grade\s*[-–]\s*[IXV0-9]+(?:\s*[-–]\s*[IXV0-9]+)?\s*){2,}/gi, '')
    .replace(/\b\d+\s*\|\s*Page\b/gi, '')
    .replace(/\bPage\s+\d+\s+of\s+\d+\b/gi, '')
    .replace(/\bPage\s+\d+\b/gi, '')
    .replace(/^[\s\]\)\.\,\-\/\:\|]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return cleaned;
}

export function extractSLOsDirectFromText(
  text: string,
  subjectCode: string = 'GEN',
  boardName: string = 'SINDH'
): ExtractedSLORecord[] {
  const re = /(?:\[\s*)?(?:5L0|SL[O0]|LO|SW)\s*:\s*([^\]\r\n]{4,35})\]?/gi;
  const rawMatches: { rawCode: string; fullMatch: string; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;

  while ((m = re.exec(text)) !== null) {
    rawMatches.push({
      rawCode: m[1].trim(),
      fullMatch: m[0],
      start: m.index,
      end: m.index + m[0].length
    });
  }

  if (rawMatches.length < 5) return [];

  const domainHeadings = extractDocumentDomainHeadings(text);
  const docDomainMap: Record<string, string> = {};
  for (const h of domainHeadings) {
    if (!docDomainMap[h.domain]) {
      docDomainMap[h.domain] = h.name;
    }
  }
  const fallbackDomainNames = SUBJECT_DOMAINS[subjectCode] || {};

  interface IntermediateRecord {
    record: ExtractedSLORecord;
    candidateGrades?: string[];
  }
  const intermediate: IntermediateRecord[] = [];
  const gradeHistogram: Record<string, number> = {};

  for (let i = 0; i < rawMatches.length; i++) {
    const cur = rawMatches[i];
    const next = rawMatches[i + 1];
    let stopAt = next ? next.start : Math.min(text.length, cur.end + 1500);

    for (const h of domainHeadings) {
      if (h.start > cur.end && h.start < stopAt) {
        stopAt = h.start;
        break;
      }
    }

    const rawText = text.substring(cur.end, stopAt);
    const cleaned = cleanSloStatementText(rawText);

    if (!cleaned) continue;

    let activeHeading: DocumentDomainHeading | undefined;
    for (const h of domainHeadings) {
      if (h.end <= cur.start) {
        activeHeading = h;
      } else {
        break;
      }
    }

    const parsed = parseRawSloCodeSegments(
      cur.rawCode,
      subjectCode,
      '09',
      activeHeading?.domain || 'A'
    );

    if (!parsed.candidateGrades) {
      gradeHistogram[parsed.grade] = (gradeHistogram[parsed.grade] || 0) + 1;
    }

    const domain = parsed.domain || activeHeading?.domain || 'A';
    const matchingHeadingName =
      activeHeading && activeHeading.domain === domain
        ? activeHeading.name
        : docDomainMap[domain];
    const dName = matchingHeadingName || fallbackDomainNames[domain] || `Domain ${domain}`;

    const bloom = detectBloomLevel(cleaned);
    const sloCode = `SLO:${subjectCode}-${parsed.grade}-${domain}-${parsed.num}`;

    intermediate.push({
      candidateGrades: parsed.candidateGrades,
      record: {
        slo_code: sloCode,
        raw_slo_num: cur.fullMatch,
        slo_full_text: cleaned,
        grade_level: parsed.grade,
        domain,
        domain_name: dName,
        competency: domain,
        subject: SUBJECT_NAMES[subjectCode] || subjectCode,
        bloom_level: bloom,
        page: 1,
        char_offset: cur.start,
      },
    });
  }

  const sortedGradesByFreq = Object.entries(gradeHistogram).sort((a, b) => b[1] - a[1]);
  const dominantGrade = sortedGradesByFreq.length > 0 ? sortedGradesByFreq[0][0] : undefined;

  return intermediate.map(({ record, candidateGrades }) => {
    if (candidateGrades && dominantGrade && candidateGrades.includes(dominantGrade)) {
      const numSuffix = record.slo_code.split('-').pop() || '01';
      return {
        ...record,
        grade_level: dominantGrade,
        slo_code: `SLO:${subjectCode}-${dominantGrade}-${record.domain}-${numSuffix}`,
      };
    }
    return record;
  });
}


