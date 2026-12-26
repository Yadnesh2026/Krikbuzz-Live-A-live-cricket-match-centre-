import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatRateLimitChecker } from './redis.js';

test('Upstash chat rate limiter reports allowed requests', async () => {
  const checker = createChatRateLimitChecker({
    async limit(userId) {
      assert.equal(userId, 'fan-1');
      return { success: true, reset: Date.now() };
    },
  });

  assert.deepEqual(await checker('fan-1'), { allowed: true, retryAfterMs: 0 });
});

test('Upstash chat rate limiter returns a positive retry delay when blocked', async () => {
  const checker = createChatRateLimitChecker({
    async limit() {
      return { success: false, reset: Date.now() + 5000 };
    },
  });

  const result = await checker('fan-1');
  assert.equal(result.allowed, false);
  assert.ok(result.retryAfterMs > 0 && result.retryAfterMs <= 5000);
});
