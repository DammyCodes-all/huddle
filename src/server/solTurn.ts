import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { models } from "./benchmark.ts";
import {
  applyTurn,
  conversationInput,
  emptyDraft,
  providerMessages,
  wireDraft,
  type ConversationInput,
  type ConversationTurn,
} from "./solConversation.ts";

export type TurnOutcome =
  | ({
      status: "ok";
      model: "llama" | "oss";
      attempts: number;
    } & ConversationTurn)
  | { status: "unavailable"; attempts: number };

const fixtures: Record<string, ConversationInput> = {
  missing: {
    mode: "message",
    focus: "time",
    message: "All day works for me.",
    draft: emptyDraft(),
    destination: {
      city: "Lagos",
      currency: "NGN",
      digits: 2,
      day: "2027-01-02",
    },
  },
  firm: {
    mode: "message",
    focus: "budget",
    message: "No pass 8k for everything, ride home join.",
    draft: {
      ...emptyDraft(),
      time: { from: 1020, until: 1260 },
    },
    destination: {
      city: "Lagos",
      currency: "NGN",
      digits: 2,
      day: "2027-01-02",
    },
  },
  flexible: {
    mode: "message",
    focus: "budget",
    message: "12 to 5, around 10k, I can stretch a bit.",
    draft: emptyDraft(),
    destination: {
      city: "Lagos",
      currency: "NGN",
      digits: 2,
      day: "2027-01-02",
    },
  },
  correction: {
    mode: "message",
    focus: "budget",
    message: "Scratch the 18k, 11k max including transport.",
    draft: {
      ...emptyDraft(),
      time: { from: 1020, until: 1260 },
      budget: { kind: "firm", amountMinor: 1800000 },
    },
    destination: {
      city: "Lagos",
      currency: "NGN",
      digits: 2,
      day: "2027-01-02",
    },
  },
};
export type Sample = keyof typeof fixtures;
export const samples = Object.keys(fixtures) as Sample[];

const input = z.strictObject({ mode: z.enum(["open", "message"]) });
const resultSchema = z.discriminatedUnion("status", [
  z.strictObject({
    status: z.literal("ok"),
    model: z.enum(["llama", "oss"]),
    attempts: z.number(),
    reply: z.string(),
    draft: wireDraft,
    chips: z.array(z.string()),
    summary: z.string().optional(),
  }),
  z.strictObject({
    status: z.literal("unavailable"),
    attempts: z.number(),
  }),
]);

function decode(value: unknown) {
  const text = z
    .object({
      choices: z.array(
        z.object({ message: z.object({ content: z.string() }) }),
      ),
    })
    .safeParse(value);
  const content = text.data?.choices[0]?.message.content.trim();
  if (!content) return;
  let raw: unknown;
  try {
    raw = JSON.parse(
      /^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i.exec(content)?.[1] ?? content,
    );
  } catch {
    return;
  }
  return raw;
}

export async function converseTurn(
  rawInput: ConversationInput,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
  timeoutMs = 12000,
): Promise<TurnOutcome> {
  const parsedInput = conversationInput.safeParse(rawInput);
  if (!parsedInput.success) return { status: "unavailable", attempts: 0 };
  const fullInput = parsedInput.data;
  const id = env.CLOUDFLARE_ACCOUNT_ID?.trim(),
    token = env.CLOUDFLARE_API_TOKEN?.trim();
  if (!token || !id || !/^[a-f0-9]{32}$/i.test(id))
    return { status: "unavailable", attempts: 0 };

  // Keep private message and draft in this invocation's closure, outside workflow input and snapshots.
  const step = createStep({
    id: "sol-conversation-turn",
    inputSchema: input,
    outputSchema: resultSchema,
    execute: async (): Promise<z.infer<typeof resultSchema>> => {
      let attempts = 0;
      for (const model of ["llama", "oss"] as const) {
        attempts++;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await request(
            `https://api.cloudflare.com/client/v4/accounts/${id}/ai/v1/chat/completions`,
            {
              method: "POST",
              redirect: "error",
              signal: controller.signal,
              headers: {
                Authorization: "Bearer " + token,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                model: models[model],
                messages: providerMessages(fullInput),
                max_tokens: 1024,
                stream: false,
              }),
            },
          );
          // Shared credentials and quota. Do not spend another call on 4xx or hard limits.
          if (!response.ok) {
            if ([500, 502, 503, 504].includes(response.status)) continue;
            break;
          }
          const raw = decode(await response.json().catch(() => null));
          const turn = applyTurn(fullInput, raw);
          if (turn)
            return {
              status: "ok",
              model,
              attempts,
              ...turn,
            };
        } catch {
          // Never pass provider bodies, credentials or transport exceptions into workflow traces.
        } finally {
          clearTimeout(timer);
        }
      }
      return { status: "unavailable", attempts };
    },
  });
  const workflow = createWorkflow({
    id: "sol-private-turn",
    inputSchema: input,
    outputSchema: resultSchema,
    retryConfig: { attempts: 0 },
    options: { shouldPersistSnapshot: () => false },
  })
    .then(step)
    .commit();
  const run = await workflow.createRun();
  const outcome = await run.start({ inputData: { mode: fullInput.mode } });
  return outcome.status === "success"
    ? outcome.result
    : { status: "unavailable", attempts: 2 };
}

export async function runTurn(
  sample: Sample,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
  timeoutMs = 12000,
) {
  return converseTurn(fixtures[sample]!, env, request, timeoutMs);
}
