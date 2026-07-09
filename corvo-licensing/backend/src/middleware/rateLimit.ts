import { Request, Response, NextFunction } from "express";
import { getRedisClient } from "../config/redis";
import { env } from "../config/env";
import { RateLimitError } from "../utils/errors";

interface RateLimitStore {
  increment(key: string, windowMs: number): Promise<{ total: number; resetTime: number }>;
  decrement(key: string): Promise<void>;
}

class MemoryStore implements RateLimitStore {
  private store = new Map<string, { count: number; resetTime: number }>();

  async increment(key: string, windowMs: number) {
    const now = Date.now();
    const entry = this.store.get(key);
    if (!entry || now > entry.resetTime) {
      const newEntry = { count: 1, resetTime: now + windowMs };
      this.store.set(key, newEntry);
      return { total: 1, resetTime: newEntry.resetTime };
    }
    entry.count++;
    return { total: entry.count, resetTime: entry.resetTime };
  }

  async decrement(key: string) {
    const entry = this.store.get(key);
    if (entry && entry.count > 0) entry.count--;
  }
}

let redisStore: RateLimitStore | null = null;
const memoryStore = new MemoryStore();

async function getStore(): Promise<RateLimitStore> {
  if (redisStore) return redisStore;
  const redis = await getRedisClient();
  if (redis) {
    redisStore = {
      async increment(key, windowMs) {
        const now = Date.now();
        const keyPrefix = `ratelimit:${key}`;
        const count = await redis.incr(keyPrefix);
        if (count === 1) await redis.pexpire(keyPrefix, windowMs);
        const ttl = await redis.pttl(keyPrefix);
        return { total: count, resetTime: now + (ttl > 0 ? ttl : windowMs) };
      },
      async decrement(key) {
        await redis.decr(`ratelimit:${key}`);
      },
    };
    return redisStore;
  }
  return memoryStore;
}

export function rateLimit(options: {
  windowMs?: number;
  max?: number;
  keyGenerator?: (req: Request) => string;
  skip?: (req: Request) => boolean;
} = {}) {
  const windowMs = options.windowMs || env.RATE_LIMIT_WINDOW_MS;
  const max = options.max || env.RATE_LIMIT_MAX_REQUESTS;
  const keyGenerator = options.keyGenerator || ((req) => req.ip || "unknown");
  const skip = options.skip || (() => false);

  return async (req: Request, res: Response, next: NextFunction) => {
    if (skip(req)) return next();

    const store = await getStore();
    const key = keyGenerator(req);
    const { total, resetTime } = await store.increment(key, windowMs);

    res.setHeader("X-RateLimit-Limit", max.toString());
    res.setHeader("X-RateLimit-Remaining", Math.max(0, max - total).toString());
    res.setHeader("X-RateLimit-Reset", new Date(resetTime).toISOString());

    if (total > max) {
      await store.decrement(key);
      throw new RateLimitError();
    }

    next();
  };
}