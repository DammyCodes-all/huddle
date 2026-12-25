"use node";
import { internalAction } from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import { v } from "convex/values";
import { runTurn } from "../src/server/solTurn.ts";

// Internal, fixed examples only. No client-supplied text or membership identifiers.
const samples = {
  sample: v.union(
    v.literal("missing"),
    v.literal("firm"),
    v.literal("flexible"),
    v.literal("correction"),
  ),
};
const output = v.union(
  v.object({ status: v.literal("typed"), attempts: v.number() }),
  v.object({
    status: v.literal("draft"),
    attempts: v.number(),
    model: v.string(),
    ask: v.string(),
    reply: v.string(),
    wording: v.string(),
    draft: v.object({
      day: v.string(),
      period: v.string(),
      amount: v.union(v.null(), v.number()),
      limit: v.string(),
      transportIncluded: v.union(v.null(), v.boolean()),
    }),
  }),
);
export const check = internalAction({
  args: samples,
  returns: output,
  handler: async (_, { sample }) => runTurn(sample, process.env),
});

// Guarded development path. Only a fixed fixture crosses the provider boundary.
export const guarded = internalAction({
  args: {
    ...samples,
    roomId: v.id("rooms"),
    session: v.string(),
    round: v.number(),
    version: v.number(),
  },
  returns: v.union(output, v.null()),
  handler: async (
    ctx,
    { sample, version, ...auth },
  ): Promise<Awaited<ReturnType<typeof runTurn>> | null> => {
    const id: string | null = await ctx.runMutation(internal.guests.beginTurn, {
      ...auth,
      version,
    });
    if (!id) return null;
    const result = await runTurn(sample, process.env);
    const accepted: boolean = await ctx.runMutation(
      internal.guests.finishTurn,
      { ...auth, id },
    );
    return accepted ? result : null;
  },
});
