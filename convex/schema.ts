import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import { details } from "./details.ts";
export const destination = v.object({
  city: v.string(),
  country: v.string(),
  zone: v.string(),
  lat: v.number(),
  lon: v.number(),
  currency: v.string(),
  digits: v.number(),
  day: v.string(),
});
export const activity = v.union(
  v.literal("restaurant"),
  v.literal("museum"),
  v.literal("park"),
  v.literal("cafe"),
  v.literal("cinema"),
);
export const trip = v.object({
  from: v.number(),
  until: v.number(),
  currency: v.string(),
  budgetMinor: v.union(v.number(), v.literal("flexible")),
  interest: activity,
  travel: v.union(
    v.null(),
    v.object({
      consent: v.literal(true),
      lat: v.number(),
      lon: v.number(),
      area: v.string(),
      mode: v.union(v.literal("walk"), v.literal("drive")),
    }),
  ),
});
export const reply = v.object({
  details: v.optional(details),
  availability: v.string(),
  budgetNaira: v.optional(v.union(v.number(), v.literal("flexible"))),
  trip: v.optional(trip),
});

export const recommendation = v.object({
  name: v.string(),
  url: v.string(),
  start: v.number(),
  duration: v.number(),
  costIncomplete: v.boolean(),
});
export const reveal = v.object({
  options: v.array(recommendation),
  expires: v.number(),
});
export default defineSchema({
  rooms: defineTable({
    destination: v.optional(destination),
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
    lastVoice: v.optional(v.number()),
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
    revision: v.optional(v.string()),
  }).index("by_member_round", ["memberId", "round"]),
  searches: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
    revision: v.string(),
    started: v.number(),
    state: v.union(
      v.literal("pending"),
      v.literal("done"),
      v.literal("cancelled"),
    ),
  }).index("by_room", ["roomId"]),
  searchUsage: defineTable({
    day: v.string(),
    runs: v.number(),
    last: v.number(),
  }).index("by_day", ["day"]),
  pendingBatches: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
  }).index("by_room_round", ["roomId", "round"]),
  // Only the internal publisher writes here. Never derive progress on read.
  snapshots: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
    reveal: v.optional(reveal),
    ready: v.number(),
    total: v.number(),
  }).index("by_room_round", ["roomId", "round"]),
});
