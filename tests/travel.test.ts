import { test } from "node:test";
import assert from "node:assert/strict";
import { roundTrip, meteredEstimate } from "../src/server/travel.ts";
const p = (lat: number) => ({ lat, lon: 0 });
const ok = (minutes: number) => ({
  status: "ok" as const,
  value: { minutes, meters: 200, fare: null },
});
test("compare both directions independently and include every intermediate leg", async () => {
  const legs: number[][] = [];
  const trip = await roundTrip(p(1), [p(2), p(3), p(4)], "drive", [
    async (a, b) => {
      legs.push([a.lat, b.lat]);
      return ok(a.lat * 10);
    },
    async () => ok(15),
  ]);
  assert.deepEqual(legs, [
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 1],
  ]);
  assert.equal(trip.status, "ok");
  if (trip.status === "ok")
    assert.deepEqual(
      trip.legs.map((l) => [l.minimumMinutes, l.minutes, l.fare]),
      [
        [10, 15, null],
        [15, 20, null],
        [15, 30, null],
        [15, 40, null],
      ],
    );
});
test("unknown return routes discard partial results and oversized requests make no calls", async () => {
  let count = 0;
  const check = async () => {
    count++;
    return ok(5);
  };
  assert.deepEqual(
    await roundTrip(p(1), [p(2), p(3), p(4), p(5)], "walk", [check, check]),
    { status: "invalid" },
  );
  assert.equal(count, 0);
  assert.deepEqual(
    await roundTrip(p(1), [p(2)], "walk", [
      check,
      async (_a, b) => (b.lat === 1 ? { status: "quota" } : ok(6)),
    ]),
    { status: "quota" },
  );
  assert.equal(count, 2);
});
test("metered estimates round up per leg including the return, rejecting unsafe totals", () => {
  assert.equal(
    meteredEstimate([{ meters: 1501 }, { meters: 991 }, { meters: 2000 }], {
      baseMinor: 300,
      kmMinor: 100,
    }),
    1351,
  );
  assert.equal(
    meteredEstimate([{ meters: 2000 }], {
      baseMinor: 0,
      kmMinor: Number.MAX_SAFE_INTEGER,
    }),
    null,
  );
});

test("metered fares include time in both directions and reject incomplete estimates", () => {
  const rate = { baseMinor: 200, kmMinor: 50, minuteMinor: 25 };
  assert.equal(
    meteredEstimate(
      [
        { meters: 1500, minutes: 8 },
        { meters: 2000, minutes: 12 },
      ],
      rate,
    ),
    1075,
  );
  assert.equal(meteredEstimate([{ meters: 1500 }], rate), null);
});

test("wheelchair routing rejects a warning on the way home and never substitutes walking", async () => {
  const { routing } = await import("../src/server/travel.ts");
  const paths: string[] = [];
  let checked = 0;
  const services = routing(
    { GEOAPIFY_API_KEY: "test", OPENROUTESERVICE_API_KEY: "test" },
    async (url, init) => {
      const u = new URL(String(url));
      paths.push(u.pathname);
      if (u.pathname.startsWith("/v1/"))
        return Response.json({
          features: [{ properties: { time: 200, distance: 250 } }],
        });
      const data = JSON.parse(String(init?.body));
      if (
        data.options.avoid_features.includes("steps") &&
        data.radiuses[0] === 25
      )
        checked++;
      return Response.json({
        routes: [
          {
            summary: { duration: 300, distance: 300 },
            warnings: checked === 2 ? [{ code: 4 }] : [],
          },
        ],
      });
    },
  );
  const result = await roundTrip(p(1), [p(2)], "wheelchair", services);
  assert.equal(result.status, "unavailable");
  assert.equal(checked, 2);
  assert.equal(paths.filter((x) => x.endsWith("/wheelchair")).length, 2);
});
