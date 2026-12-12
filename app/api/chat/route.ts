import { NextRequest, NextResponse } from 'next/server';
import { supabase as anonClient, getSupabaseServerClient } from '../../../lib/supabase';
import { generateAIResponseStream } from '../../../lib/ai/multi-provider-router';
import { detectToolIntent, getToolDisplayName } from '../../../lib/ai/tool-router';
import { getFullPrompt } from '../../../lib/ai/prompt-manager';
import { DEFAULT_MASTER_PROMPT } from '../../../constants';
import { selfImprovementEngine } from '../../../lib/ai/self-improvement-engine';

import {
  getAiQuotaStatus,
  checkAndConsumeAiQuota,
  buildAiQuotaExceededMessage,
} from '../../../lib/rate-limit/free-tier-guard';
import {
  buildGuestQuotaExceededMessage,
  getGuestQuotaStatus,
  consumeGuestQuota,
  extractRequestIp,
  isGuestToken,
  verifyGuestToken,
} from '../../../lib/auth/guest-token';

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
    const { message, history = [], priorityDocumentId, adaptiveContext } = body || {};
    if (!message || !String(message).trim()) {
      return NextResponse.json({ error: 'Message required' }, { status: 400 });
    }

    let userId: string;
    let userEmail: string | null = null;
    let isGuest = false;
    let clientIp = 'unknown';
    let supabase: any;
    let brandName = 'Pedagogy Master AI';
    let activeMasterPrompt = DEFAULT_MASTER_PROMPT;

    if (isGuestToken(token)) {
      const guestPayload = verifyGuestToken(token);
      if (!guestPayload) {
        return NextResponse.json(
          { error: 'Guest preview session expired. Please verify again or create a free account.' },
          { status: 401 }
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
      const authSupabase = getSupabaseServerClient(token);
      const { data: { user } } = await authSupabase.auth.getUser(token);
      if (!user) return NextResponse.json({ error: 'Invalid Session' }, { status: 401 });

      userId = user.id;
      userEmail = user.email ?? null;
      supabase = authSupabase;

      const [quota, profileRes, brainPrompt] = await Promise.all([
        getAiQuotaStatus({
          supabase,
          userId: user.id,
          authEmail: user.email,
        }),
        supabase.from('profiles').select('workspace_name').eq('id', user.id).maybeSingle(),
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

      brandName = profileRes?.data?.workspace_name || 'Pedagogy Master AI';
      activeMasterPrompt = brainPrompt;
    }

    const safeMessage = String(message).slice(0, isGuest ? 2000 : 12000);
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const safePriorityDocId =
      !isGuest && typeof priorityDocumentId === 'string' && UUID_RE.test(priorityDocumentId.trim())
        ? priorityDocumentId.trim()
        : undefined;
    const safeHistory = Array.isArray(history) ? history.slice(isGuest ? -4 : -8) : [];

    const routeInfo = detectToolIntent(safeMessage);
    const expertTitle = getToolDisplayName(routeInfo.tool);
    const customContext = `[CHAT_MODE: ACTIVE]\n[INSTITUTION: ${brandName}]\n[ROLE: Pedagogical Consultant]`;
    const assembledSystemPrompt = await getFullPrompt(routeInfo.tool, customContext, activeMasterPrompt);

    try {
      const stream = generateAIResponseStream(
        safeMessage,
        safeHistory,
        userId,
        supabase,
        adaptiveContext,
        undefined,
        'chat_tutor',
        assembledSystemPrompt,
        safePriorityDocId,
        { skipQuotaCheck: true, authEmail: userEmail, isGuest }
      );

      const consumeQuotaOnce = async () => {
        if (isGuest) {
          await consumeGuestQuota({ guestId: userId, clientIp });
          return;
        }
        await checkAndConsumeAiQuota({
          supabase,
          userId,
          authEmail: userEmail,
          routeName: 'chat_tutor',
        });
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
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  error: tokenChunk.replace(/^QUOTA_EXCEEDED:\s*/i, '') || 'Daily free synthesis limit reached. Resets tomorrow (UTC).',
                  code: 'QUOTA_EXCEEDED'
                })}\n\n`));
                return;
              }

              if (!quotaConsumed && fullCollectedText.length === 0 && tokenChunk.trim().startsWith('⚠️')) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                  error: tokenChunk.replace(/^⚠️\s*/, '').trim(),
                  code: 'SYNTHESIS_FAILED',
                })}\n\n`));
                return;
              }

              if (!quotaConsumed && tokenChunk.trim().length > 0) {
                quotaConsumed = true;
                await consumeQuotaOnce().catch((qErr) =>
                  console.warn('[Chat Quota] Deferred consumption warning:', qErr)
                );
              }

              fullCollectedText += tokenChunk;
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token: tokenChunk })}\n\n`));
            }

            if (!fullCollectedText.trim()) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({
                error: 'AI synthesis did not return any content. Please verify server API configuration and retry.',
                code: 'SYNTHESIS_FAILED',
              })}\n\n`));
              return;
            }

            const appUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://pedagogy-master.vercel.app';
            const watermark = `\n\n\n---\n\n### 🏛️ ${brandName} Institutional Intelligence Hub\n*Synthesized via ${expertTitle}*\n\n✅ Verified alignment match. [Build your own verified curriculum assets here](${appUrl})\n`;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token: watermark })}\n\n`));
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));

            // Async Self-Improvement only for authenticated accounts after non-empty success
            if (!isGuest) {
              selfImprovementEngine.learn({
                userId,
                input: safeMessage,
                output: fullCollectedText,
                tool: routeInfo.tool,
                supabase
              }).catch(() => {});
            }
          } catch (err: any) {
            console.error('Chat Stream Error:', err);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({
              error: err?.message || 'AI synthesis failed cleanly. Please retry.',
              code: err?.code || 'SYNTHESIS_FAILED',
            })}\n\n`));
          } finally {
            controller.close();
          }
        }
      });

      return new Response(responseStream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no'
        }
      });

    } catch (err: any) {
      if (err.message?.includes('QUOTA_EXCEEDED')) {
        return NextResponse.json({
          error: 'Daily query limit reached. Resets tomorrow (UTC).',
          code: 'QUOTA_EXCEEDED'
        }, { status: 429 });
      }
      throw err;
    }

  } catch (error: any) {
    console.error("❌ Conversational Node Error:", error);
    return NextResponse.json({ error: 'Synthesis engine error. Please retry.' }, { status: 500 });
  }
}