import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';

export function createChatRateLimitChecker(rateLimiter) {
  return async (userId) => {
    const result = await rateLimiter.limit(String(userId));
    return {
      allowed: result.success,
      retryAfterMs: result.success ? 0 : Math.max(1, Number(result.reset) - Date.now()),
    };
  };
}

const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
if (Boolean(url) !== Boolean(token)) {
  throw new Error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be configured together');
}

export const redis = url ? new Redis({ url, token }) : null;
export const upstashChatRateLimiter = redis
  ? createChatRateLimitChecker(new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, '10 s'),
    prefix: 'krikbuzz:chat',
  }))
  : null;
