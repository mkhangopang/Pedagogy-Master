import mammoth from 'mammoth';

export type DocumentKind = 'pdf' | 'docx' | 'doc' | 'text';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const DOC_MIME = 'application/msword';

export function inferDocumentMimeType(fileName: string, providedType?: string | null): string {
  const cleanProvided = (providedType || '').split(';')[0].trim().toLowerCase();
  if (cleanProvided && cleanProvided !== 'application/octet-stream') {
    return cleanProvided;
  }

  const lower = (fileName || '').trim().toLowerCase();
  if (lower.endsWith('.docx')) return DOCX_MIME;
  if (lower.endsWith('.doc')) return DOC_MIME;
  if (lower.endsWith('.md') || lower.endsWith('.markdown')) return 'text/markdown';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'application/pdf';
}

export function detectDocumentKind(
  buffer: Buffer,
  mimeType?: string | null,
  fileName?: string | null
): DocumentKind {
  // 1. Magic byte check takes highest precedence when present
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'pdf';
  }

  const normalizedMime = (mimeType || '').split(';')[0].trim().toLowerCase();
  const lowerName = (fileName || '').trim().toLowerCase();

  // ZIP header (0x50 0x4B 0x03 0x04) used by OOXML (.docx)
  const isZipArchive =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);

  if (isZipArchive || normalizedMime === DOCX_MIME || lowerName.endsWith('.docx')) {
    return 'docx';
  }

  if (normalizedMime === DOC_MIME || lowerName.endsWith('.doc')) {
    return 'doc';
  }

  if (
    normalizedMime.startsWith('text/') ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    lowerName.endsWith('.markdown') ||
    lowerName.endsWith('.csv')
  ) {
    return 'text';
  }

  return 'pdf';
}

export interface ExtractedDocumentText {
  kind: DocumentKind;
  text: string;
  numPages: number;
}

export async function extractDocumentTextFromBuffer(
  buffer: Buffer,
  mimeType?: string | null,
  fileName?: string | null
): Promise<ExtractedDocumentText> {
  const kind = detectDocumentKind(buffer, mimeType, fileName);

  if (kind === 'docx') {
    try {
      const result = await mammoth.extractRawText({ buffer });
      const text = (result.value || '').trim();
      const numPages = Math.max(1, Math.ceil(text.length / 2500));
      if (text.length < 20) {
        throw new Error('DOCX_EMPTY: No readable text was found inside this Word (.docx) document.');
      }
      return { kind, text, numPages };
    } catch (err: any) {
      const msg = err?.message || 'Unable to parse .docx archive';
      if (msg.startsWith('DOCX_EMPTY:')) throw err;
      throw new Error(`DOCX_PARSE_ERROR: ${msg}`);
    }
  }

  if (kind === 'doc') {
    throw new Error(
      'UNSUPPORTED_LEGACY_DOC: Legacy binary .doc files are not supported. Please save as .docx or .pdf and upload again.'
    );
  }

  if (kind === 'text') {
    const text = buffer.toString('utf8').replace(/\0/g, '').trim();
    const numPages = Math.max(1, Math.ceil(text.length / 2500));
    if (text.length < 20) {
      throw new Error('TEXT_EMPTY: The uploaded text file has no readable curriculum content.');
    }
    return { kind, text, numPages };
  }

  // Lazy-import internal pdf-parse implementation to avoid its broken debug check in module-root index.js
  // @ts-expect-error internal pdf-parse module does not ship separate subpath .d.ts declarations
  const pdfModule: any = await import('pdf-parse/lib/pdf-parse.js');
  const pdfParser = pdfModule.default || pdfModule;
  const result = await pdfParser(buffer);
  const text = result.text?.trim() || '';
  const numPages = result.numpages || (result as any).numPages || 0;

  if (text.length < 200) {
    const isScanned = numPages > 0 && text.length < 50 * numPages;
    throw new Error(
      isScanned
        ? 'SCANNED_PDF: This appears to be a scanned image PDF with no text layer. Please use a text-based PDF or convert it with OCR first.'
        : `PDF_TOO_SHORT: only ${text.length} chars extracted — bad PDF?`
    );
  }

  return { kind, text, numPages };
}
