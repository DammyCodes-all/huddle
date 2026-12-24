import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";

// Closed fixtures only. This probe has no room access, publisher or external provider.
const input = z.strictObject({
  scenario: z.enum(["success", "retry", "timeout", "malformed", "unavailable"]),
});
type Scenario = z.infer<typeof input>["scenario"];
const quote = z.strictObject({
  currency: z.literal("NGN"),
  totalNaira: z.number().int().nonnegative(),
  includesReturnTrip: z.literal(true),
});
const result = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("ok"), attempts: z.number(), quote }),
  z.strictObject({ status: z.literal("unavailable"), attempts: z.number() }),
]);

async function mockLookup(
  scenario: Scenario,
  attempt: number,
  signal: AbortSignal,
): Promise<unknown> {
  if (scenario === "timeout") {
    await new Promise<void>((resolve) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
    signal.throwIfAborted();
  }
  if (scenario === "unavailable" || (scenario === "retry" && attempt === 1))
    throw new Error("synthetic-private-marker");
  if (scenario === "malformed")
    return { totalNaira: "synthetic-private-marker" };
  return { currency: "NGN", totalNaira: 12500, includesReturnTrip: true };
}

const lookup = createStep({
  id: "mock-outing-quote",
  inputSchema: input,
  outputSchema: result,
  execute: async ({ inputData }): Promise<z.infer<typeof result>> => {
    // One retry owner. Do not pass tool exceptions or invalid payloads to Mastra.
    const limit = 2;
    for (let attempts = 1; attempts <= limit; attempts++) {
      let raw: unknown;
      const controller = new AbortController();
      const deadline = setTimeout(() => controller.abort(), 100);
      try {
        raw = await mockLookup(inputData.scenario, attempts, controller.signal);
      } catch {
        continue;
      } finally {
        clearTimeout(deadline);
      }
      const parsed = quote.safeParse(raw);
      if (!parsed.success) return { status: "unavailable", attempts };
      return { status: "ok", attempts, quote: parsed.data };
    }
    return { status: "unavailable", attempts: limit };
  },
});

const workflow = createWorkflow({
  id: "sol-runtime-probe",
  inputSchema: input,
  outputSchema: result,
  retryConfig: { attempts: 0 },
  options: { shouldPersistSnapshot: () => false },
})
  .then(lookup)
  .commit();

export async function runProbe(scenario: Scenario) {
  const run = await workflow.createRun();
  const outcome = await run.start({ inputData: { scenario } });
  if (outcome.status !== "success") throw new Error("Probe failed");
  return result.parse(outcome.result);
}
