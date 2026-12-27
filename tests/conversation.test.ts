import { test } from "node:test";
import assert from "node:assert/strict";
import { parseBudget, timeRange } from "../src/conversation.ts";
test("room time ranges include the trip home and never cross the local day", () => {
  for (const value of ["5–9 pm", "17:00-21:00", "From 5 pm to 9 pm."])
    assert.deepEqual(timeRange(value), { from: 1020, until: 1260 });
  assert.deepEqual(timeRange("12–5 pm"), { from: 720, until: 1020 });
  assert.deepEqual(timeRange("All day"), { from: 0, until: 1440 });
  for (const bad of [
    "after 5",
    "9 pm to 1 am",
    "23:00-24:30",
    "08:63-17:00",
    "5 pm to 9",
  ])
    assert.equal(timeRange(bad), null);
});
test("dictated budgets preserve local minor units and reject unclear limits", () => {
  const ng = { currency: "NGN", digits: 2 };
  for (const value of [
    "₦10,000",
    "10k",
    "Ten thousand naira.",
    "My budget is 10000 including my ride home.",
  ])
    assert.equal(parseBudget(value, ng), 1000000);
  assert.equal(parseBudget("1.25k", ng), 125000);
  assert.equal(parseBudget("£25", ng), null);
  assert.equal(parseBudget("10k or 15k", ng), null);
  assert.equal(parseBudget("JPY 2000", { currency: "JPY", digits: 0 }), 2000);
  assert.equal(parseBudget("5.4", { currency: "JPY", digits: 0 }), null);
  assert.equal(parseBudget("5.555", { currency: "KWD", digits: 3 }), 5555);
});
