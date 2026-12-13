import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getOgShare } from '../../app/api/og/share/route';
import { parseAuthHashParams } from '../auth/hash-params';
import { isRepeating, setGuestAuthToken, getGuestAuthToken } from '../../services/geminiService';

describe('Bug-Fix Regressions', () => {
  describe('/api/og/share SVG OpenGraph route', () => {
    it('returns a valid 200 SVG image with escaped XML content', async () => {
      const req = new NextRequest(
        'http://localhost:3000/api/og/share?title=Grade+5+Fractions+%3Cscript%3Ealert(1)%3C/script%3E&tool=Master+Plan&doc=Sindh+Math+%26+SLO'
      );
      const res = await getOgShare(req);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('image/svg+xml');
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');

      const body = await res.text();
      expect(body).toContain('<svg');
      expect(body).toContain('PEDAGOGY MASTER AI');
      expect(body).toContain('MASTER PLAN');
      expect(body).toContain('Sindh Math &amp; SLO');
      expect(body).not.toContain('<script>');
      expect(body).toContain('&lt;script&gt;');
    });

    it('falls back cleanly when query parameters are missing', async () => {
      const req = new NextRequest('http://localhost:3000/api/og/share');
      const res = await getOgShare(req);
      expect(res.status).toBe(200);
      const body = await res.text();
      expect(body).toContain('Standards-Aligned Lesson Artifact');
    });
  });

  describe('parseAuthHashParams OAuth & recovery hash decoder', () => {
    it('decodes percent-encoded access_token, refresh_token, type, and error_description', () => {
      const rawToken = 'eyJhbGci+test/token==';
      const rawRefresh = 'ref+123/456=';
      const hash = `#access_token=${encodeURIComponent(rawToken)}&refresh_token=${encodeURIComponent(rawRefresh)}&type=recovery&error_description=Link+has+expired`;

      const parsed = parseAuthHashParams(hash);
      expect(parsed.accessToken).toBe(rawToken);
      expect(parsed.refreshToken).toBe(rawRefresh);
      expect(parsed.type).toBe('recovery');
      expect(parsed.errorDescription).toBe('Link has expired');
    });

    it('returns nulls cleanly on empty or malformed hash fragments', () => {
      expect(parseAuthHashParams('')).toEqual({
        accessToken: null,
        refreshToken: null,
        type: null,
        error: null,
        errorDescription: null,
      });
      expect(() => parseAuthHashParams('#error_description=%E0%A4%A')).not.toThrow();
    });
  });

  describe('geminiService glitch guard & guest token expiry', () => {
    beforeEach(() => {
      setGuestAuthToken(null);
    });

    it('does NOT abort on long Markdown table dividers or horizontal rules', () => {
      const markdownTable =
        '| Criteria | Emerging | Proficient | Exemplary |\n' +
        '|--------------------------------------------------|------------------|------------------|------------------|';
      expect(isRepeating(markdownTable)).toBe(false);
      expect(isRepeating('============================================================')).toBe(false);
      expect(isRepeating('------------------------------------------------------------')).toBe(false);
    });

    it('still catches genuine runaway repetitive token loops', () => {
      expect(isRepeating('a'.repeat(55))).toBe(true);
      expect(isRepeating('ab'.repeat(30))).toBe(true);
      expect(isRepeating('Normal lesson plan content with objectives and rubric.')).toBe(false);
    });

    it('drops expired in-memory guest tokens automatically', () => {
      setGuestAuthToken('expired-token', Date.now() - 1000);
      expect(getGuestAuthToken()).toBeNull();

      setGuestAuthToken('valid-token', Date.now() + 60_000);
      expect(getGuestAuthToken()).toBe('valid-token');
    });
  });
});
