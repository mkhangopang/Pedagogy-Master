import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { getAllGeminiKeys, resolveApiKey } from '../env-server';

export interface AIProvider {
  id: string;
  name: string;
  endpoint: string;
  model: string;
  apiKeyEnv: string;
  maxTokens: number;
  thinkingLevel?: ThinkingLevel;
  rpm: number;
  rpd: number;
  tier: 1 | 2 | 3;
  enabled: boolean;
  supportsVision?: boolean;
}

export interface InlineImageInput {
  mimeType: string;
  data: string;
}

export interface HistoryTurn {
  role: 'user' | 'assistant' | 'model' | string;
  content: string;
}

export type SynthesizerErrorCode =
  | 'NO_API_KEY'
  | 'AUTH_ERROR'
  | 'MODEL_ERROR'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'SYNTHESIS_FAILED';

export class SynthesizerError extends Error {
  public readonly code: SynthesizerErrorCode;

  constructor(code: SynthesizerErrorCode, message: string) {
    super(message);
    this.name = 'SynthesizerError';
    this.code = code;
  }
}

const PROVIDER_REQUEST_TIMEOUT_MS = 45_000;

const MAX_HISTORY_TURN_CHARS = 2000;
const MAX_TOTAL_HISTORY_CHARS = 6000;

function compactTurnText(text: string): string {
  if (text.length <= MAX_HISTORY_TURN_CHARS) return text;
  const head = text.slice(0, 1100).trimEnd();
  const tail = text.slice(-650).trimStart();
  return `${head}\n...\n${tail}`;
}

export function normalizeHistoryForProvider(history: any[]): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(history)) return [];
  const merged: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const item of history) {
    if (!item || typeof item.content !== 'string') continue;
    const trimmed = compactTurnText(item.content.trim());
    if (!trimmed) continue;

    const normalizedRole: 'user' | 'assistant' = item.role === 'user' ? 'user' : 'assistant';
    const last = merged[merged.length - 1];
    if (last && last.role === normalizedRole) {
      last.content = compactTurnText(`${last.content}\n\n${trimmed}`);
    } else {
      merged.push({ role: normalizedRole, content: trimmed });
    }
  }

  // Enforce a total character budget from newest turns backwards so long chats don't exhaust tokens
  let totalChars = 0;
  const budgeted: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (let i = merged.length - 1; i >= 0; i--) {
    const entry = merged[i];
    if (totalChars + entry.content.length > MAX_TOTAL_HISTORY_CHARS && budgeted.length > 0) {
      break;
    }
    totalChars += entry.content.length;
    budgeted.unshift(entry);
  }

  return budgeted;
}

export function buildGeminiContents(
  prompt: string,
  history: any[],
  images?: InlineImageInput[]
): Array<{ role: 'user' | 'model'; parts: any[] }> {
  const normalized = normalizeHistoryForProvider(history);
  const contents: Array<{ role: 'user' | 'model'; parts: any[] }> = normalized.map((h) => ({
    role: h.role === 'user' ? 'user' : 'model',
    parts: [{ text: h.content }],
  }));

  const finalParts: any[] = [];
  if (Array.isArray(images)) {
    for (const img of images) {
      if (img?.mimeType && img?.data) {
        finalParts.push({
          inlineData: {
            mimeType: img.mimeType,
            data: img.data,
          },
        });
      }
    }
  }
  finalParts.push({ text: prompt });

  const last = contents[contents.length - 1];
  if (last && last.role === 'user') {
    last.parts.push(...finalParts);
  } else {
    contents.push({ role: 'user', parts: finalParts });
  }

  return contents;
}

function classifyProviderError(err: any): {
  code: SynthesizerErrorCode;
  isKeyError: boolean;
  isModelError: boolean;
  isRetryable: boolean;
  message: string;
} {
  const msg = String(err?.message || err || 'Unknown synthesis error');
  const lower = msg.toLowerCase();

  if (
    err?.name === 'TimeoutError' ||
    err?.name === 'AbortError' ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('aborted')
  ) {
    return {
      code: 'TIMEOUT',
      isKeyError: false,
      isModelError: false,
      isRetryable: true,
      message: msg,
    };
  }

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('quota')
  ) {
    return {
      code: 'RATE_LIMITED',
      isKeyError: true,
      isModelError: false,
      isRetryable: true,
      message: msg,
    };
  }

  if (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('api_key_invalid') ||
    lower.includes('permission_denied') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthorized')
  ) {
    return {
      code: 'AUTH_ERROR',
      isKeyError: true,
      isModelError: false,
      isRetryable: true,
      message: msg,
    };
  }

  if (
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('invalid_argument') ||
    lower.includes('unsupported')
  ) {
    return {
      code: 'MODEL_ERROR',
      isKeyError: false,
      isModelError: true,
      isRetryable: false,
      message: msg,
    };
  }

  return {
    code: 'SYNTHESIS_FAILED',
    isKeyError: false,
    isModelError: false,
    isRetryable: true,
    message: msg,
  };
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new SynthesizerError('TIMEOUT', `${label} timed out after ${Math.round(ms / 1000)}s`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

interface ProviderTelemetryEntry {
  requests: number;
  successes: number;
  failures: number;
  totalLatencyMs: number;
  lastUsedAt: string | null;
}

export class SynthesizerCore {
  private providers: Map<string, AIProvider>;
  private failedProviders: Map<string, { until: number; retries: number }>;
  private selectionIndices: Map<number, number> = new Map();
  private geminiKeyOffset = 0;
  private telemetry = new Map<string, ProviderTelemetryEntry>();
  private cacheHits = 0;
  private estimatedTokensSaved = 0;

  constructor() {
    this.providers = this.initializeProviders();
    this.failedProviders = new Map();
    [1, 2, 3].forEach(t => this.selectionIndices.set(t, 0));
  }

  private recordProviderOutcome(providerId: string, ok: boolean, latencyMs: number): void {
    const entry = this.telemetry.get(providerId) || {
      requests: 0,
      successes: 0,
      failures: 0,
      totalLatencyMs: 0,
      lastUsedAt: null,
    };
    entry.requests += 1;
    if (ok) {
      entry.successes += 1;
      entry.totalLatencyMs += Math.max(0, latencyMs);
    } else {
      entry.failures += 1;
    }
    entry.lastUsedAt = new Date().toISOString();
    this.telemetry.set(providerId, entry);
  }

  public recordCacheHit(savedChars: number = 1800): void {
    this.cacheHits += 1;
    this.estimatedTokensSaved += Math.max(150, Math.round(savedChars / 4));
  }

  private initializeProviders(): Map<string, AIProvider> {
    const providers = new Map<string, AIProvider>();

    // TIER 1: HIGH-CAPACITY FAST STREAMERS (Low Thinking for Fast TTFT)
    providers.set('gemini-pro', {
      id: 'gemini-pro',
      name: 'Gemini 4 Hydrogen (Pedagogy Master)',
      endpoint: 'native',
      model: 'gemini-4-hydrogen',
      apiKeyEnv: 'GEMINI_API_KEY',
      maxTokens: 16384,
      thinkingLevel: ThinkingLevel.LOW,
      rpm: 1000,
      rpd: 50000,
      tier: 1,
      enabled: true,
      supportsVision: true,
    });

    providers.set('sambanova', {
      id: 'sambanova',
      name: 'SambaNova (Llama 3.1 405B)',
      endpoint: 'https://api.sambanova.ai/v1/chat/completions',
      model: 'Meta-Llama-3.1-405B-Instruct',
      apiKeyEnv: 'SAMBANOVA_API_KEY',
      maxTokens: 8192,
      rpm: 100,
      rpd: 10000,
      tier: 1,
      enabled: !!process.env.SAMBANOVA_API_KEY,
      supportsVision: false,
    });

    providers.set('groq-r1', {
      id: 'groq-r1',
      name: 'Groq (DeepSeek R1)',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'deepseek-r1-distill-llama-70b',
      apiKeyEnv: 'GROQ_API_KEY',
      maxTokens: 8192,
      rpm: 30,
      rpd: 14400,
      tier: 1,
      enabled: !!process.env.GROQ_API_KEY,
      supportsVision: false,
    });

    // TIER 2: ULTRA-LOW-LATENCY PRODUCTION ENGINES (<400ms TTFT)
    providers.set('gemini-flash', {
      id: 'gemini-flash',
      name: 'Gemini 4 Hydrogen Fast',
      endpoint: 'native',
      model: 'gemini-4-hydrogen',
      apiKeyEnv: 'GEMINI_API_KEY',
      maxTokens: 16384,
      thinkingLevel: ThinkingLevel.LOW,
      rpm: 1000,
      rpd: 50000,
      tier: 2,
      enabled: true,
      supportsVision: true,
    });

    providers.set('groq-llama', {
      id: 'groq-llama',
      name: 'Groq (Llama 3.3 70B)',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: 'llama-3.3-70b-versatile',
      apiKeyEnv: 'GROQ_API_KEY',
      maxTokens: 8192,
      rpm: 30,
      rpd: 14400,
      tier: 2,
      enabled: !!process.env.GROQ_API_KEY,
      supportsVision: false,
    });

    providers.set('cerebras', {
      id: 'cerebras',
      name: 'Cerebras Ultra-Fast',
      endpoint: 'https://api.cerebras.ai/v1/chat/completions',
      model: 'llama3.1-70b',
      apiKeyEnv: 'CEREBRAS_API_KEY',
      maxTokens: 8192,
      rpm: 100,
      rpd: 10000,
      tier: 2,
      enabled: !!process.env.CEREBRAS_API_KEY,
      supportsVision: false,
    });

    providers.set('together', {
      id: 'together',
      name: 'Together AI (Llama 3.1)',
      endpoint: 'https://api.together.xyz/v1/chat/completions',
      model: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
      apiKeyEnv: 'TOGETHER_API_KEY',
      maxTokens: 8192,
      rpm: 100,
      rpd: 10000,
      tier: 2,
      enabled: !!process.env.TOGETHER_API_KEY,
      supportsVision: false,
    });

    // TIER 3: UTILITY & FALLBACK NODES
    providers.set('gemini-flash-lite', {
      id: 'gemini-flash-lite',
      name: 'Gemini 3.1 Flash-Lite',
      endpoint: 'native',
      model: 'gemini-3.1-flash-lite',
      apiKeyEnv: 'GEMINI_API_KEY',
      maxTokens: 8192,
      thinkingLevel: ThinkingLevel.MINIMAL,
      rpm: 1000,
      rpd: 50000,
      tier: 3,
      enabled: true,
      supportsVision: true,
    });

    providers.set('gemini-thinking', {
      id: 'gemini-thinking',
      name: 'Thinking Grid (Gemini 4 Hydrogen)',
      endpoint: 'native',
      model: 'gemini-4-hydrogen',
      apiKeyEnv: 'GEMINI_API_KEY',
      maxTokens: 32768,
      thinkingLevel: ThinkingLevel.HIGH,
      rpm: 1000,
      rpd: 50000,
      tier: 3,
      enabled: true,
      supportsVision: true,
    });

    providers.set('mistral-free', {
      id: 'mistral-free',
      name: 'Mistral Pixtral',
      endpoint: 'https://api.mistral.ai/v1/chat/completions',
      model: 'mistral-large-latest',
      apiKeyEnv: 'API_MISTRAL',
      maxTokens: 8192,
      rpm: 20,
      rpd: 5000,
      tier: 3,
      enabled: !!process.env.API_MISTRAL,
      supportsVision: false,
    });

    providers.set('deepseek-chat', {
      id: 'deepseek-chat',
      name: 'DeepSeek Chat',
      endpoint: 'https://api.deepseek.com/v1/chat/completions',
      model: 'deepseek-chat',
      apiKeyEnv: 'DEEPSEEK_API_KEY',
      maxTokens: 8192,
      rpm: 100,
      rpd: 10000,
      tier: 3,
      enabled: !!process.env.DEEPSEEK_API_KEY,
      supportsVision: false,
    });

    providers.set('openrouter', {
      id: 'openrouter',
      name: 'OpenRouter (Auto-Fallback)',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      model: 'openrouter/auto',
      apiKeyEnv: 'OPENROUTER_API_KEY',
      maxTokens: 8192,
      rpm: 100,
      rpd: 10000,
      tier: 3,
      enabled: !!process.env.OPENROUTER_API_KEY,
      supportsVision: false,
    });

    return providers;
  }

  private getProviderKeys(provider: AIProvider): string[] {
    if (provider.apiKeyEnv === 'GEMINI_API_KEY' || provider.apiKeyEnv === 'API_KEY') {
      const keys = getAllGeminiKeys();
      if (keys.length === 0) {
        const single = resolveApiKey();
        return single ? [single] : [];
      }
      const start = this.geminiKeyOffset % keys.length;
      this.geminiKeyOffset = (this.geminiKeyOffset + 1) % keys.length;
      return [...keys.slice(start), ...keys.slice(0, start)];
    }

    const explicit = process.env[provider.apiKeyEnv]?.trim();
    if (explicit) return [explicit];

    if (provider.id.includes('groq')) {
      const fallback = (process.env.GROQ_API_KEY || process.env.API_KEY || '').trim();
      return fallback ? [fallback] : [];
    }

    return [];
  }

  private selectCandidates(
    complexity: number,
    requiresVision: boolean,
    suggestedProvider?: string
  ): AIProvider[] {
    const now = Date.now();
    const targetTier = complexity >= 3 ? 1 : complexity === 1 ? 3 : 2;
    const allEnabled = Array.from(this.providers.values()).filter(
      (p) => p.enabled && (!requiresVision || p.supportsVision)
    );

    // Balanced multi-LLM preference profiles to prevent exhausting any single provider's tokens:
    // - complexity 1 (lookup/general): fast high-RPM nodes first, preserve flagship Gemini Pro tokens
    // - complexity 2 (analysis/quiz/rubric): spread evenly across Tier 2 & fast Tier 3 providers
    // - complexity 3 (5E master plan/3-tier worksheets/deep audit): flagship reasoning nodes first
    const priorityProfile: string[] =
      complexity <= 1
        ? ['groq-llama', 'cerebras', 'gemini-flash-lite', 'deepseek-chat', 'gemini-flash', 'together', 'openrouter', 'mistral-free', 'sambanova', 'gemini-pro']
        : complexity === 2
          ? ['gemini-flash', 'groq-llama', 'cerebras', 'deepseek-chat', 'sambanova', 'together', 'gemini-flash-lite', 'openrouter', 'mistral-free', 'gemini-pro']
          : ['gemini-pro', 'sambanova', 'groq-r1', 'deepseek-chat', 'gemini-flash', 'together', 'cerebras', 'openrouter', 'gemini-flash-lite'];

    const healthy = allEnabled.filter(
      (p) => !this.failedProviders.has(p.id) || now > (this.failedProviders.get(p.id)?.until || 0)
    );

    const offset = this.selectionIndices.get(targetTier) || 0;

    return healthy.sort((a, b) => {
      // Honor explicit non-generic suggestion only when complexity matches heavy reasoning
      if (suggestedProvider && complexity >= 3) {
        if (a.id === suggestedProvider && b.id !== suggestedProvider) return -1;
        if (b.id === suggestedProvider && a.id !== suggestedProvider) return 1;
      }

      const rankA = priorityProfile.indexOf(a.id);
      const rankB = priorityProfile.indexOf(b.id);
      const effA = rankA === -1 ? 99 : rankA;
      const effB = rankB === -1 ? 99 : rankB;

      // For complexity 2, gently rotate top 4 fast providers round-robin so load spreads cleanly
      if (complexity === 2 && effA < 4 && effB < 4) {
        return ((effA + offset) % 4) - ((effB + offset) % 4);
      }

      if (effA !== effB) return effA - effB;
      return Math.abs(a.tier - targetTier) - Math.abs(b.tier - targetTier);
    });
  }

  public realignGrid() {
    this.failedProviders.clear();
    [1, 2, 3].forEach(t => this.selectionIndices.set(t, 0));
    console.log("⚡ [Grid] All nodes re-initialized for synthesis.");
  }

  public async *synthesizeStream(prompt: string, options: any = {}, _realigned = false): AsyncGenerator<string> {
    const history = options.history || [];
    const images: InlineImageInput[] | undefined = Array.isArray(options.images) && options.images.length > 0
      ? options.images
      : undefined;
    const requiresVision = Boolean(images && images.length > 0);
    const systemPrompt = options.systemPrompt || "You are a world-class pedagogy master.";
    const complexity = options.complexity || 2;

    let candidates = this.selectCandidates(complexity, requiresVision, options.suggestedProvider);
    if (candidates.length === 0 && !_realigned) {
      console.warn("⚠️ [Grid Stream] All nodes temporarily marked saturated. Emergency realignment initiated.");
      this.realignGrid();
      candidates = this.selectCandidates(complexity, requiresVision, options.suggestedProvider);
    }

    let hasAnyKey = false;
    let lastClassifiedError: ReturnType<typeof classifyProviderError> | null = null;

    for (const provider of candidates) {
      this.selectionIndices.set(provider.tier, (this.selectionIndices.get(provider.tier) || 0) + 1);
      const providerKeys = this.getProviderKeys(provider);
      if (providerKeys.length === 0) continue;
      hasAnyKey = true;

      for (const apiKey of providerKeys) {
        let yieldedAnyToken = false;
        const attemptStart = Date.now();
        try {
          if (provider.endpoint === 'native') {
            const ai = new GoogleGenAI({
              apiKey,
              httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
            });
            const isGemini4 = provider.model.startsWith('gemini-4-');
            const contents = buildGeminiContents(prompt, history, images);
            const feedbackStream = await withTimeout(
              ai.models.generateContentStream({
                model: provider.model,
                contents,
                config: {
                  systemInstruction: systemPrompt,
                  ...(isGemini4 ? {} : { temperature: 0.1 }),
                  maxOutputTokens: provider.maxTokens,
                  thinkingConfig: provider.thinkingLevel ? { thinkingLevel: provider.thinkingLevel } : undefined,
                },
              }),
              PROVIDER_REQUEST_TIMEOUT_MS,
              provider.name
            );

            for await (const chunk of feedbackStream) {
              if (chunk.text) {
                yieldedAnyToken = true;
                yield chunk.text;
              }
            }
            if (yieldedAnyToken) {
              this.recordProviderOutcome(provider.id, true, Date.now() - attemptStart);
              return;
            }
            throw new SynthesizerError('SYNTHESIS_FAILED', `${provider.name} returned an empty response.`);
          } else {
            const normalizedHistory = normalizeHistoryForProvider(history);
            const messages = [
              { role: 'system', content: systemPrompt },
              ...normalizedHistory,
              { role: 'user', content: prompt },
            ];

            const res = await fetch(provider.endpoint, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ model: provider.model, messages, temperature: 0.1, stream: true }),
              signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
            });
            if (!res.ok) {
              const errText = await res.text().catch(() => '');
              throw new Error(`Node_Error_${res.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`);
            }

            if (res.body) {
              const reader = res.body.getReader();
              const decoder = new TextDecoder();
              let sseBuf = '';
              try {
                while (true) {
                  const { done, value } = await reader.read();
                  if (done) break;
                  sseBuf += decoder.decode(value, { stream: true });
                  const lines = sseBuf.split('\n');
                  sseBuf = lines.pop() ?? '';
                  for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed || trimmed === 'data: [DONE]' || !trimmed.startsWith('data: ')) continue;
                    try {
                      const parsed = JSON.parse(trimmed.slice(6));
                      const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content;
                      if (delta) {
                        yieldedAnyToken = true;
                        yield String(delta);
                      }
                    } catch {
                      // ignore partial SSE JSON
                    }
                  }
                }
              } finally {
                reader.releaseLock();
              }
            } else {
              const data = await res.json();
              if (data?.choices?.[0]?.message?.content) {
                yieldedAnyToken = true;
                yield data.choices[0].message.content;
              }
            }
            if (yieldedAnyToken) {
              this.recordProviderOutcome(provider.id, true, Date.now() - attemptStart);
              return;
            }
            throw new SynthesizerError('SYNTHESIS_FAILED', `${provider.name} returned an empty response.`);
          }
        } catch (e: any) {
          this.recordProviderOutcome(provider.id, false, Date.now() - attemptStart);
          const classified = classifyProviderError(e);
          lastClassifiedError = classified;
          console.warn(`🔴 [Grid Stream] Node ${provider.name} error (${classified.code}): ${classified.message}`);

          if (yieldedAnyToken) {
            throw new SynthesizerError(
              classified.code,
              `Synthesis stream interrupted cleanly before completion (${classified.code}).`
            );
          }

          // If key-level failure and there are remaining keys for this provider, try next key first
          if (classified.isKeyError && apiKey !== providerKeys[providerKeys.length - 1]) {
            continue;
          }

          const cooldown = classified.code === 'RATE_LIMITED' ? 300_000 : 30_000;
          const retries = (this.failedProviders.get(provider.id)?.retries || 0) + 1;
          this.failedProviders.set(provider.id, { until: Date.now() + cooldown, retries });
          break;
        }
      }
    }

    // Direct resilient Gemini 3.1 Flash-Lite fallback across every configured Gemini key
    const fallbackKeys = getAllGeminiKeys();
    if (fallbackKeys.length > 0) {
      hasAnyKey = true;
      const contents = buildGeminiContents(prompt, history, images);
      for (const apiKey of fallbackKeys) {
        let yieldedAnyToken = false;
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          const fallbackStream = await withTimeout(
            ai.models.generateContentStream({
              model: 'gemini-3.1-flash-lite',
              contents,
              config: {
                systemInstruction: systemPrompt,
                thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              },
            }),
            PROVIDER_REQUEST_TIMEOUT_MS,
            'Gemini 3.1 Flash-Lite Fallback'
          );
          for await (const chunk of fallbackStream) {
            if (chunk.text) {
              yieldedAnyToken = true;
              yield chunk.text;
            }
          }
          if (yieldedAnyToken) return;
        } catch (fallbackErr: any) {
          lastClassifiedError = classifyProviderError(fallbackErr);
          console.warn('⚠️ [Grid Stream] Direct fallback key attempt failed:', lastClassifiedError.message);
          if (yieldedAnyToken) {
            throw new SynthesizerError(lastClassifiedError.code, 'Synthesis stream interrupted during fallback.');
          }
        }
      }
    }

    if (!hasAnyKey) {
      throw new SynthesizerError(
        'NO_API_KEY',
        'AI synthesis provider key is not configured on the server yet. Please configure GEMINI_API_KEY (or a fallback provider key) in your server environment.'
      );
    }

    const code = lastClassifiedError?.code || 'SYNTHESIS_FAILED';
    if (code === 'AUTH_ERROR') {
      throw new SynthesizerError(
        'AUTH_ERROR',
        'AI synthesis rejected the configured API key (401/403). Please verify your GEMINI_API_KEY in Settings > Secrets.'
      );
    }
    if (code === 'RATE_LIMITED') {
      throw new SynthesizerError(
        'RATE_LIMITED',
        'All AI provider keys are currently rate-limited (429). Please wait 15 seconds and retry.'
      );
    }
    if (code === 'TIMEOUT') {
      throw new SynthesizerError(
        'TIMEOUT',
        'AI synthesis timed out waiting for the upstream model. Please retry your request.'
      );
    }
    throw new SynthesizerError(
      code,
      'AI synthesis failed across all configured providers. Please retry in a moment.'
    );
  }

  public async synthesize(prompt: string, options: any = {}, _realigned = false): Promise<any> {
    const history = options.history || [];
    const images: InlineImageInput[] | undefined = Array.isArray(options.images) && options.images.length > 0
      ? options.images
      : undefined;
    const requiresVision = Boolean(images && images.length > 0);
    const systemPrompt = options.systemPrompt || "You are a world-class pedagogy master.";
    const complexity = options.complexity || 2;

    let candidates = this.selectCandidates(complexity, requiresVision, options.suggestedProvider);
    if (candidates.length === 0 && !_realigned) {
      console.warn("⚠️ [Grid] All nodes temporarily saturated. Emergency realignment.");
      this.realignGrid();
      candidates = this.selectCandidates(complexity, requiresVision, options.suggestedProvider);
    }

    let hasAnyKey = false;
    let lastClassifiedError: ReturnType<typeof classifyProviderError> | null = null;

    for (const provider of candidates) {
      this.selectionIndices.set(provider.tier, (this.selectionIndices.get(provider.tier) || 0) + 1);
      const providerKeys = this.getProviderKeys(provider);
      if (providerKeys.length === 0) continue;
      hasAnyKey = true;

      for (const apiKey of providerKeys) {
        const attemptStart = Date.now();
        try {
          if (provider.endpoint === 'native') {
            const ai = new GoogleGenAI({
              apiKey,
              httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
            });
            const isGemini4 = provider.model.startsWith('gemini-4-');
            const res = await withTimeout(
              ai.models.generateContent({
                model: provider.model,
                contents: buildGeminiContents(prompt, history, images),
                config: {
                  systemInstruction: systemPrompt,
                  ...(isGemini4 ? {} : { temperature: 0.1 }),
                  maxOutputTokens: provider.maxTokens,
                  thinkingConfig: provider.thinkingLevel ? { thinkingLevel: provider.thinkingLevel } : undefined,
                },
              }),
              PROVIDER_REQUEST_TIMEOUT_MS,
              provider.name
            );
            if (!res.text) {
              throw new SynthesizerError('SYNTHESIS_FAILED', `${provider.name} returned empty output.`);
            }
            this.recordProviderOutcome(provider.id, true, Date.now() - attemptStart);
            return { text: res.text, provider: provider.name };
          } else {
            const normalizedHistory = normalizeHistoryForProvider(history);
            const messages = [
              { role: 'system', content: systemPrompt },
              ...normalizedHistory,
              { role: 'user', content: prompt },
            ];

            const res = await fetch(provider.endpoint, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: provider.model,
                messages,
                temperature: 0.1,
              }),
              signal: AbortSignal.timeout(PROVIDER_REQUEST_TIMEOUT_MS),
            });
            if (!res.ok) throw new Error(`Node_Error_${res.status}`);
            const data = await res.json();
            const text = data?.choices?.[0]?.message?.content;
            if (!text) throw new Error('Empty completion content');
            this.recordProviderOutcome(provider.id, true, Date.now() - attemptStart);
            return { text, provider: provider.name };
          }
        } catch (e: any) {
          this.recordProviderOutcome(provider.id, false, Date.now() - attemptStart);
          const classified = classifyProviderError(e);
          lastClassifiedError = classified;
          console.warn(`🔴 [Grid] Node ${provider.name} error (${classified.code}): ${classified.message}`);

          if (classified.isKeyError && apiKey !== providerKeys[providerKeys.length - 1]) {
            continue;
          }

          const cooldown = classified.code === 'RATE_LIMITED' ? 300_000 : 30_000;
          const currentFails = this.failedProviders.get(provider.id)?.retries || 0;
          this.failedProviders.set(provider.id, { until: Date.now() + cooldown, retries: currentFails + 1 });
          break;
        }
      }
    }

    // Direct resilient fallback across all configured Gemini keys
    const fallbackKeys = getAllGeminiKeys();
    if (fallbackKeys.length > 0) {
      hasAnyKey = true;
      const contents = buildGeminiContents(prompt, history, images);
      for (const apiKey of fallbackKeys) {
        try {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          const res = await withTimeout(
            ai.models.generateContent({
              model: 'gemini-3.1-flash-lite',
              contents,
              config: {
                systemInstruction: systemPrompt,
                thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              },
            }),
            PROVIDER_REQUEST_TIMEOUT_MS,
            'Gemini 3.1 Flash-Lite Fallback'
          );
          if (res.text) {
            return { text: res.text, provider: 'Gemini 3.1 Flash-Lite (Direct Fallback)' };
          }
        } catch (e: any) {
          lastClassifiedError = classifyProviderError(e);
        }
      }
    }

    if (!hasAnyKey) {
      throw new SynthesizerError(
        'NO_API_KEY',
        'AI Alert: No server-side synthesis API key configured.'
      );
    }

    throw new SynthesizerError(
      lastClassifiedError?.code || 'SYNTHESIS_FAILED',
      `AI Alert: Synthesis failed across all active engines (${lastClassifiedError?.code || 'SYNTHESIS_FAILED'}).`
    );
  }

  public getProviderStatus() {
    const now = Date.now();
    return Array.from(this.providers.values()).map(p => ({
      id: p.id,
      name: p.name,
      status: !p.enabled ? 'disabled' : (this.failedProviders.has(p.id) && now < (this.failedProviders.get(p.id)?.until || 0)) ? 'saturated' : 'active',
      tier: p.tier
    }));
  }

  public getGridTelemetry() {
    const now = Date.now();
    let totalRequests = 0;
    const providers = Array.from(this.providers.values()).map((p) => {
      const stats = this.telemetry.get(p.id);
      const requests = stats?.requests || 0;
      const successes = stats?.successes || 0;
      totalRequests += requests;
      const status = !p.enabled
        ? 'disabled'
        : this.failedProviders.has(p.id) && now < (this.failedProviders.get(p.id)?.until || 0)
          ? 'saturated'
          : 'active';

      return {
        id: p.id,
        name: p.name,
        tier: p.tier,
        status,
        requests,
        successes,
        failures: stats?.failures || 0,
        successRate: requests > 0 ? Math.round((successes / requests) * 100) : 100,
        avgLatencyMs: successes > 0 ? Math.round((stats?.totalLatencyMs || 0) / successes) : 0,
        lastUsedAt: stats?.lastUsedAt || null,
      };
    });

    return {
      totalRequests,
      cacheHits: this.cacheHits,
      estimatedTokensSaved: this.estimatedTokensSaved,
      providers,
    };
  }
}

let instance: SynthesizerCore | null = null;
export function getSynthesizer(): SynthesizerCore {
  if (!instance) instance = new SynthesizerCore();
  return instance;
}

export const synthesize = (prompt: string, options: any = {}) => getSynthesizer().synthesize(prompt, options);
export const synthesizeStream = (prompt: string, options: any = {}) => getSynthesizer().synthesizeStream(prompt, options);
