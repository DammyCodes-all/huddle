import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

import { details } from "./details.ts";
export const solOpening = v.object({
  reply: v.string(),
  chips: v.array(v.string()),
});
export const destination = v.object({
  city: v.string(),
  country: v.string(),
  zone: v.string(),
  lat: v.number(),
  lon: v.number(),
  currency: v.string(),
  digits: v.number(),
  day: v.string(),
  stops: v.optional(v.union(v.literal(1), v.literal(2), v.literal(3))),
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
  targetMinor: v.optional(v.number()),
  interest: v.union(activity, v.literal("any")),
  travel: v.union(
    v.null(),
    v.object({
      consent: v.literal(true),
      lat: v.number(),
      lon: v.number(),
      area: v.string(),
      rate: v.optional(
        v.object({
          baseMinor: v.number(),
          kmMinor: v.number(),
          minuteMinor: v.optional(v.number()),
        }),
      ),
      fixedFareMinor: v.optional(v.number()),
      maxFareMinor: v.optional(v.number()),
      mode: v.union(
        v.literal("walk"),
        v.literal("drive"),
        v.literal("wheelchair"),
      ),
    }),
  ),
});
export const reply = v.object({
  details: v.optional(details),
  availability: v.string(),
  budgetNaira: v.optional(v.union(v.number(), v.literal("flexible"))),
  trip: v.optional(trip),
});

// Optional for previously saved places and in-flight rounds. Only a public
// listing can populate this field, never a guest's travel origin.
const venuePoint = v.optional(v.object({ lat: v.number(), lon: v.number() }));
const venueActivity = v.union(
  v.literal("swim"),
  v.literal("concert"),
  v.literal("event"),
  activity,
  v.literal("beach"),
  v.literal("bowling"),
  v.literal("arcade"),
  v.literal("gallery"),
  v.literal("waterpark"),
  v.literal("themepark"),
  v.literal("zoo"),
  v.literal("aquarium"),
  v.literal("golf"),
  v.literal("escape"),
  v.literal("mall"),
);
const stop = {
  activity: v.optional(venueActivity),
  about: v.optional(v.string()),
  point: venuePoint,
  beach: v.optional(v.boolean()),
  facts: v.optional(
    v.object({
      area: v.optional(v.string()),
      dayPassMinor: v.optional(v.number()),
      evidence: v.optional(
        v.array(
          v.object({
            key: v.string(),
            source: v.string(),
            checked: v.number(),
            day: v.string(),
          }),
        ),
      ),
      sessions: v.optional(
        v.array(
          v.object({
            title: v.string(),
            ticketMinor: v.optional(v.number()),
            doors: v.optional(v.number()),
            minimumAge: v.optional(v.number()),
            start: v.number(),
            duration: v.number(),
          }),
        ),
      ),
      checked: v.optional(v.number()),
      site: v.optional(v.string()),
      rate: v.optional(
        v.object({
          minor: v.number(),
          unit: v.union(
            v.literal("lane"),
            v.literal("team"),
            v.literal("game"),
            v.literal("session"),
            v.literal("group"),
          ),
          capacity: v.optional(v.number()),
        }),
      ),
      hireMinor: v.optional(v.number()),
      menuHighMinor: v.optional(v.number()),
      listedAdmissionMinor: v.optional(v.number()),
      priceConflict: v.optional(v.boolean()),
      admissionMinor: v.optional(v.number()),
      menuMinor: v.optional(v.number()),
      wheelchair: v.optional(v.boolean()),
      siteHours: v.optional(v.boolean()),
      lastEntry: v.optional(v.number()),
      setMealMinor: v.optional(v.number()),
      mealTotal: v.optional(v.boolean()),
      chargeMinor: v.optional(v.number()),
      extraCharge: v.optional(v.boolean()),
      stepFree: v.optional(v.boolean()),
      accessibleToilet: v.optional(v.boolean()),
    }),
  ),
  name: v.string(),
  url: v.string(),
  start: v.number(),
  duration: v.number(),
};
export const recommendation = v.object({
  optionId: v.optional(v.string()),
  hoursUnverified: v.optional(v.literal(true)),
  venueOnly: v.optional(v.union(v.literal("idea"), v.literal("review"))),
  ...stop,
  comparison: v.optional(v.union(v.literal("tradeoff"), v.literal("shorter"))),
  onward: v.optional(v.array(v.object(stop))),
  costIncomplete: v.boolean(),
});
export const privateCost = v.object({
  travelMinor: v.union(v.number(), v.null()),
  admissionMinor: v.union(v.number(), v.null()),
  estimated: v.boolean(),
  ceiling: v.optional(v.boolean()),
});
// Server-only search diagnostics. Never add this to a shared snapshot.
export const planDiagnostic = v.object({
  reason: v.union(
    v.literal("found"),
    v.literal("configuration"),
    v.literal("invalid_input"),
    v.literal("consent"),
    v.literal("firm_need"),
    v.literal("provider"),
    v.literal("no_candidates"),
    v.literal("no_feasible_plan"),
    v.literal("cancelled"),
    v.literal("timeout"),
    v.literal("error"),
  ),
  detail: v.optional(
    v.union(
      v.literal("missing_geoapify_key"),
      v.literal("destination_invalid"),
      v.literal("currency_mismatch"),
      v.literal("past_date"),
      v.literal("clock_change"),
      v.literal("participant_count"),
      v.literal("missing_travel_consent"),
      v.literal("firm_need_unverified"),
      v.literal("quota"),
      v.literal("unavailable"),
      v.literal("configuration"),
      v.literal("invalid_response"),
      v.literal("empty"),
      v.literal("no_venues"),
      v.literal("no_eligible_venues"),
      v.literal("proposal_mismatch"),
      v.literal("access_requirements"),
      v.literal("stale_evidence"),
      v.literal("budget"),
      v.literal("schedule"),
      v.literal("routing_failed"),
      v.literal("final_checks"),
      v.literal("stale_revision"),
      v.literal("deadline"),
      v.literal("worker_exception"),
      v.literal("unclassified"),
    ),
  ),
  stage: v.optional(
    v.union(
      v.literal("preflight"),
      v.literal("places"),
      v.literal("details"),
      v.literal("filter"),
      v.literal("routing"),
      v.literal("ranking"),
      v.literal("research"),
      v.literal("worker"),
    ),
  ),
  provider: v.optional(
    v.union(
      v.literal("geoapify"),
      v.literal("openrouteservice"),
      v.literal("firecrawl"),
      v.literal("cloudflare"),
      v.literal("wikipedia"),
    ),
  ),
  searches: v.optional(v.number()),
  details: v.optional(v.number()),
  leads: v.optional(v.number()),
  rejected: v.optional(v.number()),
  candidates: v.optional(v.number()),
  routes: v.optional(v.number()),
  elapsedMs: v.optional(v.number()),
  eligible: v.optional(v.number()),
  tentative: v.optional(v.number()),
  providerCalls: v.optional(v.number()),
  // Earlier development runs recorded presentation counts and stop reasons.
  displayed: v.optional(v.number()),
  stop: v.optional(v.string()),
  options: v.optional(v.number()),
  research: v.optional(
    v.union(
      v.literal("off"),
      v.literal("unconfigured"),
      v.literal("covered"),
      v.literal("cancelled"),
      v.literal("exhausted"),
      v.literal("fallback"),
      v.literal("submitted"),
      v.literal("limit"),
    ),
  ),
});
export const reveal = v.object({
  more: v.optional(v.array(recommendation)),
  options: v.array(recommendation),
  expires: v.number(),
});
const reference = {
  point: venuePoint,
  name: v.string(),
  url: v.string(),
  activity: venueActivity,
};
export const listing = v.object({
  ...reference,
  facts: stop.facts,
  about: v.optional(v.string()),
  checked: v.number(),
  opens: v.optional(v.number()),
  closes: v.optional(v.number()),
  siteHours: v.boolean(),
  price: v.optional(v.number()),
  meal: v.boolean(),
});
export const stage = v.union(
  v.literal("review"),
  v.literal("vote"),
  v.literal("runoff"),
  v.literal("wheel"),
  v.literal("confirmed"),
);
export const decision = v.object({
  stage,
  version: v.number(),
  choices: v.array(v.number()),
  closes: v.number(),
});
export const attendance = v.union(
  v.literal("Going"),
  v.literal("Maybe"),
  v.literal("Can’t make it"),
);
export default defineSchema({
  planReplies: defineTable({
    memberId: v.id("members"),
    round: v.number(),
    cost: v.optional(privateCost),
    reply: v.optional(attendance),
  }).index("by_member_round", ["memberId", "round"]),
  admissions: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
    name: v.string(),
    hash: v.string(),
    expires: v.number(),
    approved: v.boolean(),
  })
    .index("by_room", ["roomId"])
    .index("by_hash", ["hash"]),
  decisions: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
    current: decision,
    expires: v.number(),
    duration: v.number(),
    roster: v.array(v.id("members")),
    options: v.array(recommendation),
    // Record participation separately from aggregate counts. Never store voter-choice pairs.
    submitted: v.array(v.id("members")),
    counts: v.array(v.number()),
    reviewed: v.optional(v.array(v.number())),
  }).index("by_room_round", ["roomId", "round"]),
  explorations: defineTable({
    roomId: v.id("rooms"),
    round: v.number(),
    started: v.number(),
    pending: v.boolean(),
    items: v.array(listing),
    shared: v.array(v.object({ ...reference, visibleAt: v.number() })),
  }).index("by_room", ["roomId"]),
  bookmarks: defineTable({
    memberId: v.id("members"),
    round: v.number(),
    items: v.array(v.object(reference)),
  }).index("by_member_round", ["memberId", "round"]),
  browseUsage: defineTable({
    day: v.string(),
    runs: v.number(),
    last: v.number(),
  }).index("by_day", ["day"]),
  rooms: defineTable({
    solOpening: v.optional(solOpening),
    destination: v.optional(destination),
    inviteHash: v.string(),
    title: v.optional(v.string()),
    isIdea: v.optional(v.boolean()),
    phase: v.union(
      v.literal("collecting"),
      v.literal("planning"),
      v.literal("confirmed"),
    ),
    entryOpen: v.boolean(),
    deadline: v.optional(v.number()),
    respondents: v.optional(v.array(v.id("members"))),
    round: v.number(),
  }),
  members: defineTable({
    avatar: v.optional(v.number()),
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
    inferenceTokens: v.optional(v.number()),
    turnVersion: v.optional(v.number()),
    pendingTurn: v.optional(
      v.object({
        round: v.number(),
        id: v.string(),
        kind: v.optional(v.union(v.literal("voice"), v.literal("converse"))),
      }),
    ),
    expiresAt: v.number(),
    recoveryHash: v.optional(v.string()),
    recoveryExpiresAt: v.optional(v.number()),
  })
    .index("by_viewer", ["viewerHash"])
    .index("by_session", ["sessionHash"])
    .index("by_recovery", ["recoveryHash"]),
  solDrafts: defineTable({
    memberId: v.id("members"),
    round: v.number(),
    revision: v.number(),
    body: v.string(),
  }).index("by_member_round", ["memberId", "round"]),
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
    costs: v.optional(v.array(v.array(privateCost))),
    diagnostic: v.optional(planDiagnostic),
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
    searching: v.optional(v.boolean()),
    roomId: v.id("rooms"),
    round: v.number(),
    reveal: v.optional(reveal),
    ready: v.number(),
    total: v.number(),
  }).index("by_room_round", ["roomId", "round"]),
});
