import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { models } from "./benchmark.ts";
import {
  applyTurn,
  modelTurn,
  conversationInput,
  emptyDraft,
  providerMessages,
  readyForReview,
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

const { $schema: _schema, ...parameters } = z.toJSONSchema(modelTurn, {
  io: "input",
  target: "draft-7",
  unrepresentable: "any",
});
const updateTool = {
  type: "function",
  function: {
    name: "update_reply",
    description:
      "Record the participant's explicit answers in their private draft. Include every new preference in changes. This never confirms or submits.",
    parameters,
  },
};
function decode(value: unknown) {
  const parsed = z
    .object({
      choices: z.array(
        z.object({
          message: z.object({
            content: z.string().nullish(),
            tool_calls: z
              .array(
                z.object({
                  function: z.object({
                    name: z.literal("update_reply"),
                    arguments: z.union([
                      z.string(),
                      z.record(z.string(), z.unknown()),
                    ]),
                  }),
                }),
              )
              .max(1)
              .nullish(),
          }),
        }),
      ),
    })
    .safeParse(value);
  const message = parsed.data?.choices[0]?.message;
  const args = message?.tool_calls?.[0]?.function.arguments;
  if (typeof args === "object") return args;
  const content = (args ?? message?.content)?.trim();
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

// An acknowledgement can be fluent while the JSON changes are empty.
// Give the second model a chance to extract the answer before advancing.
function skippedAnswer(input: ConversationInput, turn: ConversationTurn) {
  const { draft, reply } = turn;
  if (readyForReview(draft) || draft.partialTime) return false;
  const previous = input.previous?.at(-1)?.reply ?? "";
  if (
    /\b(needs|deal[ -]?breakers)\b[^.!?]*\?$/i.test(previous) &&
    (!draft.time ||
      !draft.budget ||
      (!draft.interest && !draft.details.interests))
  )
    return true;
  const question = reply.split(/[.!]/).at(-1) ?? "";
  if (!question.includes("?")) return false;
  if (/\b(needs|deal[ -]?breakers)\b/i.test(question))
    return !draft.interest && !draft.details.interests;
  if (/\b(activity|activities|what would you like to do)\b/i.test(question))
    return !draft.budget;
  if (/\b(budget|spend|how much)\b/i.test(question)) return !draft.time;
  return false;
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
      let firstTurn: ConversationTurn | undefined;
      for (const model of ["llama", "oss"] as const) {
        attempts++;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const useTool = model === "llama" && fullInput.mode === "message";
          // The retry fills gaps in this turn. Show it the same validated
          // draft its patch will be applied to, including partial answers.
          const attemptInput = firstTurn
            ? { ...fullInput, draft: firstTurn.draft }
            : fullInput;
          const messages = providerMessages(attemptInput, useTool);
          if (firstTurn)
            messages[0]!.content +=
              "\nCheck changes against the latest message before asking the next question. Include every explicit answer in changes, including free-text activities in details.interests. If ambiguous, ask for clarification.";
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
                messages,
                ...(useTool
                  ? { tools: [updateTool], tool_choice: "required" }
                  : {}),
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
          const turn = applyTurn(attemptInput, raw);
          if (
            turn &&
            model === "llama" &&
            fullInput.mode === "message" &&
            skippedAnswer(fullInput, turn)
          ) {
            firstTurn = turn;
            continue;
          }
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
      if (firstTurn)
        return { status: "ok", model: "llama", attempts, ...firstTurn };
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
