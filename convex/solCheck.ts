"use node";
import type { Preferences } from "../src/server/preferences.ts";
import { details } from "./details.ts";
import { action, internalAction } from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import { v } from "convex/values";
import { interpret, runTurn } from "../src/server/solTurn.ts";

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

// One consented message per request. No shared history, name, or prior answer
// is passed to the provider. Only the participant can confirm via guests.save.
export const suggest = action({
  args: {
    roomId: v.id("rooms"),
    session: v.string(),
    round: v.number(),
    message: v.string(),
    consent: v.literal(true),
  },
  returns: v.union(
    v.null(),
    v.object({
      details: v.optional(details),
      availability: v.union(v.null(), v.string()),
      amount: v.union(v.null(), v.number()),
      limit: v.union(
        v.literal("firm"),
        v.literal("approximate"),
        v.literal("flexible"),
        v.literal("unknown"),
      ),
      transportIncluded: v.union(v.null(), v.boolean()),
    }),
  ),
  handler: async (
    ctx,
    { message, consent, ...auth },
  ): Promise<Preferences | null> => {
    if (!consent || !message.trim() || message.length > 480) return null;
    const id: string | null = await ctx.runMutation(
      internal.guests.beginTurn,
      auth,
    );
    if (!id) return null;
    const draft = await interpret(message, process.env).catch(() => null);
    const accepted: boolean = await ctx.runMutation(
      internal.guests.finishTurn,
      { ...auth, id },
    );
    return accepted ? draft : null;
  },
});

import { transcribe, validClip, voiceEnabled } from "../src/server/voice.ts";

export const voice = action({
  args: {
    roomId: v.id("rooms"),
    session: v.string(),
    round: v.number(),
    consent: v.literal(true),
    audio: v.bytes(),
  },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { audio, consent, ...auth }): Promise<string | null> => {
    const key = process.env.ASSEMBLYAI_API_KEY;
    if (
      !consent ||
      !key ||
      !voiceEnabled(process.env.HUDDLE_VOICE_ENABLED) ||
      !validClip(audio)
    )
      return null;
    const id: string | null = await ctx.runMutation(internal.guests.beginTurn, {
      ...auth,
      voice: true,
    });
    if (!id) return null;
    const text = await transcribe(audio, key);
    return (await ctx.runMutation(internal.guests.finishTurn, {
      ...auth,
      id,
      voice: true,
    }))
      ? text
      : null;
  },
});
