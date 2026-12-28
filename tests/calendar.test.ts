import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarEvent } from "../src/calendar.ts";
const plan = {
  day: "2027-07-02",
  zone: "America/New_York",
  start: 1380,
  end: 1440,
  title: "Park, friends;\nATTENDEE: " + "🎉".repeat(30),
  place: "Garden, NYC",
  round: 2,
  uid: "abc",
};
test("Calendar uses destination time, folds UTF-8 lines, and escapes custom titles", () => {
  const event = calendarEvent(plan)!;
  assert.equal(
    new URL(event.google).searchParams.get("dates"),
    "20270703T030000Z/20270703T040000Z",
  );
  assert.ok(event.ics.includes("Park\\, friends\\;\\nATTENDEE:"));
  assert.ok(event.ics.includes("UID:abc@huddle.invalid\r\nSEQUENCE:2"));
  for (const line of event.ics.split("\r\n"))
    assert.ok(Buffer.byteLength(line) <= 75);
});
test("Don't shift ambiguous or nonexistent times silently", () => {
  for (const [day, start] of [
    ["2027-03-14", 150],
    ["2027-11-07", 90],
  ] as const)
    assert.equal(calendarEvent({ ...plan, day, start }), null);
});
