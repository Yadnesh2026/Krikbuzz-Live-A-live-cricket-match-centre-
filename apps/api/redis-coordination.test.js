import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulatorLease } from './redis-coordination.js';

function createFakeRedis() {
  let now = 0;
  let lock = null;
  return {
    advance(ms) { now += ms; },
    async set(_key, value, options) {
      if (lock && lock.expiresAt > now) return null;
      lock = { value, expiresAt: now + options.PX };
      return 'OK';
    },
    async eval(_script, { arguments: [owner, ttl] }) {
      if (!lock || lock.expiresAt <= now || lock.value !== owner) {
        if (lock?.expiresAt <= now) lock = null;
        return 0;
      }
      lock.expiresAt = now + Number(ttl);
      return 1;
    },
  };
}

test('only one API instance owns the simulator lease and a follower takes over after expiry', async () => {
  const redis = createFakeRedis();
  const leader = createSimulatorLease(redis, 'api-a', { ttlMs: 10_000 });
  const follower = createSimulatorLease(redis, 'api-b', { ttlMs: 10_000 });

  assert.equal(await leader.renew(), true);
  assert.equal(await follower.renew(), false);
  redis.advance(10_001);
  assert.equal(await follower.renew(), true);
  assert.equal(await leader.renew(), false);
});

test('the lease owner can renew its lease to prevent an overlapping simulator', async () => {
  const redis = createFakeRedis();
  const leader = createSimulatorLease(redis, 'api-a', { ttlMs: 10_000 });
  const follower = createSimulatorLease(redis, 'api-b', { ttlMs: 10_000 });

  assert.equal(await leader.renew(), true);
  redis.advance(9_000);
  assert.equal(await leader.renew(), true);
  redis.advance(9_000);
  assert.equal(await follower.renew(), false);
});
