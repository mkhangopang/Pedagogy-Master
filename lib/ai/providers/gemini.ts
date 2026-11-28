import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { resolveApiKey } from "../../env-server";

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
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not configured (server-side only)');
  }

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
  const executeWithModel = async (modelName: string, level: ThinkingLevel) => {
    const contents: any[] = [];
    history.slice(-4).forEach(h => {
      contents.push({ role: h.role === 'user' ? 'user' : 'model', parts: [{ text: h.content }] });
    });

    const parts: any[] = [];
    if (docParts && docParts.length > 0) {
      docParts.forEach(p => { if (p.inlineData) parts.push(p); });
    }
    parts.push({ text: fullPrompt });
    contents.push({ role: 'user', parts });

    return await ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction: systemInstruction || "You are a world-class pedagogy master.",
        maxOutputTokens: 8192,
        thinkingConfig: {
          thinkingLevel: level,
        }
      }
    });
  };

  const isComplex = fullPrompt.includes('LESSON PLAN') || fullPrompt.includes('CURRICULUM') || fullPrompt.length > 5000;
  const response = await executeWithModel(
    'gemini-4-hydrogen',
    isComplex ? ThinkingLevel.HIGH : ThinkingLevel.LOW
  );
  return { text: response.text || "Synthesis complete.", groundingMetadata: response.candidates?.[0]?.groundingMetadata };
}