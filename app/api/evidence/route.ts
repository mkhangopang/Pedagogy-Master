import { NextRequest, NextResponse } from 'next/server';
import { supabase as anonClient, getSupabaseServerClient } from '../../../lib/supabase';
import { isGuestToken, verifyGuestToken } from '../../../lib/auth/guest-token';
import {
  AlignmentAuditPayload,
  AlignmentEvidenceItem,
  buildUnverifiedFallbackAudit,
  extractActivityAndAssessmentMappings,
  extractClaimedSloCodes,
} from '../../../lib/pedagogy/alignment-evidence';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '').trim();
    if (!token || token.length < 10) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const markdown = typeof body?.markdown === 'string' ? body.markdown.slice(0, 30000) : '';
    const documentId =
      typeof body?.documentId === 'string' && UUID_RE.test(body.documentId.trim())
        ? body.documentId.trim()
        : null;
    const explicitOutcome = typeof body?.targetOutcome === 'string' ? body.targetOutcome.trim().slice(0, 300) : '';

    if (!markdown.trim()) {
      return NextResponse.json({ error: 'Artifact markdown is required.' }, { status: 400 });
    }

    // Guest users cannot query private vault documents — return honest unverified audit
    if (isGuestToken(token)) {
      const guest = verifyGuestToken(token);
      if (!guest) {
        return NextResponse.json({ error: 'Guest preview session expired.' }, { status: 401 });
      }
      const fallback = buildUnverifiedFallbackAudit(markdown, {
        explicitOutcome,
        reason:
          'Guest Preview runs without an uploaded syllabus PDF. Sign up free and upload your syllabus in Curriculum Vault to verify verbatim page excerpts and SLO citations.',
      });
      return NextResponse.json(fallback);
    }

    const { data: { user } } = await anonClient.auth.getUser(token);
    if (!user) {
      return NextResponse.json({ error: 'Invalid session.' }, { status: 401 });
    }

    if (!documentId) {
      const fallback = buildUnverifiedFallbackAudit(markdown, {
        explicitOutcome,
        reason:
          'No syllabus PDF was linked for this generation. Select a document in Curriculum Vault to verify alignment against verbatim source excerpts.',
      });
      return NextResponse.json(fallback);
    }

    const supabase = getSupabaseServerClient(token);

    const [docRes, slosRes, chunksRes] = await Promise.all([
      supabase
        .from('documents')
        .select('id, name, authority, subject, grade_level')
        .eq('id', documentId)
        .eq('user_id', user.id)
        .maybeSingle(),
      supabase
        .from('slo_database')
        .select('id, slo_code, slo_full_text, domain, domain_name, bloom_level')
        .eq('document_id', documentId)
        .limit(80),
      supabase
        .from('document_chunks')
        .select('id, chunk_index, chunk_text, metadata')
        .eq('document_id', documentId)
        .order('chunk_index', { ascending: true })
        .limit(30),
    ]);

    const doc = docRes.data;
    if (!doc) {
      const fallback = buildUnverifiedFallbackAudit(markdown, {
        explicitOutcome,
        reason: 'The selected document could not be found in your Curriculum Vault.',
      });
      return NextResponse.json(fallback);
    }

    const slos = Array.isArray(slosRes.data) ? slosRes.data : [];
    const chunks = Array.isArray(chunksRes.data) ? chunksRes.data : [];
    const claimedCodes = extractClaimedSloCodes(markdown, explicitOutcome);
    const { activities, assessments } = extractActivityAndAssessmentMappings(markdown);
    const lowerMarkdown = markdown.toLowerCase();

    const findBestChunk = (sloCode: string, sloText: string) => {
      const codeNorm = sloCode.toLowerCase();
      const exactChunk = chunks.find((c: any) =>
        String(c.chunk_text || '').toLowerCase().includes(codeNorm)
      );
      if (exactChunk) return exactChunk;

      const words = sloText
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 5)
        .slice(0, 6);

      let best: any = null;
      let bestHits = 0;
      for (const c of chunks) {
        const text = String(c.chunk_text || '').toLowerCase();
        const hits = words.filter((w) => text.includes(w)).length;
        if (hits > bestHits) {
          bestHits = hits;
          best = c;
        }
      }
      return bestHits >= 2 ? best : chunks[0] || null;
    };

    const formatPageSection = (chunk: any, domain?: string | null): string | null => {
      if (!chunk) return domain ? `Section: ${domain}` : null;
      const meta = (chunk.metadata && typeof chunk.metadata === 'object' ? chunk.metadata : {}) as Record<string, any>;
      const page = meta.page || meta.pageNumber || meta.page_number;
      const section = meta.section || meta.heading || domain;
      if (page && section) return `Page ${page} · ${section}`;
      if (page) return `Page ${page}`;
      if (section) return `Section: ${section} (Excerpt #${(chunk.chunk_index ?? 0) + 1})`;
      return `Excerpt #${(chunk.chunk_index ?? 0) + 1}`;
    };

    // Match SLOs explicitly referenced in the draft OR top keyword overlap
    const matchedSlos = slos.filter((s: any) => {
      const code = String(s.slo_code || '');
      if (!code) return false;
      if (claimedCodes.some((c) => c.toLowerCase() === code.toLowerCase())) return true;
      return lowerMarkdown.includes(code.toLowerCase());
    });

    const items: AlignmentEvidenceItem[] = [];

    if (matchedSlos.length > 0) {
      for (const slo of matchedSlos.slice(0, 5)) {
        const chunk = findBestChunk(slo.slo_code, slo.slo_full_text || '');
        const excerpt = chunk?.chunk_text ? String(chunk.chunk_text).trim().slice(0, 420) : null;
        items.push({
          id: `verified-${slo.id || slo.slo_code}`,
          sloCode: slo.slo_code,
          sloText: slo.slo_full_text || 'Standard entry from linked syllabus.',
          sourceDocument: doc.name,
          pageOrSection: formatPageSection(chunk, slo.domain_name || slo.domain),
          sourceExcerpt: excerpt,
          status: excerpt ? 'verified' : 'partial',
          reasoning: excerpt
            ? `Exact SLO code "${slo.slo_code}" matched in "${doc.name}" with supporting source excerpt.`
            : `SLO code "${slo.slo_code}" exists in "${doc.name}", though a verbatim page chunk was not indexed separately.`,
          mappedActivities: activities,
          mappedAssessments: assessments,
        });
      }
    } else if (slos.length > 0) {
      // Score SLOs by vocabulary overlap with draft to surface partial/ambiguous matches honestly
      const scored = slos
        .map((s: any) => {
          const words = String(s.slo_full_text || '')
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter((w) => w.length >= 5);
          const unique = Array.from(new Set(words));
          const hits = unique.filter((w) => lowerMarkdown.includes(w));
          return { slo: s, hits };
        })
        .sort((a, b) => b.hits.length - a.hits.length)
        .filter((x) => x.hits.length >= 2)
        .slice(0, 3);

      for (const entry of scored) {
        const chunk = findBestChunk(entry.slo.slo_code, entry.slo.slo_full_text || '');
        items.push({
          id: `partial-${entry.slo.id || entry.slo.slo_code}`,
          sloCode: entry.slo.slo_code,
          sloText: entry.slo.slo_full_text || '',
          sourceDocument: doc.name,
          pageOrSection: formatPageSection(chunk, entry.slo.domain_name || entry.slo.domain),
          sourceExcerpt: chunk?.chunk_text ? String(chunk.chunk_text).trim().slice(0, 420) : null,
          status: 'partial',
          reasoning: `Inferred overlap via domain terms (${entry.hits.slice(0, 4).join(', ')}). Confirm or edit mapping below.`,
          mappedActivities: activities,
          mappedAssessments: assessments,
        });
      }
    }

    if (items.length === 0) {
      const firstChunk = chunks[0] || null;
      items.push({
        id: 'ambiguous-doc',
        sloCode: claimedCodes[0] || 'No exact SLO match found',
        sloText:
          explicitOutcome ||
          `Linked document "${doc.name}" did not contain an exact match for the draft's outcome code.`,
        sourceDocument: doc.name,
        pageOrSection: formatPageSection(firstChunk, null),
        sourceExcerpt: firstChunk?.chunk_text ? String(firstChunk.chunk_text).trim().slice(0, 360) : null,
        status: 'unverified',
        reasoning:
          'The source document is linked, but no exact SLO code match was confirmed automatically. Use "Edit Mapping" to select the right outcome from your document.',
        mappedActivities: activities,
        mappedAssessments: assessments,
      });
    }

    const overallStatus = items.some((i) => i.status === 'verified')
      ? 'verified'
      : items.some((i) => i.status === 'partial')
        ? 'partial'
        : 'unverified';

    const payload: AlignmentAuditPayload = {
      overallStatus,
      documentLinked: true,
      documentName: doc.name,
      summary:
        overallStatus === 'verified'
          ? `Verified ${items.filter((i) => i.status === 'verified').length} outcome alignment(s) against "${doc.name}".`
          : overallStatus === 'partial'
            ? `Found topic overlap in "${doc.name}", but exact SLO code citation should be confirmed by the teacher.`
            : `Linked "${doc.name}", but no exact SLO citation was verified automatically. Review or edit the mapping below.`,
      items,
      availableSlos: slos.slice(0, 30).map((s: any) => ({
        sloCode: s.slo_code,
        sloText: s.slo_full_text,
        domain: s.domain_name || s.domain || null,
      })),
    };

    return NextResponse.json(payload);
  } catch (err: any) {
    console.error('[Evidence API] Audit error:', err);
    return NextResponse.json(
      { error: 'Unable to audit alignment evidence right now.' },
      { status: 500 }
    );
  }
}
