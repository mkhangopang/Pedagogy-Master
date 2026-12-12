import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '../../app/api/auth/guest-quick/route';
import {
  GUEST_QUICK_IP_DAILY_LIMIT,
  GUEST_SESSION_QUERY_LIMIT,
  verifyGuestToken,
  hashClientIp,
} from './guest-token';
import { kv } from '../kv';

describe('POST /api/auth/guest-quick (1-click frictionless guest entry)', () => {
  beforeEach(async () => {
    const dayKey = new Date().toISOString().slice(0, 10);
    const ipHash = hashClientIp('198.51.100.42');
    await kv.delete(`auth:guest_quick:v1:ip:${ipHash}:${dayKey}`);
    await kv.delete(`guest:quota:v1:ip:${ipHash}:${dayKey}`);
  });

  it('mints a signed guest token immediately with zero captcha for first-time visitors', async () => {
    const req = new NextRequest('http://localhost:3000/api/auth/guest-quick', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '198.51.100.42',
      },
      body: JSON.stringify({ hp: '' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(typeof json.guestToken).toBe('string');
    expect(json.guestToken.startsWith('pm_guest_')).toBe(true);
    expect(json.quota.limit).toBe(GUEST_SESSION_QUERY_LIMIT);

    const verified = verifyGuestToken(json.guestToken);
    expect(verified).not.toBeNull();
    expect(verified?.sub).toBe(json.guestId);
  });

  it('rejects honeypot submissions immediately', async () => {
    const req = new NextRequest('http://localhost:3000/api/auth/guest-quick', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': '198.51.100.42',
      },
      body: JSON.stringify({ hp: 'bot-trap-value' }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.requiresCaptcha).toBe(true);
  });

  it('requires CAPTCHA verification once daily IP quick-start limit is exceeded', async () => {
    const makeReq = () =>
      new NextRequest('http://localhost:3000/api/auth/guest-quick', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '198.51.100.42',
        },
        body: JSON.stringify({ hp: '' }),
      });

    for (let i = 0; i < GUEST_QUICK_IP_DAILY_LIMIT; i += 1) {
      const okRes = await POST(makeReq());
      expect(okRes.status).toBe(200);
    }

    const blockedRes = await POST(makeReq());
    expect(blockedRes.status).toBe(429);
    const json = await blockedRes.json();
    expect(json.requiresCaptcha).toBe(true);
  });
});
