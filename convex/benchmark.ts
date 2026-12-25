"use node";
import { v } from "convex/values";
import { internalAction } from "./_generated/server.js";
import { compare } from "../src/server/benchmark.ts";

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
