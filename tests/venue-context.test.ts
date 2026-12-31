import { test } from "node:test";
import assert from "node:assert/strict";
import { venueContext } from "../src/venue-context.ts";
test("an unpriced restaurant asks for menu prices, never an admission fee", () => {
  const context = venueContext({ activity: "restaurant" }, String);
  assert.match(context.check, /menu/i);
  assert.equal(context.costs.length, 0);
});
import { venuePhoto } from "../src/venue-copy.ts";
import { readText } from "../src/server/venueText.ts";

test("the same building has different dining, museum and screening checks", () => {
  const facts = {
    setMealMinor: 700,
    mealTotal: true,
    menuMinor: 200,
    admissionMinor: 0,
  };
  const checks = ["restaurant", "museum", "cinema"].map((activity) =>
    venueContext({ activity, facts }, String),
  );
  assert.match(checks[0]!.summary.join(" "), /Set meal/);
  assert.doesNotMatch(checks[1]!.summary.join(" "), /meal/);
  assert.match(checks[1]!.check, /exhibition/);
  assert.match(checks[2]!.check, /showtime/);
  assert.equal(
    venueContext(
      {
        activity: "restaurant",
        facts: { priceConflict: true, setMealMinor: 500 },
      },
      String,
    ).costs.length,
    0,
  );
});
test("sample ranges stay separate from a full meal and stale prices disappear", () => {
  const day = { day: "2027-01-02", currency: "NGN", digits: 2 };
  const items = ["Menu", "Rice: ₦7,500", "Yam: ₦4,000"];
  assert.deepEqual(readText(items, day, true), {
    menu: 400000,
    menuHigh: 750000,
  });
  assert.deepEqual(
    readText(["Prices valid until 2026-12-01", ...items], day, true),
    { priceConflict: true },
  );
});
test("the licensed photo requires the correct branch", () => {
  const name = "Nike Art Gallery";
  assert.ok(venuePhoto({ name, point: { lat: 6.4315, lon: 3.4819 } })?.license);
  assert.equal(venuePhoto({ name, point: { lat: 0, lon: 0 } }), undefined);
  assert.equal(venuePhoto({ name }), undefined);
});

test("unfamiliar activities retain group units, capacity and optional hire", () => {
  const facts = readText(
    [
      "Per group: ₦24,000 · up to 6 people",
      "Optional equipment hire per person: ₦500",
    ],
    { day: "2027-01-02", currency: "NGN", digits: 2 },
    false,
  );
  assert.ok(facts !== "closed" && facts.rate);
  const context = venueContext(
    {
      activity: "sand sculpting",
      facts: { rate: facts.rate, hireMinor: facts.hire },
    },
    String,
  );
  assert.deepEqual(context.summary, [
    "Listed rate · 2400000 per group",
    "Optional equipment hire · 50000 per person",
  ]);
  assert.match(context.check, /Up to 6 per group/);
  assert.equal(context.costs[1]?.required, false);
});

import { venueMedia } from "../src/venue-copy.ts";
import { photos } from "../src/activity-photos.ts";
import { statSync } from "node:fs";

test("activity examples stay distinct from venue evidence and survive reorder", () => {
  const gallery = { name: "Nike Art Gallery", activity: "gallery" as const };
  assert.equal(
    venueMedia({ ...gallery, point: { lat: 6.4315, lon: 3.4819 } })?.kind,
    "venue",
  );
  assert.equal(
    venueMedia({ ...gallery, point: { lat: 0, lon: 0 } })?.kind,
    "example",
  );
  assert.equal(venueMedia({ name: "Unknown" }), undefined);
  const place = { name: "Palm Table", activity: "restaurant" as const };
  assert.deepEqual(
    venueMedia(place),
    venueMedia({ ...place, name: " palm TABLE " }),
  );
  for (const photo of Object.values(photos).flat()) {
    assert.ok(statSync("public" + photo.src).size > 0);
    assert.ok(photo.credit && photo.terms && photo.license && photo.source);
  }
});

test("a group activity on a beach retains both the capacity and access checks", () => {
  const facts = {
    rate: { unit: "team" as const, minor: 9000, capacity: 4 },
    hireMinor: 400,
  };
  const context = venueContext({ activity: "beach", facts }, String);
  assert.match(context.check, /Up to 4 per team/);
  assert.match(context.check, /public access/);
  assert.match(context.check, /equipment/i);
  assert.doesNotMatch(
    venueContext(
      { activity: "beach", facts: { ...facts, priceConflict: true } },
      String,
    ).check,
    /Up to 4/,
  );
});

test("essential venue warnings survive when preparation tips are collapsed", () => {
  const context = venueContext(
    {
      activity: "beach",
      hoursUnverified: true,
      facts: {
        priceConflict: true,
        stepFree: false,
        extraCharge: true,
        lastEntry: 900,
      },
    },
    String,
  );
  const alerts = context.alerts.join(" ");
  assert.match(alerts, /opening hours/);
  assert.match(alerts, /entrance restrictions/);
  assert.match(alerts, /Last admission/);
  assert.match(alerts, /Price unverified/);
  assert.match(alerts, /extra charges/);
  assert.match(context.tips.join(" "), /swimming/);
  assert.deepEqual(context.checks, [...context.alerts, ...context.tips]);
  assert.deepEqual(
    venueContext(
      { activity: "restaurant", facts: { setMealMinor: 700, mealTotal: true } },
      String,
    ).checks,
    [],
  );
});

import { priceDifference } from "../src/venue-context.ts";
test("comparison explains only verified, comparable savings", () => {
  const meal = {
    activity: "restaurant",
    facts: { mealTotal: true, setMealMinor: 700 },
  };
  assert.match(
    priceDifference(
      meal,
      { ...meal, facts: { mealTotal: true, setMealMinor: 500 } },
      String,
    )!,
    /200 less per person/,
  );
  for (const alternative of [
    { ...meal, facts: { menuMinor: 200 } },
    { activity: "museum", facts: { admissionMinor: 0 } },
    {
      ...meal,
      facts: { mealTotal: true, setMealMinor: 100, priceConflict: true },
    },
  ])
    assert.equal(priceDifference(meal, alternative, String), undefined);
});

test("branch photography needs both a recognised name and a nearby location", () => {
  for (const [name, lat, lon] of [
    ["British Museum", 51.519, -0.127],
    ["National Arts Theatre", 6.47647, 3.36949],
    ["National Museum of Ghana", 5.55667, -0.20778],
  ] as const) {
    const point = { lat, lon };
    const photo = venuePhoto({ name, point });
    assert.ok(photo?.credit && photo.license && photo.source);
    assert.equal(
      venuePhoto({ name, point: { lat: lat + 0.01, lon } }),
      undefined,
    );
    assert.equal(venuePhoto({ name: name + " Annex", point }), undefined);
  }
});
