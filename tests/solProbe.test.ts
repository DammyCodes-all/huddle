import assert from "node:assert/strict";
import { test } from "node:test";
import { convexTest } from "convex-test";
import { internal } from "../convex/_generated/api.js";
import schema from "../convex/schema.ts";
import { runProbe } from "../src/server/solProbe.ts";

test("internal Mastra diagnostic returns only pass flags", async () => {
  const t = convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api.js"),
    "./solProbe.ts": () => import("../convex/solProbe.ts"),
  });
  assert.deepEqual(await t.action(internal.solProbe.check, {}), {
    firstTry: true,
    recovered: true,
    malformedRejected: true,
    timeoutStopped: true,
    retriesStopped: true,
  });
});

test("a recovered lookup validates the same quote as a clean run", async () => {
  const [first, recovered] = await Promise.all([
    runProbe("success"),
    runProbe("retry"),
  ]);
  const quote = {
    currency: "NGN",
    totalNaira: 12500,
    includesReturnTrip: true,
  };
  assert.deepEqual(first, { status: "ok", attempts: 1, quote });
  assert.deepEqual(recovered, { status: "ok", attempts: 2, quote });
});

test("malformed results and tool errors never surface the private marker", async () => {
  assert.deepEqual(await runProbe("malformed"), {
    status: "unavailable",
    attempts: 1,
  });
  assert.deepEqual(await runProbe("unavailable"), {
    status: "unavailable",
    attempts: 2,
  });
});
