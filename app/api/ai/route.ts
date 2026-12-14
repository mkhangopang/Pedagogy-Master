import { NextRequest, NextResponse } from 'next/server';
import { supabase as anonClient, getSupabaseServerClient } from '../../../lib/supabase';
import { generateAIResponseStream } from '../../../lib/ai/multi-provider-router';
import { detectToolIntent, ToolType, getToolDisplayName, isValidToolType } from '../../../lib/ai/tool-router';
import { getFullPrompt } from '../../../lib/ai/prompt-manager';
import { DEFAULT_MASTER_PROMPT } from '../../../constants';
import {
  getAiQuotaStatus,
  checkAndConsumeAiQuota,
  buildAiQuotaExceededMessage,
  getStreamQuotaStatus,
  checkAndConsumeStreamQuota,
  buildStreamQuotaExceededMessage,
} from '../../../lib/rate-limit/free-tier-guard';
import {
  buildGuestQuotaExceededMessage,
  getGuestQuotaStatus,
  consumeGuestQuota,
  extractRequestIp,
  isGuestToken,
  verifyGuestToken,
} from '../../../lib/auth/guest-token';
import {
  sanitizeStreamMaterials,
  validateStreamImage,
  StreamImageInput,
} from '../../../lib/ai/stream-safety';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const BRAIN_CACHE_TTL_MS = 5 * 60 * 1000;
let cachedBrainPrompt: { value: string; expiresAt: number } | null = null;

async function getCachedBrainPrompt(supabase: any): Promise<string> {
  if (cachedBrainPrompt && Date.now() < cachedBrainPrompt.expiresAt) {
    return cachedBrainPrompt.value;
  }
  const { data: brain } = await supabase
    .from('neural_brain')
    .select('master_prompt')
    .eq('is_active', true)
    .maybeSingle();
  const prompt = brain?.master_prompt || DEFAULT_MASTER_PROMPT;
  cachedBrainPrompt = { value: prompt, expiresAt: Date.now() + BRAIN_CACHE_TTL_MS };
  return prompt;
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '').trim();
    if (!token || token === 'undefined' || token.length < 10) {
      return NextResponse.json({ error: 'Auth Required' }, { status: 401 });
    }

    const body = await req.json();
    const { toolType, userInput, materials, images, priorityDocumentId, adaptiveContext, history } = body || {};

    let userId: string;
    let userEmail: string | null = null;
    let isGuest = false;
    let clientIp = 'unknown';
    let supabase: any;
    let brandName = 'Pedagogy Master AI';
    let activeMasterPrompt = DEFAULT_MASTER_PROMPT;

    const rawInput = String(userInput || '').trim();
    const rawMaterials = typeof materials === 'string' ? materials.trim() : '';
    const routeInfo = isValidToolType(toolType)
      ? { tool: toolType }
      : detectToolIntent(`${rawInput}\n${rawMaterials}`);
    const effectiveTool = routeInfo.tool;

    // Validate optional multimodal material images (STREAM Project Generator)
    const validatedImages: StreamImageInput[] = [];
    if (Array.isArray(images) && images.length > 0) {
      if (effectiveTool !== 'stream_project') {
        return NextResponse.json(
          { error: 'Image attachments are currently supported only in STREAM Project Generator.' },
          { status: 400 }
        );
      }
      if (images.length > 2) {
        return NextResponse.json(
          { error: 'Maximum of 2 material photos can be attached per STREAM project.' },
          { status: 400 }
        );
      }
      for (const img of images) {
        const res = validateStreamImage(img);
        if (!res.ok) {
          return NextResponse.json({ error: res.error }, { status: 400 });
        }
        validatedImages.push(res.image);
      }
    }

    if (!rawInput && !rawMaterials && validatedImages.length === 0) {
      return NextResponse.json(
        { error: 'Please provide a prompt, materials list, or materials photo.' },
        { status: 400 }
      );
    }

    if (isGuestToken(token)) {
      const guestPayload = verifyGuestToken(token);
      if (!guestPayload) {
        return NextResponse.json(
          { error: 'Guest preview session expired. Please verify again or create a free account.' },
          { status: 401 }
        );
      }
      if (effectiveTool === 'stream_project') {
        return NextResponse.json(
          {
            error: 'STREAM Project Generator (with 1 free daily maker project & photo safety filtering) unlocks with a free educator account.',
            code: 'GUEST_UPGRADE_REQUIRED',
          },
          { status: 403 }
        );
      }
      clientIp = extractRequestIp(req.headers);
      const guestQuota = await getGuestQuotaStatus({ guestId: guestPayload.sub, clientIp });
      if (!guestQuota.allowed) {
        return NextResponse.json(
          {
            error: buildGuestQuotaExceededMessage(guestQuota),
            code: 'QUOTA_EXCEEDED',
            isGuest: true,
            quota: guestQuota,
          },
          { status: 429 }
        );
      }
      isGuest = true;
      userId = guestPayload.sub;
      brandName = 'Guest Preview Node';
      supabase = anonClient;
    } else {
      const { data: { user } } = await anonClient.auth.getUser(token);
      if (!user) return NextResponse.json({ error: 'Invalid Session' }, { status: 401 });

      userId = user.id;
      userEmail = user.email ?? null;
      supabase = getSupabaseServerClient(token);

      const [quota, streamQuota, profileRes, brainPrompt] = await Promise.all([
        getAiQuotaStatus({
          supabase,
          userId: user.id,
          authEmail: user.email,
        }),
        effectiveTool === 'stream_project'
          ? getStreamQuotaStatus({ supabase, userId: user.id, authEmail: user.email })
          : Promise.resolve(null),
        supabase.from('profiles').select('workspace_name, name').eq('id', user.id).maybeSingle(),
        getCachedBrainPrompt(supabase),
      ]);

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

      if (streamQuota && !streamQuota.allowed) {
        return NextResponse.json(
          {
            error: buildStreamQuotaExceededMessage(streamQuota),
            code: 'STREAM_QUOTA_EXCEEDED',
            streamQuota,
          },
          { status: 429 }
        );
      }

      brandName = profileRes?.data?.workspace_name || 'Pedagogy Master AI';
      activeMasterPrompt = brainPrompt;
    }

    // Apply deterministic hazard/sensitivity sanitization for STREAM Project Generator
    let effectiveInput = rawInput;
    let safetyNoticeContext = '';
    if (effectiveTool === 'stream_project') {
      const sanitizedGoal = sanitizeStreamMaterials(rawInput);
      const sanitizedList = sanitizeStreamMaterials(rawMaterials);
      const allReplacements = [...sanitizedGoal.replacements, ...sanitizedList.replacements];

      const parts: string[] = [];
      if (sanitizedGoal.sanitizedText) parts.push(sanitizedGoal.sanitizedText);
      if (sanitizedList.sanitizedText) parts.push(`MATERIALS_LIST:\n${sanitizedList.sanitizedText}`);
      if (validatedImages.length > 0 && parts.length === 0) {
        parts.push('Inspect the uploaded materials photo, safely substitute any sensitive or hazardous objects with classroom-safe alternatives, and design an integrated S-T-R-E-A-M project.');
      } else if (validatedImages.length > 0) {
        parts.push(`[ATTACHED_MATERIALS_PHOTOS: ${validatedImages.length} image(s) attached. Identify all objects depicted and automatically censor/substitute any hazardous or sensitive objects with safe classroom equivalents.]`);
      }

      effectiveInput = parts.join('\n\n');
      if (allReplacements.length > 0) {
        const summary = allReplacements.map((r) => `${r.category} -> ${r.replacement}`).join('; ');
        safetyNoticeContext = `\n[SAFETY_FILTER_APPLIED: Automatically substituted hazardous/sensitive terms (${summary}). Explicitly include these safe classroom alternatives in the Sanitized Materials Manifest.]`;
      }
    }

    const safeInput = effectiveInput.slice(0, isGuest ? 2000 : 12000);
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const safePriorityDocId =
      !isGuest && typeof priorityDocumentId === 'string' && UUID_RE.test(priorityDocumentId.trim())
        ? priorityDocumentId.trim()
        : undefined;
    const safeHistory = Array.isArray(history) ? history.slice(isGuest ? -2 : -6) : [];
    const expertTitle = getToolDisplayName(effectiveTool);

    const customContext = `[INSTITUTION: ${brandName}]\n[INSTRUCTION: Format headers for ${brandName} standards.]\n[SPECIALIST: ${expertTitle}]${safetyNoticeContext}`;
    const systemPrompt = await getFullPrompt(effectiveTool, customContext, activeMasterPrompt);

    const stream = generateAIResponseStream(
      safeInput,
      safeHistory,
      userId,
      supabase,
      adaptiveContext,
      undefined,
      effectiveTool,
      systemPrompt,
      safePriorityDocId,
      {
        skipQuotaCheck: true,
        authEmail: userEmail,
        isGuest,
        images: validatedImages.length > 0 ? validatedImages : undefined,
      }
    );

    const consumeQuotaOnce = async () => {
      if (isGuest) {
        await consumeGuestQuota({ guestId: userId, clientIp });
        return;
      }
      const ops: Promise<unknown>[] = [
        checkAndConsumeAiQuota({
          supabase,
          userId,
          authEmail: userEmail,
          routeName: effectiveTool || 'neural_tool',
        }),
      ];
      if (effectiveTool === 'stream_project') {
        ops.push(
          checkAndConsumeStreamQuota({
            supabase,
            userId,
            authEmail: userEmail,
          })
        );
      }
      await Promise.all(ops);
    };

    const encoder = new TextEncoder();
    const responseStream = new ReadableStream({
      async start(controller) {
        let fullCollectedText = '';
        let quotaConsumed = false;

        try {
          for await (const tokenChunk of stream) {
            if (typeof tokenChunk !== 'string' || !tokenChunk) continue;

            if (tokenChunk.startsWith('QUOTA_EXCEEDED')) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    error: tokenChunk.replace(/^QUOTA_EXCEEDED:\s*/i, ''),
                    code: 'QUOTA_EXCEEDED',
                  })}\n\n`
                )
              );
              return;
            }

            if (!quotaConsumed && fullCollectedText.length === 0 && tokenChunk.trim().startsWith('⚠️')) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    error: tokenChunk.replace(/^⚠️\s*/, '').trim(),
                    code: 'SYNTHESIS_FAILED',
                  })}\n\n`
                )
              );
              return;
            }

            if (!quotaConsumed && tokenChunk.trim().length > 0) {
              quotaConsumed = true;
              await consumeQuotaOnce().catch((qErr) =>
                console.warn('[Quota] Deferred consumption warning:', qErr)
              );
            }

            fullCollectedText += tokenChunk;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token: tokenChunk })}\n\n`));
          }

          if (!fullCollectedText.trim()) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({
                  error: 'AI synthesis did not return any content. Please verify server API configuration and retry.',
                  code: 'SYNTHESIS_FAILED',
                })}\n\n`
              )
            );
            return;
          }

          const alignmentLine = safePriorityDocId
            ? '**Alignment Status:** Linked to your Curriculum Vault document (click "Show Evidence" to inspect source excerpts).'
            : '**Alignment Status:** General Pedagogical Draft (no syllabus PDF linked — verify against your local textbook or attach a syllabus in Curriculum Vault).';
          const footer = `\n\n---\n### ${brandName} | Instructional Artifact\n**Tool:** ${expertTitle}\n${alignmentLine}`;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token: footer })}\n\n`));
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
        } catch (err: any) {
          console.error('Stream Error:', err);
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                error: err?.message || 'AI synthesis failed cleanly. Please retry.',
                code: err?.code || 'SYNTHESIS_FAILED',
              })}\n\n`
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(responseStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no'
      }
    });

  } catch (error: any) {
    console.error("❌ [Synthesis Fault]:", error);
    return NextResponse.json({
      error: "Synthesis grid exception. Verify usage limits."
    }, { status: 500 });
  }
}
