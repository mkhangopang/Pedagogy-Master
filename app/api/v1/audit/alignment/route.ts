import { NextRequest, NextResponse } from 'next/server';
import { validateApiKey } from '../../../../../lib/auth/api-guard';
import { orchestrator } from '../../../../../lib/ai/model-orchestrator';
import { extractJson } from '../../../../../lib/ai/utils';

export const runtime = 'nodejs';

/**
 * ENDPOINT: POST /v1/audit/alignment
 * PURPOSE: Validates external content against standardized curriculum.
 * USE CASE: Noon Academy checks if their teacher's video matches Sindh Board SLO S08C03.
 */
export async function POST(req: NextRequest) {
  const auth = await validateApiKey(req);
  if (!auth.authorized) return NextResponse.json({ error: auth.error }, { status: 401 });

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const contentTranscript = typeof body.content_transcript === 'string' ? body.content_transcript.trim() : '';
    const targetSlo = typeof body.target_slo === 'string' ? body.target_slo.trim() : '';

    if (!contentTranscript || !targetSlo) {
      return NextResponse.json({ error: 'Fields "content_transcript" and "target_slo" must be non-empty strings.' }, { status: 400 });
    }

    if (targetSlo.length > 500) {
      return NextResponse.json({ error: 'Field "target_slo" exceeds maximum length of 500 characters.' }, { status: 400 });
    }

    const prompt = `AUDIT TASK: Compare the following CONTENT TRANSCRIPT against the pedagogical requirements of SLO: ${targetSlo}.
      
      TRANSCRIPT:
      ${contentTranscript.substring(0, 10000)}
      
      Evaluate accuracy, depth, and alignment.
      
      Return ONLY a JSON object with this schema:
      {
        "alignment_score": number,
        "matching_clauses": ["string"],
        "missing_concepts": ["string"],
        "pedagogical_critique": "string",
        "status": "ALIGNED" | "PARTIAL" | "NON_COMPLIANT"
      }`;

    const result = await orchestrator.executeTask(prompt, 'strategy');
    return NextResponse.json(extractJson(result.text || '{}'));

  } catch (error: any) {
    console.error('[v1/audit/alignment] Engine failure:', error);
    return NextResponse.json({ error: 'Audit Engine Failure' }, { status: 500 });
  }
}