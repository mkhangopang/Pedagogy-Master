import { NeuralBrain, UserProfile } from "../types";
import { adaptiveService } from "./adaptiveService";
import { supabase } from "../lib/supabase";

// Local cooldown to prevent hammering the server after a rate limit
let globalCooldownUntil = 0;
let inMemoryGuestToken: string | null = null;
let inMemoryGuestExpiresAt = 0;

const GUEST_STORAGE_KEY = 'pm_guest_session_v1';

export class StreamSynthesisError extends Error {
  public readonly code?: string;
  public readonly status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'StreamSynthesisError';
    this.code = code;
    this.status = status;
  }
}

export function setGuestAuthToken(token: string | null, expiresAt?: number) {
  inMemoryGuestToken = token;
  inMemoryGuestExpiresAt = token ? (typeof expiresAt === 'number' ? expiresAt : 0) : 0;
}

export function getGuestAuthToken(): string | null {
  if (inMemoryGuestToken) {
    if (inMemoryGuestExpiresAt === 0 || inMemoryGuestExpiresAt > Date.now()) {
      return inMemoryGuestToken;
    }
    inMemoryGuestToken = null;
    inMemoryGuestExpiresAt = 0;
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(GUEST_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { guestToken?: string; expiresAt?: number };
        if (parsed?.guestToken && typeof parsed.expiresAt === 'number' && parsed.expiresAt > Date.now()) {
          inMemoryGuestToken = parsed.guestToken;
          inMemoryGuestExpiresAt = parsed.expiresAt;
          return parsed.guestToken;
        }
      }
    } catch {
      // ignore storage access issues
    }
  }
  return null;
}

function parseAIError(errorData: any, status?: number): string {
  const msg = typeof errorData === 'string' ? errorData : (errorData?.error || errorData?.message || "");
  
  if (msg.startsWith('AI Alert:')) return msg.replace(/^AI Alert:\s*/i, '');
  if ((errorData?.code === 'QUOTA_EXCEEDED' || errorData?.code === 'STREAM_QUOTA_EXCEEDED') && msg) {
    return msg;
  }

  const lowerMsg = msg.toLowerCase();
  
  if (
    status === 401 ||
    lowerMsg.includes('guest preview session expired') ||
    lowerMsg.includes('invalid session') ||
    lowerMsg.includes('auth required')
  ) {
    return msg || "Guest preview session expired. Please verify Guest Preview again or create a free account.";
  }
  if (errorData?.retryAfter || lowerMsg.includes('rate limit exceeded')) {
    const waitSec = errorData?.retryAfter ? `${errorData.retryAfter}s` : '15s';
    return `High demand right now. Please wait ${waitSec} and try again so the workspace stays smooth for everyone.`;
  }
  if (lowerMsg.includes('grid_saturated') || lowerMsg.includes('saturated') || lowerMsg.includes('429')) {
    return "Synthesis grid busy. Please wait 15s and retry.";
  }
  if (lowerMsg.includes('grid_fault') || lowerMsg.includes('vault_error')) {
    return "Neural context node missing. Try re-selecting the document.";
  }
  if (lowerMsg.includes('timeout') || lowerMsg.includes('deadline') || lowerMsg.includes('504')) {
    return "Synthesis timed out waiting for the model. Please retry your request.";
  }
  if (lowerMsg.includes('quota') || lowerMsg.includes('exhausted') || lowerMsg.includes('limit reached')) {
    return msg || "Daily free synthesis limit reached. Resets tomorrow (UTC).";
  }
  if (msg) {
    return msg;
  }

  return "Temporary connection issue. Please try again in a moment.";
}

/**
 * GLITCH GUARD (v2.1)
 * Detects true runaway character/emoji repetition loops while allowing normal
 * Markdown table dividers (|----|----|), horizontal rules (--- / ===), and whitespace.
 */
const MARKDOWN_DIVIDER_CHAR_RE = /^[-=_*|: \t\r\n]+$/;

export function isRepeating(text: string, limit: number = 48): boolean {
  if (text.length < limit) return false;
  const lastN = text.slice(-limit);
  if (MARKDOWN_DIVIDER_CHAR_RE.test(lastN)) return false;
  return new Set(lastN.split('')).size <= 2;
}

function handleSSEPayload(parsed: any): string | null {
  if (parsed?.error) {
    throw new StreamSynthesisError(String(parsed.error), parsed.code);
  }
  if (parsed?.token !== undefined) {
    return String(parsed.token);
  }
  if (typeof parsed === 'string') {
    return parsed;
  }
  return null;
}

/**
 * SSE PARSER (v2.0)
 * Decodes SSE `data:` events (both streaming chunks and final flush buffer)
 * and throws StreamSynthesisError on server `{ error, code }` events.
 */
async function* parseSSEStream(
  reader: ReadableStreamDefaultReader<Uint8Array>
): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split(/\r?\n\r?\n/);
      buffer = events.pop() ?? '';

      for (const event of events) {
        const line = event.trim();
        if (!line || line === 'data: [DONE]') continue;

        if (line.startsWith('data: ')) {
          const jsonStr = line.slice(6);
          let parsed: any = null;
          let parsedOk = false;
          try {
            parsed = JSON.parse(jsonStr);
            parsedOk = true;
          } catch {
            // raw non-JSON text
          }

          if (parsedOk) {
            const token = handleSSEPayload(parsed);
            if (token !== null) yield token;
          } else {
            yield jsonStr;
          }
        }
      }
    }

    // Flush any remaining buffer content
    const trailing = buffer.trim();
    if (trailing && trailing !== 'data: [DONE]') {
      if (trailing.startsWith('data: ')) {
        const jsonStr = trailing.slice(6);
        let parsed: any = null;
        let parsedOk = false;
        try {
          parsed = JSON.parse(jsonStr);
          parsedOk = true;
        } catch {
          // raw non-JSON text
        }

        if (parsedOk) {
          const token = handleSSEPayload(parsed);
          if (token !== null) yield token;
        } else {
          yield jsonStr;
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export const geminiService = {
  async getAuthToken(): Promise<string | undefined> {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) return session.access_token;
    } catch {
      // fall through to guest token lookup
    }
    return getGuestAuthToken() || undefined;
  },

  checkCooldown() {
    const remaining = Math.ceil((globalCooldownUntil - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  },

  async *chatWithDocumentStream(
    message: string,
    doc: { base64?: string; mimeType?: string; filePath?: string; id?: string },
    history: { role: 'user' | 'assistant', content: string }[],
    brain: NeuralBrain,
    user?: UserProfile,
    priorityDocumentId?: string
  ) {
    const wait = this.checkCooldown();
    if (wait > 0) {
      throw new StreamSynthesisError(`Synthesis cooling down. Retrying in ${wait}s...`, 'RATE_LIMITED', 429);
    }

    const skipAdaptive = !user || user.isGuest || user.id.startsWith('guest_');
    const [adaptiveContext, token] = await Promise.all([
      skipAdaptive ? Promise.resolve("") : adaptiveService.buildFullContext(user.id, 'chat').catch(() => ""),
      this.getAuthToken(),
    ]);

    if (!token) {
      throw new StreamSynthesisError("Active session not found. Please verify Guest Preview again or sign in.", 'UNAUTHORIZED', 401);
    }

    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        message,
        history,
        priorityDocumentId,
        adaptiveContext
      })
    });

    if (!response.ok) {
      if (response.status === 401 && user?.isGuest) {
        setGuestAuthToken(null);
      }
      const errorData = await response.json().catch(() => ({ error: "Synthesis grid exception." }));
      if (response.status === 429 && errorData?.code !== 'QUOTA_EXCEEDED' && errorData?.code !== 'STREAM_QUOTA_EXCEEDED') {
        const waitSec = Math.min(30, Math.max(5, Number(errorData?.retryAfter || 15)));
        globalCooldownUntil = Date.now() + waitSec * 1000;
      }
      throw new StreamSynthesisError(parseAIError(errorData, response.status), errorData?.code, response.status);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new StreamSynthesisError('Empty response stream from server.', 'SYNTHESIS_FAILED', 500);
    }

    let fullContent = "";

    for await (const tokenChunk of parseSSEStream(reader)) {
      fullContent += tokenChunk;

      if (isRepeating(fullContent)) {
        throw new StreamSynthesisError("Repetitive token loop detected. Synthesis aborted cleanly.", 'GLITCH_GUARD');
      }

      yield tokenChunk;
    }

    if (!fullContent.trim()) {
      throw new StreamSynthesisError("No synthesis content was returned. Please retry.", 'SYNTHESIS_FAILED');
    }
  },

  async *generatePedagogicalToolStream(
    toolType: string,
    userInput: string,
    doc: { base64?: string; mimeType?: string; filePath?: string; id?: string },
    brain: NeuralBrain,
    user?: UserProfile,
    priorityDocumentId?: string,
    adaptiveContextOverride?: string,
    extraOptions?: {
      materials?: string;
      images?: Array<{ mimeType: string; data: string }>;
    }
  ) {
    const wait = this.checkCooldown();
    if (wait > 0) {
      throw new StreamSynthesisError(`System is cooling down. Retry in ${wait}s.`, 'RATE_LIMITED', 429);
    }

    const skipAdaptive = !user || user.isGuest || user.id.startsWith('guest_');
    const [baseAdaptiveContext, token] = await Promise.all([
      skipAdaptive ? Promise.resolve("") : adaptiveService.buildFullContext(user.id, toolType).catch(() => ""),
      this.getAuthToken(),
    ]);
    const adaptiveContext = adaptiveContextOverride
      ? `${baseAdaptiveContext}\n${adaptiveContextOverride}`
      : baseAdaptiveContext;

    if (!token) {
      throw new StreamSynthesisError("Active session not found. Please verify Guest Preview again or sign in.", 'UNAUTHORIZED', 401);
    }

    const response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({
        toolType,
        userInput,
        materials: extraOptions?.materials,
        images: extraOptions?.images,
        priorityDocumentId,
        adaptiveContext,
        history: []
      })
    });

    if (!response.ok) {
      if (response.status === 401 && user?.isGuest) {
        setGuestAuthToken(null);
      }
      const errorData = await response.json().catch(() => ({ error: "Synthesis grid exception." }));
      if (response.status === 429 && errorData?.code !== 'QUOTA_EXCEEDED' && errorData?.code !== 'STREAM_QUOTA_EXCEEDED') {
        const waitSec = Math.min(30, Math.max(5, Number(errorData?.retryAfter || 15)));
        globalCooldownUntil = Date.now() + waitSec * 1000;
      }
      throw new StreamSynthesisError(parseAIError(errorData, response.status), errorData?.code, response.status);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new StreamSynthesisError('Empty response stream from server.', 'SYNTHESIS_FAILED', 500);
    }

    let fullContent = "";

    for await (const tokenChunk of parseSSEStream(reader)) {
      fullContent += tokenChunk;

      if (isRepeating(fullContent)) {
        throw new StreamSynthesisError("Repetitive pattern detected. Synthesis aborted cleanly.", 'GLITCH_GUARD');
      }

      yield tokenChunk;
    }

    if (!fullContent.trim()) {
      throw new StreamSynthesisError("No synthesis content was returned. Please retry.", 'SYNTHESIS_FAILED');
    }
  }
};
