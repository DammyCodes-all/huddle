import { test, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api.js";
import schema from "../convex/schema.ts";
import { interpret, runTurn } from "../src/server/solTurn.ts";
import { models } from "../src/server/benchmark.ts";

const env = {
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  CLOUDFLARE_API_TOKEN: "fixture-key",
};
const missing = {
  day: "Friday",
  period: "evening",
  amount: null,
  limit: null,
  transportIncluded: null,
  reply:
    "Friday works! What budget feels comfortable, including the ride home?",
};
const respond = (data: object) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });
test("missing amount remains unknown, never zero or a commitment", async () => {
  const result = await runTurn("missing", env, async () => respond(missing));
  assert.equal(result.status, "draft");
  if (result.status === "draft") {
    assert.equal(result.ask, "budget");
    assert.equal(result.draft.limit, "unknown");
    assert.equal(result.draft.amount, null);
    assert.equal(result.wording, "model");
  }
});
test("Sol refuses pressure and asks one comfortable follow-up", async () => {
  const result = await runTurn("flexible", env, async () =>
    respond({
      ...missing,
      day: "Sunday",
      period: "afternoon",
      amount: 10000,
      limit: "approximate",
      reply: "What's the maximum you can stretch to?",
    }),
  );
  assert.equal(result.status, "draft");
  if (result.status === "draft") {
    assert.equal(result.ask, "maximum");
    assert.equal(result.wording, "fallback");
    assert.match(result.reply, /comfortable/);
    assert.equal(result.reply.split("?").length, 2);
  }
});
test("one model fallback for malformed drafts or transient service failure", async () => {
  for (const first of [
    () => respond({ ...missing, extra: "private-marker" }),
    () => new Response(null, { status: 503 }),
  ]) {
    const seen: string[] = [];
    const result = await runTurn("missing", env, async (_, options) => {
      seen.push(JSON.parse(String(options?.body)).model);
      return seen.length === 1 ? first() : respond(missing);
    });
    assert.deepEqual(seen, [models.llama, models.oss]);
    assert.equal(result.status, "draft");
    assert.equal(result.attempts, 2);
    assert.doesNotMatch(JSON.stringify(result), /private-marker|fixture-key/);
  }
});
test("timeout aborts both calls without another workflow retry", async () => {
  let aborted = 0;
  const result = await runTurn(
    "firm",
    env,
    async (_, options) =>
      new Promise<Response>((_, reject) =>
        options?.signal?.addEventListener("abort", () => {
          aborted++;
          reject(new Error("private-marker"));
        }),
      ),
    10,
  );
  assert.deepEqual(result, { status: "typed", attempts: 2 });
  assert.equal(aborted, 2);
});
test("quota, authentication and missing configuration stop without switching models", async () => {
  for (const status of [401, 403, 429]) {
    let calls = 0;
    const result = await runTurn("firm", env, async () => {
      calls++;
      return new Response("private-marker", { status });
    });
    assert.equal(calls, 1);
    assert.deepEqual(result, { status: "typed", attempts: 1 });
  }
  assert.deepEqual(await runTurn("missing", {}), {
    status: "typed",
    attempts: 0,
  });
});

afterEach(() => mock.timers.reset());
async function setup() {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now: 150000 });
  const t = convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api.js"),
    "./batches.ts": () => import("../convex/batches.ts"),
    "./guests.ts": () => import("../convex/guests.ts"),
    "./solCheck.ts": () => import("../convex/solCheck.ts"),
  });
  const { roomId, session, invite } = await t.mutation(api.guests.create, {
    name: "Synthetic",
  });
  const other = await t.mutation(api.guests.join, {
    roomId,
    invite,
    name: "Friend",
  });
  return {
    t,
    auth: { roomId, session, round: 1 },
    other: { roomId, session: other.session, round: 1 },
  };
}
test("only one concurrent attempt starts and only its owner can release it once", async () => {
  const { t, auth, other } = await setup();
  const start = () =>
    t.mutation(internal.guests.beginTurn, { ...auth, version: 0 });
  const ids = (await Promise.all([start(), start()])).filter((x) => x !== null);
  assert.equal(ids.length, 1);
  const id = ids[0]!;
  assert.equal(
    await t.mutation(internal.guests.finishTurn, { ...other, id }),
    false,
  );
  const finish = () => t.mutation(internal.guests.finishTurn, { ...auth, id });
  assert.equal(
    (await Promise.all([finish(), finish()])).filter(Boolean).length,
    1,
  );
  assert.equal(await start(), null);
});
test("superseded and stale drafts cannot be released", async () => {
  const { t, auth } = await setup();
  const begin = (version: number) =>
    t.mutation(internal.guests.beginTurn, { ...auth, version });
  const first = await begin(0),
    next = await begin(1);
  assert.ok(first && next);
  assert.equal(
    await t.mutation(internal.guests.finishTurn, { ...auth, id: first }),
    false,
  );
  await t.run((ctx) => ctx.db.patch(auth.roomId, { round: 2 }));
  await assert.rejects(
    t.mutation(internal.guests.finishTurn, { ...auth, id: next }),
  );
  assert.equal(
    await t.mutation(internal.guests.finishTurn, {
      ...auth,
      round: 2,
      id: next,
    }),
    false,
  );
});
test("a typed save wins over pending AI and stays private", async () => {
  const { t, auth, other } = await setup();
  const id = await t.mutation(internal.guests.beginTurn, {
    ...auth,
    version: 0,
  });
  assert.ok(id);
  const answer = { availability: "Friday evening", budgetNaira: 8000 };
  await t.mutation(api.guests.save, { ...auth, answer });
  assert.equal(
    await t.mutation(internal.guests.finishTurn, { ...auth, id }),
    false,
  );
  const { roomId, session } = other;
  const { viewer } = await t.mutation(api.guests.connect, { roomId, session });
  const shared = await t.query(api.guests.watch, { roomId, viewer });
  assert.doesNotMatch(
    JSON.stringify(shared),
    /Friday|8000|pendingTurn|turnVersion/,
  );
  assert.equal(
    (await t.query(api.guests.resume, { roomId, session })).answer,
    null,
  );
});

test("an invented amount, relaxed cap, stale correction or changed time cannot become a draft", async () => {
  const corrected = {
    day: "Friday",
    period: "night",
    amount: 11000,
    limit: "firm",
    transportIncluded: true,
    reply: "Got it. Does that sound right?",
  };
  for (const change of [
    { period: "evening" },
    { amount: 18000 },
    { limit: "approximate" },
    { transportIncluded: false },
  ]) {
    const out = await runTurn("correction", env, async () =>
      respond({ ...corrected, ...change }),
    );
    assert.deepEqual(out, { status: "typed", attempts: 2 });
  }
  assert.deepEqual(
    await runTurn("missing", env, async () =>
      respond({ ...missing, amount: 1000, limit: "firm" }),
    ),
    { status: "typed", attempts: 2 },
  );
});

test("simulated quota exhaustion leaves typed confirmation available and isolates other guests", async (tctx) => {
  const { t, auth, other } = await setup();
  const previous = new Map(
    Object.keys(env).map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, env);
  tctx.after(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const calls = tctx.mock.fn(async (_url: unknown, _opts?: RequestInit) => {
    return new Response("private marker", { status: 429 });
  });
  globalThis.fetch = calls;
  const args = { ...auth, sample: "missing" as const, version: 0 };
  const result = await t.action(internal.solCheck.guarded, args);
  assert.deepEqual(result, { status: "typed", attempts: 1 });
  assert.equal(await t.action(internal.solCheck.guarded, args), null);
  assert.equal(calls.mock.callCount(), 1);
  const body = String(calls.mock.calls[0]?.arguments[1]?.body);
  assert.ok(body.includes("Friday after work"));
  for (const secret of [
    auth.session,
    auth.roomId,
    other.session,
    env.CLOUDFLARE_API_TOKEN,
    "Synthetic",
    "Friend",
  ])
    assert.ok(!body.includes(secret));
  const answer = { availability: "Friday evening", budgetNaira: 11000 };
  await t.mutation(api.guests.save, { ...auth, answer });
  const resume = ({ roomId, session }: typeof auth) =>
    t.query(api.guests.resume, { roomId, session });
  assert.deepEqual((await resume(auth)).answer, answer);
  assert.equal((await resume(other)).answer, null);
});

test("private inference uses only the current message and keeps an estimate separate from a cap", async () => {
  const cases = [
    [
      "Tuesday after work, around 10.5k",
      {
        availability: "Tuesday after work",
        amount: 10500,
        limit: "approximate",
        transportIncluded: null,
      },
    ],
    [
      "Saturday evening, abeg I no wan spend pass 15k including transport.",
      {
        availability: "Saturday evening",
        amount: 15000,
        limit: "firm",
        transportIncluded: true,
      },
    ],
    [
      "Sunday works.",
      {
        availability: "Sunday",
        amount: null,
        limit: "unknown",
        transportIncluded: null,
      },
    ],
    [
      "Scratch the 18k, ₦11,000 max including transport.",
      {
        availability: null,
        amount: 11000,
        limit: "firm",
        transportIncluded: true,
      },
    ],
    [
      "My budget is flexible",
      {
        availability: null,
        amount: null,
        limit: "flexible",
        transportIncluded: null,
      },
    ],
  ] as const;
  await Promise.all(
    cases.map(async ([message, draft]) => {
      let sent: unknown[] = [];
      const result = await interpret(message, env, async (_, init) => {
        sent = JSON.parse(String(init?.body)).messages;
        return respond(draft);
      });
      assert.deepEqual(result, draft);
      assert.deepEqual(sent.slice(1), [{ role: "user", content: message }]);
    }),
  );
});
test("unsafe suggestions and exhausted quota return to typed input", async () => {
  const message = "Tuesday morning around 15k";
  const draft = {
    availability: "Tuesday morning",
    amount: 15000,
    limit: "approximate",
    transportIncluded: null,
  };
  for (const change of [
    { availability: "Friday" },
    { limit: "firm" },
    { amount: 20000 },
    { transportIncluded: true },
    { privateHistory: "test" },
  ]) {
    assert.equal(
      await interpret(message, env, async () =>
        respond({ ...draft, ...change }),
      ),
      null,
    );
  }
  assert.equal(
    await interpret(
      message,
      env,
      async () => new Response(null, { status: 429 }),
    ),
    null,
  );
});
test("participant suggestions require an active session and current round, rate limit independently and never save", async () => {
  const { t, auth, other } = await setup();
  const args = { ...auth, message: "Saturday morning", consent: true as const };
  await assert.rejects(t.action(api.solCheck.suggest, { ...args, round: 2 }));
  await assert.rejects(
    t.action(api.solCheck.suggest, { ...args, session: "invalid" }),
  );
  const first = await t.mutation(internal.guests.beginTurn, auth);
  assert.ok(first);
  assert.equal(await t.mutation(internal.guests.beginTurn, auth), null);
  assert.ok(await t.mutation(internal.guests.beginTurn, other));
  assert.equal(await t.action(api.solCheck.suggest, args), null);
  assert.equal(
    (
      await t.query(api.guests.resume, {
        roomId: auth.roomId,
        session: auth.session,
      })
    ).answer,
    null,
  );
});

test("separate costs and negated flexibility require clarification", async () => {
  for (const [message, amount, limit] of [
    ["8k for lunch and 3k for transport", 3000, "approximate"],
    ["My budget is not flexible", null, "flexible"],
  ] as const) {
    assert.equal(
      await interpret(message, env, async () =>
        respond({ availability: null, amount, limit, transportIncluded: null }),
      ),
      null,
    );
  }
});
test("Sol preserves quoted details and refuses invented needs or inferred origins", async () => {
  const message = "Saturday, starting from Yaba, going to Lekki. No clubs.";
  const draft = {
    availability: "Saturday",
    amount: null,
    limit: "unknown",
    transportIncluded: null,
  };
  const suggest = (details: object) =>
    interpret(message, env, async () => respond({ ...draft, details }));
  const details = {
    origin: { text: "Yaba", firm: true },
    dealBreakers: { text: "No clubs", firm: true },
  };
  assert.deepEqual(await suggest(details), { ...draft, details });
  assert.equal(await suggest({ origin: { text: "Lekki", firm: true } }), null);
  assert.equal(
    await suggest({ dietary: { text: "No nuts", firm: true } }),
    null,
  );
  assert.equal(
    await suggest({ dealBreakers: { text: "No clubs", firm: false } }),
    null,
  );
});
test("a quoted opening time and exclusion survive incomplete model output", async () => {
  const draft = await interpret(
    "Sunday afternoon, around 10k. I love art. No clubs.",
    env,
    async () =>
      respond({
        availability: null,
        limit: "approximate",
        amount: 10000,
        transportIncluded: false,
        details: { dealBreakers: { text: "clubs", firm: true } },
      }),
  );
  assert.equal(draft?.availability, "Sunday afternoon");
  assert.equal(draft?.transportIncluded, null);
  assert.equal(draft?.details?.dealBreakers?.text, "No clubs");
});

test("Sol rejects the superseded amount after instead of and keeps travel flexibility separate", async () => {
  const message = "Saturday, 11k max instead of 18k including transport.";
  const suggest = (amount: number) =>
    interpret(message, env, async () =>
      respond({
        availability: "Saturday",
        amount,
        limit: "firm",
        transportIncluded: true,
      }),
    );
  assert.equal(await suggest(18000), null);
  assert.equal((await suggest(11000))?.amount, 11000);
  assert.equal(
    await interpret("Sunday, transport is flexible.", env, async () =>
      respond({
        availability: "Sunday",
        amount: null,
        limit: "flexible",
        transportIncluded: null,
      }),
    ),
    null,
  );
});
