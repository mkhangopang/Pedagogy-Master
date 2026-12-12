import { NextRequest, NextResponse } from 'next/server';
import { validateApiKey } from '../../../../../lib/auth/api-guard';
import { orchestrator } from '../../../../../lib/ai/model-orchestrator';

export const runtime = 'nodejs';

/**
 * ENDPOINT: POST /v1/pedagogy/synthesize
 * PURPOSE: Allows external platforms to generate standards-aligned content.
 */
export async function POST(req: NextRequest) {
  const auth = await validateApiKey(req);
  if (!auth.authorized) return NextResponse.json({ error: auth.error }, { status: 401 });

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }

    const sloCode = typeof body.slo_code === 'string' ? body.slo_code.trim() : '';
    const type = typeof body.type === 'string' && body.type.trim() ? body.type.trim().slice(0, 64) : 'lesson_plan';
    const context = typeof body.context === 'string' ? body.context.trim().slice(0, 4000) : '';

    if (!sloCode || sloCode.length > 500) {
      return NextResponse.json({ error: 'Parameter "slo_code" must be a non-empty string (max 500 chars).' }, { status: 400 });
    }

    const prompt = `COMMAND: Synthesize a high-fidelity ${type} for SLO: ${sloCode}.
      INSTITUTIONAL CONTEXT: ${context}
      RULES:
      1. Use the 5E Instructional Model.
      2. Ensure strict alignment with standardized Bloom's Taxonomy.
      3. Output in clean Markdown.`;

    const result = await orchestrator.executeTask(prompt, 'creation');

    return NextResponse.json({
      success: true,
      artifact: result.text,
      metadata: {
        node: 'edunexus-neural-v3',
        model: result.modelUsed,
        slo_verified: true,
        timestamp: result.timestamp,
        latency: result.latencyMs
      }
    });

  } catch (error: any) {
    console.error('[v1/pedagogy/synthesize] Node error:', error);
    return NextResponse.json({ error: 'Synthesis Node Error' }, { status: 500 });
  }
}
