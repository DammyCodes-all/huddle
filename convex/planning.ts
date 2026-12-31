import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Id } from "./_generated/dataModel.js";
import {
  query,
  internalQuery,
  internalMutation,
  mutation,
  type QueryCtx,
} from "./_generated/server.js";
import { verify } from "./guests.ts";
import {
  reply,
  destination,
  recommendation,
  privateCost,
  planDiagnostic,
} from "./schema.ts";

const runArgs = { id: v.id("searches"), revision: v.string() };
export async function participants(
  ctx: QueryCtx,
  roomId: Id<"rooms">,
  round: number,
  deciding = false,
) {
  const room = await ctx.db.get(roomId);
  if (
    !room?.destination ||
    room.entryOpen ||
    (deciding
      ? !["planning", "confirmed"].includes(room.phase)
      : room.phase !== "collecting") ||
    room.round !== round
  )
    return null;
  const members = (
    await ctx.db
      .query("members")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .take(13)
  ).filter(
    (m) => m.active && (!room.respondents || room.respondents.includes(m._id)),
  );
  if (members.length < 2 || members.length > 12) return null;
  const revisions = [],
    answers = [];
  for (const m of members) {
    const row = await ctx.db
      .query("privateReplies")
      .withIndex("by_member_round", (q) =>
        q.eq("memberId", m._id).eq("round", round),
      )
      .unique();
    if (!row?.revision || !row.answer.trip) return null;
    revisions.push([m._id, row.revision]);
    answers.push(row.answer);
  }
  const proposal = room.isIdea ? room.title : undefined;
  if (room.isIdea && !proposal) return null;
  const bytes = new TextEncoder().encode(
    JSON.stringify([
      roomId,
      round,
      room.destination,
      revisions,
      ...(proposal ? [proposal] : []),
    ]),
  );
  const revision = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
  return {
    revision,
    destination: room.destination,
    answers,
    ...(proposal ? { proposal } : {}),
  };
}
export const request = mutation({
  args: { roomId: v.id("rooms"), session: v.string(), round: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { room, member } = await verify(ctx, args);
    if (member.role !== "host") throw new ConvexError("Access unavailable");
    const { roomId, round } = args;
    const snapshot = await ctx.db
      .query("snapshots")
      .withIndex("by_room_round", (q) =>
        q.eq("roomId", roomId).eq("round", round),
      )
      .unique();
    if (
      !snapshot ||
      snapshot.ready !== (room.respondents?.length ?? snapshot.total)
    )
      throw new ConvexError("Wait for group progress");
    const input = await participants(ctx, roomId, round);
    if (!input) throw new ConvexError("Close entry and collect replies first");
    const previous = await ctx.db
      .query("searches")
      .withIndex("by_room", (q) => q.eq("roomId", room._id))
      .unique();
    const started = Date.now(),
      day = new Date(started).toISOString().slice(0, 10);
    const usage = await ctx.db
      .query("searchUsage")
      .withIndex("by_day", (q) => q.eq("day", day))
      .unique();
    const latest = await ctx.db
      .query("searchUsage")
      .withIndex("by_day")
      .order("desc")
      .first();
    // Development quota shared across rooms. Serialize runs and bound rechecks.
    if (
      (previous && started - previous.started < 120000) ||
      (usage && usage.runs >= 8) ||
      (latest && started - latest.last < 120000)
    )
      throw new ConvexError("Search limit");
    if (usage)
      await ctx.db.patch(usage._id, { runs: usage.runs + 1, last: started });
    else await ctx.db.insert("searchUsage", { day, runs: 1, last: started });
    if (previous) await ctx.db.delete(previous._id);
    const revision = input.revision;
    const id = await ctx.db.insert("searches", {
      roomId,
      round,
      revision,
      started,
      state: "pending",
    });
    await ctx.db.patch(snapshot._id, { searching: true, reveal: undefined });
    await ctx.scheduler.runAfter(0, internal.planWorker.run, { id, revision });
    // A failed worker must leave a visible outcome on the next batch tick.
    await ctx.scheduler.runAt(
      Math.ceil((started + 120000) / 15000) * 15000,
      internal.planning.release,
      {
        id,
        revision,
        options: [],
        diagnostic: {
          reason: "timeout",
          detail: "deadline",
          stage: "worker",
          options: 0,
        },
      },
    );
    return null;
  },
});
async function active(
  ctx: QueryCtx,
  id: Id<"searches">,
  revision: string,
  maxAge = 120000,
) {
  const run = await ctx.db.get(id);
  if (
    !run ||
    run.revision !== revision ||
    run.state !== "pending" ||
    Date.now() - run.started > maxAge
  )
    return null;
  const input = await participants(ctx, run.roomId, run.round);
  return input?.revision === revision ? { input, run } : null;
}
// Server-only view of the latest search for local development checks. Never
// returns costs, replies, origins, routes or provider payloads.
export const diagnose = internalQuery({
  args: { roomId: v.id("rooms") },
  returns: v.union(
    v.null(),
    v.object({
      state: v.union(
        v.literal("pending"),
        v.literal("done"),
        v.literal("cancelled"),
      ),
      round: v.number(),
      started: v.number(),
      diagnostic: v.optional(planDiagnostic),
    }),
  ),
  handler: async (ctx, { roomId }) => {
    const run = await ctx.db
      .query("searches")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .unique();
    return run
      ? {
          state: run.state,
          round: run.round,
          started: run.started,
          ...(run.diagnostic ? { diagnostic: run.diagnostic } : {}),
        }
      : null;
  },
});
export const load = internalQuery({
  args: runArgs,
  returns: v.union(
    v.null(),
    v.object({
      revision: v.string(),
      destination,
      proposal: v.optional(v.string()),
      answers: v.array(reply),
    }),
  ),
  handler: async (ctx, { id, revision }) =>
    (await active(ctx, id, revision))?.input ?? null,
});
export const current = internalQuery({
  args: runArgs,
  returns: v.boolean(),
  handler: async (ctx, { id, revision }) => !!(await active(ctx, id, revision)),
});
export const release = internalMutation({
  args: {
    ...runArgs,
    options: v.array(recommendation),
    more: v.optional(v.array(recommendation)),
    costs: v.optional(v.array(v.array(privateCost))),
    diagnostic: v.optional(planDiagnostic),
  },
  returns: v.boolean(),
  handler: async (ctx, { id, revision, options, more, costs, diagnostic }) => {
    const state = await active(
      ctx,
      id,
      revision,
      options.length ? 120000 : 15 * 60000,
    );
    if (!state || options.length > 3) return false;
    const pool = [...options, ...(more ?? [])];
    if (
      more &&
      (options.length !== 3 ||
        pool.length > 10 ||
        !costs ||
        pool.some((o) => o.onward?.length) ||
        new Set(pool.map((o) => o.url)).size !== pool.length)
    )
      return false;
    if (
      costs &&
      (costs.length !== pool.length ||
        costs.some((c) => c.length !== state.input.answers.length))
    )
      return false;
    const { roomId, round, started } = state.run;
    const row = await ctx.db
      .query("snapshots")
      .withIndex("by_room_round", (q) =>
        q.eq("roomId", roomId).eq("round", round),
      )
      .unique();
    if (!row) return false;
    const expires = started + 15 * 60000;
    await ctx.db.patch(row._id, {
      searching: undefined,
      reveal: { options, expires, ...(more ? { more } : {}) },
    });
    await ctx.db.patch(id, {
      state: "done",
      costs,
      ...(diagnostic ? { diagnostic } : {}),
    });
    await ctx.scheduler.runAt(expires, internal.planning.expire, {
      roomId,
      round,
      expires,
    });
    return true;
  },
});
export const expire = internalMutation({
  args: { roomId: v.id("rooms"), round: v.number(), expires: v.number() },
  returns: v.null(),
  handler: async (ctx, { roomId, round, expires }) => {
    const row = await ctx.db
      .query("snapshots")
      .withIndex("by_room_round", (q) =>
        q.eq("roomId", roomId).eq("round", round),
      )
      .unique();
    const run = await ctx.db
      .query("searches")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .unique();
    if (run?.costs && run.started + 15 * 60000 === expires)
      await ctx.db.patch(run._id, { costs: undefined });
    if (row?.reveal?.expires === expires)
      await ctx.db.patch(row._id, { reveal: undefined });
    return null;
  },
});

// The shared viewer cannot read costs. Recheck the exact roster ordering
// that was hashed into the search revision before selecting this member.
export const mine = query({
  args: {
    roomId: v.id("rooms"),
    session: v.string(),
    round: v.number(),
    expires: v.number(),
    expected: v.optional(v.array(v.string())),
  },
  returns: v.union(v.null(), v.array(privateCost)),
  handler: async (ctx, args) => {
    const { member, room } = await verify(ctx, {
      roomId: args.roomId,
      session: args.session,
    });
    if (room.round !== args.round) return null;
    const run = await ctx.db
      .query("searches")
      .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
      .unique();
    if (
      !run?.costs ||
      run.state !== "done" ||
      run.round !== args.round ||
      args.expires !== run.started + 15 * 60000 ||
      args.expires <= Date.now()
    )
      return null;
    if (args.expected) {
      const snapshot = await ctx.db
        .query("snapshots")
        .withIndex("by_room_round", (q) =>
          q.eq("roomId", room._id).eq("round", args.round),
        )
        .unique();
      const reveal = snapshot?.reveal;
      if (!reveal || reveal.expires !== args.expires) return null;
      const pool = [...reveal.options, ...(reveal.more ?? [])];
      if (
        args.expected.length !== pool.length ||
        pool.some((o, i) => args.expected![i] !== o.url)
      )
        return null;
    }
    const current = await participants(
      ctx,
      args.roomId,
      args.round,
      room.phase !== "collecting",
    );
    if (current?.revision !== run.revision) return null;
    const members = (
      await ctx.db
        .query("members")
        .withIndex("by_room", (q) => q.eq("roomId", args.roomId))
        .take(13)
    ).filter(
      (m) =>
        m.active && (!room.respondents || room.respondents.includes(m._id)),
    );
    const index = members.findIndex((m) => m._id === member._id);
    if (index < 0) return null;
    return run.costs.map((option) => option[index]!);
  },
});
