import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const kvStore = new Map<string, any>();

vi.mock('../../lib/kv', () => ({
  kv: {
    get: vi.fn(async (key: string) => kvStore.get(key) ?? null),
    set: vi.fn(async (key: string, val: any) => {
      kvStore.set(key, val);
    }),
    incr: vi.fn(async (key: string) => {
      const next = (Number(kvStore.get(key)) || 0) + 1;
      kvStore.set(key, next);
      return next;
    }),
    delete: vi.fn(async (key: string) => {
      kvStore.delete(key);
    }),
  },
}));

vi.mock('../../lib/supabase', () => ({
  isSupabaseConfigured: vi.fn(() => false),
  supabase: {
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
    },
  },
  getSupabaseServerClient: vi.fn(() => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
    },
    from: vi.fn(() => ({
      insert: vi.fn(async () => ({ error: null })),
    })),
  })),
  getSupabaseAdminClient: vi.fn(() => ({
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: null, error: null }),
        }),
      }),
      update: () => ({
        eq: async () => ({ error: null }),
      }),
    })),
  })),
}));

import {
  extractTitleFromMarkdown,
  isValidShareId,
  sanitizeShareMetadata,
  stripInternalArtifactNoise,
} from './share-utils';
import { buildWhatsAppBrief, buildWhatsAppShareHref } from '../export/whatsapp-brief';
import { detectToolIntent, getToolDisplayName, isValidToolType } from '../ai/tool-router';
import { getFullPrompt } from '../ai/prompt-manager';
import { mintGuestToken } from '../auth/guest-token';

describe('Viral Features: Shareable Plan Links, WhatsApp Brief & Three-Tier Worksheets', () => {
  beforeEach(() => {
    kvStore.clear();
    vi.clearAllMocks();
    process.env.GUEST_TOKEN_SECRET = 'test-viral-features-secret-32-chars-min';
  });

  it('validates share IDs strictly and sanitizes PII out of metadata', () => {
    expect(isValidShareId('abc123def456')).toBe(true);
    expect(isValidShareId('bad')).toBe(false);
    expect(isValidShareId('../etc/passwd')).toBe(false);
    expect(isValidShareId('abc_123')).toBe(false);

    const sanitized = sanitizeShareMetadata({
      toolType: 'differentiated_worksheets',
      toolLabel: 'Three-Tier Worksheets',
      language: 'ur',
      sharedBy: 'teacher@school.edu',
      documentName: 'Sindh Grade 7\nMathematics',
    });

    expect(sanitized.language).toBe('ur');
    expect(sanitized.sharedBy).toBeUndefined();
    expect(sanitized.documentName).toBe('Sindh Grade 7 Mathematics');

    const stripped = stripInternalArtifactNoise(
      '# Fractions Lesson\n- Visual fraction bars\n\n--- Workflow Recommendation: neural_quiz | Check mastery ---'
    );
    expect(stripped).not.toContain('Workflow Recommendation');
    expect(extractTitleFromMarkdown(stripped, 'Fallback')).toBe('Fractions Lesson');
  });

  it('creates public share cards with guest token, tracks views & clones without leaking PII', async () => {
    const { POST: createShare } = await import('../../app/api/share/create/route');
    const { GET: getShare, POST: postShareAction } = await import('../../app/api/share/[shareId]/route');

    const unauthReq = new NextRequest('https://pedagogymaster.ai/api/share/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test', content: 'Content', contentType: 'master_plan' }),
    });
    const unauthRes = await createShare(unauthReq);
    expect(unauthRes.status).toBe(401);

    const { guestToken } = mintGuestToken();
    const createReq = new NextRequest('https://pedagogymaster.ai/api/share/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${guestToken}`,
      },
      body: JSON.stringify({
        title: 'Newton’s Second Law 5E Plan',
        content: '# Newton’s Second Law\n- Hands-on cart inquiry\n\n--- Workflow Recommendation: neural_quiz | Check ---',
        contentType: 'master_plan',
        metadata: {
          toolType: 'master_plan',
          toolLabel: 'Master Plan',
          language: 'en',
          sharedBy: 'private-email@example.com',
        },
      }),
    });

    const createRes = await createShare(createReq);
    expect(createRes.status).toBe(200);
    const createdJson = await createRes.json();
    expect(isValidShareId(createdJson.shareId)).toBe(true);
    expect(createdJson.url).toContain(`/s/${createdJson.shareId}`);

    // Reject invalid ID
    const badGet = await getShare(new NextRequest('https://pedagogymaster.ai/api/share/bad!'), {
      params: Promise.resolve({ shareId: 'bad!' }),
    });
    expect(badGet.status).toBe(400);

    // Fetch public share card -> increments views & strips Workflow Recommendation noise
    const okGet = await getShare(new NextRequest(createdJson.url), {
      params: Promise.resolve({ shareId: createdJson.shareId }),
    });
    expect(okGet.status).toBe(200);
    const cardJson = await okGet.json();
    expect(cardJson.card.viewCount).toBe(1);
    expect(cardJson.card.cloneCount).toBe(0);
    expect(cardJson.card.metadata.sharedBy).toBe('Guest Educator');
    expect(cardJson.card.user_id).toBeUndefined();
    expect(cardJson.card.content).not.toContain('Workflow Recommendation');

    // Clone action increments cloneCount
    const cloneRes = await postShareAction(
      new NextRequest(createdJson.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clone' }),
      }),
      { params: Promise.resolve({ shareId: createdJson.shareId }) }
    );
    expect(cloneRes.status).toBe(200);
    const cloneJson = await cloneRes.json();
    expect(cloneJson.cloneCount).toBe(1);
  });

  it('builds localized concise WhatsApp briefs in English, Urdu, and Sindhi', () => {
    const sampleMarkdown = `
# Photosynthesis & Cellular Energy
| Grade | Subject |
| :--- | :--- |
| Grade 7 | Science |

- Explain how chloroplasts capture sunlight to form glucose.
- Hands-on leaf starch test using safe materials.
- Exit ticket checks light-dependent vs. light-independent reactions.

--- Workflow Recommendation: fidelity_rubric | Assess lab report ---
`;

    const enBrief = buildWhatsAppBrief({
      markdown: sampleMarkdown,
      toolName: 'Master Plan',
      documentName: 'Sindh Grade 7 Science',
      language: 'en',
      shareUrl: 'https://pedagogymaster.ai/s/abc123def456',
    });
    expect(enBrief).toContain('*Pedagogy Master AI — Classroom Brief*');
    expect(enBrief).toContain('Photosynthesis & Cellular Energy');
    expect(enBrief).toContain('https://pedagogymaster.ai/s/abc123def456');
    expect(enBrief).not.toContain('Workflow Recommendation');
    expect(enBrief).not.toContain('| Grade | Subject |');
    expect(enBrief.length).toBeLessThanOrEqual(1500);

    const urBrief = buildWhatsAppBrief({
      markdown: '# ضیائی تالیف کا سبق\n- پودے سورج کی روشنی سے خوراک بناتے ہیں۔',
      toolName: 'ماسٹر پلان',
      language: 'ur',
    });
    expect(urBrief).toContain('تعلیمی خلاصہ');

    const sdBrief = buildWhatsAppBrief({
      markdown: '# فوٽو سنٿيسس سبق\n- ٻوٽا سج جي روشني سان کاڌو ٺاهيندا آهن.',
      toolName: 'ماسٽر پلان',
      language: 'sd',
    });
    expect(sdBrief).toContain('تدريسي خلاصو');

    const href = buildWhatsAppShareHref(enBrief);
    expect(href.startsWith('https://wa.me/?text=')).toBe(true);
  });

  it('routes differentiated worksheet queries and provides complete 3-tier prompt instructions', async () => {
    expect(isValidToolType('differentiated_worksheets')).toBe(true);
    expect(getToolDisplayName('differentiated_worksheets')).toBe('Three-Tier Worksheets');

    const route = detectToolIntent(
      'Create a three-tier differentiated worksheet for Grade 5 Fractions with remedial and extension handouts'
    );
    expect(route.tool).toBe('differentiated_worksheets');

    const prompt = await getFullPrompt('differentiated_worksheets', '', 'BASE');
    expect(prompt).toContain('TIER 1 WORKSHEET');
    expect(prompt).toContain('TIER 2 WORKSHEET');
    expect(prompt).toContain('TIER 3 WORKSHEET');
    expect(prompt).toContain('TEACHER ANSWER KEY');
  });
});
