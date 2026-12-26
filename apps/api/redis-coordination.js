const renewScript = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('pexpire', KEYS[1], ARGV[2])
end
return 0
`;

export function createSimulatorLease(redis, owner, { key = 'krikbuzz:demo:simulator:leader', ttlMs = 10_000 } = {}) {
  return {
    async renew() {
      const renewed = await redis.eval(renewScript, {
        keys: [key],
        arguments: [owner, String(ttlMs)],
      });
      if (Number(renewed) === 1) return true;
      return (await redis.set(key, owner, { NX: true, PX: ttlMs })) === 'OK';
    },
  };
}
