import { checkpoint } from "../src/solCheckpoint.ts";
import { internal } from "./_generated/api.js";
import { scheduleProgress } from "./batches.ts";
import { ConvexError, v } from "convex/values";
import {
  mutation,
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server.js";
import type { Doc, Id } from "./_generated/dataModel.js";
import currencies, { type Countries } from "country-to-currency";
import {
  reply,
  solOpening,
  destination,
  reveal,
  decision,
  recommendation,
} from "./schema.ts";
import { publicProgress } from "./progress.ts";

const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
const recoveryLifetime = 15 * 60 * 1000;
const auth = { roomId: v.id("rooms"), session: v.string() };
const access = { ...auth, round: v.number() };
const sessionResult = v.object({ ...auth, expiresAt: v.number() });

function deny(): never {
  throw new ConvexError("Access unavailable");
}
function clean(input: string, max: number) {
  const value = input.trim();
  if (!value || value.length > max || /[\u0000-\u001f\u007f]/u.test(value))
    throw new ConvexError("Invalid input");
  return value;
}
function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function digest(
  type: "session" | "invite" | "recovery" | "viewer" | "grant" | "admission",
  token: string,
) {
  if (!/^[0-9a-f]{64}$/.test(token)) deny();
  return hex(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(type + ":" + token),
      ),
    ),
  );
}
function mint() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}
async function identity(
  ctx: QueryCtx,
  roomId: Id<"rooms">,
  memberId: Id<"members">,
) {
  const member = await ctx.db.get(memberId);
  if (!member?.active || member.roomId !== roomId) deny();
  const room = await ctx.db.get(roomId);
  if (!room) deny();
  return { room, member };
}
export async function verify(
  ctx: QueryCtx,
  args: { roomId: Id<"rooms">; session: string; round?: number },
) {
  const hash = await digest("session", args.session);
  const credential = await ctx.db
    .query("credentials")
    .withIndex("by_session", (q) => q.eq("sessionHash", hash))
    .unique();
  if (!credential || credential.expiresAt <= Date.now()) deny();
  const { room, member } = await identity(
    ctx,
    args.roomId,
    credential.memberId,
  );
  if (
    args.round !== undefined &&
    (room.round !== args.round || room.phase !== "collecting")
  )
    deny();
  return { credential, room, member };
}
function checkedAvatar(id: number) {
  if (!Number.isInteger(id) || id < 0 || id >= 12) deny();
  return id;
}
async function addMember(
  ctx: MutationCtx,
  room: Doc<"rooms">,
  name: string,
  role: "host" | "guest",
  avatar?: number,
) {
  const roomId = room._id;
  await scheduleProgress(ctx, room);
  const memberId = await ctx.db.insert("members", {
    roomId,
    name: clean(name, 40),
    role,
    ...(avatar === undefined ? {} : { avatar: checkedAvatar(avatar) }),
    active: true,
  });
  const session = mint(),
    expiresAt = Date.now() + sessionLifetime;
  await ctx.db.insert("credentials", {
    memberId,
    sessionHash: await digest("session", session),
    expiresAt,
  });
  return { roomId, session, expiresAt };
}
export const create = mutation({
  args: {
    name: v.string(),
    title: v.optional(v.string()),
    isIdea: v.optional(v.boolean()),
    destination: v.optional(destination),
  },
  returns: v.object({ ...auth, expiresAt: v.number(), invite: v.string() }),
  handler: async (ctx, { name, title, destination, isIdea }) => {
    if (isIdea && (!title || !destination)) deny();
    if (destination) {
      const { city, country, currency, digits, zone, day, lat, lon } =
        destination;
      if (
        clean(city, 120) !== city ||
        !/^[A-Z]{2}$/.test(country) ||
        currencies[country as Countries] !== currency ||
        !Number.isInteger(digits) ||
        digits < 0 ||
        digits > 4 ||
        !/^[-A-Za-z0-9_+/]{1,80}$/.test(zone) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0, 10) !== day ||
        !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)
      )
        deny();
    }
    const invite = mint();
    const roomId = await ctx.db.insert("rooms", {
      ...(destination ? { destination } : {}),
      ...(isIdea ? { isIdea } : {}),
      title: clean(title ?? "Our day out", 48),
      inviteHash: await digest("invite", invite),
      phase: "collecting",
      entryOpen: true,
      round: 1,
    });
    if (
      destination &&
      process.env.CLOUDFLARE_ACCOUNT_ID &&
      process.env.CLOUDFLARE_API_TOKEN
    ) {
      const { city, day, currency, digits } = destination;
      await ctx.scheduler.runAfter(0, internal.solCheck.prepareOpening, {
        roomId,
        city,
        day,
        currency,
        digits,
      });
    }
    const room = await ctx.db.get(roomId);
    if (!room) deny();
    return { ...(await addMember(ctx, room, name, "host")), invite };
  },
});
export const storeOpening = internalMutation({
  args: { roomId: v.id("rooms"), opening: solOpening },
  returns: v.null(),
  handler: async (ctx, { roomId, opening }) => {
    const room = await ctx.db.get(roomId);
    if (room?.phase === "collecting" && !room.solOpening)
      await ctx.db.patch(roomId, { solOpening: opening });
    return null;
  },
});
export const join = mutation({
  args: {
    avatar: v.optional(v.number()),
    name: v.string(),
    invite: v.string(),
    roomId: v.id("rooms"),
  },
  returns: sessionResult,
  handler: async (ctx, { name, invite, roomId, avatar }) => {
    const room = await ctx.db.get(roomId);
    if (!room || room.inviteHash !== (await digest("invite", invite))) deny();
    if (!room.entryOpen || room.phase !== "collecting")
      throw new ConvexError("Entry closed");
    const members = await ctx.db
      .query("members")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .take(12);
    if (members.length >= 12) throw new ConvexError("Room full");
    return addMember(ctx, room, name, "guest", avatar);
  },
});
function findDraft(ctx: QueryCtx, memberId: Id<"members">, round: number) {
  return ctx.db
    .query("solDrafts")
    .withIndex("by_member_round", (q) =>
      q.eq("memberId", memberId).eq("round", round),
    )
    .unique();
}
export const saveDraft = mutation({
  args: { ...access, revision: v.number(), body: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const { room, member } = await verify(ctx, args);
    if (room.respondents || args.body.length > 200000) deny();
    let parsed;
    try {
      parsed = checkpoint.safeParse(JSON.parse(args.body));
    } catch {
      deny();
    }
    if (!parsed.success) deny();
    const row = await findDraft(ctx, member._id, room.round);
    if ((row?.revision ?? 0) !== args.revision)
      throw new ConvexError("Draft changed");
    const confirmed = await ctx.db
      .query("privateReplies")
      .withIndex("by_member_round", (q) =>
        q.eq("memberId", member._id).eq("round", room.round),
      )
      .unique();
    if (confirmed) deny();
    const revision = args.revision + 1,
      body = JSON.stringify(parsed.data);
    if (row) await ctx.db.patch(row._id, { revision, body });
    else
      await ctx.db.insert("solDrafts", {
        memberId: member._id,
        round: room.round,
        revision,
        body,
      });
    return revision;
  },
});
export const resume = query({
  args: auth,
  returns: v.object({
    avatar: v.optional(v.number()),
    name: v.string(),
    role: v.union(v.literal("host"), v.literal("guest")),
    phase: v.string(),
    round: v.number(),
    destination: v.optional(destination),
    answer: v.union(reply, v.null()),
    unfinished: v.optional(
      v.object({ revision: v.number(), body: v.string() }),
    ),
  }),
  handler: async (ctx, args) => {
    const { member, room } = await verify(ctx, args);
    const own = await ctx.db
      .query("privateReplies")
      .withIndex("by_member_round", (q) =>
        q.eq("memberId", member._id).eq("round", room.round),
      )
      .unique();
    const unfinished =
      !own && room.phase === "collecting" && !room.respondents
        ? await findDraft(ctx, member._id, room.round)
        : null;
    return {
      ...(unfinished
        ? {
            unfinished: {
              body: unfinished.body,
              revision: unfinished.revision,
            },
          }
        : {}),
      name: member.name,
      ...(member.avatar === undefined ? {} : { avatar: member.avatar }),
      role: member.role,
      phase: room.phase,
      round: room.round,
      ...(room.destination ? { destination: room.destination } : {}),
      answer: own?.answer ?? null,
    };
  },
});
const sharedFields = {
  searching: v.optional(v.boolean()),
  reveal: v.optional(reveal),
  phase: v.string(),
  round: v.number(),
  entryOpen: v.boolean(),
  progress: v.union(
    v.null(),
    v.object({ ready: v.number(), total: v.number() }),
  ),
};
async function readSnapshot(ctx: QueryCtx, room: Doc<"rooms">) {
  const snapshot = await ctx.db
    .query("snapshots")
    .withIndex("by_room_round", (q) =>
      q.eq("roomId", room._id).eq("round", room.round),
    )
    .unique();
  return {
    phase: room.phase,
    round: room.round,
    entryOpen: room.entryOpen,
    ...(snapshot?.reveal && snapshot.reveal.expires > Date.now()
      ? { reveal: snapshot.reveal }
      : {}),
    ...(snapshot?.searching ? { searching: true } : {}),
    progress: snapshot ? publicProgress(snapshot) : null,
  };
}
export const shared = query({
  args: auth,
  returns: v.object(sharedFields),
  handler: async (ctx, args) => {
    const { room } = await verify(ctx, args);
    return readSnapshot(ctx, room);
  },
});

// Only a derived read-only capability leaves the HTTP-only session boundary.
export const connect = mutation({
  args: auth,
  returns: v.object({ viewer: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args) => {
    const { credential } = await verify(ctx, args);
    const viewer = await digest("grant", args.session);
    if (!credential.viewerHash)
      await ctx.db.patch(credential._id, {
        viewerHash: await digest("viewer", viewer),
      });
    return { viewer, expiresAt: credential.expiresAt };
  },
});
export const watch = query({
  args: { roomId: v.id("rooms"), viewer: v.string() },
  returns: v.union(
    v.null(),
    v.object({
      ...sharedFields,
      solOpening: v.optional(solOpening),
      title: v.string(),
      names: v.array(v.string()),
      requests: v.optional(
        v.array(
          v.object({
            id: v.id("admissions"),
            name: v.string(),
            code: v.string(),
          }),
        ),
      ),
      avatars: v.array(v.number()),
      deadline: v.optional(v.number()),
      frozenCount: v.optional(v.number()),
      decision: v.optional(
        v.object({
          current: decision,
          eligible: v.boolean(),
          submitted: v.boolean(),
          winner: v.optional(recommendation),
        }),
      ),
    }),
  ),
  handler: async (ctx, { roomId, viewer }) => {
    const hash = await digest("viewer", viewer);
    const credential = await ctx.db
      .query("credentials")
      .withIndex("by_viewer", (q) => q.eq("viewerHash", hash))
      .unique();
    if (!credential || credential.expiresAt <= Date.now()) return null;
    const member = await ctx.db.get(credential.memberId);
    if (!member?.active || member.roomId !== roomId) return null;
    const room = await ctx.db.get(roomId);
    if (!room) return null;
    const members = await ctx.db
      .query("members")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .take(12);
    const vote =
      room.phase === "collecting"
        ? null
        : await ctx.db
            .query("decisions")
            .withIndex("by_room_round", (q) =>
              q.eq("roomId", roomId).eq("round", room.round),
            )
            .unique();
    const roster = members
      .filter((m) => m.active)
      .map((m) => ({ name: m.name, avatar: m.avatar ?? 0 }))
      .sort((a, b) =>
        a.name < b.name ? -1 : a.name > b.name ? 1 : a.avatar - b.avatar,
      );
    return {
      ...(await readSnapshot(ctx, room)),
      ...(room.solOpening ? { solOpening: room.solOpening } : {}),
      title: room.title ?? "Our day out",
      ...(vote
        ? {
            decision: {
              current: vote.current,
              eligible: room.respondents?.includes(member._id) ?? false,
              submitted: vote.submitted.includes(member._id),
              ...(vote.current.stage === "confirmed"
                ? { winner: vote.options[vote.current.choices[0]!]! }
                : {}),
            },
          }
        : {}),
      ...(member.role === "host" && room.phase === "confirmed"
        ? {
            requests: (await pending(ctx, room))
              .filter((r) => !r.approved)
              .map((r) => ({
                id: r._id,
                name: r.name,
                code: r.hash.slice(0, 6),
              })),
          }
        : {}),
      names: roster.map((m) => m.name),
      avatars: roster.map((m) => m.avatar),
      ...(room.deadline ? { deadline: room.deadline } : {}),
      ...(room.respondents ? { frozenCount: room.respondents.length } : {}),
    };
  },
});
// Compare-and-swap before inference and before releasing a private draft.
// No model response can write a confirmed reply or a shared snapshot.
async function verifyTurn(
  ctx: QueryCtx,
  args: {
    session: string;
    roomId: Id<"rooms">;
    round: number;
    voice?: boolean;
  },
) {
  const auth = await verify(ctx, {
    roomId: args.roomId,
    session: args.session,
  });
  const { room, member } = auth;
  if (room.round !== args.round) deny();
  if (room.phase === "collecting" && !room.respondents) return auth;
  if (
    !args.voice ||
    room.phase !== "planning" ||
    !room.respondents?.includes(member._id)
  )
    deny();
  const d = await ctx.db
    .query("decisions")
    .withIndex("by_room_round", (q) =>
      q.eq("roomId", args.roomId).eq("round", room.round),
    )
    .unique();
  if (
    d?.current.stage !== "review" ||
    d.submitted.includes(member._id) ||
    d.current.closes <= Date.now()
  )
    deny();
  return auth;
}
export const turnContext = internalQuery({
  args: access,
  returns: v.union(
    v.null(),
    v.object({
      city: v.string(),
      currency: v.string(),
      digits: v.number(),
      day: v.string(),
    }),
  ),
  handler: async (ctx, args) => {
    const { room } = await verifyTurn(ctx, args);
    const dest = room.destination;
    return dest
      ? {
          city: dest.city,
          currency: dest.currency,
          digits: dest.digits,
          day: dest.day,
        }
      : null;
  },
});
export const beginTurn = internalMutation({
  args: {
    ...access,
    voice: v.optional(v.boolean()),
    version: v.optional(v.number()),
  },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, args) => {
    const { credential } = await verifyTurn(ctx, args);
    if (
      args.voice &&
      credential.lastVoice !== undefined &&
      Date.now() - credential.lastVoice < 30000
    )
      return null;
    const version = credential.turnVersion ?? 0;
    if (args.version !== undefined && version !== args.version) return null;
    // Recover abandoned requests after both 12s provider deadlines plus overhead.
    const now = Date.now();
    const elapsed = Math.max(0, now - (credential.lastInference ?? 0));
    if (
      credential.pendingTurn?.kind === "converse" &&
      credential.pendingTurn.round === args.round &&
      elapsed < 35000
    )
      return null;
    // Allow conversational bursts and refill one turn every three seconds.
    const tokens = Math.min(
      30,
      (credential.inferenceTokens ?? 30) + elapsed / 3000,
    );
    if (!args.voice && args.version === undefined && tokens < 1) return null;
    const id = mint();
    await ctx.db.patch(credential._id, {
      turnVersion: version + 1,
      ...(args.voice
        ? { lastVoice: Date.now() }
        : args.version === undefined
          ? { lastInference: now, inferenceTokens: tokens - 1 }
          : {}),
      pendingTurn: {
        round: args.round,
        id,
        ...(args.voice
          ? { kind: "voice" as const }
          : args.version === undefined
            ? { kind: "converse" as const }
            : {}),
      },
    });
    return id;
  },
});
export const finishTurn = internalMutation({
  args: { ...access, id: v.string(), voice: v.optional(v.boolean()) },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const { credential } = await verifyTurn(ctx, args);
    const pending = credential.pendingTurn;
    if (!pending || pending.round !== args.round || pending.id !== args.id)
      return false;
    await ctx.db.patch(credential._id, { pendingTurn: undefined });
    return true;
  },
});
export const save = mutation({
  args: { ...access, answer: reply },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { room, member, credential } = await verify(ctx, args);
    if (room.respondents) deny();
    await ctx.db.patch(credential._id, {
      turnVersion: (credential.turnVersion ?? 0) + 1,
      pendingTurn: undefined,
    });
    const { availability, budgetNaira, trip } = args.answer;
    if (room.destination) {
      if (
        !trip ||
        budgetNaira !== undefined ||
        trip.currency !== room.destination.currency ||
        !Number.isInteger(trip.from) ||
        !Number.isInteger(trip.until) ||
        trip.from < 0 ||
        trip.until > 1440 ||
        trip.from >= trip.until ||
        (trip.targetMinor !== undefined &&
          (trip.budgetMinor !== "flexible" ||
            !Number.isSafeInteger(trip.targetMinor) ||
            trip.targetMinor < 0)) ||
        (trip.budgetMinor !== "flexible" &&
          (!Number.isSafeInteger(trip.budgetMinor) || trip.budgetMinor < 0))
      )
        deny();
      if (trip.travel) {
        const { lat, lon, area, fixedFareMinor, maxFareMinor, mode, rate } =
          trip.travel;
        if (
          rate &&
          (mode !== "drive" ||
            fixedFareMinor !== undefined ||
            !Number.isSafeInteger(rate.baseMinor) ||
            !Number.isSafeInteger(rate.kmMinor) ||
            rate.baseMinor < 0 ||
            rate.kmMinor < 0 ||
            !Number.isSafeInteger(rate.minuteMinor ?? 0) ||
            (rate.minuteMinor ?? 0) < 0 ||
            (!rate.kmMinor && !rate.minuteMinor))
        )
          deny();
        if (
          maxFareMinor !== undefined &&
          (rate !== undefined ||
            mode !== "drive" ||
            fixedFareMinor !== undefined ||
            !Number.isSafeInteger(maxFareMinor) ||
            maxFareMinor <= 0)
        )
          deny();
        if (
          fixedFareMinor !== undefined &&
          (mode !== "drive" ||
            !Number.isSafeInteger(fixedFareMinor) ||
            fixedFareMinor < 0)
        )
          deny();
        if (
          !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180) ||
          clean(area, 120) !== area
        )
          deny();
      }
    } else if (trip || budgetNaira === undefined) deny();
    if (
      budgetNaira !== undefined &&
      budgetNaira !== "flexible" &&
      (!Number.isSafeInteger(budgetNaira) || budgetNaira < 0)
    )
      throw new ConvexError("Invalid budget");
    const details = args.answer.details;
    if (details)
      for (const [key, item] of Object.entries(details)) {
        if (!item || (key === "dealBreakers" && !item.firm))
          throw new ConvexError("Invalid preference");
        item.text = clean(item.text, 160);
      }
    const answer = {
      availability: clean(availability, 160),
      ...(trip ? { trip } : { budgetNaira }),
      ...(details && Object.keys(details).length ? { details } : {}),
    };
    const row = await ctx.db
      .query("privateReplies")
      .withIndex("by_member_round", (q) =>
        q.eq("memberId", member._id).eq("round", room.round),
      )
      .unique();
    // Older forms omit details entirely. Only an explicit empty object clears them.
    if (row && details === undefined && row.answer.details)
      answer.details = row.answer.details;
    if (room.destination) {
      const run = await ctx.db
        .query("searches")
        .withIndex("by_room", (q) => q.eq("roomId", room._id))
        .unique();
      if (run) {
        await ctx.db.patch(run._id, {
          state: "cancelled",
          costs: undefined,
          ...(run.state === "pending" && !run.diagnostic
            ? {
                diagnostic: {
                  reason: "cancelled" as const,
                  detail: "stale_revision" as const,
                  options: 0,
                },
              }
            : {}),
        });
        await scheduleProgress(ctx, room);
      }
    }
    const unfinished = await findDraft(ctx, member._id, room.round);
    if (unfinished) await ctx.db.delete(unfinished._id);
    const revision = mint();
    if (row) await ctx.db.patch(row._id, { answer, revision });
    else {
      await scheduleProgress(ctx, room);
      await ctx.db.insert("privateReplies", {
        memberId: member._id,
        round: room.round,
        answer,
        revision,
      });
    }
    return null;
  },
});
export const profile = mutation({
  args: { ...access, name: v.string(), avatar: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { member } = await verify(ctx, args);
    await ctx.db.patch(member._id, {
      name: clean(args.name, 40),
      avatar: checkedAvatar(args.avatar),
    });
    return null;
  },
});
export const deadline = mutation({
  args: { ...access, deadline: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { room, member } = await verify(ctx, args);
    if (member.role !== "host" || room.respondents || !room.destination) deny();
    const value = args.deadline;
    // The API resolves the exact local midnight. Bound even direct calls by UTC-12.
    if (
      value !== null &&
      (!Number.isSafeInteger(value) ||
        value <= Date.now() ||
        value >= Date.parse(room.destination.day) + 12 * 3600000)
    )
      deny();
    await ctx.db.patch(room._id, { deadline: value ?? undefined });
    return null;
  },
});
export const freeze = mutation({
  args: { ...access, count: v.number(), deadline: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { room, member } = await verify(ctx, args);
    if (
      member.role !== "host" ||
      room.respondents ||
      !room.destination ||
      !room.deadline ||
      room.deadline !== args.deadline ||
      room.deadline > Date.now() ||
      args.count < 2
    )
      deny();
    const snapshot = await ctx.db
      .query("snapshots")
      .withIndex("by_room_round", (q) =>
        q.eq("roomId", room._id).eq("round", room.round),
      )
      .unique();
    if (snapshot?.ready !== args.count) deny();
    const members = (
      await ctx.db
        .query("members")
        .withIndex("by_room", (q) => q.eq("roomId", room._id))
        .take(12)
    ).filter((m) => m.active);
    const respondents = [];
    for (const m of members) {
      const row = await ctx.db
        .query("privateReplies")
        .withIndex("by_member_round", (q) =>
          q.eq("memberId", m._id).eq("round", room.round),
        )
        .unique();
      if (row?.answer.trip) respondents.push(m._id);
    }
    if (respondents.length !== args.count || members.length !== snapshot.total)
      deny();
    await ctx.db.patch(room._id, { entryOpen: false, respondents });
    return null;
  },
});
export const closeEntry = mutation({
  args: access,
  returns: v.null(),
  handler: async (ctx, args) => {
    const { member, room } = await verify(ctx, args);
    if (member.role !== "host") deny();
    await ctx.db.patch(room._id, { entryOpen: false });
    return null;
  },
});
export const issueRecovery = mutation({
  args: auth,
  returns: v.object({ token: v.string(), expiresAt: v.number() }),
  handler: async (ctx, args) => {
    const { credential } = await verify(ctx, args);
    const token = mint(),
      expiresAt = Math.min(credential.expiresAt, Date.now() + recoveryLifetime);
    await ctx.db.patch(credential._id, {
      recoveryHash: await digest("recovery", token),
      recoveryExpiresAt: expiresAt,
    });
    return { token, expiresAt };
  },
});
export const recover = mutation({
  args: { roomId: v.id("rooms"), token: v.string() },
  returns: sessionResult,
  handler: async (ctx, { roomId, token }) => {
    const hash = await digest("recovery", token);
    const row = await ctx.db
      .query("credentials")
      .withIndex("by_recovery", (q) => q.eq("recoveryHash", hash))
      .unique();
    if (
      !row ||
      !row.recoveryExpiresAt ||
      row.recoveryExpiresAt <= Date.now() ||
      row.expiresAt <= Date.now()
    )
      deny();
    await identity(ctx, roomId, row.memberId);
    const session = mint(),
      expiresAt = Date.now() + sessionLifetime;
    await ctx.db.replace(row._id, {
      memberId: row.memberId,
      sessionHash: await digest("session", session),
      expiresAt,
    });
    return { roomId, session, expiresAt };
  },
});
export const signOut = mutation({
  args: auth,
  returns: v.null(),
  handler: async (ctx, args) => {
    const { credential } = await verify(ctx, args);
    await ctx.db.delete(credential._id);
    return null;
  },
});

// A forwarded plan link only identifies a room. Admission requires both the
// host's approval and the original requester's one-use browser secret.
async function pending(ctx: QueryCtx, room: Doc<"rooms">) {
  const rows = await ctx.db
    .query("admissions")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .take(12);
  return rows.filter((r) => r.round === room.round && r.expires > Date.now());
}
export const requestEntry = mutation({
  args: { roomId: v.id("rooms"), name: v.string() },
  returns: v.object({ token: v.string(), code: v.string() }),
  handler: async (ctx, { roomId, name }) => {
    const room = await ctx.db.get(roomId);
    if (room?.phase !== "confirmed") deny();
    const rows = await ctx.db
      .query("admissions")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .take(12);
    let count = 0;
    for (const r of rows)
      if (r.round !== room.round || r.expires <= Date.now())
        await ctx.db.delete(r._id);
      else count++;
    if (count >= 12) deny();
    const token = mint(),
      hash = await digest("admission", token);
    await ctx.db.insert("admissions", {
      roomId,
      name: clean(name, 40),
      round: room.round,
      hash,
      expires: Date.now() + 600000,
      approved: false,
    });
    return { token, code: hash.slice(0, 6) };
  },
});
export const admit = mutation({
  args: { ...auth, id: v.id("admissions"), allow: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { room, member } = await verify(ctx, args);
    if (member.role !== "host" || room.phase !== "confirmed") deny();
    const row = (await pending(ctx, room)).find((r) => r._id === args.id);
    if (!row || row.approved) deny();
    if (args.allow) await ctx.db.patch(row._id, { approved: true });
    else await ctx.db.delete(row._id);
    return null;
  },
});
export const claimEntry = mutation({
  args: { roomId: v.id("rooms"), token: v.string() },
  returns: v.union(v.null(), sessionResult),
  handler: async (ctx, { roomId, token }) => {
    const hash = await digest("admission", token);
    const row = await ctx.db
      .query("admissions")
      .withIndex("by_hash", (q) => q.eq("hash", hash))
      .unique();
    const room = await ctx.db.get(roomId);
    if (
      !row ||
      row.roomId !== roomId ||
      room?.phase !== "confirmed" ||
      row.round !== room.round ||
      row.expires <= Date.now()
    )
      deny();
    if (!row.approved) return null;
    const members = await ctx.db
      .query("members")
      .withIndex("by_room", (q) => q.eq("roomId", roomId))
      .take(12);
    if (members.length >= 12) throw new ConvexError("Room full");
    await ctx.db.delete(row._id);
    return addMember(ctx, room, row.name, "guest");
  },
});
