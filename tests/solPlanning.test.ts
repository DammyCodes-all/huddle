import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyTurn,
  emptyDraft,
  readyForReview,
  type ConversationDraft,
} from "../src/server/solConversation.ts";
import { guideReview } from "../src/app/sol-draft.ts";
import { checkpoint } from "../src/solCheckpoint.ts";

const destination = {
  city: "Lagos",
  currency: "NGN",
  digits: 2,
  day: "2027-01-02",
};
function answer(
  draft: ConversationDraft,
  message: string,
  changes: unknown,
  question = "When are you free?",
  reply = "What’s your budget?",
) {
  const turn = applyTurn(
    {
      draft,
      mode: "message",
      focus: null,
      message,
      destination,
      previous: [{ message: null, reply: question, chips: [] }],
    },
    { changes, reply, chips: ["Flexible"] },
  );
  assert.ok(turn);
  return guideReview(turn, message, question, draft);
}
const rest: ConversationDraft = {
  ...emptyDraft(),
  budget: { kind: "firm", amountMinor: 2000000 },
  interest: "museum",
  needsSkipped: true,
};
test("starting time survives a checkpoint and only the home deadline remains", () => {
  const first = answer(rest, "I'm free from 8 am", {
    time: { from: "08:00" },
  });
  assert.equal(first.draft.time, null);
  assert.match(first.reply, /back home/);
  assert.equal(readyForReview(first.draft), false);
  const { draft } = checkpoint.parse({ draft: first.draft, messages: [] });
  assert.deepEqual(draft.partialTime, { from: 480 });
  const end = answer(draft, "4 pm", { time: { until: "16:00" } }, first.reply);
  assert.deepEqual(end.draft.time, { from: 480, until: 960 });
  assert.ok(readyForReview(end.draft));
  assert.equal(end.draft.partialTime, undefined);
  const edit = answer(end.draft, "Actually home by 5 pm", {
    time: { until: "17:00" },
  });
  assert.deepEqual(edit.draft.time, { from: 480, until: 1020 });
});
test("return first, editing one endpoint, explicit midnight and all day", () => {
  const end = answer(rest, "I have to be home by 6pm", {
    time: { until: "18:00" },
  });
  assert.deepEqual(end.draft.partialTime, { until: 1080 });
  assert.match(end.reply, /earliest/);
  const start = answer(
    end.draft,
    "10 AM",
    { time: { from: "10:00" } },
    end.reply,
  );
  assert.deepEqual(start.draft.time, { from: 600, until: 1080 });
  const edit = answer(start.draft, "I can start at noon", {
    time: { from: "12:00" },
  });
  assert.deepEqual(edit.draft.time, { from: 720, until: 1080 });
  assert.deepEqual(
    answer(edit.draft, "Home by midnight", { time: { until: "24:00" } }).draft
      .time,
    {
      from: 720,
      until: 1440,
    },
  );
  assert.deepEqual(
    answer(end.draft, "All day", { time: { from: "00:00", until: "24:00" } })
      .draft.time,
    {
      from: 0,
      until: 1440,
    },
  );
});
test("no fabricated hours for vague answers or an unrelated edit", () => {
  const patch = {};
  assert.equal(answer(rest, "Sometime in the evening", patch).draft.time, null);
  const draft = { ...rest, time: { from: 480, until: 960 } };
  assert.deepEqual(
    answer(draft, "Make it a cafe", patch).draft.time,
    draft.time,
  );
  assert.deepEqual(
    answer(rest, "8am to 4pm", { time: { from: "08:00", until: "16:00" } })
      .draft.time,
    draft.time,
  );
});

test("model boundaries are trusted over cue words, corrections survive a clash", () => {
  const ready = answer(rest, "I should be free and ready by around 11 am", {
    time: { from: "11:00" },
  });
  assert.deepEqual(ready.draft.partialTime, { from: 660 });
  assert.match(ready.reply, /back home/);
  const corrected = answer(
    ready.draft,
    "i meant my head out time is 11 am",
    { time: { from: "11:00" } },
    ready.reply,
  );
  assert.deepEqual(corrected.draft.partialTime, { from: 660 });
  // Even if 11:00 is first filed as the deadline, an explicit head-out
  // correction at the same time replaces it instead of looping.
  const endFirst = answer(rest, "ready by 11 am", {
    time: { until: "11:00" },
  });
  assert.deepEqual(endFirst.draft.partialTime, { until: 660 });
  const clash = answer(
    endFirst.draft,
    "i meant my head out time is 11 am",
    { time: { from: "11:00" } },
    endFirst.reply,
  );
  assert.deepEqual(clash.draft.partialTime, { from: 660 });
  assert.match(clash.reply, /back home/);
  const done = answer(
    clash.draft,
    "home by 4 pm",
    { time: { until: "16:00" } },
    clash.reply,
  );
  assert.deepEqual(done.draft.time, { from: 660, until: 960 });
});

test("a bare amount needs one clarification, not another request for the amount", () => {
  const draft = { ...rest, time: { from: 480, until: 960 }, budget: null };
  const start = answer(
    draft,
    "20k",
    { budget: { amount: 20000, kind: "rough" } },
    "What is your budget?",
  );
  assert.equal(start.draft.budgetPending, "kind");
  assert.match(start.reply, /maximum/);
  assert.equal(readyForReview(start.draft), false);
  const end = answer(start.draft, "Firm maximum", {}, start.reply);
  assert.deepEqual(end.draft.budget, { kind: "firm", amountMinor: 2000000 });
  assert.ok(readyForReview(end.draft));
  const edited = answer(end.draft, "Actually back by 3pm", { budget: null });
  assert.deepEqual(edited.draft.budget, end.draft.budget);
});
test("transport exclusions, an approximate total and no restrictions", () => {
  const initial = answer(
    { ...emptyDraft(), interest: "park" },
    "All day, 10k excluding transport, no special needs",
    {
      time: { from: "00:00", until: "24:00" },
      budget: { kind: "rough", amount: 10000 },
      details: { needs: { text: "No special needs", firm: true } },
    },
  );
  assert.equal(initial.draft.budgetPending, "total");
  assert.equal(initial.draft.details.needs, undefined);
  assert.match(initial.reply, /getting there and back/);
  const result = answer(
    initial.draft,
    "Around 16k including transport",
    { budget: { kind: "rough", amount: 16000 } },
    initial.reply,
  );
  assert.ok(readyForReview(result.draft));
  assert.equal(result.draft.budget?.kind, "rough");
});

test("recover an explicit tentative alternative when the tool only returns one activity", () => {
  const changes = {
    interest: "any",
    details: { interests: { text: "Beach outing", firm: false } },
  };
  const draft = answer(
    emptyDraft(),
    "Let's do a beach outing and maybe a restaurant. No deal-breakers.",
    changes,
  ).draft;
  assert.equal(draft.interest, "restaurant");
  assert.equal(draft.details.interests?.text, "Beach outing");
  assert.equal(
    answer(emptyDraft(), "Avoid a cafe or a restaurant", changes).draft
      .interest,
    "any",
  );
  assert.equal(
    answer(emptyDraft(), "Restaurant and maybe a beach", {
      interest: "restaurant",
    }).draft.details.interests?.text,
    "Beach",
  );
});
