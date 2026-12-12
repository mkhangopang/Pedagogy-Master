import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '../../../lib/supabase';
import { getSynthesizer } from '../../../lib/ai/synthesizer-core';
import { RAGPipeline } from '../../../lib/rag/rag-pipeline';
import {
  getAiQuotaStatus,
  checkAndConsumeAiQuota,
  buildAiQuotaExceededMessage,
} from '../../../lib/rate-limit/free-tier-guard';

import { checkAdmin } from '../../../lib/auth/user-role';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * SMART RAG INFERENCE NODE (v7.1 - PGVECTOR POWERED & AUTHORIZED)
 * Stage 1: Document Access Verification + Vector Search & Atomic SLO Context via RAGPipeline
 * Stage 2: Grounded Synthesis with Citation Tracking
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || token === 'undefined' || token.length < 10) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = getSupabaseServerClient(token);
    const { data: { user } } = await supabase.auth.getUser(token);
    if (!user) {
      return NextResponse.json({ error: 'Invalid Session' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const query = typeof body.query === 'string' ? body.query.trim().slice(0, 4000) : '';
    const rawDocId = typeof body.documentId === 'string' ? body.documentId.trim() : '';
    if (!query) return NextResponse.json({ error: 'Query required' }, { status: 400 });

    if (rawDocId && !UUID_RE.test(rawDocId)) {
      return NextResponse.json({ error: 'Invalid documentId format' }, { status: 400 });
    }

    // Verify ownership or public access before passing documentId to vector RPCs
    let docIds: string[] = [];
    if (rawDocId) {
      const { data: targetDoc } = await supabase
        .from('documents')
        .select('id, user_id, is_public')
        .eq('id', rawDocId)
        .maybeSingle();

      if (!targetDoc) {
        return NextResponse.json({ error: 'Document not found or access denied' }, { status: 404 });
      }

      if (targetDoc.user_id !== user.id && !targetDoc.is_public) {
        const isAdmin = await checkAdmin(supabase, user.id);
        if (!isAdmin) {
          return NextResponse.json({ error: 'Forbidden: you do not have access to this document' }, { status: 403 });
        }
      }
      docIds = [targetDoc.id];
    }

    const quota = await getAiQuotaStatus({
      supabase,
      userId: user.id,
      authEmail: user.email,
    });

    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: buildAiQuotaExceededMessage(quota),
          code: 'QUOTA_EXCEEDED',
          quota,
        },
        { status: 429 }
      );
    }

    // Retrieve grounded context via pgvector pipeline
    const groundedResult = await RAGPipeline.buildGroundedContext({
      query,
      documentIds: docIds,
      supabase,
      matchCount: 8
    });

    if (!groundedResult.isGrounded) {
      return NextResponse.json({ 
        error: "No relevant curriculum context found in current vault node.",
        suggestion: "Ensure the document is selected and vectorized in your Library."
      }, { status: 404 });
    }

    // Grounded Synthesis
    const synth = getSynthesizer();
    const result = await synth.synthesize(`
Based on the following authoritative curriculum context, answer the educator's question with 100% pedagogical fidelity.

${groundedResult.groundedText}

USER QUESTION:
"${query}"

RULES:
- Answer accurately and thoroughly using ONLY the provided curriculum context.
- Explicitly cite verbatim SLO codes (e.g. M09A01, B09A02) wherever applicable.
- Structure explanations with clear pedagogical steps, learning targets, and cognitive taxonomy levels.
- Do not invent standards not present in the provided context.
`, { 
      systemPrompt: 'You are an authoritative Curriculum Specialist and Pedagogical Architect. Provide precise, standards-aligned instructional guidance grounded in the provided curriculum.',
      complexity: 2 
    });

    await checkAndConsumeAiQuota({
      supabase,
      userId: user.id,
      authEmail: user.email,
      routeName: 'rag_query',
    });

    return NextResponse.json({
      success: true,
      answer: result.text,
      provider: result.provider,
      searchMethod: 'supabase_pgvector_hybrid',
      contextPreview: groundedResult.groundedText.substring(0, 350) + '...',
      retrievedChunksCount: groundedResult.retrievedChunks.length,
      matchedSlosCount: groundedResult.matchedSlos.length,
      sourceDocuments: groundedResult.sourceDocumentNames
    });

  } catch (error: any) {
    console.error("❌ [Query Node Fault]:", error);
    return NextResponse.json({ error: 'Unable to complete curriculum query right now.' }, { status: 500 });
  }
}
