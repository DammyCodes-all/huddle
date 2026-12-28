import { test } from "node:test";
import assert from "node:assert/strict";
import { writeVenueCopy } from "../src/server/solVenue.ts";
import { describeVenue } from "../src/venue-copy.ts";

const env = {
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  CLOUDFLARE_API_TOKEN: "test",
};
const place = () => ({
  name: "Private test marker",
  point: { lat: 6.12345, lon: 3.12345 },
  activity: "beach" as const,
  about: "Stroll along the sandy shore or sit by the water together.",
  start: 799,
  costIncomplete: true,
});
const reply = (lines: string[]) =>
  Response.json({ choices: [{ message: { content: JSON.stringify(lines) } }] });

test("Sol writes shared card copy from public briefs alone and preserves decision fields", async () => {
  const venue = place(),
    prior = { ...venue };
  const gallery = {
    ...place(),
    activity: "gallery" as const,
    name: "Nike Art Gallery",
    point: { lat: 6.4315, lon: 3.4819 },
    about: undefined,
  };
  const beachCopy = "How about a walk along the sandy shore together?";
  const galleryCopy =
    "I’d start with the textiles and compare favourite paintings.";
  let calls = 0;
  await writeVenueCopy(
    [venue, gallery],
    "match",
    env,
    5000,
    async (_, init) => {
      calls++;
      const prompt = JSON.parse(String(init?.body)).messages;
      assert.deepEqual(JSON.parse(prompt[1].content), [
        prior.about,
        describeVenue(gallery),
      ]);
      assert.doesNotMatch(
        prompt[1].content,
        /Private|Nigeria Art Gallery|Nike|6\.12345|3\.4819|799|costIncomplete/,
      );
      return reply([beachCopy, galleryCopy]);
    },
  );
  assert.equal(calls, 1);
  assert.deepEqual(venue, { ...prior, about: beachCopy });
  assert.equal(describeVenue(gallery), galleryCopy);
});

test("Unsupported claims, wrong venues and model failures leave usable venue copy", async () => {
  for (const lines of [
    [],
    ["The sandy shore is free and open all night."],
    ["Try the bowling games here with your group."],
    ["Visit https://example.org for sandy shore tickets."],
    ["I’d walk along the shore.", "An extra line."],
  ]) {
    const venue = place();
    await writeVenueCopy([venue], "explore", env, 5000, async () =>
      reply(lines),
    );
    assert.deepEqual(venue, place());
  }
  const venue = place();
  let calls = 0;
  const offline = async () => {
    calls++;
    throw new Error("offline");
  };
  await writeVenueCopy([venue], "explore", {}, 5000, offline);
  await writeVenueCopy([venue], "match", env, 200, offline);
  assert.equal(calls, 0);
  await writeVenueCopy([venue], "explore", env, 5000, offline);
  assert.equal(calls, 1);
  assert.deepEqual(venue, place());
});

test("A slow writing request is cancelled before a pending publication", async () => {
  const venue = place();
  let cancelled = false;
  await writeVenueCopy(
    [venue],
    "match",
    env,
    500,
    async (_, init) =>
      new Promise<Response>((_, reject) => {
        init!.signal!.addEventListener("abort", () => {
          cancelled = true;
          reject(new Error("cancelled"));
        });
      }),
  );
  assert.equal(cancelled, true);
  assert.deepEqual(venue, place());
});
