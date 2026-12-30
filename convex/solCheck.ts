"use node";
import { messageLimit } from "../src/solLimits.ts";
import { action, internalAction } from "./_generated/server.js";
import { internal } from "./_generated/api.js";
import { v } from "convex/values";
import { converseTurn, runTurn } from "../src/server/solTurn.ts";
import {
  activities,
  emptyDraft,
  conversationInput,
  focuses,
  type ConversationDraft,
} from "../src/server/solConversation.ts";
import { transcribe, validClip, voiceEnabled } from "../src/server/voice.ts";

const detail = v.object({ text: v.string(), firm: v.boolean() });
const draft = v.object({
  budgetPending: v.optional(v.union(v.literal("kind"), v.literal("total"))),
  partialTime: v.optional(
    v.object({ from: v.optional(v.number()), until: v.optional(v.number()) }),
  ),
  time: v.union(v.null(), v.object({ from: v.number(), until: v.number() })),
  budget: v.union(
    v.null(),
    v.object({
      kind: v.union(
        v.literal("firm"),
        v.literal("rough"),
        v.literal("flexible"),
      ),
      amountMinor: v.union(v.null(), v.number()),
    }),
  ),
  needsSkipped: v.optional(v.boolean()),
  interest: v.union(v.null(), ...activities.map((value) => v.literal(value))),
  details: v.object({
    needs: v.optional(detail),
    dietary: v.optional(detail),
    accessibility: v.optional(detail),
    dealBreakers: v.optional(detail),
    interests: v.optional(detail),
  }),
});
const turnResult = v.object({
  reply: v.string(),
  draft,
  chips: v.array(v.string()),
  summary: v.optional(v.string()),
});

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
  v.object({
    status: v.literal("ok"),
    model: v.string(),
    attempts: v.number(),
    reply: v.string(),
    draft,
    chips: v.array(v.string()),
    summary: v.optional(v.string()),
  }),
  v.object({ status: v.literal("unavailable"), attempts: v.number() }),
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

// One room-wide greeting, independent of any participant or private turn.
export const prepareOpening = internalAction({
  args: {
    roomId: v.id("rooms"),
    city: v.string(),
    day: v.string(),
    currency: v.string(),
    digits: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { roomId, ...destination }) => {
    const result = await converseTurn(
      {
        mode: "open",
        message: null,
        focus: "time",
        draft: emptyDraft(),
        destination,
      },
      process.env,
    );
    if (result.status === "ok") {
      await ctx.runMutation(internal.guests.storeOpening, {
        roomId,
        opening: { reply: result.reply, chips: result.chips },
      });
    }
    return null;
  },
});

// Automatic openings withhold draft values from the provider. Follow-ups include
// recent exchanges, a bounded summary and personal draft, without membership identifiers.
// Only the participant can confirm and save via guests.save.
export const converse = action({
  args: {
    roomId: v.id("rooms"),
    session: v.string(),
    round: v.number(),
    message: v.union(v.null(), v.string()),
    summary: v.optional(v.string()),
    previous: v.optional(
      v.array(
        v.object({
          message: v.union(v.null(), v.string()),
          reply: v.string(),
          chips: v.array(v.string()),
        }),
      ),
    ),
    focus: v.union(v.null(), ...focuses.map((value) => v.literal(value))),
    draft,
    consent: v.literal(true),
  },
  returns: v.union(v.null(), turnResult),
  handler: async (
    ctx,
    { message, focus, draft, previous, summary, consent, ...auth },
  ): Promise<{
    reply: string;
    draft: ConversationDraft;
    chips: string[];
    summary?: string;
  } | null> => {
    if (!consent) return null;
    if (message !== null && (!message.trim() || message.length > messageLimit))
      return null;
    const destination = await ctx.runQuery(internal.guests.turnContext, auth);
    if (!destination) return null;
    const input = conversationInput.safeParse({
      mode: message === null ? "open" : "message",
      focus,
      previous,
      summary,
      message: message === null ? null : message.trim(),
      draft,
      destination,
    });
    if (!input.success) return null;
    const id: string | null = await ctx.runMutation(
      internal.guests.beginTurn,
      auth,
    );
    if (!id) return null;
    let result: Awaited<ReturnType<typeof converseTurn>> | null = null;
    try {
      result = await converseTurn(input.data, process.env);
    } catch {
      result = null;
    }
    const accepted: boolean = await ctx.runMutation(
      internal.guests.finishTurn,
      { ...auth, id },
    );
    return accepted && result?.status === "ok"
      ? {
          reply: result.reply,
          draft: result.draft,
          chips: result.chips,
          ...(result.summary ? { summary: result.summary } : {}),
        }
      : null;
  },
});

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
