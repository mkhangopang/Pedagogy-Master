import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { getAllGeminiKeys, resolveApiKey } from "../../env-server";
import { buildGeminiContents } from "../synthesizer-core";

/**
 * NEURAL GEMINI ADAPTER
 * Optimized for Recursive Synthesis and Massive Multi-Grade Curriculum Artifacts.
 */
export async function callGemini(
  fullPrompt: string, 
  history: any[], 
  systemInstruction: string, 
  _hasDocuments: boolean = false,
  docParts: any[] = [],
  forceImageModel: boolean = false
): Promise<{ text?: string; imageUrl?: string; groundingMetadata?: any }> {
  const configuredKeys = getAllGeminiKeys();
  const keys = configuredKeys.length > 0 ? configuredKeys : (resolveApiKey() ? [resolveApiKey()] : []);
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY not configured (server-side only)');
  }

  let lastError: any = null;

  for (const apiKey of keys) {
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      // 1. Vision Node
      if (forceImageModel || systemInstruction.includes('IMAGE_GENERATION_MODE')) {
        const response = await ai.models.generateContent({
          model: 'gemini-3.1-flash-lite-image',
          contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
          config: { imageConfig: { aspectRatio: "1:1" } }
        });
        const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
        if (part?.inlineData) return { imageUrl: `data:image/png;base64,${part.inlineData.data}`, text: "Visual synthesis complete." };
        throw new Error("Vision node failed.");
      }

      // 2. Reasoning Node with ThinkingLevel scaling
      const inlineImages = Array.isArray(docParts)
        ? docParts
            .filter((p) => p?.inlineData?.mimeType && p?.inlineData?.data)
            .map((p) => ({ mimeType: p.inlineData.mimeType, data: p.inlineData.data }))
        : undefined;

      const isComplex = fullPrompt.includes('LESSON PLAN') || fullPrompt.includes('CURRICULUM') || fullPrompt.length > 5000;
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: buildGeminiContents(fullPrompt, history.slice(-4), inlineImages),
        config: {
          systemInstruction: systemInstruction || "You are a world-class pedagogy master.",
          maxOutputTokens: 8192,
          thinkingConfig: {
            thinkingLevel: isComplex ? ThinkingLevel.HIGH : ThinkingLevel.LOW,
          }
        }
      });

      return {
        text: response.text || "Synthesis complete.",
        groundingMetadata: response.candidates?.[0]?.groundingMetadata,
      };
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '').toLowerCase();
      const isKeyRetryable =
        msg.includes('429') ||
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('resource_exhausted') ||
        msg.includes('api_key_invalid') ||
        msg.includes('permission_denied');
      if (!isKeyRetryable) {
        throw err;
      }
    }
  }

  throw lastError || new Error('All configured Gemini API keys failed.');
}