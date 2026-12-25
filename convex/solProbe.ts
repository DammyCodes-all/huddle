"use node";
import { v } from "convex/values";
import { internalAction } from "./_generated/server.js";
import { runProbe } from "../src/server/solProbe.ts";

export const check = internalAction({
  args: {},
  returns: v.object({
    firstTry: v.boolean(),
    recovered: v.boolean(),
    malformedRejected: v.boolean(),
    timeoutStopped: v.boolean(),
    retriesStopped: v.boolean(),
  }),
  handler: async () => {
    const ok = await runProbe("success");
    const retry = await runProbe("retry");
    const malformed = await runProbe("malformed");
    const timeout = await runProbe("timeout");
    const failed = await runProbe("unavailable");
    return {
      firstTry: ok.status === "ok" && ok.attempts === 1,
      recovered: retry.status === "ok" && retry.attempts === 2,
      malformedRejected:
        malformed.status === "unavailable" && malformed.attempts === 1,
      timeoutStopped:
        timeout.status === "unavailable" && timeout.attempts === 2,
      retriesStopped: failed.status === "unavailable" && failed.attempts === 2,
    };
  },
});
