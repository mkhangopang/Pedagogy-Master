import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { KVStore } from './kv';

describe('KVStore Upstash REST JSON protocol & resilient memory fallback', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it('sends Upstash commands via POST JSON body so slashes, JSON, and Unicode never break URLs', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://demo-redis.upstash.io/';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'secret_token_123';

    const store = new KVStore();
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init: any) => {
      const cmd = JSON.parse(init.body);
      if (cmd[0] === 'SET') {
        return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
      }
      if (cmd[0] === 'GET') {
        return new Response(
          JSON.stringify({
            result: JSON.stringify({ path: 'a/b?c=1#hash', urdu: 'سبق کا منصوبہ', count: 0 }),
          }),
          { status: 200 }
        );
      }
      if (cmd[0] === 'INCR') {
        return new Response(JSON.stringify({ result: 1 }), { status: 200 });
      }
      return new Response(JSON.stringify({ result: 1 }), { status: 200 });
    });
    global.fetch = fetchMock as any;

    await store.set('share:card:abc', { path: 'a/b?c=1#hash', urdu: 'سبق کا منصوبہ', count: 0 }, 300);
    const got = await store.get<{ path: string; urdu: string; count: number }>('share:card:abc');
    const incrVal = await store.incr('quota:user:1', 86400);

    expect(got).toEqual({ path: 'a/b?c=1#hash', urdu: 'سبق کا منصوبہ', count: 0 });
    expect(incrVal).toBe(1);

    // Ensure URL was stripped of trailing slash and payloads went into POST JSON body
    expect(fetchMock).toHaveBeenCalledWith(
      'https://demo-redis.upstash.io',
      expect.objectContaining({ method: 'POST' })
    );
    const commands = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body)[0]);
    expect(commands).toEqual(['SET', 'GET', 'INCR', 'EXPIRE']);
  });

  it('falls back cleanly to memory and trips circuit breaker when Redis fails or returns 401', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://bad-redis.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'expired_token';

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }));
    global.fetch = fetchMock as any;

    const store = new KVStore();
    await store.set('test:fallback:key', { ok: true }, 120);
    const val = await store.get<{ ok: boolean }>('test:fallback:key');
    const count1 = await store.incr('test:fallback:counter', 120);
    const count2 = await store.incr('test:fallback:counter', 120);
    await store.delete('test:fallback:key');
    const afterDelete = await store.get('test:fallback:key');

    expect(val).toEqual({ ok: true });
    expect(count1).toBe(1);
    expect(count2).toBe(2);
    expect(afterDelete).toBeNull();
    // Circuit breaker trips on first 401 so subsequent calls don't keep hitting broken Redis or spamming logs
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });
});
