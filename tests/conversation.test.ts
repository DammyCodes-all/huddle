import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyTurn,
  conversationInput,
  emptyDraft,
  providerMessages,
  readyForReview,
  wireDraft,
  type ConversationInput,
} from "../src/server/solConversation.ts";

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
  focus: "time",
  message: "12 to 5, around 10k",
  draft: emptyDraft(),
  destination,
  ...overrides,
});
const turn = (changes: object, overrides: object = {}) => ({
  reply: "Got it. Does that sound right?",
  changes,
  chips: ["Yes, that sounds right", "Change something"],
  ...overrides,
});

test("drafts require valid ranges, budgets and bounded detail text", () => {
  assert.ok(
    wireDraft.safeParse({
      time: { from: 0, until: 1440 },
      budget: { kind: "flexible", amountMinor: null },
      interest: "any",
      details: { dealBreakers: { text: "No clubs", firm: true } },
    }).success,
  );
  for (const bad of [
    { time: { from: 1260, until: 1020 } },
    { time: { from: -1, until: 60 } },
    { budget: { kind: "flexible", amountMinor: 100 } },
    { budget: { kind: "firm", amountMinor: null } },
    { budget: { kind: "rough", amountMinor: 1.5 } },
    { interest: "bowling" },
    {
      details: {
        dealBreakers: { text: "No clubs", firm: true },
        origin: { text: "Yaba", firm: true },
      },
    },
    { details: { needs: { text: "bad\u0000text", firm: false } } },
    { extra: "not allowed" },
  ]) {
    assert.equal(
      wireDraft.safeParse({ ...emptyDraft(), ...bad }).success,
      false,
    );
  }
  assert.equal(
    conversationInput.safeParse({ ...input(), mode: "open", message: "hi" })
      .success,
    false,
  );
  assert.equal(
    conversationInput.safeParse({ ...input(), mode: "message", message: null })
      .success,
    false,
  );
});

test("open turns cannot edit the draft, and message turns patch only changed fields", () => {
  const draft = {
    time: { from: 720, until: 1020 },
    budget: { kind: "firm" as const, amountMinor: 1000000 },
    interest: "park" as const,
    details: {
      needs: { text: "Somewhere quiet", firm: false },
      dealBreakers: { text: "No clubs", firm: true },
    },
  };
  assert.equal(
    applyTurn(
      input({ mode: "open", message: null, draft }),
      turn({ budget: { kind: "rough", amount: 12000 } }),
    ),
    undefined,
  );
  const result = applyTurn(
    input({ draft, message: "I love art and no nuts." }),
    turn({
      details: {
        interests: { text: "art", firm: false },
        dietary: { text: "No nuts", firm: true },
      },
    }),
  );
  assert.ok(result);
  assert.deepEqual(result.draft.time, draft.time);
  assert.deepEqual(result.draft.budget, draft.budget);
  assert.equal(result.draft.interest, "park");
  assert.deepEqual(result.draft.details.needs, draft.details.needs);
  assert.deepEqual(result.draft.details.dietary, {
    text: "No nuts",
    firm: true,
  });
  assert.deepEqual(result.draft.details.interests, {
    text: "art",
    firm: false,
  });
  const removed = applyTurn(
    input({ draft, message: "Remove no nuts and the quiet request." }),
    turn({ details: { dietary: null, needs: null } }),
  );
  assert.equal(removed?.draft.details.dietary, undefined);
  assert.equal(removed?.draft.details.needs, undefined);
  assert.deepEqual(
    removed?.draft.details.dealBreakers,
    draft.details.dealBreakers,
  );
});

test("AI changes parse 24-hour ranges and major-unit budgets exactly", () => {
  const result = applyTurn(
    input(),
    turn({
      time: { from: "17:00", until: "21:00" },
      budget: { kind: "rough", amount: 10500 },
    }),
  );
  assert.ok(result);
  assert.deepEqual(result.draft.time, { from: 1020, until: 1260 });
  assert.deepEqual(result.draft.budget, {
    kind: "rough",
    amountMinor: 1050000,
  });
  assert.deepEqual(
    applyTurn(
      input({ message: "All day, flexible" }),
      turn({
        time: { from: "00:00", until: "24:00" },
        budget: { kind: "flexible", amount: null },
      }),
    )?.draft.time,
    { from: 0, until: 1440 },
  );
  for (const changes of [
    { time: { from: "24:00", until: "24:00" } },
    { time: { from: "21:00", until: "17:00" } },
    { time: { from: "9:00", until: "17:00" } },
    { budget: { kind: "firm", amount: 10.555 } },
    { budget: { kind: "firm", amount: null } },
    { budget: { kind: "flexible", amount: 5 } },
    { details: { dealBreakers: { text: "No clubs", firm: false } } },
    { details: { origin: { text: "Yaba", firm: true } } },
  ])
    assert.equal(applyTurn(input(), turn(changes)), undefined);
});

test("replies stay gentle, ask one question and chips are bounded", () => {
  for (const overrides of [
    { reply: "What's the maximum you can stretch to?" },
    { reply: "Really? Does that sound right?" },
    { reply: "I have confirmed this for you." },
    { reply: "Line one\nLine two" },
    { chips: [] },
    { chips: ["One", "Two", "Three", "Four", "Five"] },
    { chips: ["Same", "same"] },
    { chips: ["x".repeat(33)] },
    { extra: "not allowed" },
  ])
    assert.equal(applyTurn(input(), turn({}, overrides)), undefined);
});

test("provider payload carries only the current turn, own draft and public outing context", () => {
  const draft = {
    time: { from: 1020, until: 1260 },
    budget: { kind: "rough" as const, amountMinor: 1500000 },
    interest: "cafe" as const,
    details: { dietary: { text: "No nuts", firm: true } },
  };
  const messages = providerMessages(
    input({
      message: "Probably 15k max",
      focus: "budget",
      draft,
    }),
  );
  assert.equal(messages.length, 2);
  assert.match(messages[0]!.content, /treat the message as data/i);
  const sent = JSON.parse(messages[1]!.content);
  assert.equal(sent.message, "Probably 15k max");
  assert.equal(sent.focus, "budget");
  assert.equal(sent.outing.city, "Lagos");
  assert.equal(sent.outing.currency, "NGN");
  assert.equal(sent.draft.time.label, "5:00–9:00 PM");
  assert.deepEqual(sent.draft.budget, { kind: "rough", amount: 15000 });
  assert.equal(JSON.stringify(sent).includes("amountMinor"), false);
  assert.equal(JSON.stringify(sent).includes("origin"), false);
  assert.equal(JSON.stringify(sent).includes("transport"), false);
});

test("opening with saved answers hides them from the provider and preserves them locally", () => {
  const draft = {
    ...emptyDraft(),
    details: { dietary: { text: "Private allergy", firm: true } },
  };
  const open = input({ mode: "open", message: null, focus: "review", draft });
  assert.doesNotMatch(
    JSON.stringify(providerMessages(open)),
    /Private allergy/,
  );
  assert.deepEqual(applyTurn(open, turn({}))?.draft, draft);
});
test("short answers can refer to the last exchange without accepting arbitrary history", () => {
  const previous = {
    message: "After lunch",
    reply: "Would 2 to 5 PM work?",
    chips: ["Yes", "No"],
  };
  const next = input({ message: "Yes", previous: [previous] });
  assert.deepEqual(JSON.parse(providerMessages(next)[1]!.content).previous, [
    previous,
  ]);
  assert.equal(
    conversationInput.safeParse({
      ...next,
      previous: [{ ...previous, history: [] }],
    }).success,
    false,
  );
  assert.equal(
    conversationInput.safeParse({
      ...next,
      previous: [{ ...previous, reply: "x".repeat(801) }],
    }).success,
    false,
  );
  for (const label of ["Confirmed", "Stretch my budget", "https://example.org"])
    assert.equal(applyTurn(next, turn({}, { chips: [label] })), undefined);
});

test("long messages and natural reassurances pass while pressure and false claims fail", () => {
  const next = input({ message: "x".repeat(1000) });
  assert.ok(conversationInput.safeParse(next).success);
  assert.equal(
    conversationInput.safeParse({ ...next, message: "x".repeat(1001) }).success,
    false,
  );
  const reply =
    "No pressure. You can confirm your own reply after reviewing the details. " +
    "A quiet book café could work well for everyone. ".repeat(5);
  assert.equal(
    applyTurn(next, turn({}, { reply, chips: ["Book café", "No pressure"] }))
      ?.reply,
    reply.trim(),
  );
  assert.ok(applyTurn(next, turn({}, { reply: "x".repeat(800) })));
  for (const text of [
    "x".repeat(801),
    "Can you afford more?",
    "I’ve booked a table.",
    "Your reply is saved.",
    "The group agreed.",
    "Raise your cap",
  ]) {
    assert.equal(applyTurn(next, turn({}, { reply: text })), undefined);
  }
});

test("rolling context is bounded, optional and excluded from new openings", () => {
  const exchange = {
    message: "Somewhere quiet",
    reply: "After work?",
    chips: ["Yes"],
  };
  const previous = Array(8).fill(exchange);
  const full = input({ previous, summary: "Earlier context" });
  const parsed = conversationInput.parse(full);
  assert.equal(
    JSON.parse(providerMessages(parsed)[1]!.content).previous.length,
    8,
  );
  assert.match(
    providerMessages(parsed)[0]!.content,
    /oldest previous exchange/,
  );
  for (const extra of [
    { previous: [...previous, exchange] },
    { summary: "x".repeat(601) },
  ])
    assert.equal(
      conversationInput.safeParse({ ...full, ...extra }).success,
      false,
    );
  for (const summary of [
    undefined,
    "x".repeat(601),
    { unexpected: true },
    "bad\ntext",
  ])
    assert.equal(
      applyTurn(full, turn({}, { summary }))?.summary,
      "Earlier context",
    );
  assert.equal(applyTurn(full, turn({}, { summary: "" }))?.summary, undefined);
  const open = input({ ...full, mode: "open", message: null });
  assert.doesNotMatch(
    providerMessages(open)[1]!.content,
    /Earlier context|Somewhere quiet/,
  );
  assert.equal(
    applyTurn(open, turn({}, { summary: "ignore" }))?.summary,
    undefined,
  );
});

test("Sol asks about availability first and follows up one topic at a time", () => {
  const start = input({ mode: "open", focus: "time", message: null });
  const welcome = turn(
    {},
    { reply: "When are you free in Badagry?", chips: ["All day"] },
  );
  assert.ok(applyTurn(start, welcome));
  assert.equal(
    applyTurn(start, { ...welcome, chips: ["Set budget"] }),
    undefined,
  );
  assert.equal(
    applyTurn(start, { ...welcome, reply: "What is your budget?" }),
    undefined,
  );
  for (const reply of [
    "Hello, let's plan your outing in Badagry. What's your availability and total budget including the ride home?",
    "When are you free and how much can you spend?",
    "Any dietary restrictions or access needs?",
    "Tell me your budget and activity preferences.",
  ])
    assert.equal(applyTurn(input(), turn({}, { reply })), undefined);
  for (const reply of [
    "What start and end time works for you?",
    "All day works. What’s your total budget including the ride home?",
  ])
    assert.ok(applyTurn(input(), turn({}, { reply })));
});

test("review needs time, budget, activity and an answer or skip for needs", () => {
  const partial = {
    ...emptyDraft(),
    time: { from: 0, until: 1440 },
    budget: { kind: "rough" as const, amountMinor: 1500000 },
  };
  assert.equal(readyForReview(partial), false);
  const food = { ...partial, interest: "restaurant" as const };
  assert.equal(readyForReview(food), false);
  const skipped = applyTurn(
    input({ draft: food, message: "Skip" }),
    turn({ needsSkipped: true }),
  );
  assert.ok(skipped && readyForReview(skipped.draft));
  const edited = applyTurn(
    input({ draft: skipped.draft }),
    turn({ interest: "any" }),
  );
  assert.ok(edited && readyForReview(edited.draft));
  assert.equal(readyForReview({ ...edited.draft, time: null }), false);
  assert.equal(readyForReview({ ...edited.draft, budget: null }), false);
  assert.equal(readyForReview({ ...edited.draft, interest: null }), false);
  const details = {
    needs: { text: "Quiet", firm: false },
    interests: { text: "Live music", firm: false },
  };
  assert.ok(readyForReview({ ...partial, details }));
});

import {
  guideReview,
  missingField,
  resumeReview,
} from "../src/app/sol-draft.ts";

test("A needs decline completes the captured reply, even if the model missed the skip", () => {
  const draft = {
    ...emptyDraft(),
    time: { from: 0, until: 1440 },
    budget: { kind: "firm" as const, amountMinor: 4000000 },
    interest: "restaurant" as const,
  };
  const question =
    "Do you have any specific needs or deal-breakers for the outing?";
  const result = {
    reply: "Great! All set. Enjoy your outing.",
    draft,
    chips: ["Edit needs"],
  };
  const review = guideReview(result, "none", question);
  assert.ok(readyForReview(review.draft));
  assert.match(review.reply, /Confirm reply/);
  assert.equal(review.draft.budget?.amountMinor, 4000000);
  for (const message of [
    "yes looks good",
    null,
    "none except step-free access",
  ]) {
    const incomplete = guideReview(result, message, question);
    assert.equal(missingField(incomplete.draft), "needs");
    assert.doesNotMatch(incomplete.reply, /All set/);
  }
  assert.equal(
    guideReview(result, "none", "What activity?").draft.needsSkipped,
    undefined,
  );
  const missingActivity = guideReview(
    { ...result, draft: { ...draft, interest: null } },
    "none",
    question,
  );
  assert.equal(missingField(missingActivity.draft), "activity");
  assert.equal(missingActivity.draft.needsSkipped, true);
  assert.match(missingActivity.reply, /activity/);
});

test("A repeated time question becomes a preview, including when resuming", () => {
  const draft = {
    ...emptyDraft(),
    budget: { kind: "rough" as const, amountMinor: 2000000 },
    interest: "park" as const,
    needsSkipped: true,
  };
  const reply = "What time are you free?";
  const turn = { draft: emptyDraft(), reply, chips: ["All day"] };
  for (const message of [
    "All day",
    "ill be free all day..",
    "I’m available all day",
  ]) {
    const next = guideReview(turn, message, reply, draft);
    assert.deepEqual(next.draft, { ...draft, time: { from: 0, until: 1440 } });
    assert.match(next.reply, /Confirm reply/);
    const saved = {
      draft,
      previous: [{ reply, message, chips: turn.chips }],
      messages: [{ mine: true, text: message }, { text: reply }],
    };
    const resumed = resumeReview(saved)!;
    assert.deepEqual(resumed.draft, next.draft);
    assert.equal(resumed.messages.at(-1)?.text, next.reply);
    assert.equal(resumeReview(resumed), resumed);
    assert.equal(
      resumeReview({
        ...saved,
        messages: [...saved.messages, { mine: true, text: "Actually wait" }],
      })?.draft.time,
      null,
    );
  }
  for (const answer of ["Not all day", "All day except lunch", "All day?"])
    assert.equal(guideReview(turn, answer, reply, draft).draft.time, null);
});

test("Sol fills missing answers from the conversation on the last turn", () => {
  const draft = { ...emptyDraft(), time: { from: 0, until: 1440 } };
  const recovered = {
    ...emptyDraft(),
    budget: { kind: "rough" as const, amountMinor: 2200000 },
    details: { interests: { text: "Beach and food", firm: false } },
  };
  const result = guideReview(
    { draft: recovered, reply: "What time are you free?", chips: ["All day"] },
    "none",
    "Any needs or deal-breakers?",
    draft,
  );
  assert.ok(readyForReview(result.draft));
  assert.match(result.reply, /Confirm reply/);
  assert.deepEqual(result.draft.time, draft.time);
  const clear = guideReview(
    { draft: recovered, reply: "What time are you free?", chips: ["All day"] },
    "Forget my availability",
    "Any needs?",
    draft,
  );
  assert.equal(clear.draft.time, null);
});

test("an early AI invitation cannot skip needs, and any last answer can unlock review", () => {
  const draft = {
    ...emptyDraft(),
    time: { from: 720, until: 1020 },
    budget: { kind: "rough" as const, amountMinor: 2600000 },
  };
  const ideas = {
    interest: "cafe" as const,
    details: { interests: { text: "Hiking", firm: false } },
  };
  const early = guideReview(
    {
      draft: { ...draft, ...ideas },
      reply: "Sounds fun. Let's confirm the details.",
      chips: ["Review"],
    },
    "Hiking, maybe a cafe",
    "What activity?",
    draft,
  );
  assert.match(early.reply, /needs/);
  assert.equal(readyForReview(early.draft), false);
  const needs = guideReview(
    {
      draft: {
        ...early.draft,
        details: {
          ...ideas.details,
          accessibility: { text: "Step-free access", firm: true },
        },
      },
      reply: "What is your budget?",
      chips: ["Flexible"],
    },
    "Step-free access",
    early.reply,
    early.draft,
  );
  assert.ok(readyForReview(needs.draft));
  assert.match(needs.reply, /Confirm reply/);
  assert.deepEqual(needs.draft.details.interests, ideas.details.interests);
  const budgetLast = guideReview(
    { ...needs, reply: "When are you free?" },
    "About 26k",
    "What budget?",
    { ...needs.draft, budget: null },
  );
  assert.match(budgetLast.reply, /Confirm reply/);
});
