const buckets = globalThis.__afterimageRateBuckets ?? new Map();
globalThis.__afterimageRateBuckets = buckets;

const GLOBAL_KEY = "__instance__";
const GLOBAL_WINDOW_MS = 60_000;
const GLOBAL_LIMIT = 300;
const MAX_KEYS = 4096;

let lastSweep = 0;

function compact(list, now, windowMs) {
  let drop = 0;
  while (drop < list.length && now - list[drop] >= windowMs) drop += 1;
  if (drop > 0) list.splice(0, drop);
  return list;
}

function bucketFor(key, now, windowMs) {
  const list = buckets.get(key) ?? [];
  compact(list, now, windowMs);
  return list;
}

function sweep(now) {
  for (const [key, list] of buckets) {
    compact(list, now, GLOBAL_WINDOW_MS);
    if (list.length === 0) buckets.delete(key);
  }
  if (buckets.size > MAX_KEYS) {
    const oldestFirst = [...buckets.entries()].sort(
      (a, b) => a[1][a[1].length - 1] - b[1][b[1].length - 1],
    );
    for (const [key] of oldestFirst.slice(0, buckets.size - MAX_KEYS)) {
      buckets.delete(key);
    }
  }
  lastSweep = now;
}

export function allowRequest(key, limit, windowMs) {
  const now = Date.now();
  if (now - lastSweep >= GLOBAL_WINDOW_MS) sweep(now);

  const local = bucketFor(key, now, windowMs);
  const global = bucketFor(GLOBAL_KEY, now, GLOBAL_WINDOW_MS);
  const blocked = local.length >= limit || global.length >= GLOBAL_LIMIT;

  if (!blocked) {
    local.push(now);
    global.push(now);
  }
  buckets.set(key, local);
  buckets.set(GLOBAL_KEY, global);
  return !blocked;
}
