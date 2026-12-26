"use node";
import { v } from "convex/values";
import { internalAction } from "./_generated/server.js";
import { compare } from "../src/server/benchmark.ts";
import { researchAgent, type Choice } from "../src/server/researchAgent.ts";

export const run = internalAction({
  args: {
    model: v.union(v.literal("muse"), v.literal("llama"), v.literal("oss")),
  },
  returns: v.array(
    v.object({
      scenario: v.string(),
      status: v.string(),
      ms: v.number(),
      input: v.union(v.number(), v.null()),
      output: v.union(v.number(), v.null()),
    }),
  ),
  handler: async (_, { model }) => compare(model, process.env),
});

// Synthetic coverage only. This probe cannot contact a venue or read a room.
export const research = internalAction({
  args: {},
  returns: v.array(
    v.object({
      scenario: v.string(),
      reason: v.string(),
      calls: v.number(),
      elapsedMs: v.number(),
      sequence: v.array(v.string()),
      baselineCalls: v.number(),
      baselineCovered: v.boolean(),
    }),
  ),
  handler: async () => {
    const rows = [];
    for (const scenario of ["covered", "nearby", "widen", "alternate"]) {
      const simulate = () => {
        let available = scenario === "covered" ? 1 : 0;
        const groups = [
          { nearby: scenario === "alternate" ? 0 : 2, canWiden: true },
        ];
        if (scenario === "alternate")
          groups.push({ nearby: 2, canWiden: true });
        return {
          status: () => ({ available, needed: 1, groups }),
          current: async () => true,
          apply: async ({ move, group }: Choice) => {
            if (move === "inspectNearby") groups[group]!.nearby = 0;
            else groups[group]!.canWiden = false;
            if (
              scenario === "widen"
                ? move === "searchWider"
                : move === "inspectNearby" && group === groups.length - 1
            )
              available++;
          },
        };
      };
      const control = simulate();
      let baselineCalls = 0;
      for (const move of ["inspectNearby", "searchWider"] as const) {
        for (const [group, bucket] of control.status().groups.entries()) {
          if (
            !control.status().available &&
            (move === "inspectNearby" ? bucket.nearby : bucket.canWiden)
          ) {
            await control.apply({ move, group });
            baselineCalls++;
          }
        }
      }
      const { reason, choices, calls, elapsedMs } = await researchAgent(
        simulate(),
        process.env,
      );
      rows.push({
        scenario,
        reason,
        calls,
        elapsedMs,
        sequence: choices.map((c) => c.move + "-" + c.group),
        baselineCalls,
        baselineCovered: control.status().available > 0,
      });
      if (reason === "fallback" || reason === "unconfigured") break;
    }
    return rows;
  },
});
