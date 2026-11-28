import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { resolveApiKey } from '../env-server';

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
}

export class SynthesizerCore {
  private providers: Map<string, AIProvider>;
  private failedProviders: Map<string, { until: number; retries: number }>;

  private selectionIndices: Map<number, number> = new Map();

  constructor() {
    this.providers = this.initializeProviders();
    this.failedProviders = new Map();
    [1, 2, 3].forEach(t => this.selectionIndices.set(t, 0));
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
      enabled: true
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
      enabled: !!process.env.SAMBANOVA_API_KEY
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
      enabled: !!process.env.GROQ_API_KEY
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
      enabled: true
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
      enabled: !!process.env.GROQ_API_KEY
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
      enabled: !!process.env.CEREBRAS_API_KEY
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
      enabled: !!process.env.TOGETHER_API_KEY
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
      enabled: true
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
      enabled: true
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
      enabled: !!process.env.API_MISTRAL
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
      enabled: !!process.env.DEEPSEEK_API_KEY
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
      enabled: !!process.env.OPENROUTER_API_KEY
    });

    return providers;
  }

  public realignGrid() {
    this.failedProviders.clear();
    [1, 2, 3].forEach(t => this.selectionIndices.set(t, 0));
    console.log("⚡ [Grid] All nodes re-initialized for synthesis.");
  }

  public async *synthesizeStream(prompt: string, options: any = {}, _realigned = false): AsyncGenerator<string> {
    const now = Date.now();
    const history = options.history || [];
    const systemPrompt = options.systemPrompt || "You are a world-class pedagogy master.";
    const complexity = options.complexity || 2; 

    const targetTier = complexity >= 3 ? 1 : (complexity === 1 ? 3 : 2);
    const allEnabled = Array.from(this.providers.values()).filter(p => p.enabled);
    
    const candidates = allEnabled
      .filter(p => !this.failedProviders.has(p.id) || now > (this.failedProviders.get(p.id)?.until || 0))
      .sort((a, b) => {
        const scoreA = Math.abs(a.tier - targetTier);
        const scoreB = Math.abs(b.tier - targetTier);
        if (scoreA !== scoreB) return scoreA - scoreB;
        const idxA = allEnabled.indexOf(a);
        const idxB = allEnabled.indexOf(b);
        const offset = this.selectionIndices.get(a.tier) || 0;
        return ((idxA + offset) % allEnabled.length) - ((idxB + offset) % allEnabled.length);
      });

    if (candidates.length === 0 && !_realigned) {
      console.warn("⚠️ [Grid Stream] All nodes temporarily marked saturated. Emergency realignment initiated.");
      this.realignGrid();
      yield* this.synthesizeStream(prompt, options, true);
      return;
    }

    let hasAnyKey = false;
    for (const provider of candidates) {
      this.selectionIndices.set(provider.tier, (this.selectionIndices.get(provider.tier) || 0) + 1);

      try {
        let apiKey = (provider.apiKeyEnv === 'GEMINI_API_KEY' || provider.apiKeyEnv === 'API_KEY')
          ? resolveApiKey() 
          : process.env[provider.apiKeyEnv];
          
        if (!apiKey && provider.id.includes('groq')) {
          apiKey = process.env.GROQ_API_KEY || process.env.API_KEY;
        }

        if (!apiKey) continue;
        hasAnyKey = true;

        if (provider.endpoint === 'native') {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          const isGemini4 = provider.model.startsWith('gemini-4-');
          const feedbackStream = await ai.models.generateContentStream({
            model: provider.model,
            contents: [
              ...history.map((h: any) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] })),
              { role: 'user', parts: [{ text: prompt }] }
            ],
            config: { 
              systemInstruction: systemPrompt,
              ...(isGemini4 ? {} : { temperature: 0.1 }),
              maxOutputTokens: provider.maxTokens,
              thinkingConfig: provider.thinkingLevel ? { thinkingLevel: provider.thinkingLevel } : undefined
            }
          });
          for await (const chunk of feedbackStream) {
             if (chunk.text) yield chunk.text;
          }
          return;
        } else {
          const messages = [
            { role: 'system', content: systemPrompt },
            ...history.map((h: any) => ({ role: h.role, content: h.content })),
            { role: 'user', content: prompt }
          ];

          const res = await fetch(provider.endpoint, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: provider.model, messages, temperature: 0.1, stream: true })
          });
          if (!res.ok) throw new Error(`Node_Error_${res.status}`);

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
                    if (delta) yield String(delta);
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
              yield data.choices[0].message.content;
            }
          }
          return;
        }
      } catch (e: any) {
        const msg = e?.message || "Unknown error";
        const cooldown = msg.includes('429') ? 600000 : 60000;
        this.failedProviders.set(provider.id, { until: Date.now() + cooldown, retries: 0 });
        console.warn(`🔴 [Grid Stream] Node ${provider.name} saturated. Failover initiated. Error: ${msg}`);
      }
    }

    // Direct resilient fallback if all selected candidates fail
    console.warn("⚠️ [Grid Stream] Candidates exhausted. Attempting direct fallback synthesis.");
    try {
      const apiKey = resolveApiKey();
      if (apiKey) {
        hasAnyKey = true;
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const fallbackStream = await ai.models.generateContentStream({
          model: 'gemini-3.1-flash-lite',
          contents: [
            ...history.map((h: any) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] })),
            { role: 'user', parts: [{ text: prompt }] }
          ],
          config: {
            systemInstruction: systemPrompt,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          }
        });
        for await (const chunk of fallbackStream) {
          if (chunk.text) yield chunk.text;
        }
        return;
      }
      if (!hasAnyKey) {
        yield "⚠️ AI synthesis provider key is not configured on the server yet. Please configure GEMINI_API_KEY (or a fallback provider key) in your server environment.";
        return;
      }
    } catch (finalErr: any) {
      console.error("Critical AI generation error in emergency fallback:", finalErr);
      yield "⚠️ The pedagogical synthesis grid is temporarily experiencing high latency. Please submit your request once more.";
    }
  }

  public async synthesize(prompt: string, options: any = {}, _realigned = false): Promise<any> {
    const now = Date.now();
    const history = options.history || [];
    const systemPrompt = options.systemPrompt || "You are a world-class pedagogy master.";
    const complexity = options.complexity || 2; 

    const targetTier = complexity >= 3 ? 1 : (complexity === 1 ? 3 : 2);
    
    const allEnabled = Array.from(this.providers.values()).filter(p => p.enabled);
    
    const candidates = allEnabled
      .filter(p => !this.failedProviders.has(p.id) || now > (this.failedProviders.get(p.id)?.until || 0))
      .sort((a, b) => {
        const scoreA = Math.abs(a.tier - targetTier);
        const scoreB = Math.abs(b.tier - targetTier);
        if (scoreA !== scoreB) return scoreA - scoreB;
        
        const idxA = allEnabled.indexOf(a);
        const idxB = allEnabled.indexOf(b);
        const offset = this.selectionIndices.get(a.tier) || 0;
        return ((idxA + offset) % allEnabled.length) - ((idxB + offset) % allEnabled.length);
      });

    if (candidates.length === 0 && !_realigned) {
      console.warn("⚠️ [Grid] All nodes temporarily saturated. Emergency realignment.");
      this.realignGrid();
      return this.synthesize(prompt, options, true);
    }

    for (const provider of candidates) {
      this.selectionIndices.set(provider.tier, (this.selectionIndices.get(provider.tier) || 0) + 1);

      try {
        let apiKey = (provider.apiKeyEnv === 'GEMINI_API_KEY' || provider.apiKeyEnv === 'API_KEY')
          ? resolveApiKey() 
          : process.env[provider.apiKeyEnv];
          
        if (!apiKey && provider.id.includes('groq')) {
          apiKey = process.env.GROQ_API_KEY || process.env.API_KEY;
        }

        if (!apiKey) continue;

        if (provider.endpoint === 'native') {
          const ai = new GoogleGenAI({
            apiKey,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
          });
          const isGemini4 = provider.model.startsWith('gemini-4-');
          const res = await ai.models.generateContent({
            model: provider.model,
            contents: [
              ...history.map((h: any) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] })),
              { role: 'user', parts: [{ text: prompt }] }
            ],
            config: { 
              systemInstruction: systemPrompt,
              ...(isGemini4 ? {} : { temperature: 0.1 }),
              maxOutputTokens: provider.maxTokens,
              thinkingConfig: provider.thinkingLevel ? { thinkingLevel: provider.thinkingLevel } : undefined
            }
          });
          return { text: res.text, provider: provider.name };
        } else {
          const messages = [
            { role: 'system', content: systemPrompt },
            ...history.map((h: any) => ({ role: h.role, content: h.content })),
            { role: 'user', content: prompt }
          ];

          const res = await fetch(provider.endpoint, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: provider.model,
              messages,
              temperature: 0.1
            })
          });
          if (!res.ok) throw new Error(`Node_Error_${res.status}`);
          const data = await res.json();
          return { text: data.choices[0].message.content, provider: provider.name };
        }
      } catch (e: any) {
        const msg = e?.message || "Unknown error";
        const cooldown = msg.includes('429') ? 600000 : 60000;
        const currentFails = this.failedProviders.get(provider.id)?.retries || 0;
        this.failedProviders.set(provider.id, { until: Date.now() + cooldown, retries: currentFails + 1 });
        console.warn(`🔴 [Grid] Node ${provider.name} saturated. Failover initiated. Error: ${msg}`);
      }
    }

    // Direct resilient fallback
    try {
      const apiKey = resolveApiKey();
      if (apiKey) {
        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const res = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: [
            ...history.map((h: any) => ({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] })),
            { role: 'user', parts: [{ text: prompt }] }
          ],
          config: {
            systemInstruction: systemPrompt,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          }
        });
        return { text: res.text || '', provider: 'Gemini 3.1 Flash-Lite (Direct Fallback)' };
      }
    } catch (e: any) {
      console.error("Critical emergency synthesis error:", e);
    }
    throw new Error("AI Alert: Global Synthesis Failure. All engines saturated.");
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
}

let instance: SynthesizerCore | null = null;
export function getSynthesizer(): SynthesizerCore {
  if (!instance) instance = new SynthesizerCore();
  return instance;
}

export const synthesize = (prompt: string, options: any = {}) => getSynthesizer().synthesize(prompt, options);
export const synthesizeStream = (prompt: string, options: any = {}) => getSynthesizer().synthesizeStream(prompt, options);
