import { costFit, discover, type Input } from "../src/server/itineraries.ts";
import type { PlanDiagnostic } from "../src/server/diagnostic.ts";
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

test("room planner sends a bounded discovery gap, recovers on quota, and ranks through the same backend", async () => {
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
    const diagnostic: PlanDiagnostic = {};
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
      undefined,
      diagnostic,
    );
    assert.equal(result[0]?.name, "Public Museum", scenario);
    assert.equal(diagnostic.reason, "found", scenario);
    assert.equal(diagnostic.options, result.length, scenario);
    assert.equal(
      diagnostic.research,
      { widen: "covered", quota: "fallback", easy: "covered", disabled: "off" }[
        scenario
      ],
      scenario,
    );
    assert.doesNotMatch(
      JSON.stringify(diagnostic),
      /London|museum|private|secret|91723|51\.|GBP/i,
      scenario,
    );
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

function privateTrip(): Input {
  const answer = {
    availability: "secret time",
    trip: {
      interest: "museum" as const,
      from: 480,
      until: 1200,
      currency: "GBP",
      budgetMinor: 91723,
      travel: {
        lat: 51.52,
        lon: -0.13,
        area: "home area",
        mode: "drive" as const,
        fixedFareMinor: 10417,
        consent: true as const,
      },
    },
  };
  return {
    revision: "hidden_revision",
    destination: {
      city: "London",
      country: "GB",
      currency: "GBP",
      digits: 2,
      zone: "Europe/London",
      lat: 51.51,
      lon: -0.12,
      day: "2030-01-05",
      stops: 2,
    },
    answers: [answer, structuredClone(answer)],
  };
}

test("budget signals cover each confirmed cap, every ride and incomplete prices", () => {
  const input = privateTrip();
  const ticket = { free: false, paidMinor: 30000 };
  const trip = input.answers[1]!.trip!;
  assert.equal(costFit(input, [ticket, ticket]), "fits");
  trip.budgetMinor = 91250;
  assert.equal(costFit(input, [ticket, ticket]), "overBudget");
  assert.equal(costFit(input, [ticket]), "fits");
  assert.equal(costFit(input, [{ free: false }]), "unverified");
  delete trip.travel!.fixedFareMinor;
  trip.travel!.rate = { kmMinor: 100, baseMinor: 25 };
  assert.equal(costFit(input, [ticket]), "unverified");
  for (const a of input.answers) a.trip!.budgetMinor = "flexible";
  assert.equal(costFit(input, [{ free: false }]), "flexible");
});

for (const ids of [
  [5, 6],
  [12, 18],
])
  test(
    "dense search reaches leads " +
      ids.join(" and ") +
      " and submits once without raw private facts",
    async () => {
      const bodies: string[] = [],
        details: number[] = [],
        offsets: string[] = [];
      const input = privateTrip();
      const moves = ["nextPage", "compareCandidates", "checkFeasibility"];
      const props = (n: number) => ({
        name: "Venue " + n,
        place_id: String(n),
        categories: ["entertainment.museum"],
        lat: 51.51 + n / 100000,
        lon: -0.12,
        country_code: "gb",
      });
      const results = await discover(
        input,
        {
          ...env,
          HUDDLE_RESEARCH_AGENT: "on",
          GEOAPIFY_API_KEY: "test",
          OPENROUTESERVICE_API_KEY: "test",
        },
        async () => true,
        async (url, init) => {
          const u = new URL(String(url));
          if (u.hostname === "api.cloudflare.com") {
            const text = String(init?.body);
            bodies.push(text);
            return response(
              moves[bodies.length - 1]!,
              { group: 0 },
              JSON.parse(text).stream,
            );
          }
          if (u.pathname === "/v2/places") {
            const offset = u.searchParams.get("offset") ?? "0";
            offsets.push(offset);
            return Response.json({
              features: Array.from({ length: 10 }, (_, i) => ({
                properties: props(Number(offset) + i + 1),
              })),
            });
          }
          if (u.pathname === "/v2/place-details") {
            const n = Number(u.searchParams.get("id"));
            details.push(n);
            return Response.json({
              features: [
                {
                  properties: {
                    ...props(n),
                    opening_hours: "24/7",
                    datasource: {
                      raw: {
                        osm_type: "n",
                        osm_id: n,
                        fee: ids.includes(n) ? "no" : "yes",
                      },
                    },
                  },
                },
              ],
            });
          }
          if (u.pathname.includes("directions"))
            return Response.json({
              routes: [{ summary: { duration: 600, distance: 530 } }],
            });
          return Response.json({
            features: [{ properties: { time: 600, distance: 530 } }],
          });
        },
      );
      const paged = ids[0]! > 10;
      assert.deepEqual(offsets, paged ? ["0", "10"] : ["0"]);
      assert.equal(details.length, paged ? 9 : 6);
      assert.equal(new Set(details).size, details.length);
      assert.equal(bodies.length, 3);
      const prompt = JSON.parse(JSON.parse(bodies[0]!).messages.at(-1).content);
      assert.equal(prompt.state.evidence.candidates[0].costFit, "unverified");
      assert.match(bodies[1]!, /fits/);
      assert.match(bodies[2]!, /maxStops/);
      assert.doesNotMatch(
        bodies.join(" "),
        /91723|10417|home area|London|secret time|hidden_revision|51\.5|GBP|Venue \d|private-key/,
      );
      assert.deepEqual(
        [results[0]?.name, results[0]?.onward?.[0]?.name].sort(),
        ["Venue " + ids[0], "Venue " + ids[1]],
      );
    },
  );

test("only an unsearched requested group can be searched and targeted verification needs evidence", async () => {
  const applied: Choice[] = [];
  const r = await researchAgent(
    {
      status: () => ({
        available: applied.length,
        needed: 2,
        groups: [
          { nearby: 0, canWiden: false },
          { nearby: 2, canWiden: false, unsearched: !applied.length },
        ],
        evidence: {
          searchesLeft: 2,
          detailsLeft: 3,
          candidates: applied.length
            ? [
                {
                  group: 1,
                  hours: [540, 1100],
                  distance: "outer" as const,
                  costFit: "fits" as const,
                  priceKnown: true,
                  accessKnown: false,
                  menuKnown: false,
                },
              ]
            : [],
        },
      }),
      current: async () => true,
      apply: async (c) => {
        applied.push(c);
      },
    },
    env,
    async (_, init) =>
      response(
        ["searchByCategory", "verifyVenue", "compareCandidates"][
          applied.length
        ]!,
        { group: applied.length === 2 ? 0 : 1 },
        JSON.parse(String(init?.body)).stream,
      ),
  );
  assert.equal(r.calls, 3);
  assert.equal(r.reason, "limit");
  assert.deepEqual(
    applied.map((x) => x.move),
    ["searchByCategory", "verifyVenue", "compareCandidates"],
  );
});
