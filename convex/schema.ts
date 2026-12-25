import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import { details } from "./details.ts";
export const reply = v.object({
  details: v.optional(details),
  availability: v.string(),
  budgetNaira: v.union(v.number(), v.literal("flexible")),
});

export default defineSchema({
  rooms: defineTable({
    inviteHash: v.string(),
    title: v.optional(v.string()),
    phase: v.union(
      v.literal("collecting"),
      v.literal("planning"),
      v.literal("confirmed"),
    ),
    entryOpen: v.boolean(),
    round: v.number(),
  }),
  members: defineTable({
    roomId: v.id("rooms"),
    name: v.string(),
    role: v.union(v.literal("host"), v.literal("guest")),
    active: v.boolean(),
  }).index("by_room", ["roomId"]),
  // One row per membership. Recovery replaces the session in the same transaction.
  credentials: defineTable({
    memberId: v.id("members"),
    sessionHash: v.string(),
    viewerHash: v.optional(v.string()),
    // Private sequencing only. Recovery replaces this credential and cancels pending work.
    lastInference: v.optional(v.number()),
    turnVersion: v.optional(v.number()),
    pendingTurn: v.optional(v.object({ round: v.number(), id: v.string() })),
    expiresAt: v.number(),
    recoveryHash: v.optional(v.string()),
    recoveryExpiresAt: v.optional(v.number()),
  })
    .index("by_viewer", ["viewerHash"])
    .index("by_session", ["sessionHash"])
    .index("by_recovery", ["recoveryHash"]),
  privateReplies: defineTable({
    memberId: v.id("members"),
    round: v.number(),
    answer: reply,
  }).index("by_member_round", ["memberId", "round"]),
  pendingBatches: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
  }).index("by_room_round", ["roomId", "round"]),
  // Only the internal publisher writes here. Never derive progress on read.
  snapshots: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
    ready: v.number(),
    total: v.number(),
  }).index("by_room_round", ["roomId", "round"]),
});
