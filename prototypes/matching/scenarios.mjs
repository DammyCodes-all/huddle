// Build-time only. The browser receives the public outcome, never the fixtures.
import assert from "node:assert/strict";
import { shortlist, travelComparison } from "../../src/server/discovery.ts";
const now = Date.parse("2026-12-28T08:00:00Z"),
  revision = "round1",
  day = "2027-01-02";
const people = ["a", "b", "c", "d", "e", "f"];
const money = (minor) => ({ currency: "NGN", minor });
const room = {
  place: {
    city: "Lagos",
    country: "NG",
    zone: "Africa/Lagos",
    lat: 6.45,
    lon: 3.39,
  },
  revision,
  day,
  members: Object.fromEntries(
    people.map((key) => [
      key,
      { from: 540, until: 1020, budgetMinor: 1000000 },
    ]),
  ),
};
const names = { cove: "Coconut Cove", sands: "Palm Sands" };
const evidence = new Map(
  Object.keys(names).map((id) => [
    id,
    {
      day,
      revision,
      source: "https://example.org/" + id,
      admission: money(800000),
      checked: now,
      hours: [540, 1080],
    },
  ]),
);
function candidate(id, times, home) {
  return {
    id,
    revision,
    stops: [{ venue: id, start: 720, duration: 60 }],
    journeys: Object.fromEntries(
      people.map((key, i) => [
        key,
        {
          requirementsMet: true,
          fit: id === "sands" ? 90 : 94,
          legs: [
            { minutes: Math.floor(times[i] / 2), fare: money(100000) },
            {
              minutes: Math.ceil(times[i] / 2),
              fare: home === null ? null : money(home),
            },
          ],
        },
      ]),
    ),
  };
}
function run(first, second) {
  const options = shortlist(room, evidence, now, [
    candidate("cove", [75, 15, 15, 15, 15, 15], first),
    candidate("sands", [40, 28, 28, 28, 28, 28], second),
  ]);
  return options.map(({ id }) => names[id]);
}
const cases = {
  balanced: run(100000, 100000),
  single: run(200000, 100000),
  empty: run(200000, null),
};
assert.deepEqual(cases, {
  balanced: ["Palm Sands", "Coconut Cove"],
  single: ["Palm Sands"],
  empty: [],
});
const comparison = travelComparison(
  candidate("sands", [40, 28, 28, 28, 28, 28], 100000),
  candidate("cove", [75, 15, 15, 15, 15, 15], 100000),
);
console.log(JSON.stringify({ ...cases, guest: [], comparison }));
