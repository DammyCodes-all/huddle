import { v } from "convex/values";
import { internal } from "./_generated/api.js";
import type { Doc } from "./_generated/dataModel.js";
import { internalMutation, type MutationCtx } from "./_generated/server.js";
import { publicProgress } from "./progress.ts";

const windowMs = 15000;
// Never write a dirty flag or last-reply timestamp to a document read by the room.
export async function scheduleProgress(ctx: MutationCtx, room: Doc<"rooms">) {
  const roomId = room._id,
    round = room.round;
  const pending = await ctx.db
    .query("pendingBatches")
    .withIndex("by_room_round", (q) =>
      q.eq("roomId", roomId).eq("round", round),
    )
    .unique();
  if (pending) return;
  const batch = await ctx.db.insert("pendingBatches", { roomId, round });
  const boundary = (Math.floor(Date.now() / windowMs) + 1) * windowMs;
  await ctx.scheduler.runAt(boundary, internal.batches.publish, { batch });
}

export const publish = internalMutation({
  args: { batch: v.id("pendingBatches") },
  returns: v.null(),
  handler: async (ctx, { batch }) => {
    const pending = await ctx.db.get(batch);
    if (!pending) return null;
    await ctx.db.delete(batch);
    const { roomId, round } = pending;
    const room = await ctx.db.get(roomId);
    if (!room || room.round !== round || room.phase !== "collecting")
      return null;
    const members = (
      await ctx.db
        .query("members")
        .withIndex("by_room", (q) => q.eq("roomId", roomId))
        .take(12)
    ).filter((m) => m.active);
    if (!members.length) return null;
    const replies = await Promise.all(
      members.map((m) =>
        ctx.db
          .query("privateReplies")
          .withIndex("by_member_round", (q) =>
            q.eq("memberId", m._id).eq("round", round),
          )
          .unique(),
      ),
    );
    const counts = publicProgress({
      ready: replies.filter(Boolean).length,
      total: members.length,
    });
    const previous = await ctx.db
      .query("snapshots")
      .withIndex("by_room_round", (q) =>
        q.eq("roomId", roomId).eq("round", round),
      )
      .unique();
    if ((previous?.reveal || previous?.searching) && room.destination) {
      const run = await ctx.db
        .query("searches")
        .withIndex("by_room", (q) => q.eq("roomId", roomId))
        .unique();
      if (!run || run.state === "cancelled" || run.round !== round)
        await ctx.db.patch(previous._id, {
          reveal: undefined,
          searching: undefined,
        });
    }
    if (!previous)
      await ctx.db.insert("snapshots", { roomId, round, ...counts });
    else if (previous.ready !== counts.ready || previous.total !== counts.total)
      await ctx.db.patch(previous._id, counts);
    return null;
  },
});
