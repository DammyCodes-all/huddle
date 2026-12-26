import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { noopLogger } from "@mastra/core/logger";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import { models } from "./benchmark.ts";

export type Move = "inspectNearby" | "searchWider";
export type Choice = { move: Move; group: number };
type Env = Record<string, string | undefined>;
export type Coverage = {
  available: number;
  needed: number;
  groups: { nearby: number; canWiden: boolean }[];
};
type Research = {
  status: () => Coverage;
  apply: (choice: Choice) => Promise<void>;
  current: () => Promise<boolean>;
};
const summary = z.strictObject({
  available: z.int().min(0).max(9),
  needed: z.int().min(1).max(3),
  groups: z
    .array(
      z.strictObject({ nearby: z.int().min(0).max(20), canWiden: z.boolean() }),
    )
    .min(1)
    .max(3),
});
const input = z.strictObject({ group: z.int().min(0).max(2) });
const instructions =
  "Choose ONE tool per turn to find enough venues with published hours. Groups are numbered from zero. Prefer inspectNearby when a group has unchecked nearby leads. Use searchWider on a group with canWiden true when nearby data is exhausted. Never repeat a move on the same group. Use only the listed available choices. No prose.";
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
  const result = (reason: string) => ({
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
  // Rebuild each prompt from allowlisted counts. No provider text, chat
  // history, location, private constraint, or room identifier crosses this boundary.
  try {
    for (let step = 0; step < 3; step++) {
      const state = summary.parse(research.status());
      if (state.available >= state.needed) return result("covered");
      if (deadline.aborted || !(await research.current()))
        return result("cancelled");
      const allowed: Choice[] = [];
      for (const [group, bucket] of state.groups.entries()) {
        if (bucket.nearby > 0) allowed.push({ move: "inspectNearby", group });
        if (bucket.canWiden) allowed.push({ move: "searchWider", group });
      }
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
        tools: {
          inspectNearby: tool(
            "inspectNearby",
            "Check more existing nearby leads in the given group.",
          ),
          searchWider: tool(
            "searchWider",
            "Expand the radius for one group and check fresh leads.",
          ),
        },
      });
      agent.__setLogger(noopLogger);
      permitted = true;
      await agent.generate(JSON.stringify({ state, remaining }), {
        maxSteps: 1,
        activeTools: [...new Set(remaining.map((c) => c.move))],
        toolChoice: "required",
        modelSettings: { temperature: 0, maxOutputTokens: 96, maxRetries: 0 },
      });
      if (!completed) return result("fallback");
    }
    return result(
      research.status().available >= research.status().needed
        ? "covered"
        : "limit",
    );
  } catch {
    return result("fallback");
  }
}
