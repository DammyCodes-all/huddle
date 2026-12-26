import { discover, type Input } from "../src/server/itineraries.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { researchAgent, type Choice } from "../src/server/researchAgent.ts";
const env = {
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  CLOUDFLARE_API_TOKEN: "private-key",
};
function response(name: string, args: object, stream: boolean) {
  const call = {
    id: "call_1",
    type: "function",
    function: { name, arguments: JSON.stringify(args) },
  };
  const message = { role: "assistant", content: null, tool_calls: [call] };
  if (!stream)
    return Response.json({
      choices: [{ index: 0, message, finish_reason: "tool_calls" }],
    });
  return new Response(
    "data: " +
      JSON.stringify({
        choices: [
          {
            index: 0,
            delta: { ...message, tool_calls: [{ index: 0, ...call }] },
            finish_reason: "tool_calls",
          },
        ],
      }) +
      "\n\ndata: [DONE]\n\n",
    { headers: { "Content-Type": "text/event-stream" } },
  );
}
test("Mastra calls a second tool based on the first result", async () => {
  const ran: Choice[] = [];
  const report = await researchAgent(
    {
      status: () => ({
        available: ran.length === 2 ? 1 : 0,
        needed: 1,
        groups: [{ nearby: ran.length ? 0 : 3, canWiden: true }],
      }),
      current: async () => true,
      apply: async (c) => {
        ran.push(c);
      },
    },
    env,
    async (url, init) => {
      const body = JSON.parse(String(init?.body));
      assert.equal(body.tools.length, ran.length ? 1 : 2);
      assert.doesNotMatch(String(init?.body), /private-key/);
      return response(
        ran.length ? "searchWider" : "inspectNearby",
        { group: 0 },
        body.stream,
      );
    },
  );
  assert.deepEqual(
    ran.map((c) => c.move),
    ["inspectNearby", "searchWider"],
    JSON.stringify(report),
  );
  assert.equal(report.reason, "covered");
});

test("reject unsupported arguments, stale authority, and stop after three choices", async () => {
  const status = () => ({
    available: 0,
    needed: 1,
    groups: [
      { nearby: 4, canWiden: true },
      { nearby: 3, canWiden: true },
    ],
  });
  const ran: Choice[] = [];
  const base = {
    status,
    current: async () => true,
    apply: async (c: Choice) => {
      ran.push(c);
    },
  };
  for (const args of [{ group: 2 }, { group: 0, url: "fake" }]) {
    const r = await researchAgent(base, env, async (_, init) =>
      response("inspectNearby", args, JSON.parse(String(init?.body)).stream),
    );
    assert.equal(r.reason, "fallback");
  }
  let current = true;
  await researchAgent(
    { ...base, current: async () => current },
    env,
    async (_, init) => {
      current = false;
      return response(
        "inspectNearby",
        { group: 0 },
        JSON.parse(String(init?.body)).stream,
      );
    },
  );
  assert.equal(ran.length, 0);
  const capped = await researchAgent(base, env, async (_, init) =>
    response(
      ran.length === 2 ? "searchWider" : "inspectNearby",
      { group: ran.length % 2 },
      JSON.parse(String(init?.body)).stream,
    ),
  );
  assert.equal(capped.calls, 3);
  assert.equal(ran.length, 3);
  assert.equal(capped.reason, "limit");
});

test("room planner hands off only a public gap, recovers on quota, and ranks through the same backend", async () => {
  const destination = {
    city: "London",
    country: "GB",
    currency: "GBP",
    zone: "Europe/London",
    day: "2030-01-05",
    digits: 2,
    lat: 51.51,
    lon: -0.12,
  };
  const answer = {
    availability: "private",
    trip: {
      interest: "museum" as const,
      from: 540,
      until: 1140,
      currency: "GBP",
      budgetMinor: 91723,
      travel: {
        lat: 51.52,
        lon: -0.13,
        area: "private",
        mode: "walk" as const,
        consent: true as const,
      },
    },
  };
  const input: Input = {
    destination,
    answers: [answer, answer],
    revision: "secret",
  };
  for (const scenario of ["widen", "quota", "easy", "disabled"]) {
    const requests: string[] = [];
    let searches = 0;
    const result = await discover(
      input,
      {
        ...env,
        HUDDLE_RESEARCH_AGENT: scenario === "disabled" ? "off" : "on",
        GEOAPIFY_API_KEY: "test",
        OPENROUTESERVICE_API_KEY: "test",
      },
      async () => true,
      async (url, init) => {
        const { hostname, pathname } = new URL(String(url));
        if (hostname === "api.cloudflare.com") {
          const text = String(init?.body);
          requests.push(text);
          if (scenario === "quota")
            return new Response("unavailable", { status: 429 });
          return response("searchWider", { group: 0 }, JSON.parse(text).stream);
        }
        const properties = {
          name: "Public Museum",
          country_code: "gb",
          categories: ["entertainment.museum"],
          place_id: "abc",
          lat: 51.51,
          lon: -0.12,
        };
        if (pathname === "/v2/places") {
          searches++;
          return Response.json({
            features:
              scenario === "easy" || searches === 2 ? [{ properties }] : [],
          });
        }
        if (pathname === "/v2/place-details")
          return Response.json({
            features: [
              {
                properties: {
                  ...properties,
                  opening_hours: "24/7",
                  datasource: {
                    raw: { osm_id: 123, osm_type: "n", fee: "no" },
                  },
                },
              },
            ],
          });
        if (pathname.includes("directions"))
          return Response.json({
            routes: [{ summary: { duration: 600, distance: 800 } }],
          });
        return Response.json({
          features: [{ properties: { time: 700, distance: 800 } }],
        });
      },
    );
    assert.equal(result[0]?.name, "Public Museum", scenario);
    assert.equal(
      requests.length,
      ["easy", "disabled"].includes(scenario) ? 0 : 1,
      scenario,
    );
    for (const text of requests) {
      assert.doesNotMatch(
        text,
        /London|museum|private|secret|91723|51\.52|51\.51|example\.org|GBP/i,
      );
    }
    assert.equal(searches, scenario === "easy" ? 1 : 2);
  }
});
