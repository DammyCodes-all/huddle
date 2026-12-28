import { test, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { convexTest } from "convex-test";
import schema from "../convex/schema.ts";
import { api, internal } from "../convex/_generated/api.js";
import { describeVenue, listingDescription } from "../src/venue-copy.ts";
import { browse } from "../src/server/browse.ts";
import { parseProposal } from "../src/server/proposal.ts";
const now = Date.parse("2026-12-26T06:00:00Z");
const destination = {
  city: "Lagos",
  country: "NG",
  currency: "NGN",
  zone: "Africa/Lagos",
  lat: 6.45,
  lon: 3.4,
  day: "2026-12-30",
  digits: 2,
};
afterEach(() => mock.timers.reset());
const reference = {
  point: { lat: 6.451, lon: 3.402 },
  name: "Sample Sands",
  activity: "beach" as const,
  url: "https://www.openstreetmap.org/way/457",
};
const listing = { ...reference, meal: false, siteHours: false, checked: now };
test("shared activity context includes beach days, attractions and exact venue constraints", () => {
  for (const [text, label] of [
    ["Beach day", "beach"],
    ["A day at the beach!", "beach"],
    ["Bowling night", "bowling"],
    ["Gallery", "gallery"],
    ["Mini golf", "golf"],
    ["Arcade", "arcade"],
    ["Water park", "waterpark"],
  ])
    assert.equal(parseProposal(text)?.category, label);
  const idea = parseProposal("Beach at Sample Sands")!;
  assert.equal(idea.category, "beach");
  assert.ok(idea.accepts("Sample Sands"));
  assert.ok(!idea.accepts("Sample Sands Annex"));
  assert.ok(!parseProposal("Beach near my house")?.accepts("Sample Sands"));
});
test("browse checks public listings and preserves missing hours without inventing price or leaking the proposal", async () => {
  mock.timers.enable({ apis: ["Date"], now });
  const urls: string[] = [];
  const request: typeof fetch = async (input) => {
    const url = new URL(String(input));
    urls.push(url.href);
    const properties = {
      name: reference.name,
      country_code: "ng",
      ...reference.point,
      place_id: "abc",
      categories: [url.searchParams.get("categories")],
      datasource: { raw: { osm_id: 457, osm_type: "w" } },
    };
    return Response.json({ features: [{ properties }] });
  };
  const env = { GEOAPIFY_API_KEY: "test" };
  assert.deepEqual(
    await browse(destination, "Beach at Sample Sands", env, request),
    [listing],
  );
  assert.equal(new URL(urls[0]!).searchParams.get("categories"), "beach");
  assert.doesNotMatch(urls.join(), /Sample|Sands/);
  assert.deepEqual(
    await browse(destination, "Beach at Elsewhere", env, request),
    [],
  );
  assert.deepEqual(await browse(destination, undefined, {}, request), []);
  const sands = await browse(destination, "Beach day", env, async (input) => {
    const data = await (await request(input)).json();
    data.features[0].properties.datasource.raw.surface = "sand";
    return Response.json(data);
  });
  assert.match(sands[0]?.about ?? "", /sandy shore/);
  const dinner = await browse(destination, "Dinner", env, async (input) => {
    const result = await (await request(input)).json();
    result.features[0].properties.datasource.raw.cuisine = "nigerian";
    result.features[0].properties.datasource.raw.opening_hours = "09:00-21:00";
    return Response.json(result);
  });
  assert.deepEqual(dinner[0]?.point, reference.point);
  assert.match(dinner[0]?.about ?? "", /Nigerian food/);
  assert.equal(dinner[0]?.opens, 1020);
  assert.equal(dinner[0]?.closes, 1260);
  assert.equal(dinner[0]?.price, undefined);
});
test("private saves, scheduled visibility, duplicate protection, closed rounds and expired sources", async () => {
  mock.timers.enable({ apis: ["Date", "setTimeout"], now });
  const t = convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api.js"),
    "./batches.ts": () => import("../convex/batches.ts"),
    "./guests.ts": () => import("../convex/guests.ts"),
    "./explore.ts": () => import("../convex/explore.ts"),
    "./planWorker.ts": () => import("../convex/planWorker.ts"),
  });
  const { roomId, session, invite } = await t.mutation(api.guests.create, {
    name: "Host",
    title: "Beach day",
    isIdea: true,
    destination,
  });
  const host = { roomId, session, round: 1 };
  const guest = {
    ...host,
    session: (
      await t.mutation(api.guests.join, { roomId, invite, name: "Friend" })
    ).session,
  };
  const other = {
    ...host,
    session: (
      await t.mutation(api.guests.join, { roomId, invite, name: "Third" })
    ).session,
  };
  const outsider = {
    ...host,
    session: (
      await t.mutation(api.guests.create, { name: "Other", destination })
    ).session,
  };
  const read = (a: typeof host) => t.query(api.explore.read, a);
  await assert.rejects(read(outsider));
  await assert.rejects(t.mutation(api.explore.start, { ...guest, round: 2 }));
  await t.mutation(api.explore.start, host);
  await t.mutation(api.explore.start, guest);
  const row = await t.run((ctx) => ctx.db.query("explorations").unique());
  assert.ok(row);
  assert.equal((await read(host)).pending, true);
  await t.mutation(internal.explore.finish, {
    id: row._id,
    started: row.started,
    items: [listing],
  });
  const prior = await read(host);
  assert.equal(prior.proposal, "Beach day");
  const change = (
    who: typeof host,
    action: "share" | "save" | "remove",
    url = reference.url,
  ) => t.mutation(api.explore.change, { ...who, url, action });
  await assert.rejects(change(outsider, "share"));
  await assert.rejects(change(guest, "share", "https://example.com"));
  await change(guest, "save");
  assert.deepEqual((await read(guest)).saved, [reference]);
  assert.deepEqual(await read(host), prior);
  assert.deepEqual(await read(other), prior);
  await change(guest, "share");
  await change(guest, "share");
  await change(guest, "remove");
  assert.deepEqual(await read(guest), prior);
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  assert.deepEqual(await read(host), { ...prior, shared: [reference] });
  assert.deepEqual(await read(other), await read(host));
  await change(guest, "save");
  mock.timers.tick(900000);
  await t.finishInProgressScheduledFunctions();
  assert.deepEqual((await read(guest)).items, []);
  assert.deepEqual((await read(guest)).saved, [reference]);
  await assert.rejects(change(guest, "share"));
  await t.run((ctx) => ctx.db.patch(roomId, { phase: "confirmed" }));
  await assert.rejects(change(guest, "remove"));
  await assert.rejects(read(host));
});

test("venue descriptions require matching public details and never repeat unknown tags", () => {
  const gallery = { name: "Nike Art Gallery", activity: "gallery" as const };
  assert.match(
    describeVenue({ ...gallery, point: { lat: 6.4315, lon: 3.4819 } })!,
    /textiles/,
  );
  assert.doesNotMatch(
    describeVenue({ ...gallery, point: { lat: 6, lon: 4 } })!,
    /textiles/,
  );
  assert.equal(
    listingDescription("restaurant", { cuisine: "Italian. Free entry today!" }),
    undefined,
  );
  assert.equal(listingDescription("park", { cuisine: "italian" }), undefined);
  assert.doesNotMatch(describeVenue(reference)!, /sandy|free|open/i);
});
