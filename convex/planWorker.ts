"use node";
import { writeVenueCopy } from "../src/server/solVenue.ts";
import { browse } from "../src/server/browse.ts";
import { destination } from "./schema.ts";
import type { Doc } from "./_generated/dataModel.js";
import { v } from "convex/values";
import { internal } from "./_generated/api.js";
import { internalAction } from "./_generated/server.js";
import {
  discover,
  type Suggestion,
  type Input,
  type Cost,
} from "../src/server/itineraries.ts";
import {
  finishDiagnostic,
  type PlanDiagnostic,
} from "../src/server/diagnostic.ts";
export const run = internalAction({
  args: { id: v.id("searches"), revision: v.string() },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const input: Input | null = await ctx.runQuery(
      internal.planning.load,
      args,
    );
    if (!input) return null;
    let options: Suggestion[] = [];
    const costs: Cost[][] = [];
    const diagnostic: PlanDiagnostic = {};
    const began = Date.now();
    let providerCalls = 0;
    try {
      options = await discover(
        input,
        process.env,
        () => ctx.runQuery(internal.planning.current, args),
        (url, init) => {
          providerCalls++;
          return fetch(url, init);
        },
        costs,
        diagnostic,
        "includeVenues",
      );
    } catch {
      /* Publish a generic gap without private inputs. */
      diagnostic.reason = "error";
      diagnostic.detail = "worker_exception";
      diagnostic.stage = "worker";
      delete diagnostic.provider;
      console.error("Plan search worker failed", args.id);
    }
    diagnostic.elapsedMs = Date.now() - began;
    diagnostic.providerCalls = providerCalls;
    diagnostic.tentative = options.filter((o) => !!o.venueOnly).length;
    diagnostic.eligible = options.length - diagnostic.tentative;
    const finalDiagnostic = finishDiagnostic(
      diagnostic,
      Math.min(3, options.length),
    );
    if (!options.length)
      console.warn(
        "Plan search gap",
        args.id,
        finalDiagnostic.reason,
        finalDiagnostic.detail ?? "unknown",
      );
    const boundary = (Math.floor(Date.now() / 15000) + 1) * 15000;
    // Keep the existing room publication boundary even when wording is slow.
    await writeVenueCopy(
      options.flatMap((o) => [o, ...(o.onward ?? [])]),
      "match",
      process.env,
      boundary - Date.now() - 500,
    );
    await ctx.scheduler.runAt(boundary, internal.planning.release, {
      ...args,
      options: options.slice(0, 3),
      ...(options.length > 3 ? { more: options.slice(3) } : {}),
      diagnostic: finalDiagnostic,
      ...(options.length ? { costs } : {}),
    });
    return null;
  },
});

export const explore = internalAction({
  args: {
    id: v.id("explorations"),
    started: v.number(),
    destination,
    proposal: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (
    ctx,
    { id, started, destination, proposal },
  ): Promise<null> => {
    let items: Doc<"explorations">["items"] = [];
    try {
      items = await browse(destination, proposal, process.env);
    } catch {
      /* Provider gaps are retriable. */
    }
    await writeVenueCopy(
      items,
      "explore",
      process.env,
      started + 119000 - Date.now(),
    );
    await ctx.runMutation(internal.explore.finish, { id, started, items });
    return null;
  },
});
