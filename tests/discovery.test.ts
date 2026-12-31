import { test } from "node:test";
import assert from "node:assert/strict";
import {
  location,
  minorUnits,
  localDay,
  outingDay,
  elapsed,
} from "../src/server/location.ts";
import {
  shortlist,
  travelComparison,
  type Group,
  type Plan,
  type Venue,
} from "../src/server/discovery.ts";

const now = Date.parse("2026-12-25T20:00:00Z");
const place = {
  city: "Lagos",
  country: "NG",
  zone: "Africa/Lagos",
  lat: 6.45,
  lon: 3.39,
};
test("local dates and currency precision follow the destination", () => {
  for (const [city, country, zone, currency] of [
    ["Lagos", "NG", "Africa/Lagos", "NGN"],
    ["London", "GB", "Europe/London", "GBP"],
    ["Accra", "GH", "Africa/Accra", "GHS"],
    ["New York", "US", "America/New_York", "USD"],
    ["Tokyo", "JP", "Asia/Tokyo", "JPY"],
  ] as const) {
    const p = location.parse({ ...place, city, country, zone })!;
    assert.equal(p.currency, currency);
    assert.equal(
      localDay(zone, now),
      country === "JP" ? "2026-12-26" : "2026-12-25",
    );
    assert.equal(minorUnits("10.25", p), country === "JP" ? null : 1025);
    assert.equal(minorUnits("10", p), country === "JP" ? 10 : 1000);
  }
  assert.equal(location.parse({ ...place, country: "XX" }), null);
  assert.throws(() => elapsed("2026-03-08", "America/New_York", 150));
  assert.throws(() => elapsed("2026-11-01", "America/New_York", 90));
  assert.equal(elapsed("2026-03-08", "America/New_York", 210), 150);
});
const day = "2026-12-27",
  revision = "r1";
const money = (minor: number) => ({ currency: "NGN", minor });
const keys = ["a", "b", "c", "d", "e", "f"];
function fixture() {
  const room: Group = {
    place,
    revision,
    day,
    members: Object.fromEntries(
      keys.map((k) => [k, { from: 600, until: 1100, budgetMinor: 1000000 }]),
    ),
  };
  const venue: Venue = {
    revision,
    day,
    source: "https://example.org/test",
    admission: money(800000),
    checked: now,
    hours: [600, 1100],
  };
  const evidence = new Map([["stop", venue]]);
  function plan(id: string, times = [75, 15, 15, 15, 15, 15]): Plan {
    return {
      id,
      revision,
      stops: [{ venue: "stop", start: 750, duration: 60 }],
      journeys: Object.fromEntries(
        keys.map((k, i) => [
          k,
          {
            requirementsMet: true,
            fit: 90,
            legs: [
              { minutes: 5, fare: money(100000) },
              { minutes: times[i]! - 5, fare: money(100000) },
            ],
          },
        ]),
      ),
    };
  }
  return {
    room,
    venue,
    plan,
    rank: (...plans: Plan[]) => shortlist(room, evidence, now, plans),
  };
}
test("rank the 40-minute worst trip above a better average with a 75-minute outlier; no private scores", () => {
  const { rank, plan } = fixture();
  assert.deepEqual(rank(plan("a"), plan("b", [40, 28, 28, 28, 28, 28])), [
    { id: "b", costIncomplete: false },
    { id: "a", costIncomplete: false },
  ]);
});
test("₦8,000 entry and ₦3,000 travel fail a ₦10,000 cap; unknown fares and mixed currencies fail closed", () => {
  const { rank, plan, room } = fixture(),
    p = plan("a");
  const home = p.journeys.a!.legs[1]!;
  home.fare = money(200000);
  assert.deepEqual(rank(p), []);
  home.fare = { currency: "JPY", minor: 1 };
  assert.deepEqual(rank(p), []);
  home.fare = null;
  assert.deepEqual(rank(p), []);
  room.members.a!.budgetMinor = "flexible";
  assert.deepEqual(rank(p), [{ id: "a", costIncomplete: true }]);
});
test("three stops require four legs, opening hours, availability through return and current evidence", () => {
  const { rank, plan, venue, room } = fixture(),
    p = plan("a");
  venue.admission = money(0);
  p.stops = [750, 825, 900].map((start) => ({
    venue: "stop",
    start,
    duration: 60,
  }));
  assert.deepEqual(rank(p), []);
  for (const j of Object.values(p.journeys))
    j.legs.splice(
      1,
      0,
      ...[1, 2].map(() => ({ minutes: 15, fare: money(1000) })),
    );
  assert.equal(rank(p).length, 1);
  room.members.a!.until = 1029;
  assert.deepEqual(rank(p), []);
  room.members.a!.until = 1030;
  assert.equal(rank(p).length, 1);
  venue.hours = [600, 959];
  assert.deepEqual(rank(p), []);
  venue.hours = [600, 1100];
  venue.checked -= 901000;
  assert.deepEqual(rank(p), []);
  venue.checked = now;
  p.revision = "old";
  assert.deepEqual(rank(p), []);
});

test("short visits are flexible unless a published session sets the time", () => {
  const { rank, plan, venue } = fixture();
  const p = plan("a");
  p.stops = [{ venue: "stop", start: 750, duration: 40 }];
  assert.equal(rank(p).length, 1);
  venue.session = { start: 750, duration: 40 };
  assert.equal(rank(p).length, 1);
  venue.session.duration = 45;
  assert.deepEqual(rank(p), []);
});

test("last entry is a latest start, not a shortened closing time", () => {
  const { rank, plan, venue } = fixture();
  const p = plan("a");
  p.stops = [{ venue: "stop", start: 750, duration: 120 }];
  venue.lastEntry = 750;
  assert.equal(rank(p).length, 1);
  venue.lastEntry = 749;
  assert.deepEqual(rank(p), []);
  // A visit may run well past lastEntry + 60 while the venue stays open.
  venue.lastEntry = 750;
  p.stops = [{ venue: "stop", start: 750, duration: 240 }];
  assert.equal(rank(p).length, 1);
});

test("creation requires a real date on or after today in the outing city", () => {
  for (const day of [
    undefined,
    null,
    "",
    "2027-02-29",
    "2027-1-01",
    "2026-12-24",
  ])
    assert.equal(outingDay(day, "Africa/Lagos", now), null);
  assert.equal(outingDay("2026-12-25", "Africa/Lagos", now), "2026-12-25");
  assert.equal(outingDay("2026-12-25", "Asia/Tokyo", now), null);
  assert.equal(outingDay("2026-12-26", "Asia/Tokyo", now), "2026-12-26");
});

test("a rough target breaks ties without excluding an over-target outing", () => {
  const { rank, plan, room } = fixture();
  room.members.a!.budgetMinor = "flexible";
  room.members.a!.targetMinor = 1000000;
  const expensive = plan("a");
  expensive.journeys.a!.legs[1]!.fare = money(200000);
  assert.deepEqual(rank(expensive, plan("b")), [
    { id: "b", costIncomplete: false },
    { id: "a", costIncomplete: false },
  ]);
});

test("explain only a genuine travel advantage for larger groups", () => {
  const { plan } = fixture();
  const fast = plan("b", [40, 28, 28, 28, 28, 28]),
    slow = plan("a");
  assert.equal(travelComparison(fast, slow), "tradeoff");
  assert.equal(travelComparison(slow, fast), undefined);
  assert.equal(travelComparison(fast, fast), undefined);
  assert.equal(
    travelComparison(plan("c", [20, 20, 20, 20, 20, 20]), slow),
    "shorter",
  );
  for (const p of [fast, slow])
    for (const key of ["d", "e", "f"]) delete p.journeys[key];
  assert.equal(travelComparison(fast, slow), undefined);
});
