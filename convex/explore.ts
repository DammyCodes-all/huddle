import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api.js";
import {
  internalMutation,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server.js";
import type { Id } from "./_generated/dataModel.js";
import { verify } from "./guests.ts";
import { listing } from "./schema.ts";

const auth = { roomId: v.id("rooms"), session: v.string(), round: v.number() };
const ttl = 15 * 60_000;
async function access(
  ctx: QueryCtx,
  args: { roomId: Id<"rooms">; session: string; round: number },
) {
  const { room, member } = await verify(ctx, args);
  if (!room.destination || room.respondents)
    throw new ConvexError("Unavailable");
  const snapshot = await ctx.db
    .query("snapshots")
    .withIndex("by_room_round", (q) =>
      q.eq("roomId", room._id).eq("round", room.round),
    )
    .unique();
  if (snapshot?.searching || snapshot?.reveal)
    throw new ConvexError("Unavailable");
  const row = await ctx.db
    .query("explorations")
    .withIndex("by_room", (q) => q.eq("roomId", room._id))
    .unique();
  const mine = await ctx.db
    .query("bookmarks")
    .withIndex("by_member_round", (q) =>
      q.eq("memberId", member._id).eq("round", room.round),
    )
    .unique();
  return {
    room,
    member,
    mine,
    row: row?.round === room.round ? row : null,
    previous: row,
    destination: room.destination,
  };
}
export const read = query({
  args: auth,
  handler: async (ctx, args) => {
    const { row, mine, room } = await access(ctx, args);
    const now = Date.now();
    return {
      proposal: room.isIdea ? room.title : null,
      items: row && row.started + ttl > now ? row.items : [],
      pending: !!row?.pending && row.started + 120000 > now,
      expires: row ? row.started + ttl : 0,
      saved: mine?.items ?? [],
      shared: (row?.shared ?? [])
        .filter((x) => x.visibleAt <= now)
        .map(({ name, url, activity, point }) => ({
          name,
          url,
          activity,
          ...(point ? { point } : {}),
        }))
        .sort((a, b) => a.url.localeCompare(b.url)),
    };
  },
});
export const start = mutation({
  args: auth,
  returns: v.null(),
  handler: async (ctx, args) => {
    const { row, previous, room, destination } = await access(ctx, args);
    const started = Date.now();
    if (
      row &&
      ((row.items.length && started < row.started + ttl) ||
        (row.pending && started < row.started + 120000))
    )
      return null;
    const day = new Date(started).toISOString().slice(0, 10);
    const usage = await ctx.db
      .query("browseUsage")
      .withIndex("by_day", (q) => q.eq("day", day))
      .unique();
    if (
      (row && started - row.started < 60000) ||
      (usage && (usage.runs >= 8 || started - usage.last < 15000))
    )
      throw new ConvexError("Search limit");
    if (usage)
      await ctx.db.patch(usage._id, { runs: usage.runs + 1, last: started });
    else await ctx.db.insert("browseUsage", { day, runs: 1, last: started });
    const value = {
      roomId: room._id,
      round: room.round,
      started,
      pending: true,
      items: [],
      shared: row?.shared ?? [],
    };
    if (previous) await ctx.db.replace(previous._id, value);
    const id = previous
      ? previous._id
      : await ctx.db.insert("explorations", value);
    await ctx.scheduler.runAfter(0, internal.planWorker.explore, {
      id,
      started,
      destination,
      ...(room.isIdea ? { proposal: room.title } : {}),
    });
    await ctx.scheduler.runAfter(ttl, internal.explore.expire, { id, started });
    return null;
  },
});
const job = { id: v.id("explorations"), started: v.number() };
export const expire = internalMutation({
  args: job,
  returns: v.null(),
  handler: async (ctx, { id, started }) => {
    if ((await ctx.db.get(id))?.started === started)
      await ctx.db.patch(id, { items: [], pending: false });
    return null;
  },
});
export const finish = internalMutation({
  args: { ...job, items: v.array(listing) },
  returns: v.null(),
  handler: async (ctx, { id, started, items }) => {
    const row = await ctx.db.get(id);
    if (
      !row?.pending ||
      row.started !== started ||
      Date.now() >= started + 120000
    )
      return null;
    const room = await ctx.db.get(row.roomId);
    if (
      room?.round !== row.round ||
      room.phase !== "collecting" ||
      room.respondents
    )
      return null;
    await ctx.db.patch(id, { items, pending: false });
    return null;
  },
});
export const change = mutation({
  args: {
    ...auth,
    url: v.string(),
    action: v.union(v.literal("save"), v.literal("remove"), v.literal("share")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { member, mine, row } = await access(ctx, args);
    const items = (mine?.items ?? []).filter((x) => x.url !== args.url);
    if (args.action === "remove") {
      if (mine) await ctx.db.patch(mine._id, { items });
      return null;
    }
    const item = row?.items.find((x) => x.url === args.url);
    if (!row || !item || row.started + ttl <= Date.now())
      throw new ConvexError("Refresh places");
    const { name, url, activity, point } = item;
    const ref = { name, url, activity, ...(point ? { point } : {}) };
    if (args.action === "share") {
      if (row.shared.some((x) => x.url === url)) return null;
      if (row.shared.length >= 48) throw new ConvexError("Room full");
      const visibleAt = (Math.floor(Date.now() / 15000) + 1) * 15000;
      await ctx.db.patch(row._id, {
        shared: [...row.shared, { ...ref, visibleAt }],
      });
    } else {
      if (items.length >= 48) throw new ConvexError("Room full");
      items.push(ref);
      if (mine) await ctx.db.patch(mine._id, { items });
      else
        await ctx.db.insert("bookmarks", {
          memberId: member._id,
          round: args.round,
          items,
        });
    }
    return null;
  },
});
