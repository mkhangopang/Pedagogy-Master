import { cleanSloStatementText, extractDomainMapFromText } from '../slo/table-extractor';
import { sortCurriculumObjectRecursively, stringifyOrderedCurriculumJson } from './sort-curriculum-slos';

const ROMAN_MAP: Record<string, string> = {
  I: '01', II: '02', III: '03', IV: '04', V: '05', VI: '06',
  VII: '07', VIII: '08', IX: '09', X: '10', XI: '11', XII: '12',
  XIII: '13', XIV: '14', XV: '15',
};

const ROMAN_BY_NUM: Record<string, string> = {
  '00': 'ECE', '01': 'I', '02': 'II', '03': 'III', '04': 'IV', '05': 'V', '06': 'VI',
  '07': 'VII', '08': 'VIII', '09': 'IX', '10': 'X', '11': 'XI', '12': 'XII',
  '13': 'XIII',
};

const DEFAULT_SUBJECTS: Record<string, string> = {
  B: 'Biology', C: 'Chemistry', P: 'Physics', M: 'Mathematics',
  E: 'English', U: 'Urdu', S: 'General Science', CS: 'Computer Science',
  GEO: 'Geography', ECO: 'Economics', PST: 'Pakistan Studies',
};

export function normalizeGradeLabel(raw: unknown): string | null {
  if (!raw) return null;
  const text = (typeof raw === 'string' ? raw : String(raw)).trim();
  if (!text) return null;
  const t = text.toUpperCase().replace(/\s+/g, ' ');

  if (ROMAN_MAP[t]) return ROMAN_MAP[t];

  const romanWordMatch = t.match(/\b(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV)\b/);
  if (romanWordMatch && romanWordMatch[1] && ROMAN_MAP[romanWordMatch[1]]) {
    return ROMAN_MAP[romanWordMatch[1]];
  }

  const digitMatch = t.match(/\d+/);
  if (digitMatch) {
    const num = parseInt(digitMatch[0], 10);
    if (!isNaN(num) && num >= 0 && num <= 15) {
      return num.toString().padStart(2, '0');
    }
  }

  if (t.includes('KG') || t.includes('KINDERGARTEN') || t.includes('NURSERY') || t.includes('ECE') || t === 'K' || t === 'PRE-I') {
    return '00';
  }

  return null;
}

export interface ParsedSloMeta {
  subject?: string;
  grade?: string;
  candidateGrades?: string[];
  domain?: string;
  number?: number;
}

export function parseSloMeta(raw: string | undefined, preferredGrade?: string): ParsedSloMeta {
  if (!raw) return {};
  const clean = raw
    .trim()
    .replace(/[\[\]]/g, '')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/^(?:5L0|SL[O0]|LO|SW)\s*:\s*/i, '')
    .trim();

  // Normalize internal separators (-, _, :, whitespace) when parsing code segments
  const normalized = clean.replace(/[-_:\s]+/g, '-').replace(/^-+|-+$/g, '');

  // 1. Cross-grade code first (anchored): e.g. B-09-10-X-04
  const mCross = normalized.match(
    /^([A-Za-z]{1,4})-(\d{1,2})-(\d{1,2})-([A-Za-z])-(\d{1,4})$/i
  );
  if (mCross) {
    const g1 = mCross[2].padStart(2, '0');
    const g2 = mCross[3].padStart(2, '0');
    const candidateGrades = [g1, g2];
    const resolvedGrade =
      preferredGrade && candidateGrades.includes(preferredGrade) ? preferredGrade : g1;
    return {
      subject: mCross[1].toUpperCase(),
      grade: resolvedGrade,
      candidateGrades,
      domain: mCross[4].toUpperCase(),
      number: parseInt(mCross[5], 10),
    };
  }

  // 2. Standard 4-part (anchored): B-09-A-01 / B:09-I-04 / B-10 – S-01 / B-10-M- 08
  const m1 = normalized.match(
    /^([A-Za-z]{1,4})-(\d{1,2})-([A-Za-z])-(\d{1,4})$/i
  );
  if (m1) {
    return {
      subject: m1[1].toUpperCase(),
      grade: m1[2].padStart(2, '0'),
      domain: m1[3].toUpperCase(),
      number: parseInt(m1[4], 10),
    };
  }

  // 3. Practical/Skills 3-part format (anchored): X-09-01 / X-09-02
  const m2 = normalized.match(
    /^([A-Za-z])-(\d{1,2})-(\d{1,4})$/i
  );
  if (m2) {
    return {
      grade: m2[2].padStart(2, '0'),
      domain: m2[1].toUpperCase(),
      number: parseInt(m2[3], 10),
    };
  }

  // 4. Compact or partially joined code: M09A01 / B10M01 / CS09A01 / P-11-X15
  const compact = normalized.replace(/-/g, '');
  const m3 = compact.match(/^([A-Za-z]{1,4})(\d{1,2})([A-Za-z])(\d{1,4})$/i);
  if (m3) {
    return {
      subject: m3[1].toUpperCase(),
      grade: m3[2].padStart(2, '0'),
      domain: m3[3].toUpperCase(),
      number: parseInt(m3[4], 10),
    };
  }

  // 5. Fallback trailing number
  const m4 = normalized.match(/[-A-Za-z]*(\d{1,4})\s*$/);
  if (m4) {
    return {
      number: parseInt(m4[1], 10),
    };
  }

  return {};
}

function cleanSloTextWithTruncationCheck(rawText: string | undefined): { text: string; truncated: boolean } {
  if (!rawText) return { text: '', truncated: false };
  const cleaned = cleanSloStatementText(rawText);

  const hasOpenParenWithoutClose =
    (cleaned.match(/\(/g)?.length || 0) > (cleaned.match(/\)/g)?.length || 0);
  const isTruncated =
    cleaned.endsWith('...') ||
    cleaned.endsWith('…') ||
    /[a-zA-Z]-$/.test(cleaned) ||
    hasOpenParenWithoutClose;

  return { text: cleaned, truncated: isTruncated };
}

export function standardizeCurriculum(
  slos: any[],
  boardKey: string,
  subjectCode: string,
  docName: string,
  sourceText?: string,
  subjectNamesMap: Record<string, string> = DEFAULT_SUBJECTS
): { jsonText: string; updatedSlos: any[] } {
  const warnings: string[] = [];
  const subjectName = subjectNamesMap[subjectCode] || subjectCode;
  const docDomainMap = sourceText ? extractDomainMapFromText(sourceText) : {};

  let gradeSystem = 'Arabic';
  const rawGrades = slos.map((s) => String(s.grade || s.grade_level || ''));
  const hasRoman = rawGrades.some((g) => {
    const u = g.toUpperCase();
    return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'].includes(u);
  });
  if (hasRoman) {
    gradeSystem = 'Roman';
  }

  const singleGradeCounts: Record<string, number> = {};
  for (const s of slos) {
    const rawCode = s.raw_code_as_found || s.raw_slo_num || s.original_code || s.slo_code || s.code || '';
    const preliminary = parseSloMeta(rawCode);
    if (!preliminary.candidateGrades) {
      const g = preliminary.grade || normalizeGradeLabel(s.grade || s.grade_level || '');
      if (g && g !== '99') {
        singleGradeCounts[g] = (singleGradeCounts[g] || 0) + 1;
      }
    }
  }
  const dominantGrade = Object.entries(singleGradeCounts).sort((a, b) => b[1] - a[1])[0]?.[0];

  const sortedSlosWithIndex = slos.map((s, idx) => ({
    ...s,
    original_index: typeof s.char_offset === 'number' && s.char_offset >= 0 ? s.char_offset : idx,
  }));

  const groups: Record<string, Record<string, any[]>> = {};
  const domainMetadataMap: Record<string, { domain_name: string; standard?: string }> = {};
  const domainOrderMap: Record<string, number> = {};

  for (const s of sortedSlosWithIndex) {
    const rawCode = s.raw_code_as_found || s.raw_slo_num || s.original_code || s.slo_code || s.code || '';
    const parsed = parseSloMeta(rawCode, dominantGrade);

    let normGrade = parsed.grade || normalizeGradeLabel(s.grade || s.grade_level || '');
    if (!normGrade || normGrade === '99') {
      normGrade = dominantGrade || '09';
    }

    let domainStr = parsed.domain;
    if (!domainStr || !/[A-Z]/.test(domainStr)) {
      const rawDomain = s.domain || 'A';
      domainStr = typeof rawDomain === 'string' ? rawDomain.toUpperCase().trim().substring(0, 1) : 'A';
      if (!domainStr || !/[A-Z]/.test(domainStr)) domainStr = 'A';
    }

    const sloNum = parsed.number ?? 999;

    if (domainOrderMap[domainStr] === undefined) {
      domainOrderMap[domainStr] = s.original_index;
    }

    if (!groups[normGrade]) {
      groups[normGrade] = {};
    }
    if (!groups[normGrade][domainStr]) {
      groups[normGrade][domainStr] = [];
    }

    const fromDocHeading = docDomainMap[domainStr];
    const fromRecord =
      s.domain_name &&
      s.domain_name !== 'General Core' &&
      !String(s.domain_name).startsWith('Domain ')
        ? s.domain_name
        : undefined;
    const domainTitle = fromDocHeading || fromRecord || `Domain ${domainStr}`;

    const metaKey = `${normGrade}_${domainStr}`;
    if (
      !domainMetadataMap[metaKey] ||
      domainMetadataMap[metaKey].domain_name.startsWith('Domain ') ||
      (fromDocHeading && domainMetadataMap[metaKey].domain_name !== fromDocHeading)
    ) {
      domainMetadataMap[metaKey] = {
        domain_name: domainTitle,
        standard: s.standard || undefined,
      };
    }

    groups[normGrade][domainStr].push({
      ...s,
      parsed_number: sloNum,
      parsed_domain: domainStr,
      parsed_grade: normGrade,
    });
  }

  const validGrades = Object.keys(groups)
    .filter((g) => g !== '99')
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

  let gradeRange = 'General';
  if (validGrades.length > 0) {
    const minG = validGrades[0];
    const maxG = validGrades[validGrades.length - 1];
    const displayMin = gradeSystem === 'Roman' ? (ROMAN_BY_NUM[minG] || minG) : parseInt(minG, 10).toString();
    const displayMax = gradeSystem === 'Roman' ? (ROMAN_BY_NUM[maxG] || maxG) : parseInt(maxG, 10).toString();
    gradeRange = minG === maxG ? displayMin : `${displayMin}-${displayMax}`;
  }

  const gradesObject: Record<string, any> = {};
  const updatedSlos: any[] = [];
  let totalDomainsCount = 0;
  let totalSlosCount = 0;

  for (const gradeKey of validGrades) {
    const numVal = parseInt(gradeKey, 10);
    const dispName = gradeSystem === 'Roman' ? (ROMAN_BY_NUM[gradeKey] || `Grade ${numVal}`) : `Grade ${numVal || gradeKey}`;
    const domainsForGrade: Record<string, any> = {};

    const domainKeys = Object.keys(groups[gradeKey]).sort((a, b) => {
      const orderA = domainOrderMap[a];
      const orderB = domainOrderMap[b];
      if (orderA !== undefined && orderB !== undefined && orderA !== orderB) {
        return orderA - orderB;
      }
      if (a === 'X' && b !== 'X') return 1;
      if (b === 'X' && a !== 'X') return -1;
      return a.localeCompare(b);
    });

    totalDomainsCount += domainKeys.length;

    for (const domainKey of domainKeys) {
      const parentDomainSlos = groups[gradeKey][domainKey] || [];
      const meta = domainMetadataMap[`${gradeKey}_${domainKey}`] || { domain_name: `Domain ${domainKey}` };
      const dname = meta.domain_name;

      const sortedInDomain = [...parentDomainSlos].sort((a, b) => {
        const numA = a.parsed_number ?? 999;
        const numB = b.parsed_number ?? 999;
        if (numA !== numB) return numA - numB;
        return (a.original_index ?? 0) - (b.original_index ?? 0);
      });

      const slosInDomainOutput: any[] = [];

      sortedInDomain.forEach((s, idx) => {
        totalSlosCount++;
        const originalCode =
          s.raw_code_as_found ||
          s.raw_slo_num ||
          s.original_code ||
          s.slo_code ||
          s.code ||
          `[SLO:${subjectCode}-${gradeKey}-${domainKey}-${String(idx + 1).padStart(2, '0')}]`;
        const sloNumber = s.parsed_number !== 999 ? s.parsed_number : idx + 1;
        const numStr = String(sloNumber).padStart(2, '0');
        const universalSloId = `SLO:${subjectCode}-${gradeKey}-${domainKey}-${numStr}`;

        const rawStatement = s.slo_full_text || s.full_text || s.description || '';
        const { text: cleanStatement, truncated } = cleanSloTextWithTruncationCheck(rawStatement);

        const sloEntry: any = {
          slo_id: universalSloId,
          original_code: originalCode,
          bloom_level: s.bloom_level || 'Understand',
          full_text: cleanStatement,
        };

        if (truncated) {
          sloEntry.truncated = true;
        }

        slosInDomainOutput.push(sloEntry);

        updatedSlos.push({
          ...s,
          slo_code: universalSloId,
          raw_code_as_found: originalCode,
          slo_full_text: cleanStatement,
          domain: domainKey,
          domain_name: dname,
          grade_level: gradeKey,
          grade: gradeKey,
          char_offset: typeof s.char_offset === 'number' ? s.char_offset : s.original_index,
        });
      });

      domainsForGrade[domainKey] = {
        domain_name: dname,
        ...(meta.standard ? { standard: meta.standard } : {}),
        slos: slosInDomainOutput,
      };
    }

    gradesObject[gradeKey] = {
      display_name: dispName,
      domains: domainsForGrade,
    };
  }

  const jsonObject = {
    curriculum: {
      name: docName || 'Universal Curriculum Standards',
      subject: subjectName,
      subject_code: subjectCode,
      grade_range: gradeRange,
      board: boardKey || 'SINDH',
    },
    grades: gradesObject,
    metadata: {
      total_grades: validGrades.length,
      total_domains: totalDomainsCount,
      total_slos: totalSlosCount,
    },
    warnings,
  };

  const sortedJsonObject = sortCurriculumObjectRecursively(jsonObject, domainOrderMap);

  return {
    jsonText: stringifyOrderedCurriculumJson(sortedJsonObject, domainOrderMap),
    updatedSlos,
  };
}
