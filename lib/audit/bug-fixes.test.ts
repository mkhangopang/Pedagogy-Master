import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import sitemap from '../../app/sitemap';
import robots from '../../app/robots';
import { parseAuthHashParams } from '../auth/hash-params';
import { isRepeating, setGuestAuthToken, getGuestAuthToken } from '../../services/geminiService';

describe('Bug-Fix Regressions', () => {
  describe('SEO sitemap & Vercel preview robots protection', () => {
    const origVercelEnv = process.env.VERCEL_ENV;

    afterEach(() => {
      if (origVercelEnv === undefined) delete process.env.VERCEL_ENV;
      else process.env.VERCEL_ENV = origVercelEnv;
    });

    it('publishes landing, sample library, guides hub, and all guide pages in sitemap', () => {
      const entries = sitemap();
      const urls = entries.map((e) => e.url);
      expect(urls.some((u) => u.endsWith('/samples'))).toBe(true);
      expect(urls.some((u) => u.endsWith('/guides'))).toBe(true);
      expect(urls.some((u) => u.endsWith('/guides/5e-lesson-plan-urdu'))).toBe(true);
      expect(urls.some((u) => u.endsWith('/guides/map-lesson-to-slo'))).toBe(true);
    });

    it('disallows all crawling on Vercel preview deployments and allows public pages in production', () => {
      process.env.VERCEL_ENV = 'preview';
      const previewRules = robots();
      expect(Array.isArray(previewRules.rules) ? previewRules.rules[0].disallow : previewRules.rules.disallow).toBe('/');

      process.env.VERCEL_ENV = 'production';
      const prodRules = robots();
      expect(prodRules.sitemap).toContain('/sitemap.xml');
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
