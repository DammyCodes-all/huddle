import test from "node:test";
import assert from "node:assert/strict";
import { publicProgress } from "../convex/progress.ts";
test("room projection returns only batched totals", () => {
  const snapshot = {
    ready: 4,
    total: 6,
    budget: 10000,
    origin: "sample",
    votes: [1],
    members: ["sample"],
  };
  assert.deepEqual(publicProgress(snapshot), { ready: 4, total: 6 });
});
test("reject impossible progress", () => {
  for (const [ready, total] of [
    [-1, 2],
    [3, 2],
    [1, 13],
    [0.5, 3],
    [0, 0],
  ] as const)
    assert.throws(() => publicProgress({ ready, total }), RangeError);
});
