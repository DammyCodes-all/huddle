import { test } from "node:test";
import assert from "node:assert/strict";
import { cities, places, journey } from "../src/server/live.ts";
import { location } from "../src/server/location.ts";

const london = location.parse({
  city: "London",
  zone: "Europe/London",
  country: "GB",
  lat: 51.51,
  lon: -0.12,
})!;
const point = { lat: 51.52, lon: -0.11 };
test("city lookup keeps choices and filters unrelated countries and bogus time zones", async () => {
  const city = {
    name: "London",
    latitude: 51.51,
    longitude: -0.12,
    timezone: "Europe/London",
    country_code: "GB",
    feature_code: "PPLC",
  };
  const res = await cities("London", "GB", async (url) => {
    assert.equal(new URL(String(url)).searchParams.get("countryCode"), "GB");
    return Response.json({
      results: [
        city,
        { ...city, latitude: 51.52 },
        { ...city, country_code: "US" },
        { ...city, timezone: "Not/AZone" },
      ],
    });
  });
  assert.equal(res.status, "ok");
  if (res.status === "ok")
    assert.deepEqual(res.value, [london, { ...london, lat: 51.52 }]);
});
test("landmarks are bounded, attributed, deduplicated leads with no assumed price", async () => {
  const row = { ...point, pageid: 12, title: "Example Park" };
  const res = await places(london, "landmark", "secret", async (url, init) => {
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.redirect, "error");
    assert.ok(!String(url).includes("secret"));
    return Response.json({
      query: {
        geosearch: [
          row,
          row,
          { ...row, pageid: 13, title: "A person" },
          { ...row, pageid: 14, lat: 0 },
          { ...row, pageid: 15, title: "<script>Park" },
        ],
      },
    });
  });
  assert.equal(res.status, "ok");
  if (res.status === "ok") {
    assert.equal(res.value.length, 1);
    assert.equal(res.value[0]?.source, "https://en.wikipedia.org/?curid=12");
    assert.equal("admission" in res.value[0]!, false);
  }
});
test("Geoapify uses different coordinate order for places and routes; no guessed fare", async () => {
  const properties = {
    ...point,
    name: "Example",
    country_code: "gb",
    categories: ["entertainment.museum"],
    place_id: "abc",
  };
  const result = await places(london, "museum", "test", async (url) => {
    assert.equal(
      new URL(String(url)).searchParams.get("filter"),
      "circle:-0.12,51.51,5000",
    );
    return Response.json({
      features: [
        { properties },
        {
          properties: { ...properties, place_id: "wrong", country_code: "fr" },
        },
      ],
    });
  });
  assert.equal(result.status, "ok");
  if (result.status === "ok") assert.equal(result.value.length, 1);
  assert.deepEqual(
    await journey(london, point, "drive", "test", async (url) => {
      assert.equal(
        new URL(String(url)).searchParams.get("waypoints"),
        "51.51,-0.12|51.52,-0.11",
      );
      return Response.json({
        features: [{ properties: { time: 121, distance: 2000 } }],
      });
    }),
    { status: "ok", value: { minutes: 3, meters: 2000, fare: null } },
  );
});
test("provider gaps stay explicit and never echo URLs, keys or error bodies", async () => {
  assert.deepEqual(await places(london, "park"), { status: "configuration" });
  assert.deepEqual(
    await journey(london, point, "walk", "secret", async () => {
      throw Error("secret");
    }),
    { status: "unavailable" },
  );
  assert.deepEqual(
    await places(
      london,
      "park",
      "secret",
      async () => new Response("secret", { status: 429 }),
    ),
    { status: "quota" },
  );
  assert.deepEqual(
    await places(london, "park", "secret", async () =>
      Response.json({ features: [] }),
    ),
    { status: "empty" },
  );
  assert.deepEqual(
    await cities("Accra", "GH", async () =>
      Response.json({ bad: "response", results: 42 }),
    ),
    { status: "invalid" },
  );
});
