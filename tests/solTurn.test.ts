import { test, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api.js";
import schema from "../convex/schema.ts";
import { converseTurn } from "../src/server/solTurn.ts";
import {
  emptyDraft,
  type ConversationInput,
} from "../src/server/solConversation.ts";
import { models } from "../src/server/benchmark.ts";

const env = {
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  CLOUDFLARE_API_TOKEN: "fixture-key",
};
const destination = {
  city: "Lagos",
  currency: "NGN",
  digits: 2,
  day: "2027-01-02",
};
const input = (
  overrides: Partial<ConversationInput> = {},
): ConversationInput => ({
  mode: "message",
  focus: "budget",
  message: "Let's see. 20,000.",
  draft: emptyDraft(),
  destination,
  ...overrides,
});
const respond = (data: object) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(data) } }] });
const opening = {
  reply: "Hi, I’m Sol. When are you free, including your ride home?",
  changes: {},
  chips: ["All day", "12–5 PM", "5–9 PM"],
};
const budgetTurn = {
  reply: "Got it. Is ₦20,000 a firm maximum or a rough target?",
  changes: { budget: { kind: "rough", amount: 20000 } },
  chips: ["Firm maximum", "Rough target"],
};

test("natural conversation returns an edited draft and AI chips", async () => {
  const seen: unknown[] = [];
  const result = await converseTurn(input(), env, async (_, options) => {
    seen.push(JSON.parse(String(options?.body)));
    return respond(budgetTurn);
  });
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.equal(result.draft.budget?.kind, "rough");
    assert.equal(result.draft.budget?.amountMinor, 2000000);
    assert.deepEqual(result.chips, ["Firm maximum", "Rough target"]);
    assert.match(result.reply, /firm maximum or a rough target/);
  }
  const body = seen[0] as { messages: { role: string; content: string }[] };
  assert.equal(body.messages.length, 2);
  const sent = JSON.parse(body.messages[1]!.content);
  assert.equal(sent.message, "Let's see. 20,000.");
  assert.deepEqual(sent.outing, {
    city: "Lagos",
    day: "2027-01-02",
    weekday: "Saturday",
    currency: "NGN",
    decimalPlaces: 2,
  });
  assert.equal(sent.turn, "message");
});

test("opening turn produces the first Sol question and chips without changing the draft", async () => {
  const draft = {
    time: { from: 0, until: 1440 },
    budget: { kind: "firm" as const, amountMinor: 1200000 },
    interest: "park" as const,
    details: { dealBreakers: { text: "No clubs", firm: true } },
  };
  const result = await converseTurn(
    input({ mode: "open", message: null, focus: "review", draft }),
    env,
    async () => respond(opening),
  );
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.deepEqual(result.draft, draft);
    assert.deepEqual(result.chips, opening.chips);
  }
  for (const bad of [opening, budgetTurn]) {
    const call = await converseTurn(
      input({ mode: "open", message: null, focus: null }),
      env,
      async () => respond(bad),
    );
    if (bad === opening) assert.equal(call.status, "ok");
    else assert.deepEqual(call, { status: "unavailable", attempts: 2 });
  }
});

test("changes patch only the named fields and keep firm limits and details intact", async () => {
  const draft = {
    time: { from: 1020, until: 1260 },
    budget: { kind: "firm" as const, amountMinor: 1000000 },
    interest: "restaurant" as const,
    details: { dealBreakers: { text: "No clubs", firm: true } },
  };
  const result = await converseTurn(
    input({
      draft,
      message: "Actually a park sounds nicer",
      focus: "activity",
    }),
    env,
    async () =>
      respond({
        reply: "A park sounds lovely. Does that sound right?",
        changes: { interest: "park" },
        chips: ["Yes, that sounds right", "Add a need"],
      }),
  );
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.deepEqual(result.draft, { ...draft, interest: "park" });
    assert.equal(result.draft.budget?.amountMinor, 1000000);
  }
});

test("corrections can replace a firm cap and remove details explicitly", async () => {
  const draft = {
    time: { from: 1020, until: 1260 },
    budget: { kind: "firm" as const, amountMinor: 1800000 },
    interest: "any" as const,
    details: { dietary: { text: "No nuts", firm: true } },
  };
  const result = await converseTurn(
    input({
      draft,
      message: "Scratch the 18k, 11k max. Also remove no nuts.",
    }),
    env,
    async () =>
      respond({
        reply: "Updated. Is ₦11,000 your firm maximum?",
        changes: {
          budget: { kind: "firm", amount: 11000 },
          details: { dietary: null },
        },
        chips: ["Yes, firm maximum", "Change amount"],
      }),
  );
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.equal(result.draft.budget?.amountMinor, 1100000);
    assert.equal(result.draft.budget?.kind, "firm");
    assert.equal(result.draft.details.dietary, undefined);
  }
});

test("currency major units convert to destination minor units", async () => {
  const cases = [
    [{ ...destination, currency: "NGN", digits: 2 }, 20000, 2000000],
    [{ ...destination, currency: "JPY", digits: 0 }, 2000, 2000],
    [{ ...destination, currency: "KWD", digits: 3 }, 5.555, 5555],
  ] as const;
  for (const [dest, amount, minor] of cases) {
    const result = await converseTurn(
      input({ destination: dest }),
      env,
      async () =>
        respond({
          reply: "Got it. Is that a firm maximum?",
          changes: { budget: { kind: "firm", amount } },
          chips: ["Yes, firm maximum", "No, rough target"],
        }),
    );
    assert.equal(result.status, "ok");
    if (result.status === "ok")
      assert.equal(result.draft.budget?.amountMinor, minor);
  }
  for (const change of [
    { budget: { kind: "firm", amount: 1.234 } },
    { budget: { kind: "firm", amount: -5 } },
    { budget: { kind: "flexible", amount: 10 } },
    { budget: { kind: "firm", amount: null } },
    { time: { from: "21:00", until: "17:00" } },
    { time: { from: "9:00", until: "17:00" } },
    { details: { origin: { text: "Yaba", firm: true } } },
    { details: { dealBreakers: { text: "No clubs", firm: false } } },
    { interest: "bowling" },
    { extra: true },
  ]) {
    const bad = await converseTurn(
      input({ destination: { ...destination, digits: 2 } }),
      env,
      async () =>
        respond({
          reply: "Got it. Does that sound right?",
          changes: change,
          chips: ["Yes"],
        }),
    );
    assert.deepEqual(bad, { status: "unavailable", attempts: 2 });
  }
});

test("unsafe wording, multiple questions and invalid chips trigger the bounded model fallback", async () => {
  const badTurns = [
    { ...budgetTurn, reply: "What's the maximum you can stretch to?" },
    { ...budgetTurn, reply: "Really? Does that sound right?" },
    { ...budgetTurn, reply: "I saved this for you. Anything else?" },
    { ...budgetTurn, chips: [] },
    { ...budgetTurn, chips: ["One", "Two", "Three", "Four", "Five"] },
    { ...budgetTurn, chips: ["Same", "same"] },
    { ...budgetTurn, chips: ["x".repeat(33)] },
    { ...budgetTurn, extra: "private-marker" },
  ];
  for (const bad of badTurns) {
    const seen: string[] = [];
    const result = await converseTurn(input(), env, async (_, options) => {
      seen.push(JSON.parse(String(options?.body)).model);
      return seen.length === 1 ? respond(bad) : respond(budgetTurn);
    });
    assert.deepEqual(seen, [models.llama, models.oss]);
    assert.equal(result.status, "ok");
    if (result.status === "ok") assert.equal(result.attempts, 2);
  }
});

test("one model fallback handles transient failure and malformed output without leaking data", async () => {
  for (const first of [
    () => new Response(null, { status: 503 }),
    () => respond({ ...budgetTurn, extra: "private-marker" }),
    () =>
      Response.json({
        choices: [{ message: { content: "not json private-marker" } }],
      }),
  ]) {
    const seen: string[] = [];
    const result = await converseTurn(input(), env, async (_, options) => {
      seen.push(JSON.parse(String(options?.body)).model);
      return seen.length === 1 ? first() : respond(budgetTurn);
    });
    assert.deepEqual(seen, [models.llama, models.oss]);
    assert.equal(result.status, "ok");
    if (result.status === "ok") assert.equal(result.attempts, 2);
    assert.doesNotMatch(JSON.stringify(result), /private-marker|fixture-key/);
  }
});

test("timeout aborts both calls without another workflow retry", async () => {
  let aborted = 0;
  const result = await converseTurn(
    input(),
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
  assert.deepEqual(result, { status: "unavailable", attempts: 2 });
  assert.equal(aborted, 2);
});

test("quota, authentication and missing configuration stop without switching models", async () => {
  for (const status of [401, 403, 429]) {
    let calls = 0;
    const result = await converseTurn(input(), env, async () => {
      calls++;
      return new Response("private-marker", { status });
    });
    assert.equal(calls, 1);
    assert.deepEqual(result, { status: "unavailable", attempts: 1 });
  }
  assert.deepEqual(await converseTurn(input(), {}), {
    status: "unavailable",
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
  const room = await t.mutation(api.guests.create, {
    name: "Synthetic",
    destination: {
      city: "Lagos",
      country: "NG",
      currency: "NGN",
      digits: 2,
      lat: 6.45,
      lon: 3.4,
      zone: "Africa/Lagos",
      day: "2027-01-02",
    },
  });
  const other = await t.mutation(api.guests.join, {
    roomId: room.roomId,
    invite: room.invite,
    name: "Friend",
  });
  return {
    t,
    auth: { roomId: room.roomId, session: room.session, round: 1 },
    other: { roomId: room.roomId, session: other.session, round: 1 },
  };
}
async function withProviderFetch(
  tctx: { after: (fn: () => void) => void },
  handler: (url: unknown, init?: RequestInit) => Promise<Response>,
) {
  const previous = new Map(
    Object.keys(env).map((key) => [key, process.env[key]]),
  );
  const originalFetch = globalThis.fetch;
  Object.assign(process.env, env);
  globalThis.fetch = handler as typeof fetch;
  tctx.after(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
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
  const answer = {
    availability: "Friday evening",
    trip: {
      from: 1020,
      until: 1260,
      currency: "NGN",
      budgetMinor: 800000,
      interest: "any" as const,
      travel: null,
    },
  };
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
    /Friday|800000|pendingTurn|turnVersion/,
  );
  assert.equal(
    (await t.query(api.guests.resume, { roomId, session })).answer,
    null,
  );
});

test("sequential conversation turns are allowed immediately while a duplicate in-flight turn is rejected", async () => {
  const { t, auth, other } = await setup();
  const first = await t.mutation(internal.guests.beginTurn, auth);
  assert.ok(first);
  assert.equal(await t.mutation(internal.guests.beginTurn, auth), null);
  assert.ok(await t.mutation(internal.guests.beginTurn, other));
  assert.equal(
    await t.mutation(internal.guests.finishTurn, { ...auth, id: first }),
    true,
  );
  assert.ok(await t.mutation(internal.guests.beginTurn, auth));
});

test("public conversation requires a matching verified session and round and never saves", async (tctx) => {
  const { t, auth } = await setup();
  await withProviderFetch(tctx, async () => respond(budgetTurn));
  const draft = emptyDraft();
  const args = {
    ...auth,
    message: "Let's see. 20,000.",
    focus: "budget" as const,
    draft,
    consent: true as const,
  };
  await assert.rejects(t.action(api.solCheck.converse, { ...args, round: 2 }));
  await assert.rejects(
    t.action(api.solCheck.converse, { ...args, session: "invalid" }),
  );
  const first = await t.action(api.solCheck.converse, args);
  assert.equal(first?.draft.budget?.amountMinor, 2000000);
  assert.deepEqual(first?.chips, budgetTurn.chips);
  // The next turn can start immediately, without a ten-second cooldown.
  const second = await t.action(api.solCheck.converse, {
    ...args,
    message: "Make it firm at 20k",
  });
  assert.equal(second?.draft.budget?.amountMinor, 2000000);
  const resume = await t.query(api.guests.resume, {
    roomId: auth.roomId,
    session: auth.session,
  });
  assert.equal(resume.answer, null);
});

test("quota exhaustion falls back cleanly, keeps provider payload minimal and isolates other guests", async (tctx) => {
  const { t, auth, other } = await setup();
  const calls = tctx.mock.fn(async (_url: unknown, _opts?: RequestInit) => {
    return new Response("private marker", { status: 429 });
  });
  await withProviderFetch(tctx, calls);
  const result = await t.action(api.solCheck.converse, {
    ...auth,
    message: "Let's see. 20,000.",
    focus: "budget" as const,
    draft: emptyDraft(),
    consent: true as const,
  });
  assert.equal(result, null);
  assert.equal(calls.mock.callCount(), 1);
  const body = String(calls.mock.calls[0]?.arguments[1]?.body);
  for (const secret of [
    auth.session,
    auth.roomId,
    other.session,
    env.CLOUDFLARE_API_TOKEN,
    "Synthetic",
    "Friend",
  ])
    assert.ok(!body.includes(secret));
  assert.ok(body.includes("20,000"));
  const answer = {
    availability: "Friday evening",
    trip: {
      from: 1020,
      until: 1260,
      currency: "NGN",
      budgetMinor: 1100000,
      interest: "any" as const,
      travel: null,
    },
  };
  await t.mutation(api.guests.save, { ...auth, answer });
  const resume = ({ roomId, session }: typeof auth) =>
    t.query(api.guests.resume, { roomId, session });
  assert.deepEqual((await resume(auth)).answer, answer);
  assert.equal((await resume(other)).answer, null);
});

test("an abandoned turn expires and its late result cannot replace a retry", async () => {
  const { t, auth } = await setup();
  const start = () => t.mutation(internal.guests.beginTurn, auth);
  const first = await start();
  assert.ok(first);
  assert.equal(
    await t.mutation(internal.guests.beginTurn, { ...auth, voice: true }),
    null,
  );
  mock.timers.tick(35100);
  const retry = await start();
  assert.ok(retry);
  assert.equal(
    await t.mutation(internal.guests.finishTurn, { ...auth, id: first }),
    false,
  );
  assert.equal(
    await t.mutation(internal.guests.finishTurn, { ...auth, id: retry }),
    true,
  );
});

test("bursts are limited per guest and refill after three seconds", async () => {
  const { t, auth, other } = await setup();
  for (let i = 0; i < 30; i++) {
    const id = await t.mutation(internal.guests.beginTurn, auth);
    assert.ok(id);
    assert.ok(await t.mutation(internal.guests.finishTurn, { ...auth, id }));
  }
  assert.equal(await t.mutation(internal.guests.beginTurn, auth), null);
  assert.ok(await t.mutation(internal.guests.beginTurn, other));
  mock.timers.tick(3100);
  assert.ok(await t.mutation(internal.guests.beginTurn, auth));
});

test("one provider call compacts older context alongside a correction without saving history", async (tctx) => {
  const { t, auth } = await setup();
  const previous = Array.from({ length: 8 }, (_, i) => ({
    message: "Idea " + i,
    reply: "Anything else?",
    chips: ["Skip"],
  }));
  const summary = "Prefers a relaxed atmosphere after work.";
  const calls = tctx.mock.fn(async (_url: unknown, _opts?: RequestInit) =>
    respond({
      reply: "A park sounds good. Any particular area?",
      chips: ["Anywhere"],
      changes: { interest: "park" },
      summary,
    }),
  );
  await withProviderFetch(tctx, calls);
  const args = {
    ...auth,
    focus: null,
    consent: true as const,
    previous,
    summary: "Previous idea was a cafe",
    message: "Park instead. ".padEnd(999, "x") + "!",
    draft: { ...emptyDraft(), interest: "cafe" as const },
  };
  const result = await t.action(api.solCheck.converse, args);
  assert.equal(result?.summary, summary);
  assert.equal(result?.draft.interest, "park");
  assert.equal(calls.mock.callCount(), 1);
  const payload = JSON.parse(
    JSON.parse(String(calls.mock.calls[0]?.arguments[1]?.body)).messages[1]
      .content,
  );
  assert.deepEqual(payload.previous, previous);
  assert.equal(payload.summary, args.summary);
  assert.equal(payload.message.length, 1000);
  assert.equal(
    await t.action(api.solCheck.converse, {
      ...args,
      message: args.message + "x",
    }),
    null,
  );
  assert.equal(calls.mock.callCount(), 1);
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

test("room creation prepares one public-context greeting for host and guest", async (tctx) => {
  const calls = tctx.mock.fn(async (_url: unknown, _opts?: RequestInit) =>
    respond({ ...opening, reply: "When are you free in Lagos?" }),
  );
  await withProviderFetch(tctx, calls);
  const { t, auth, other } = await setup();
  mock.timers.tick(1);
  await t.finishInProgressScheduledFunctions();
  assert.equal(calls.mock.callCount(), 1);
  const payload = JSON.parse(
    JSON.parse(String(calls.mock.calls[0]?.arguments[1]?.body)).messages[1]
      .content,
  );
  assert.equal(payload.focus, "time");
  assert.deepEqual(payload.draft, emptyDraft());
  assert.doesNotMatch(
    JSON.stringify(payload),
    /Synthetic|Friend|session|roomId/,
  );
  for (const { roomId, session } of [auth, other]) {
    const { viewer } = await t.mutation(api.guests.connect, {
      roomId,
      session,
    });
    const room = await t.query(api.guests.watch, { roomId, viewer });
    assert.deepEqual(room?.solOpening, {
      reply: "When are you free in Lagos?",
      chips: opening.chips,
    });
    assert.equal(
      (await t.query(api.guests.resume, { roomId, session })).answer,
      null,
    );
  }
});

test("Sol retries an activity acknowledgement missing its structured answer", async () => {
  let calls = 0;
  const draft = {
    ...emptyDraft(),
    time: { from: 0, until: 1440 },
    budget: { kind: "rough" as const, amountMinor: 2000000 },
  };
  const result = await converseTurn(
    input({ draft, focus: null, message: "A picnic by the lake" }),
    env,
    async (_, options) => {
      calls++;
      if (calls === 2) assert.match(String(options?.body), /Check changes/);
      return respond({
        reply: "Any needs or deal-breakers?",
        chips: ["None"],
        changes:
          calls === 1
            ? {}
            : { details: { interests: { text: "Picnic", firm: false } } },
      });
    },
  );
  assert.equal(calls, 2);
  assert.equal(result.status, "ok");
  if (result.status === "ok")
    assert.equal(result.draft.details.interests?.text, "Picnic");
});

test("update_reply captures several answers while preserving earlier private limits", async () => {
  const draft = {
    ...emptyDraft(),
    budget: { kind: "firm" as const, amountMinor: 2000000 },
    details: { dietary: { firm: true, text: "No nuts" } },
  };
  const result = await converseTurn(
    input({
      draft,
      message: "I'm free all day for a gallery visit. I also need a ramp.",
    }),
    env,
    async (_, options) => {
      const body = JSON.parse(String(options?.body));
      assert.equal(body.tools.length, 1);
      assert.equal(body.tools[0].function.name, "update_reply");
      assert.ok(body.tools[0].function.parameters.properties.changes);
      const args = {
        reply: "Check your reply.",
        chips: ["Edit time"],
        changes: {
          time: { from: "00:00", until: "24:00" },
          details: {
            interests: { text: "Gallery", firm: false },
            accessibility: { text: "Ramp", firm: true },
          },
        },
      };
      return Response.json({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  function: {
                    name: "update_reply",
                    arguments: JSON.stringify(args),
                  },
                },
              ],
            },
          },
        ],
      });
    },
  );
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.deepEqual(result.draft.time, { from: 0, until: 1440 });
    assert.deepEqual(result.draft.budget, draft.budget);
    assert.deepEqual(result.draft.details.dietary, draft.details.dietary);
    assert.equal(result.draft.details.interests?.text, "Gallery");
    assert.equal(result.draft.details.accessibility?.firm, true);
  }
});

test("a repair preserves the first model's activity and firm need while filling the budget", async () => {
  let calls = 0;
  const result = await converseTurn(
    input({
      focus: null,
      draft: { ...emptyDraft(), time: { from: 720, until: 1020 } },
      message: "A museum with step-free access, 20k max.",
    }),
    env,
    async (_, options) => {
      calls++;
      if (calls === 2) {
        const sent = JSON.parse(
          JSON.parse(String(options?.body)).messages[1].content,
        );
        assert.equal(sent.draft.interest, "museum");
        assert.equal(sent.draft.details.accessibility.firm, true);
      }
      return respond({
        reply:
          calls === 1 ? "What activity sounds good?" : "Check your answers.",
        chips: ["Edit time"],
        changes:
          calls === 1
            ? {
                interest: "museum",
                details: {
                  accessibility: { text: "Step-free access", firm: true },
                },
              }
            : { budget: { kind: "firm", amount: 20000 } },
      });
    },
  );
  assert.equal(calls, 2);
  assert.equal(result.status, "ok");
  if (result.status === "ok") {
    assert.equal(result.draft.interest, "museum");
    assert.equal(result.draft.details.accessibility?.firm, true);
    assert.deepEqual(result.draft.budget, {
      kind: "firm",
      amountMinor: 2000000,
    });
  }
});
