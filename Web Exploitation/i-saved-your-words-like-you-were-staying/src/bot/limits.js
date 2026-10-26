export function makeRateLimiter({ max = 8, windowMs = 60000 } = {}) {
  const hits = new Map();

  return function take(key, now = Date.now()) {
    const entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      hits.set(key, { count: 1, reset: now + windowMs });

      if (hits.size > 10000) {
        for (const [k, v] of hits) {
          if (v.reset <= now) {
            hits.delete(k);
          }
        }
      }

      return true;
    }

    return ++entry.count <= max;
  };
}
