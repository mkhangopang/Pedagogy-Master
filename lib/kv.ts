/**
 * NEURAL KV INTERFACE (v2.1)
 * Unified storage for Rate Limits, Presence & Caching.
 * Uses Upstash REST JSON commands (POST body) with timeout, circuit-breaker,
 * and automatic L1/fallback in-memory storage.
 */
const globalForKv = globalThis as typeof globalThis & {
  __pmKvMemory?: Map<string, { value: any; expiry: number }>;
  __pmKvLeases?: Set<string>;
};

const REDIS_TIMEOUT_MS = 2500;
const REDIS_COOLDOWN_MS = 60_000;
const REDIS_AUTH_COOLDOWN_MS = 10 * 60_000;

export class KVStore {
  private memory =
    globalForKv.__pmKvMemory ??
    (globalForKv.__pmKvMemory = new Map<string, { value: any; expiry: number }>());
  private leases =
    globalForKv.__pmKvLeases ?? (globalForKv.__pmKvLeases = new Set<string>());
  private redisCooldownUntil = 0;
  private lastCooldownWarnAt = 0;

  private getRedisConfig(): { url: string; token: string } | null {
    const rawUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
    const rawToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim().replace(/^["']|["']$/g, '');
    if (!rawUrl || !rawToken) return null;
    if (!/^https?:\/\/.+/i.test(rawUrl)) return null;
    return { url: rawUrl, token: rawToken };
  }

  private isRedisActive(): boolean {
    if (!this.getRedisConfig()) return false;
    return Date.now() >= this.redisCooldownUntil;
  }

  private tripCircuitBreaker(reason: string, isPermanentAuthOrConfig = false): void {
    const now = Date.now();
    const cooldown = isPermanentAuthOrConfig ? REDIS_AUTH_COOLDOWN_MS : REDIS_COOLDOWN_MS;
    this.redisCooldownUntil = now + cooldown;
    if (now - this.lastCooldownWarnAt > cooldown) {
      this.lastCooldownWarnAt = now;
      console.warn(
        `⚠️ [KV] Upstash Redis unavailable (${reason}). Using in-memory fallback for ${Math.round(cooldown / 1000)}s.`
      );
    }
  }

  private async runRedisCommand(command: (string | number)[]): Promise<any> {
    const cfg = this.getRedisConfig();
    if (!cfg) {
      throw new Error('Redis not configured');
    }

    const res = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      const isAuthOrConfig = res.status === 401 || res.status === 403 || res.status === 404;
      this.tripCircuitBreaker(`HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 80)}` : ''}`, isAuthOrConfig);
      throw new Error(`Redis HTTP ${res.status}`);
    }

    const data = await res.json();
    if (data && typeof data === 'object' && typeof data.error === 'string' && data.error) {
      const lower = data.error.toLowerCase();
      const isAuthOrLimit = lower.includes('wrongpass') || lower.includes('unauthorized') || lower.includes('max daily');
      this.tripCircuitBreaker(data.error.slice(0, 100), isAuthOrLimit);
      throw new Error(data.error);
    }

    return data?.result ?? null;
  }

  private setMemory(key: string, value: any, ttlSeconds: number): void {
    const safeTtl = Math.max(1, Number.isFinite(ttlSeconds) ? ttlSeconds : 3600);
    this.memory.set(key, {
      value,
      expiry: Date.now() + safeTtl * 1000,
    });

    if (this.memory.size > 2000) {
      const first = this.memory.keys().next().value;
      if (first) this.memory.delete(first);
    }
  }

  /**
   * Acquire a temporary lease (lock) on a key to prevent redundant AI calls.
   */
  async acquireLease(key: string, timeoutMs: number = 5000): Promise<boolean> {
    if (this.leases.has(key)) return false;
    this.leases.add(key);
    setTimeout(() => this.leases.delete(key), timeoutMs);
    return true;
  }

  async releaseLease(key: string): Promise<void> {
    this.leases.delete(key);
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.isRedisActive()) {
      try {
        const raw = await this.runRedisCommand(['GET', key]);
        if (raw === null || raw === undefined) return null;
        if (typeof raw === 'string') {
          try {
            return JSON.parse(raw) as T;
          } catch {
            return raw as unknown as T;
          }
        }
        return raw as T;
      } catch (e: any) {
        if (Date.now() < this.redisCooldownUntil) {
          // Circuit breaker already logged once; quietly fall through to memory
        } else {
          this.tripCircuitBreaker(e?.message || 'Fetch error');
        }
      }
    }

    const entry = this.memory.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
      this.memory.delete(key);
      return null;
    }
    return entry.value as T;
  }

  async set(key: string, value: any, ttlSeconds: number = 3600): Promise<void> {
    const safeTtl = Math.max(1, Math.round(Number.isFinite(ttlSeconds) ? ttlSeconds : 3600));
    this.setMemory(key, value, safeTtl);

    if (this.isRedisActive()) {
      try {
        const serialized = JSON.stringify(value);
        await this.runRedisCommand(['SET', key, serialized, 'EX', safeTtl]);
      } catch (e: any) {
        if (Date.now() >= this.redisCooldownUntil) {
          this.tripCircuitBreaker(e?.message || 'Set error');
        }
      }
    }
  }

  async incr(key: string, ttlSeconds: number = 86400): Promise<number> {
    const safeTtl = Math.max(1, Math.round(Number.isFinite(ttlSeconds) ? ttlSeconds : 86400));

    if (this.isRedisActive()) {
      try {
        const next = await this.runRedisCommand(['INCR', key]);
        if (typeof next === 'number') {
          if (next === 1) {
            await this.runRedisCommand(['EXPIRE', key, safeTtl]).catch(() => {});
          }
          this.setMemory(key, next, safeTtl);
          return next;
        }
      } catch (e: any) {
        if (Date.now() >= this.redisCooldownUntil) {
          this.tripCircuitBreaker(e?.message || 'Incr error');
        }
      }
    }

    const entry = this.memory.get(key);
    const current =
      entry && Date.now() <= entry.expiry && typeof entry.value === 'number'
        ? entry.value
        : 0;
    const next = current + 1;
    this.setMemory(key, next, safeTtl);
    return next;
  }

  async delete(key: string): Promise<void> {
    this.memory.delete(key);
    if (this.isRedisActive()) {
      try {
        await this.runRedisCommand(['DEL', key]);
      } catch (e: any) {
        if (Date.now() >= this.redisCooldownUntil) {
          this.tripCircuitBreaker(e?.message || 'Delete error');
        }
      }
    }
  }
}

export const kv = new KVStore();
