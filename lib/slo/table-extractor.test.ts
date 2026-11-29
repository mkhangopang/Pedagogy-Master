import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  likelyHasMultiGradeTable,
  extractSLOsDirectFromText,
  extractSLOsFromPDFBuffer,
  cleanSloStatementText,
} from './table-extractor';
import { standardizeCurriculum, parseSloMeta } from '../curriculum/standardize-curriculum';
import { extractDocumentTextFromBuffer } from '../docs/extract-text';

describe('table-extractor', () => {
  it('should detect multi-grade table headers', () => {
    const text = 'Class I Grade 1';
    expect(likelyHasMultiGradeTable(text)).toBe(true);
  });

  it('should not detect simple text', () => {
    const text = 'This is just a simple paragraph without grade tables.';
    expect(likelyHasMultiGradeTable(text)).toBe(false);
  });

  it('parses irregular real-world SLO codes (SL0 typos, internal colons, Unicode en-dashes)', () => {
    expect(parseSloMeta('[SL0:B-09-A-03]')).toEqual({
      subject: 'B',
      grade: '09',
      domain: 'A',
      number: 3,
    });
    expect(parseSloMeta('[SLO:B:09-I-04]')).toEqual({
      subject: 'B',
      grade: '09',
      domain: 'I',
      number: 4,
    });
    expect(parseSloMeta('[SLO:B-10 – S-01]')).toEqual({
      subject: 'B',
      grade: '10',
      domain: 'S',
      number: 1,
    });
    expect(parseSloMeta('[SLO:B-12 – S-01]')).toEqual({
      subject: 'B',
      grade: '12',
      domain: 'S',
      number: 1,
    });
    expect(parseSloMeta('[SLO:B-9-B-01]')).toEqual({
      subject: 'B',
      grade: '09',
      domain: 'B',
      number: 1,
    });
  });

  it('strips leaked Benchmark blocks and multi-column headers from statements', () => {
    const dirty =
      'Outline the causes of kidney failure and treatments. N/A Benchmark 2: Identify and explain the functions of the major organs.';
    expect(cleanSloStatementText(dirty)).toBe(
      'Outline the causes of kidney failure and treatments.'
    );
  });

  it('preserves exact Sindh Biology IX domain names, document order, practical SLOs, and strips next-domain header bleed', () => {
    const bio9Doc = `
Sindh Biology Curriculum Framework (Grades IX–XII)
Grade-Wise Student Learning Outcomes (SLOs) Directory — Grade IX Focus

Domain A: Nature of Science in Biology
SLO Code
Student Learning Outcome Statement
[SLO:B-09-A-01] Concept of biology
[SLO:B-09-A-02] Point out Quranic instructions to reveal the study of Life
[SLO:B-09-A-08] Evaluate the terms "hypothesis", theory and law in the context of research in the natural science with the help of example.

Sindh Biology Curriculum Framework | Student Learning Outcomes (SLOs)
Grade IX Student Learning Outcomes | Page 1 of 6

Domain B: Molecular Biology
SLO Code Student Learning Outcome Statement
[SLO:B-09-B-01] Understand the concept of biochemistry / Molecular Biology by introducing levels of organization.
[SLO:B-09-B-11] Outline how information in the DNA is transformed on RNA and then into Proteins for expression.

Domain C: Cell and Its Organelles
SLO Code Student Learning Outcome Statement
[SLO:B-09-C-01] Describe cell as the basic unit of life.

Domain D: Tissues, Organs and Systems
[SLO:B-09-D-01] Distinguish between tissues, organs and systems with examples from animals and plants.

Domain E: Evolution, Biodiversity and Classification
[SLO:B-09-E-01] Understand concepts of evolution of living organisms and the theory of evolution by natural selection with examples.

Domain H: Form and Functions of Plants
[SLO:B-09-H-01] Understand the concept of mineral nutrition in plants.

Domain I: Metabolism
[SLO:B-09-I-01] Understand metabolism and its types by providing illustrative examples.

Domain X: Experimentation Skills (Practical Skills)
SLO Code Student Learning Outcome Statement
[SLO:X-09-01] Carry out simple experiments of: Diffusion, Osmosis, Food tests.
[SLO:X-09-02] Use of a microscope to examine biological specimens.
[SLO:X-09-03] Calculate the magnification of biological specimens.
[SLO:B-09-10-X-04] Use techniques, apparatus and materials safely: Identify apparatus from diagrams or descriptions, Draw and label diagrams of apparatus and biological specimens.
`;

    const extracted = extractSLOsDirectFromText(bio9Doc, 'B', 'SINDH');
    expect(extracted).toHaveLength(14);

    const { jsonText } = standardizeCurriculum(extracted, 'SINDH', 'B', 'Bio 9 SLOs.docx', bio9Doc);
    const parsed = JSON.parse(jsonText);

    expect(Object.keys(parsed.grades)).toEqual(['09']);
    expect(parsed.metadata.total_grades).toBe(1);
    expect(parsed.metadata.total_domains).toBe(8);
    expect(parsed.metadata.total_slos).toBe(14);

    const grade9Domains = parsed.grades['09'].domains;
    expect(Object.keys(grade9Domains)).toEqual(['A', 'B', 'C', 'D', 'E', 'H', 'I', 'X']);

    expect(grade9Domains['A'].domain_name).toBe('Nature of Science in Biology');
    expect(grade9Domains['B'].domain_name).toBe('Molecular Biology');
    expect(grade9Domains['C'].domain_name).toBe('Cell and Its Organelles');
    expect(grade9Domains['D'].domain_name).toBe('Tissues, Organs and Systems');
    expect(grade9Domains['E'].domain_name).toBe('Evolution, Biodiversity and Classification');
    expect(grade9Domains['H'].domain_name).toBe('Form and Functions of Plants');
    expect(grade9Domains['I'].domain_name).toBe('Metabolism');
    expect(grade9Domains['X'].domain_name).toBe('Experimentation Skills (Practical Skills)');

    const sloA08 = grade9Domains['A'].slos[2];
    expect(sloA08.full_text).not.toContain('Domain B');
    expect(sloA08.full_text).not.toContain('SLO Code');
    expect(sloA08.truncated).toBeUndefined();

    const sloA02 = grade9Domains['A'].slos[1];
    expect(sloA02.truncated).toBeUndefined();

    expect(grade9Domains['X'].slos.map((s: any) => s.slo_id)).toEqual([
      'SLO:B-09-X-01',
      'SLO:B-09-X-02',
      'SLO:B-09-X-03',
      'SLO:B-09-X-04',
    ]);
    expect(grade9Domains['X'].slos[3].original_code).toBe('[SLO:B-09-10-X-04]');
  });

  it('serializes grade "09" before grade "10" in emitted JSON text for multi-grade curricula', () => {
    const multiGradeSlos = [
      { raw_code_as_found: '[SLO:B-10-A-01]', slo_full_text: 'Explain gaseous exchange in humans.', grade_level: '10', domain: 'A', domain_name: 'Gaseous Exchange' },
      { raw_code_as_found: '[SLO:B-09-A-01]', slo_full_text: 'Concept of biology.', grade_level: '09', domain: 'A', domain_name: 'Nature of Science in Biology' },
    ];
    const { jsonText } = standardizeCurriculum(multiGradeSlos, 'SINDH', 'B', 'Bio 9-10.docx');
    const idx09 = jsonText.indexOf('"09":');
    const idx10 = jsonText.indexOf('"10":');
    expect(idx09).toBeGreaterThan(-1);
    expect(idx10).toBeGreaterThan(-1);
    expect(idx09).toBeLessThan(idx10);
  });

  it('extracts all 4 grades cleanly without cross-column bleed from 185-page Biology IX-XII PDF and skips single-column Bio 9 PDF', async () => {
    const multiPdfPath = path.join(
      process.cwd(),
      'public/assets/aistudio/Biology_Curriculum_19_August_2024_with_Notification_2__aa1985a4.pdf'
    );
    const singlePdfPath = path.join(
      process.cwd(),
      'public/assets/aistudio/Bio_9_SLOs_34364cba.pdf'
    );

    if (fs.existsSync(multiPdfPath)) {
      const buf = fs.readFileSync(multiPdfPath);
      const { text } = await extractDocumentTextFromBuffer(
        buf,
        'application/pdf',
        'Biology_Curriculum_19_August_2024_with_Notification[2].pdf'
      );
      const tableSlos = await extractSLOsFromPDFBuffer(buf, 'B');
      expect(tableSlos.length).toBeGreaterThanOrEqual(590);

      const { jsonText, updatedSlos } = standardizeCurriculum(
        tableSlos.map((s, idx) => ({
          ...s,
          raw_code_as_found: s.raw_slo_num,
          char_offset: s.char_offset ?? idx,
        })),
        'SINDH',
        'B',
        'Biology_Curriculum_19_August_2024_with_Notification[2].pdf',
        text
      );
      const parsed = JSON.parse(jsonText);

      expect(parsed.curriculum.grade_range).toBe('9-12');
      expect(parsed.metadata.total_grades).toBe(4);
      expect(parsed.metadata.total_slos).toBe(tableSlos.length);
      expect(jsonText.indexOf('"09":')).toBeLessThan(jsonText.indexOf('"10":'));

      const byId = new Map<string, any>(updatedSlos.map((s) => [s.slo_code, s]));
      expect(byId.get('SLO:B-09-A-03')?.slo_full_text).toContain('Botany');
      expect(byId.get('SLO:B-09-I-04')?.slo_full_text).toContain('mechanism of enzyme action');
      expect(byId.get('SLO:B-10-J-01')?.slo_full_text).toContain('holozoic nutrition');
      expect(byId.get('SLO:B-10-K-06')?.slo_full_text).toContain('painfully hot');
      expect(byId.get('SLO:B-12-K-05')?.slo_full_text).not.toContain('painfully hot');
      expect(byId.get('SLO:B-10-L-05')?.slo_full_text).toContain('monohybrid and dihybrid cross');
      expect(byId.get('SLO:B-12-M-04')?.slo_full_text).toContain('airborne microorganisms');
      expect(byId.get('SLO:B-10-M-10')?.slo_full_text).toContain('cancer');
      expect(byId.get('SLO:B-10-S-01')?.slo_full_text).toContain('biostatistics');
      expect(byId.get('SLO:B-12-S-01')?.slo_full_text).toContain('biostatistics');
      expect(byId.get('SLO:B-11-X-12')?.slo_full_text).not.toContain('Chapter 01');
      expect(byId.get('SLO:B-12-X-01')?.slo_full_text).not.toContain('Grade – IX – X');
    }

    if (fs.existsSync(singlePdfPath)) {
      const buf9 = fs.readFileSync(singlePdfPath);
      const { text: text9 } = await extractDocumentTextFromBuffer(
        buf9,
        'application/pdf',
        'Bio 9 SLOs.pdf'
      );
      expect(await extractSLOsFromPDFBuffer(buf9, 'B')).toHaveLength(0);
      const direct9 = extractSLOsDirectFromText(text9, 'B', 'SINDH');
      expect(direct9.length).toBe(80);
    }
  }, 25000);
});
