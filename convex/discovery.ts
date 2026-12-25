"use node";
import { v } from "convex/values";
import { internalAction } from "./_generated/server.js";
import { cities, places, journey } from "../src/server/live.ts";
import { location } from "../src/server/location.ts";

const city = {
  city: v.string(),
  country: v.string(),
  zone: v.string(),
  lat: v.number(),
  lon: v.number(),
};
const failure = v.object({
  status: v.union(
    v.literal("invalid"),
    v.literal("empty"),
    v.literal("unavailable"),
    v.literal("configuration"),
    v.literal("quota"),
  ),
});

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

export const search = internalAction({
  args: {
    ...city,
    activity: v.union(
      v.literal("landmark"),
      v.literal("park"),
      v.literal("museum"),
      v.literal("restaurant"),
      v.literal("cafe"),
      v.literal("cinema"),
    ),
  },
  returns: v.union(
    failure,
    v.object({
      status: v.literal("ok"),
      value: v.array(
        v.object({
          name: v.string(),
          source: v.string(),
          checked: v.number(),
          provider: v.string(),
          lat: v.number(),
          lon: v.number(),
        }),
      ),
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
  handler: async (_ctx, { from, to, mode }) =>
    journey(from, to, mode, process.env.GEOAPIFY_API_KEY),
});
