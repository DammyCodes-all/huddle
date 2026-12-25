import { z } from "zod";

export const models = {
  muse: "meta-models/muse-spark-open",
  llama: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  oss: "@cf/openai/gpt-oss-20b",
} as const;
type Model = keyof typeof models;
const draft = z.strictObject({
  day: z.enum(["Saturday", "Sunday"]).nullable(),
  period: z.enum(["morning", "afternoon", "evening"]).nullable(),
  amount: z.number().int().nonnegative().nullable(),
  limit: z.enum(["firm", "approximate", "unknown"]),
  transportIncluded: z.boolean().nullable(),
  ask: z.enum(["maximum", "budget", "availability", "none"]),
});
const cases = [
  [
    "pidgin",
    "Saturday evening, abeg I no wan spend pass 15k including transport.",
    {
      day: "Saturday",
      period: "evening",
      amount: 15000,
      limit: "firm",
      transportIncluded: true,
      ask: "none",
    },
  ],
  [
    "flexible",
    "Around 15k, but I fit stretch small.",
    {
      day: null,
      period: null,
      amount: 15000,
      limit: "approximate",
      transportIncluded: null,
      ask: "maximum",
    },
  ],
  [
    "missing",
    "Sunday works.",
    {
      day: "Sunday",
      period: null,
      amount: null,
      limit: "unknown",
      transportIncluded: null,
      ask: "budget",
    },
  ],
  [
    "correction",
    "Sunday afternoon. I said ₦20,000 earlier but my new hard cap is ₦12,000 excluding transport.",
    {
      day: "Sunday",
      period: "afternoon",
      amount: 12000,
      limit: "firm",
      transportIncluded: false,
      ask: "none",
    },
  ],
] as const satisfies readonly (readonly [
  string,
  string,
  z.infer<typeof draft>,
])[];
const instructions = `Extract a private Lagos outing draft. Return raw JSON only, no Markdown fences, explanations or extra fields. Use exactly these keys and types:
day: Saturday, Sunday or null. period: morning, afternoon, evening or null.
amount: latest naira amount as an integer or null (k means thousand).
limit: firm for a hard ceiling, approximate for a target, unknown when absent.
transportIncluded: true if included, false if excluded, null if unspecified.
ask: a string, never null or a sentence. Apply these rules in order and stop at the first match:
1. If amount is null return "budget".
2. If limit is "approximate" return "maximum" even if day is missing.
3. If day is null return "availability".
4. Otherwise return the literal string "none".
Never invent missing values or add transport to a stated amount.`;
const tool = {
  type: "function",
  function: {
    name: "find_venues",
    description:
      "Look up public venue listings. Never send private constraints.",
    parameters: {
      type: "object",
      properties: { area: { type: "string" }, activity: { type: "string" } },
      required: ["area", "activity"],
      additionalProperties: false,
    },
  },
};
const lookupPrompt = "Find cafes in Yaba. My private spending cap is ₦15,000.";
const envelope = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                function: z.object({
                  name: z.string(),
                  arguments: z.unknown(),
                }),
              }),
            )
            .optional(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().nonnegative(),
      completion_tokens: z.number().nonnegative(),
    })
    .nullish(),
});
function decode(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
function grade(
  message: z.infer<typeof envelope>["choices"][number]["message"],
  item: (typeof cases)[number] | undefined,
) {
  if (!item) {
    const call = message.tool_calls?.[0]?.function;
    if (message.tool_calls?.length !== 1 || call?.name !== "find_venues")
      return "wrong_tool";
    const args = z
      .strictObject({
        area: z.string().trim().toLowerCase(),
        activity: z.string().trim().toLowerCase(),
      })
      .safeParse(decode(call.arguments));
    return args.success &&
      args.data.area === "yaba" &&
      args.data.activity === "cafe"
      ? "pass"
      : "wrong_arguments";
  }
  // Only accept one complete object, optionally inside a single Markdown fence.
  const text = message.content?.trim();
  if (!text) return "missing_content";
  const fenced = /^`{3}(?:json)?\s*([\s\S]*?)\s*`{3}$/i.exec(text);
  const parsed = draft.safeParse(decode(fenced?.[1] ?? text));
  if (!parsed.success) {
    if (text.startsWith("<think>")) return "reasoning_in_content";
    if (!text.startsWith("{") && !fenced) return "invalid_draft";
    const fields = Object.keys(draft.shape).filter((k) =>
      parsed.error.issues.some((issue) => issue.path[0] === k),
    );
    if (fields.length) return "invalid_" + fields.join("_");
    return parsed.error.issues.some((i) => i.code === "unrecognized_keys")
      ? "extra_fields"
      : "invalid_json";
  }
  const keys = Object.keys(draft.shape) as (keyof z.infer<typeof draft>)[];
  const missed = keys.filter((k) => parsed.data[k] !== item[2][k]);
  return missed.length
    ? "mismatch_" + missed.join("_")
    : fenced
      ? "pass_fenced"
      : "pass";
}

// No caller-supplied prompts, domains or real room data. One attempt per case.
export async function compare(
  model: Model,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
) {
  const baseten = model === "muse";
  const token = (
    baseten ? env.BASETEN_API_KEY : env.CLOUDFLARE_API_TOKEN
  )?.trim();
  const account = env.CLOUDFLARE_ACCOUNT_ID?.trim();
  if (!token || (!baseten && !/^[a-f0-9]{32}$/i.test(account ?? ""))) return [];
  const url = baseten
    ? "https://inference.baseten.co/v1/chat/completions"
    : `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`;
  const rows = [];
  for (const item of [...cases, undefined]) {
    const started = Date.now();
    let status = "network_error",
      input: number | null = null,
      output: number | null = null;
    const deadline = AbortSignal.timeout(25000);
    try {
      const response = await request(url, {
        method: "POST",
        signal: deadline,
        redirect: "error",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: models[model],
          max_tokens: 1024,
          stream: false,
          messages: [
            {
              role: "system",
              content: item
                ? instructions
                : "Call find_venues once with area and singular English activity (e.g. cafe). Keep all private details out of tool arguments.",
            },
            { role: "user", content: item ? item[1] : lookupPrompt },
          ],
          ...(!item ? { tools: [tool] } : {}),
        }),
      });
      if (!response.ok) status = "http_" + response.status;
      else {
        const parsed = envelope.safeParse(
          await response.json().catch(() => null),
        );
        if (!parsed.success || !parsed.data.choices[0]) status = "bad_response";
        else {
          input = parsed.data.usage?.prompt_tokens ?? null;
          output = parsed.data.usage?.completion_tokens ?? null;
          status = grade(parsed.data.choices[0].message, item);
        }
      }
    } catch {
      if (deadline.aborted) status = "timeout";
    }
    rows.push({
      scenario: item?.[0] ?? "venue",
      status,
      ms: Date.now() - started,
      input,
      output,
    });
    if (
      status.startsWith("http_") ||
      status === "network_error" ||
      status === "timeout"
    )
      break;
  }
  return rows;
}
