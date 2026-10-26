import { test } from "node:test";
import assert from "node:assert/strict";

import { makeRateLimiter } from "./limits.js";

test("rate limiter allows max then blocks until the window resets", () => {
  const take = makeRateLimiter({ max: 2, windowMs: 1000 });

  assert.equal(take("a", 0), true);
  assert.equal(take("a", 1), true);
  assert.equal(take("a", 2), false);
  assert.equal(take("b", 2), true);
  assert.equal(take("a", 1000), true);
});
