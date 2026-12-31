import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { noopLogger } from "@mastra/core/logger";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import { models } from "./benchmark.ts";

const descriptions = {
  inspectNearby: "Inspect two unchecked leads in a group.",
  searchWider: "Expand a sparse search from 5 to 10 km.",
  nextPage:
    "Sample the next ten results in the same area, avoiding duplicates.",
  searchByCategory:
    "Search another requested category by its anonymous group number.",
  verifyVenue:
    "Verify one unchecked lead closest to an existing candidate, including source evidence.",
  compareCandidates:
    "Compare schedules, combined cost fit and proximity of candidates. Use group 0.",
  checkFeasibility:
    "Submit the candidate pool for final private route and budget checks. Ends research. Use group 0.",
};
export type Move = keyof typeof descriptions;
export type Choice = { move: Move; group: number };
export type ResearchReason =
  | "unconfigured"
  | "covered"
  | "cancelled"
  | "exhausted"
  | "fallback"
  | "submitted"
  | "limit";
type Env = Record<string, string | undefined>;
export type Coverage = z.infer<typeof summary>;
type Research = {
  status: () => Coverage;
  apply: (choice: Choice) => Promise<void>;
  current: () => Promise<boolean>;
};
const count = z.int().min(0).max(36);
const minute = z.int().min(0).max(1440);
const summary = z.strictObject({
  available: z.int().min(0).max(9),
  needed: z.int().min(1).max(3),
  groups: z
    .array(
      z.strictObject({
        nearby: count,
        canWiden: z.boolean(),
        canPage: z.boolean().optional(),
        unsearched: z.boolean().optional(),
        firstPage: count.optional(),
        added: count.optional(),
        rejected: count.optional(),
        nearCentre: count.optional(),
      }),
    )
    .min(1)
    .max(5),
  evidence: z
    .strictObject({
      detailsLeft: count,
      searchesLeft: count,
      candidates: z
        .array(
          z.strictObject({
            group: z.int().min(0).max(4),
            hours: z.tuple([minute, minute]),
            distance: z.enum(["under2km", "under5km", "outer"]),
            costFit: z.enum(["fits", "flexible", "overBudget", "unverified"]),
            priceKnown: z.boolean(),
            accessKnown: z.boolean(),
            menuKnown: z.boolean(),
            lastEntry: minute.optional(),
            extraCharge: z.boolean().optional(),
            stepFree: z.boolean().optional(),
            accessibleToilet: z.boolean().optional(),
          }),
        )
        .max(9),
      comparison: z
        .strictObject({ maxStops: count, closePairs: count })
        .optional(),
    })
    .optional(),
});
const input = z.strictObject({ group: z.int().min(0).max(4) });
const instructions =
  "Choose ONE listed remaining move with its exact zero-based group. No prose. Find distinct venues for the needed stops, using flexible visit lengths and respecting scheduled sessions. Hours and lastEntry are local minutes. Prioritize verifying venues with evidence gaps. Extra charges can make prices incomplete. On a full first page (8+ results) with few usable candidates prefer nextPage. Widen sparse searches. Try unsearched requested categories for variety. Verify a nearby lead to complement an existing stop. Compare schedules before submitting a complete set for feasibility. costFit includes known return fares for one stop. Seek alternatives to overBudget or unverified costs. Never infer missing evidence.";
export function permittedMoves(state: Coverage): Choice[] {
  const moves: Choice[] = [];
  const e = state.evidence;
  if (e && state.available >= 2 && !e.comparison)
    moves.push({ move: "compareCandidates", group: 0 });
  if (
    e &&
    state.available >= state.needed &&
    (state.needed === 1 || (e.comparison?.maxStops ?? 0) >= state.needed)
  )
    moves.push({ move: "checkFeasibility", group: 0 });
  if (e && state.available >= state.needed && !e.comparison && state.needed > 1)
    return moves;
  if (e && (!e.detailsLeft || moves.some((x) => x.move === "checkFeasibility")))
    return moves;
  for (const [group, b] of state.groups.entries()) {
    if (b.unsearched) {
      if (e?.searchesLeft) moves.push({ move: "searchByCategory", group });
      continue;
    }
    if (b.nearby) {
      moves.push({ move: "inspectNearby", group });
      if (e?.candidates.length) moves.push({ move: "verifyVenue", group });
    }
    if (e?.searchesLeft === 0) continue;
    if (b.canPage) moves.push({ move: "nextPage", group });
    if (b.canWiden) moves.push({ move: "searchWider", group });
  }
  return moves;
}
export async function researchAgent(
  research: Research,
  env: Env,
  request: typeof fetch = fetch,
) {
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim(),
    token = env.CLOUDFLARE_API_TOKEN?.trim();
  const choices: Choice[] = [];
  let calls = 0,
    permitted = false;
  const start = Date.now();
  const result = (reason: ResearchReason) => ({
    reason,
    choices,
    calls,
    elapsedMs: Date.now() - start,
  });
  if (!account || !token || !/^[a-f0-9]{32}$/i.test(account))
    return result("unconfigured");
  const baseURL =
    "https://api.cloudflare.com/client/v4/accounts/" + account + "/ai/v1";
  const deadline = AbortSignal.timeout(18000);
  const provider = createOpenAICompatible({
    name: "cloudflare",
    baseURL,
    fetch: async (url, init) => {
      if (
        String(url) !== baseURL + "/chat/completions" ||
        !permitted ||
        calls >= 3 ||
        deadline.aborted ||
        !(await research.current())
      )
        throw new Error("Planning unavailable");
      permitted = false;
      calls++;
      const headers = new Headers(init?.headers);
      headers.set("Authorization", "Bearer " + token);
      const signal = AbortSignal.any([
        deadline,
        AbortSignal.timeout(5500),
        ...(init?.signal ? [init.signal] : []),
      ]);
      try {
        const res = await request(url, {
          ...init,
          headers,
          signal,
          redirect: "error",
          cache: "no-store",
        });
        if (res.ok) return res;
      } catch {
        // Suppress provider details, including request headers.
      }
      // Convert retryable provider failures into a terminal SDK response.
      // The deterministic planner owns recovery, including on HTTP 429.
      return Response.json(
        { error: { message: "Planning unavailable" } },
        { status: 400 },
      );
    },
  });
  // Rebuild each prompt from allowlisted evidence. No provider text, chat
  // excerpt, exact location, individual limit, or room identifier crosses this boundary.
  try {
    for (let step = 0; step < 3; step++) {
      const state = summary.parse(research.status());
      if (
        (!state.evidence || state.needed === 1) &&
        state.available >= state.needed
      )
        return result("covered");
      if (deadline.aborted || !(await research.current()))
        return result("cancelled");
      const allowed = permittedMoves(state);
      const remaining = allowed.filter(
        (c) => !choices.some((x) => x.group === c.group && x.move === c.move),
      );
      if (!remaining.length) return result("exhausted");
      let claimed = false,
        completed = false;
      const tool = (move: Move, description: string) =>
        createTool({
          id: move,
          description,
          inputSchema: input,
          outputSchema: z.object({ accepted: z.boolean() }),
          execute: async ({ group }) => {
            if (
              claimed ||
              !remaining.some((c) => c.move === move && c.group === group)
            )
              return { accepted: false };
            claimed = true;
            if (deadline.aborted || !(await research.current()))
              return { accepted: false };
            choices.push({ move, group });
            try {
              await research.apply({ move, group });
              completed = true;
            } catch {
              return { accepted: false };
            }
            return { accepted: true };
          },
        });
      const agent = new Agent({
        id: "sol-research",
        name: "Sol",
        instructions,
        model: provider.chatModel(models.llama),
        maxRetries: 0,
        tools: Object.fromEntries(
          (Object.keys(descriptions) as Move[]).map((move) => [
            move,
            tool(move, descriptions[move]),
          ]),
        ),
      });
      agent.__setLogger(noopLogger);
      permitted = true;
      await agent.generate(
        JSON.stringify({ state, remaining, history: choices }),
        {
          maxSteps: 1,
          activeTools: [...new Set(remaining.map((c) => c.move))],
          toolChoice: "required",
          modelSettings: { temperature: 0, maxOutputTokens: 96, maxRetries: 0 },
        },
      );
      if (!completed) return result("fallback");
      if (choices.at(-1)?.move === "checkFeasibility")
        return result("submitted");
    }
    const last = summary.parse(research.status());
    const usable =
      last.evidence && last.needed > 1
        ? (last.evidence.comparison?.maxStops ?? 0)
        : last.available;
    return result(usable >= last.needed ? "covered" : "limit");
  } catch {
    return result("fallback");
  }
}
