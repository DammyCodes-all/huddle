import { attendance, privateCost } from "./schema.ts";
import { query, type QueryCtx } from "./_generated/server.js";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api.js";
import {
  mutation,
  internalMutation,
  type MutationCtx,
} from "./_generated/server.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import { verify } from "./guests.ts";
import { participants } from "./planning.ts";
import { scheduleProgress } from "./batches.ts";

const access = {
  roomId: v.id("rooms"),
  session: v.string(),
  round: v.number(),
};
type Decision = Doc<"decisions">;
function stale(): never {
  throw new ConvexError("This decision is unavailable. Check the room.");
}
async function roster(ctx: MutationCtx, roomId: Id<"rooms">) {
  return (
    await ctx.db
      .query("members")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .take(13)
  )
    .filter((m) => m.active)
    .map((m) => m._id);
}
async function lookup(ctx: QueryCtx, room: Doc<"rooms">) {
  return ctx.db
    .query("decisions")
    .withIndex("by_room_round", (q) =>
      q.eq("roomId", room._id).eq("round", room.round),
    )
    .unique();
}
async function reset(ctx: MutationCtx, room: Doc<"rooms">, d: Decision | null) {
  if (d) await ctx.db.delete(d._id);
  const search = await ctx.db
    .query("searches")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .unique();
  if (search)
    await ctx.db.patch(search._id, {
      state: "cancelled",
      costs: undefined,
      ...(search.state === "pending" && !search.diagnostic
        ? {
            diagnostic: {
              reason: "cancelled" as const,
              detail: "stale_revision" as const,
              options: 0,
            },
          }
        : {}),
    });
  const next = {
    round: room.round + 1,
    phase: "collecting" as const,
    entryOpen: true,
    respondents: undefined,
    deadline: undefined,
  };
  await ctx.db.patch(room._id, next);
  await scheduleProgress(ctx, { ...room, ...next });
}
async function unchanged(ctx: MutationCtx, d: Decision) {
  const ids = await roster(ctx, d.roomId);
  return (
    ids.length === d.roster.length && ids.every((id, i) => id === d.roster[i])
  );
}
export const start = mutation({
  args: {
    ...access,
    expires: v.number(),
    minutes: v.number(),
    selected: v.optional(v.string()),
    slot: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { room, member } = await verify(ctx, args);
    const { roomId, round, expires, minutes } = args;
    if (
      member.role !== "host" ||
      ![1, 2, 5].includes(minutes) ||
      expires <= Date.now() + 15000
    )
      stale();
    const snapshot = await ctx.db
      .query("snapshots")
      .withIndex("by_room_round", (q) =>
        q.eq("roomId", roomId).eq("round", round),
      )
      .unique();
    const run = await ctx.db
      .query("searches")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .unique();
    const reveal = snapshot?.reveal;
    const input = await participants(ctx, roomId, round);
    if (
      !snapshot ||
      !reveal?.options.length ||
      reveal.options.some((o) => o.venueOnly === "idea") ||
      reveal.expires !== expires ||
      run?.state !== "done" ||
      run.round !== round ||
      run.started + 900000 !== expires ||
      !input ||
      input.revision !== run.revision
    )
      stale();
    // Selection is a public listing identity, never client-supplied evidence.
    // Freeze the slate and matching private rows in the same transaction.
    const ids = await roster(ctx, roomId);
    const pool = [...reveal.options, ...(reveal.more ?? [])];
    const chosen =
      args.selected === undefined
        ? 0
        : pool.findIndex((o) => o.url === args.selected);
    if (
      chosen < 0 ||
      (args.selected !== undefined && pool.some((o) => o.onward?.length))
    )
      stale();
    const order = [
      chosen,
      ...pool.map((_, i) => i).filter((i) => i !== chosen),
    ].slice(0, 3);
    const options = order.map((i) => pool[i]!);
    if (options.some((o) => o.venueOnly === "idea")) stale();
    if (
      args.slot !== undefined &&
      (!args.selected ||
        !Number.isSafeInteger(args.slot) ||
        !options[0]?.facts?.sessions?.[args.slot])
    )
      stale();
    for (const [i, option] of options.entries()) {
      const sessions = option.facts?.sessions;
      if (!sessions) continue;
      const slot = sessions[i === 0 ? (args.slot ?? 0) : 0];
      if (!slot) stale();
      options[i] = {
        ...option,
        start: slot.start,
        duration: slot.duration,
        facts: { ...option.facts, sessions: [slot] },
      };
    }
    if (
      options.some((o) => o.venueOnly) &&
      input.answers.some(
        (a) =>
          typeof a.trip?.budgetMinor === "number" ||
          Object.values(a.details ?? {}).some((d) => d?.firm),
      )
    )
      stale();
    if (
      options.some((o) =>
        [o, ...(o.onward ?? [])].some(
          (v) =>
            v.facts?.checked !== undefined &&
            (v.facts.checked > Date.now() ||
              v.facts.checked + 900000 <= Date.now()),
        ),
      )
    )
      stale();
    if (run.costs) {
      const costs = order.map((i) => run.costs![i]!);
      if (
        costs.some(
          (row) =>
            !row || row.length !== (room.respondents?.length ?? ids.length),
        )
      )
        stale();
      for (const row of costs)
        for (const [i, c] of row.entries()) {
          const cap = input.answers[i]?.trip?.budgetMinor;
          if (
            typeof cap === "number" &&
            (c.estimated ||
              !Number.isSafeInteger(c.travelMinor) ||
              !Number.isSafeInteger(c.admissionMinor) ||
              c.travelMinor === null ||
              c.admissionMinor === null ||
              c.travelMinor < 0 ||
              c.admissionMinor < 0 ||
              c.travelMinor + c.admissionMinor > cap)
          )
            stale();
        }
      await ctx.db.patch(run._id, { costs });
    } else if (
      reveal.more ||
      input.answers.some((a) => typeof a.trip?.budgetMinor === "number")
    )
      stale();
    await ctx.db.patch(snapshot._id, { reveal: { options, expires } });
    const respondents = room.respondents ?? ids;
    if (respondents.some((id) => !ids.includes(id))) stale();
    await ctx.db.patch(roomId, { phase: "planning", respondents });
    const id = await ctx.db.insert("decisions", {
      roomId,
      round,
      roster: ids,
      options,
      expires,
      duration: minutes * 60000,
      current: { stage: "review", choices: [0], version: 1, closes: expires },
      submitted: [],
      counts: options.map(() => 0),
    });
    await ctx.scheduler.runAt(expires, internal.decisions.advance, {
      id,
      version: 1,
    });
    return null;
  },
});
export const respond = mutation({
  args: {
    ...access,
    version: v.number(),
    preferred: v.optional(v.number()),
    choice: v.union(v.number(), v.null()),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { roomId, session, round, version, choice, preferred },
  ) => {
    const { room, member } = await verify(ctx, { roomId, session });
    const d = await lookup(ctx, room);
    if (
      !d ||
      room.phase !== "planning" ||
      round !== room.round ||
      !room.respondents?.includes(member._id) ||
      d.current.version !== version ||
      Date.now() >= d.current.closes ||
      d.submitted.includes(member._id)
    )
      stale();
    if (!(await unchanged(ctx, d))) {
      await reset(ctx, room, d);
      return null;
    }
    // null means adjust, abstain or decline the wheel. Consent is a separate yes (1).
    const allowed = d.current.stage === "wheel" ? [1] : d.current.choices;
    if (choice !== null && !allowed.includes(choice)) stale();
    const counts = [...d.counts];
    if (choice !== null) counts[choice] = counts[choice]! + 1;
    if (preferred !== undefined) {
      if (
        choice !== null ||
        d.current.stage !== "review" ||
        !Number.isInteger(preferred) ||
        !d.options[preferred] ||
        d.current.choices.includes(preferred)
      )
        stale();
      counts[preferred] = counts[preferred]! + 1;
    }
    const submitted = [...d.submitted, member._id];
    await ctx.db.patch(d._id, { counts, submitted });
    if (submitted.length === room.respondents.length)
      await ctx.scheduler.runAt(
        Math.ceil((Date.now() + 1) / 15000) * 15000,
        internal.decisions.advance,
        { id: d._id, version },
      );
    return null;
  },
});
export const reopen = mutation({
  args: { ...access, version: v.number() },
  returns: v.null(),
  handler: async (ctx, { roomId, session, round, version }) => {
    const { room, member } = await verify(ctx, { roomId, session });
    const d = await lookup(ctx, room);
    if (
      member.role !== "host" ||
      room.round !== round ||
      room.phase === "confirmed" ||
      !room.respondents ||
      (d?.current.version ?? 0) !== version
    )
      stale();
    if (
      d &&
      (d.submitted.length === room.respondents.length ||
        Date.now() >= d.current.closes)
    )
      stale();
    await reset(ctx, room, d);
    return null;
  },
});

export const advance = internalMutation({
  args: { id: v.id("decisions"), version: v.number() },
  returns: v.null(),
  handler: async (ctx, { id, version }) => {
    const d = await ctx.db.get(id);
    if (!d || d.current.version !== version) return null;
    const room = await ctx.db.get(d.roomId);
    if (
      !room?.respondents ||
      room.phase !== "planning" ||
      room.round !== d.round
    )
      return null;
    const n = room.respondents.length,
      now = Date.now();
    const { stage, choices, closes } = d.current;
    if (now < closes && d.submitted.length < n) return null;
    if (now >= d.expires || !(await unchanged(ctx, d))) {
      await reset(ctx, room, d);
      return null;
    }
    async function move(next: Decision["current"]["stage"], options: number[]) {
      const confirmed = next === "confirmed";
      const deadline =
        next === "review"
          ? d!.expires
          : Math.min(d!.expires, now + (next === "vote" ? d!.duration : 60000));
      await ctx.db.patch(id, {
        current: {
          stage: next,
          choices: options,
          version: version + 1,
          closes: deadline,
        },
        submitted: [],
        reviewed:
          stage === "review" ? [...(d!.reviewed ?? []), ...choices] : undefined,
        counts: d!.counts.map(() => 0),
      });
      if (confirmed) {
        // Freeze only the winner's estimate, using the same member ordering as planning.mine.
        const run = await ctx.db
          .query("searches")
          .withIndex("by_room", (q) => q.eq("roomId", d!.roomId))
          .unique();
        const costs = run?.costs?.[options[0]!];
        if (
          run &&
          costs &&
          run.round === d!.round &&
          run.revision ===
            (await participants(ctx, d!.roomId, d!.round, true))?.revision
        ) {
          const members = d!.roster.filter((id) =>
            room!.respondents!.includes(id),
          );
          for (const [i, memberId] of members.entries())
            await ctx.db.insert("planReplies", {
              memberId,
              round: d!.round,
              cost: costs[i],
            });
        }
        await ctx.db.patch(d!.roomId, { phase: "confirmed" });
      } else
        await ctx.scheduler.runAt(deadline, internal.decisions.advance, {
          id,
          version: version + 1,
        });
    }
    const first = choices[0]!;
    if (stage === "review") {
      const next = d.options
        .map((_, i) => i)
        .filter((i) => i !== first && !d.reviewed?.includes(i))
        .sort((a, b) => d.counts[b]! - d.counts[a]!)[0];
      if (d.counts[first] === n) await move("confirmed", [first]);
      else if (next !== undefined && version < 3) await move("review", [next]);
      else if (d.options.length > 1)
        await move(
          "vote",
          d.options.map((_, i) => i),
        );
      else await reset(ctx, room, d);
    } else if (stage === "wheel") {
      if (d.counts[1] === n)
        await move("confirmed", [
          choices[Math.floor(Math.random() * choices.length)]!,
        ]);
      else await reset(ctx, room, d);
    } else {
      const max = Math.max(...choices.map((i) => d.counts[i]!));
      const leaders = choices.filter((i) => d.counts[i] === max);
      if (!max) await reset(ctx, room, d);
      else if (leaders.length === 1) await move("confirmed", leaders);
      else await move(stage === "vote" ? "runoff" : "wheel", leaders);
    }
    return null;
  },
});

async function confirmedPlan(
  ctx: QueryCtx,
  args: { roomId: Id<"rooms">; session: string; round: number },
) {
  const { member, room } = await verify(ctx, {
    roomId: args.roomId,
    session: args.session,
  });
  if (room.phase !== "confirmed" || room.round !== args.round) stale();
  const decision = await lookup(ctx, room);
  if (decision?.current.stage !== "confirmed") stale();
  const own = await ctx.db
    .query("planReplies")
    .withIndex("by_member_round", (q) =>
      q.eq("memberId", member._id).eq("round", room.round),
    )
    .unique();
  return { own, member, room, decision };
}
export const myPlan = query({
  args: access,
  returns: v.object({
    reply: v.optional(attendance),
    cost: v.optional(privateCost),
  }),
  handler: async (ctx, args) => {
    const { own } = await confirmedPlan(ctx, args);
    return {
      ...(own?.reply ? { reply: own.reply } : {}),
      ...(own?.cost ? { cost: own.cost } : {}),
    };
  },
});
export const rsvp = mutation({
  args: { ...access, reply: attendance },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { own, member } = await confirmedPlan(ctx, args);
    if (own) await ctx.db.patch(own._id, { reply: args.reply });
    else
      await ctx.db.insert("planReplies", {
        memberId: member._id,
        round: args.round,
        reply: args.reply,
      });
    return null;
  },
});
export const revise = mutation({
  args: access,
  returns: v.null(),
  handler: async (ctx, args) => {
    const { room, decision, member } = await confirmedPlan(ctx, args);
    if (member.role !== "host") stale();
    await reset(ctx, room, decision);
    return null;
  },
});
