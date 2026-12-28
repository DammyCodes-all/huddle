import { test } from "node:test";
import assert from "node:assert/strict";
import { clock, clockRange, inputClock, datedTime } from "../src/time.ts";
test("Display wall time with unambiguous noon and midnight, preserving native input values", () => {
  assert.equal(clock(0), "12:00 AM");
  assert.equal(clockRange(720, 780), "12:00–1:00 PM");
  assert.equal(clockRange(690, 735), "11:30 AM–12:15 PM");
  assert.equal(clockRange(1380, 1440), "11:00 PM–12:00 AM");
  assert.equal(clockRange(0, 1440), "All day");
  assert.equal(inputClock(810), "13:30");
});
test("A deadline belongs to the outing zone across calendar dates", () => {
  const t = Date.parse("2027-01-02T01:15:00Z");
  assert.equal(datedTime(t, "Asia/Tokyo"), "2 Jan 2027 · 10:15 AM");
  assert.equal(datedTime(t, "America/New_York"), "1 Jan 2027 · 8:15 PM");
});
