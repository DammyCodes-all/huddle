import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { models } from "./benchmark.ts";
import { extract, preferences, prompt } from "./preferences.ts";

const samples = {
  missing: "Friday after work dey fine for me.",
  firm: "Abeg, no pass 8k for everything, ride home join. Saturday morning works.",
  flexible: "I fit do around 10k on Sunday afternoon, but I can stretch a bit.",
  correction:
    "Friday night works. Scratch the 18k, 11k max including transport.",
};
const input = z.strictObject({
  privateTurn: z.boolean(),
});
type Sample = keyof typeof samples;
const fields = z.strictObject({
  day: z.enum(["Friday", "Saturday", "Sunday"]),
  period: z.enum(["morning", "afternoon", "evening", "night"]),
  amount: z.number().int().nonnegative().nullable(),
  limit: z.enum(["firm", "approximate", "unknown"]),
  transportIncluded: z.boolean().nullable(),
});
const question = z.enum(["budget", "maximum", "confirm"]);
const result = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("preferences"), draft: preferences }),
  z.strictObject({ status: z.literal("typed"), attempts: z.number() }),
  z.strictObject({
    status: z.literal("draft"),
    draft: fields,
    ask: question,
    reply: z.string(),
    wording: z.enum(["model", "fallback"]),
    model: z.enum(["llama", "oss"]),
    attempts: z.number(),
  }),
]);
type Result = z.infer<typeof result>;
const system = `You are Sol, a warm Lagos outing planner. Read one private message. Return a single raw JSON object without Markdown. Field types and allowed values:
{"day":"Friday" or "Saturday" or "Sunday","period":"morning" or "afternoon" or "evening" or "night","amount":integer or null,"limit":"firm" or "approximate" or "unknown","transportIncluded":true or false or null,"reply":"..."}
After work means evening. k means thousand naira. Use the latest amount. A maximum ("max", "no pass") is always firm, "around" means approximate. Keep night distinct from evening. Never add a fare or guess missing information. If no budget was given use amount null and limit "unknown". If transport is not mentioned use null.
Write a natural, gentle reply of at most 25 words, no pressure or stereotypes. Ask exactly one question. If no amount, ask for a comfortable budget including the ride home. If approximate, ask for the maximum. Otherwise invite them to check your understanding. Never repeat amounts or imply they agreed to attend. Acknowledge the day briefly like a friend. Never say stretch, afford, confirmation or push. Examples: “Friday works! What budget feels comfortable, including your ride home?” “Got you. What’s the most you’d feel comfortable spending?” “Got it. Does that sound right to you?”`;

// Only the restricted fixture vocabulary is supported here. Reject contradictory
// extractions rather than letting a model loosen a limit or silently change a date.
function matchesMessage(message: string, draft: z.infer<typeof fields>) {
  const amounts = [...message.matchAll(/\b(\d+)k\b/gi)];
  const last = amounts.at(-1);
  const amount = last ? Number(last[1]) * 1000 : null;
  if (draft.amount !== amount) return false;
  if (/\b(max|no pass)\b/i.test(message) && draft.limit !== "firm")
    return false;
  if (/\baround\b/i.test(message) && draft.limit !== "approximate")
    return false;
  const included = /including transport|ride home join/i.test(message);
  if (draft.transportIncluded !== (included ? true : null)) return false;
  const when = message.toLowerCase().replace("after work", "evening");
  return when.includes(draft.day.toLowerCase()) && when.includes(draft.period);
}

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
function parseDraft(raw: unknown, message: string) {
  const parsed = fields
    .extend({
      limit: fields.shape.limit.nullish(),
      reply: z.string().trim().min(1).max(180),
    })
    .safeParse(raw);
  if (!parsed.success) return;
  const { reply, limit, ...rest } = parsed.data;
  // A missing amount can never be a firm or flexible commitment.
  const draft = fields.safeParse({
    ...rest,
    limit: rest.amount === null ? "unknown" : limit,
  });
  if (!draft.success || (rest.amount !== null && limit === "unknown")) return;
  if (!matchesMessage(message, draft.data)) return;
  const ask =
    rest.amount === null
      ? "budget"
      : limit === "approximate"
        ? "maximum"
        : "confirm";
  const fallback = {
    budget: "What budget feels comfortable for you, including the ride home?",
    maximum:
      "What’s the most you’d feel comfortable spending, including your ride home?",
    confirm: "Does that sound right, or would you like to change anything?",
  };
  const topic = {
    budget: /budget|spend|how much/i,
    maximum: /most|maximum|limit|cap|highest|how high/i,
    confirm: /right|correct|confirm|sound|look good|okay/i,
  };
  const safe =
    /^[^?\d₦$<>]*\?$/u.test(reply) &&
    reply.split(/\s+/).length <= 25 &&
    !/stretch|afford|confirmation|push|splurge|increase|commit|booked|locked in/i.test(
      reply,
    ) &&
    topic[ask].test(reply) &&
    (ask !== "maximum" || /comfort|happy|okay|works for you/i.test(reply)) &&
    (ask !== "budget" || /ride|transport|journey home/i.test(reply));
  return {
    draft: draft.data,
    ask,
    reply: safe ? reply : fallback[ask],
    wording: safe ? "model" : "fallback",
  } as const;
}

export async function runTurn(
  sample: Sample,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
  timeoutMs = 12000,
) {
  const outcome = await executeTurn(
    samples[sample],
    false,
    env,
    request,
    timeoutMs,
  );
  if (outcome.status === "preferences")
    throw new Error("Unexpected workflow result");
  return outcome;
}

export async function interpret(
  message: string,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
) {
  if (!message.trim() || message.length > 480) return null;
  const outcome = await executeTurn(message, true, env, request, 9000);
  return outcome.status === "preferences" ? outcome.draft : null;
}

// Keep private text in this invocation's closure, outside workflow input and snapshots.
async function executeTurn(
  message: string,
  privateTurn: boolean,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
  timeoutMs = 12000,
): Promise<Result> {
  const id = env.CLOUDFLARE_ACCOUNT_ID?.trim(),
    token = env.CLOUDFLARE_API_TOKEN?.trim();
  if (!token || !id || !/^[a-f0-9]{32}$/i.test(id))
    return { status: "typed", attempts: 0 };
  const step = createStep({
    id: "private-draft",
    inputSchema: input,
    outputSchema: result,
    execute: async ({ inputData }): Promise<Result> => {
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
                messages: [
                  {
                    role: "system",
                    content: inputData.privateTurn ? prompt : system,
                  },
                  { role: "user", content: message },
                ],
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
          if (inputData.privateTurn) {
            const draft = extract(raw, message);
            if (draft) return { status: "preferences", draft };
            continue;
          }
          const parsed = parseDraft(raw, message);
          if (parsed) return { status: "draft", ...parsed, model, attempts };
        } catch {
          // Never pass provider bodies, credentials or transport exceptions into workflow traces.
        } finally {
          clearTimeout(timer);
        }
      }
      return { status: "typed", attempts };
    },
  });
  const workflow = createWorkflow({
    id: "sol-private-turn",
    inputSchema: input,
    outputSchema: result,
    retryConfig: { attempts: 0 },
    options: { shouldPersistSnapshot: () => false },
  })
    .then(step)
    .commit();
  const run = await workflow.createRun();
  const outcome = await run.start({ inputData: { privateTurn } });
  return outcome.status === "success"
    ? outcome.result
    : { status: "typed", attempts: 2 };
}
