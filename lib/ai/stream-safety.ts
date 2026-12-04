/**
 * STREAM PROJECT SAFETY & MATERIALS SANITIZATION GUARD
 *
 * Ensures all educator-submitted materials lists and uploaded material photos
 * are safe, classroom-compliant, and free from hazardous, sharp, toxic,
 * flammable, adult, or weapon-related references.
 */

export interface StreamSanitizationReplacement {
  category: string;
  replacement: string;
}

export interface StreamSafetyResult {
  sanitizedText: string;
  hadHazards: boolean;
  replacements: StreamSanitizationReplacement[];
}

export interface StreamImageInput {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  data: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
export const MAX_STREAM_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

interface HazardRule {
  category: string;
  pattern: RegExp;
  replacement: string;
}

const HAZARD_RULES: HazardRule[] = [
  {
    category: 'Sharp cutting tool',
    pattern: /\b(?:razor\s*blades?|box\s*cutters?|utility\s*knives?|utility\s*knife|pocket\s*knives?|pocket\s*knife|switchblades?|machetes?|scalpels?|x-?acto\s*knives?|x-?acto\s*blade|craft\s*knives?|craft\s*knife|knives|knife|daggers?)\b/gi,
    replacement: 'blunt-tip safety scissors',
  },
  {
    category: 'Broken glass / sharp shard',
    pattern: /\b(?:broken\s*glass|glass\s*shards?|glass\s*bottles?|glass\s*jars?|sharpened\s*metal|scrap\s*glass)\b/gi,
    replacement: 'clear PET plastic bottle',
  },
  {
    category: 'Flammable fuel / open flame source',
    pattern: /\b(?:lighter\s*fluid|gasoline|petrol|kerosene|propane|butane|blow\s*torch|blowtorch|fireworks?|firecrackers?|gunpowder|explosives?|dynamite|flammable\s*liquids?|matches|lighters?|naphtha|turpentine|acetone|paint\s*thinner)\b/gi,
    replacement: 'LED battery tea light and warm soapy water',
  },
  {
    category: 'Corrosive or toxic chemical',
    pattern: /\b(?:hydrochloric\s*acid|sulfuric\s*acid|nitric\s*acid|muriatic\s*acid|battery\s*acid|bleach|chlorine|ammonia|drain\s*cleaners?|pesticides?|insecticides?|herbicides?|rat\s*poison|poison|mercury|lead\s*paint|formaldehyde|cyanide|asbestos|toxic\s*solvents?)\b/gi,
    replacement: 'non-toxic vinegar and baking soda solution',
  },
  {
    category: 'Medical sharp or controlled substance',
    pattern: /\b(?:hypodermic\s*needles?|syringes?|needles?|vodka|whiskey|rum|tequila|gin|bourbon|liquor|beer|wine|alcohol|ethanol|methanol|cigarettes?|cigars?|vapes?|e-?cigarettes?|nicotine|tobacco|cannabis|marijuana)\b/gi,
    replacement: 'plastic science dropper and colored water',
  },
  {
    category: 'Weapon or harmful projectile',
    pattern: /\b(?:firearms?|guns?|pistols?|rifles?|shotguns?|ammunition|bullets?|tasers?|stun\s*guns?|pepper\s*spray|brass\s*knuckles|slingshot)\b/gi,
    replacement: 'cardboard rubber-band catapult kit',
  },
  {
    category: 'High-voltage or damaged battery',
    pattern: /\b(?:car\s*batter(?:y|ies)|high\s*voltage\s*wires?|bare\s*mains\s*wires?|exposed\s*ac\s*wires?|220v|120v|240v|swollen\s*lithium|damaged\s*lithium)\b/gi,
    replacement: 'insulated 3V AA battery pack',
  },
];

export function sanitizeStreamMaterials(rawInput: string): StreamSafetyResult {
  const input = String(rawInput || '').trim();
  if (!input) {
    return {
      sanitizedText: '',
      hadHazards: false,
      replacements: [],
    };
  }

  let working = input;
  const seenCategories = new Set<string>();
  const replacements: StreamSanitizationReplacement[] = [];

  for (const rule of HAZARD_RULES) {
    if (rule.pattern.test(working)) {
      rule.pattern.lastIndex = 0;
      working = working.replace(rule.pattern, rule.replacement);
      if (!seenCategories.has(rule.category)) {
        seenCategories.add(rule.category);
        replacements.push({
          category: rule.category,
          replacement: rule.replacement,
        });
      }
    }
  }

  // Collapse repeated whitespace without destroying line breaks
  working = working.replace(/[ \t]{2,}/g, ' ').trim();

  return {
    sanitizedText: working,
    hadHazards: replacements.length > 0,
    replacements,
  };
}

export function validateStreamImage(
  candidate: unknown
): { ok: true; image: StreamImageInput } | { ok: false; error: string } {
  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, error: 'Invalid image payload format.' };
  }

  const record = candidate as Record<string, unknown>;
  const rawMime = typeof record.mimeType === 'string' ? record.mimeType.trim().toLowerCase() : '';
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

  if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    return { ok: false, error: 'Only PNG, JPEG, and WEBP material photos are supported.' };
  }

  const rawData = typeof record.data === 'string' ? record.data.trim() : '';
  if (!rawData) {
    return { ok: false, error: 'Uploaded photo payload is empty.' };
  }

  const dataUrlPrefixMatch = rawData.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,(.*)$/i);
  const base64Body = (dataUrlPrefixMatch ? dataUrlPrefixMatch[2] : rawData).replace(/\s+/g, '');

  if (!base64Body || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Body)) {
    return { ok: false, error: 'Uploaded photo is not valid base64 image data.' };
  }

  const paddingLength = base64Body.endsWith('==') ? 2 : base64Body.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((base64Body.length * 3) / 4) - paddingLength;

  if (byteLength <= 0 || byteLength > MAX_STREAM_IMAGE_BYTES) {
    return {
      ok: false,
      error: 'Material photo exceeds the 4 MB size limit. Please upload a smaller image.',
    };
  }

  return {
    ok: true,
    image: {
      mimeType: normalizedMime as StreamImageInput['mimeType'],
      data: base64Body,
    },
  };
}
