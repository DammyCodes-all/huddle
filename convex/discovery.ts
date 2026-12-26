"use node";
import { roundTrip, routing } from "../src/server/travel.ts";
import { v } from "convex/values";
import { internalAction } from "./_generated/server.js";
import { verifyPage } from "../src/server/sourceCheck.ts";
import { cities, places, journey, explore } from "../src/server/live.ts";
import { location } from "../src/server/location.ts";

const city = {
  city: v.string(),
  country: v.string(),
  zone: v.string(),
  lat: v.number(),
  lon: v.number(),
};
const errorStatus = v.union(
  v.literal("invalid"),
  v.literal("empty"),
  v.literal("unavailable"),
  v.literal("configuration"),
  v.literal("quota"),
);
const failure = v.object({ status: errorStatus });

// Development tools only. No database writes, device locations, or member data.
export const resolve = internalAction({
  args: { query: v.string(), country: v.string() },
  returns: v.union(
    failure,
    v.object({
      status: v.literal("ok"),
      value: v.array(
        v.object({ ...city, currency: v.string(), digits: v.number() }),
      ),
    }),
  ),
  handler: async (_ctx, { query, country }) => cities(query, country),
});

const category = v.union(
  v.literal("museum"),
  v.literal("restaurant"),
  v.literal("cafe"),
  v.literal("park"),
  v.literal("cinema"),
);
const lead = v.object({
  name: v.string(),
  source: v.string(),
  checked: v.number(),
  provider: v.string(),
  lat: v.number(),
  lon: v.number(),
});
export const search = internalAction({
  args: {
    ...city,
    activity: v.union(v.literal("landmark"), category),
  },
  returns: v.union(
    failure,
    v.object({
      status: v.literal("ok"),
      value: v.array(lead),
    }),
  ),
  handler: async (_ctx, { activity, ...center }) => {
    const selected = location.safeParse(center).data;
    if (!selected) return { status: "invalid" as const };
    return places(selected, activity, process.env.GEOAPIFY_API_KEY);
  },
});

// The two points must be public landmarks for this development probe.
const point = v.object({ lat: v.number(), lon: v.number() });
export const route = internalAction({
  args: {
    provider: v.optional(v.union(v.literal("geoapify"), v.literal("ors"))),
    from: point,
    to: point,
    mode: v.union(v.literal("walk"), v.literal("drive")),
  },
  returns: v.union(
    failure,
    v.object({
      status: v.literal("ok"),
      value: v.object({
        minutes: v.number(),
        meters: v.number(),
        fare: v.null(),
      }),
    }),
  ),
  handler: async (_ctx, { from, to, mode, provider }) =>
    journey(
      from,
      to,
      mode,
      provider === "ors"
        ? process.env.OPENROUTESERVICE_API_KEY
        : process.env.GEOAPIFY_API_KEY,
      fetch,
      provider,
    ),
});

export const areas = internalAction({
  args: {
    ...city,
    centres: v.array(point),
    activities: v.array(category),
  },
  returns: v.object({
    status: v.union(errorStatus, v.literal("ok")),
    calls: v.number(),
    items: v.array(lead),
  }),
  handler: async (_ctx, { centres, activities, ...center }) => {
    const selected = location.safeParse(center).data;
    if (!selected) return { status: "invalid" as const, calls: 0, items: [] };
    return explore(selected, centres, activities, process.env.GEOAPIFY_API_KEY);
  },
});

export const sourceCheck = internalAction({
  args: { sample: v.union(v.literal("park"), v.literal("museum")) },
  returns: v.union(
    failure,
    v.object({
      status: v.literal("ok"),
      price: v.boolean(),
      hours: v.boolean(),
    }),
  ),
  handler: async (_ctx, { sample }) =>
    verifyPage(sample, process.env.FIRECRAWL_API_KEY),
});

export const configured = internalAction({
  args: {},
  returns: v.object({
    geoapify: v.boolean(),
    openrouteservice: v.boolean(),
    firecrawl: v.boolean(),
    cloudflare: v.boolean(),
    assemblyai: v.boolean(),
  }),
  handler: async () => ({
    geoapify: !!process.env.GEOAPIFY_API_KEY,
    openrouteservice: !!process.env.OPENROUTESERVICE_API_KEY,
    firecrawl: !!process.env.FIRECRAWL_API_KEY,
    cloudflare: !!(
      process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN
    ),
    assemblyai: !!process.env.ASSEMBLYAI_API_KEY,
  }),
});

// The development preview starts at the public city centre, never a participant location.
// Summaries deliberately omit venue lists and member-level details.
export const preview = internalAction({
  args: {
    ...city,
    activity: category,
    mode: v.union(v.literal("walk"), v.literal("drive")),
  },
  returns: v.union(
    failure,
    v.object({
      status: v.literal("ok"),
      leads: v.number(),
      out: v.array(v.number()),
      back: v.array(v.number()),
      fare: v.null(),
    }),
  ),
  handler: async (_ctx, { activity, mode, ...center }) => {
    const selected = location.safeParse(center).data;
    if (!selected) return { status: "invalid" as const };
    const result = await explore(
      selected,
      [selected],
      [activity],
      process.env.GEOAPIFY_API_KEY,
    );
    if (result.status !== "ok") return { status: result.status };
    const category = v.union(
      v.literal("museum"),
      v.literal("restaurant"),
      v.literal("cafe"),
      v.literal("park"),
      v.literal("cinema"),
    );
    const lead = result.items[0];
    if (!lead) return { status: "empty" as const };
    const trip = await roundTrip(selected, [lead], mode, routing(process.env));
    if (trip.status !== "ok") return trip;
    const [out, back] = trip.legs;
    if (!out || !back) return { status: "invalid" as const };
    return {
      status: "ok" as const,
      leads: result.items.length,
      out: [out.minimumMinutes, out.minutes],
      back: [back.minimumMinutes, back.minutes],
      fare: null,
    };
  },
});
