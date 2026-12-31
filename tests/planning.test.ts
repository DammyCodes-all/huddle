import { test, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { parseProposal } from "../src/server/proposal.ts";
import { convexTest } from "convex-test";
import schema from "../convex/schema.ts";
import { api, internal } from "../convex/_generated/api.js";
import {
  regularHours,
  discover,
  evaluateListings,
  type Cost,
  type Input,
} from "../src/server/itineraries.ts";
import type { PlanDiagnostic } from "../src/server/diagnostic.ts";

const now = Date.parse("2026-12-26T06:00:00Z");
const destination = {
  city: "London",
  country: "GB",
  zone: "Europe/London",
  currency: "GBP",
  digits: 2,
  day: "2027-01-07",
  lat: 51.51,
  lon: -0.12,
};
const trip = {
  currency: "GBP",
  from: 600,
  until: 900,
  interest: "park" as const,
  budgetMinor: 2750,
  travel: {
    area: "Private area",
    lat: 51.52,
    lon: -0.12,
    mode: "walk" as const,
    consent: true as const,
  },
};
const answer = { availability: "morning", trip };
const option = {
  name: "Test park",
  url: "https://www.openstreetmap.org/way/123",
  start: 630,
  duration: 60,
  costIncomplete: false,
};
function testInput(): Input {
  return {
    destination: structuredClone(destination),
    revision: "private-revision",
    answers: [structuredClone(answer), structuredClone(answer)],
  };
}
afterEach(() => mock.timers.reset());
async function ready(isIdea = false, partial = false) {
  mock.timers.enable({ apis: ["setTimeout", "Date"], now });
  const t = convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api.js"),
    "./batches.ts": () => import("../convex/batches.ts"),
    "./guests.ts": () => import("../convex/guests.ts"),
    "./planning.ts": () => import("../convex/planning.ts"),
    "./decisions.ts": () => import("../convex/decisions.ts"),
    "./planWorker.ts": () => import("../convex/planWorker.ts"),
  });
  const { roomId, session, invite } = await t.mutation(api.guests.create, {
    name: "Alex",
    title: "Picnic",
    isIdea,
    destination,
  });
  const other = await t.mutation(api.guests.join, {
    name: "Other",
    roomId,
    invite,
  });
  const host = { roomId, session, round: 1 },
    guest = { roomId, session: other.session, round: 1 };
  const last = partial
    ? await t.mutation(api.guests.join, {
        roomId,
        invite,
        name: "Last",
        avatar: 10,
      })
    : null;
  const third = { ...host, session: last?.session ?? session };
  const deadline = now + 10000;
  if (partial) {
    await assert.rejects(
      t.mutation(api.guests.deadline, { ...guest, deadline }),
    );
    await assert.rejects(
      t.mutation(api.guests.deadline, { ...host, deadline: now }),
    );
    await t.mutation(api.guests.deadline, { ...host, deadline });
    await assert.rejects(
      t.mutation(api.guests.freeze, { ...host, count: 2, deadline }),
    );
  }
  for (const auth of [partial ? third : host, guest])
    await t.mutation(api.guests.save, { ...auth, answer });
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  await assert.rejects(t.mutation(api.planning.request, host));
  if (partial) {
    const freeze = { ...host, deadline, count: 2 };
    await assert.rejects(
      t.mutation(api.guests.freeze, { ...freeze, ...guest }),
    );
    await assert.rejects(
      t.mutation(api.guests.freeze, { ...freeze, count: 1 }),
    );
    await assert.rejects(
      t.mutation(api.guests.freeze, { ...freeze, count: 3 }),
    );
    await assert.rejects(
      t.mutation(api.guests.freeze, { ...freeze, deadline: now }),
    );
    await t.mutation(api.guests.freeze, freeze);
    await assert.rejects(t.mutation(api.guests.save, { ...host, answer }));
    await assert.rejects(t.mutation(api.guests.save, { ...guest, answer }));
    await assert.rejects(
      t.mutation(api.guests.deadline, { ...host, deadline: null }),
    );
    await assert.rejects(
      t.mutation(api.guests.join, { roomId, invite, name: "Late" }),
    );
    const { viewer } = await t.mutation(api.guests.connect, {
      roomId,
      session,
    });
    const shared = await t.query(api.guests.watch, { roomId, viewer });
    assert.equal(shared?.frozenCount, 2);
    assert.equal(shared?.entryOpen, false);
    assert.ok(shared && !("respondents" in shared));
  } else await t.mutation(api.guests.closeEntry, host);
  await assert.rejects(t.mutation(api.planning.request, guest));
  await t.mutation(api.planning.request, host);
  const run = await t.run((ctx) => ctx.db.query("searches").unique());
  assert.ok(run);
  const args = { id: run._id, revision: run.revision };
  const release = () =>
    t.mutation(internal.planning.release, { ...args, options: [option] });
  return {
    t,
    args,
    release,
    third,
    host,
    guest,
    read: () => t.query(api.guests.shared, { roomId, session }),
  };
}
test("ideas preserve complete names and qualifiers while normalizing case and spacing", () => {
  assert.deepEqual(parseProposal("Beach and food")?.mixed, [
    "beach",
    "restaurant",
  ]);
  assert.equal(
    parseProposal("Beach and food at Sunset")?.accepts("Other branch"),
    false,
  );
  const meal = parseProposal("Dinner at   Terra Kulture")!;
  assert.equal(meal.category, "restaurant");
  assert.equal(meal.accepts("Terra Kulture Annex"), false);
  assert.ok(meal.accepts("TERRA KULTURE"));
  assert.equal(parseProposal("The Park")?.accepts("Another park"), false);
  assert.equal(parseProposal("Movie at Sea")?.category, "cinema");
  assert.equal(parseProposal("A picnic")?.category, "park");
  assert.equal(parseProposal("Coffee")?.category, "cafe");
  assert.equal(parseProposal("Museum visit")?.category, "museum");
  assert.equal(parseProposal("Walk at Test Park")?.accepts("Test Park"), false);
  assert.equal(
    parseProposal("Picnic by the lagoon")?.accepts("Test Park"),
    false,
  );
});

test("only explicit ideas constrain planning and changing one invalidates the search", async () => {
  const { t, args, host } = await ready(true);
  assert.equal(
    (await t.query(internal.planning.load, args))?.proposal,
    "Picnic",
  );
  await t.run((ctx) => ctx.db.patch(host.roomId, { title: "Coffee" }));
  assert.equal(await t.query(internal.planning.load, args), null);
});
test("closed roster, host-only request, atomic current revision and one-use reveal", async () => {
  const { t, host, guest, args, release, read } = await ready();
  await assert.rejects(t.mutation(api.planning.request, host));
  assert.equal(
    (await t.query(internal.planning.load, args))?.proposal,
    undefined,
  );
  assert.equal(
    (await t.query(internal.planning.load, args))?.answers.length,
    2,
  );
  assert.equal(await release(), true);
  assert.equal(await release(), false);
  const snapshot = await read();
  assert.equal(snapshot.searching, undefined);
  assert.deepEqual(snapshot.reveal?.options, [option]);
  assert.doesNotMatch(
    JSON.stringify(snapshot),
    /Private area|2750|consent|51.52|revision|journey/,
  );
  await t.mutation(api.guests.save, {
    ...guest,
    answer: { ...answer, trip: { ...trip, travel: null } },
  });
  assert.deepEqual(await read(), snapshot);
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  assert.equal((await read()).reveal, undefined);
});
test("withdrawal revokes a running job before routing and release", async () => {
  const { t, host, guest, args, release, read } = await ready();
  assert.equal((await read()).searching, true);
  await t.mutation(api.guests.save, {
    ...guest,
    answer: { ...answer, trip: { ...trip, travel: null } },
  });
  assert.equal(await t.query(internal.planning.current, args), false);
  assert.equal(await release(), false);
  const cancelled = await t.query(internal.planning.diagnose, {
    roomId: host.roomId,
  });
  assert.equal(cancelled?.state, "cancelled");
  assert.deepEqual(cancelled?.diagnostic, {
    reason: "cancelled",
    detail: "stale_revision",
    options: 0,
  });
  const snapshot = await read();
  assert.equal(snapshot.reveal, undefined);
  assert.equal(snapshot.searching, true);
  assert.doesNotMatch(JSON.stringify(snapshot), /diagnostic|stale_revision/);
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  assert.equal((await read()).searching, undefined);
  assert.equal(
    (await t.query(internal.planning.diagnose, { roomId: host.roomId }))
      ?.diagnostic?.reason,
    "cancelled",
  );
});
test("simple opening windows are accepted, exceptions and split hours are not guessed", () => {
  assert.deepEqual(regularHours("Mo-Su 09:00-17:00"), [540, 1020]);
  assert.deepEqual(regularHours("24/7"), [0, 1440]);
  for (const s of [
    "Mo-Su 09:00-17:00; PH off",
    "09:00-13:00,14:00-17:00",
    "22:00-03:00",
    "24/7 except holidays",
  ])
    assert.equal(regularHours(s), null);
});
test("check private windows against slower estimates and refuse unsupported constraints or missing consent", async () => {
  const input: Input = {
    destination,
    revision: "test",
    answers: [answer, answer],
  };
  const listing = {
    ...option,
    activity: "park" as const,
    lat: 51.5,
    lon: -0.1,
    free: true,
    hours: [540, 1020] as [number, number],
    checked: now,
  };
  const measure = async (minutes: number) => ({
    status: "ok" as const,
    value: { minutes, meters: 100, fare: null },
  });
  const evaluate = () =>
    evaluateListings(
      input,
      [listing],
      async () => true,
      [() => measure(12), () => measure(21)],
      now,
    );
  assert.deepEqual(await evaluate(), [
    {
      ...option,
      start: 621,
      duration: 258,
      activity: listing.activity,
      point: { lat: listing.lat, lon: listing.lon },
    },
  ]);
  input.proposal = "Picnic at Test Park West";
  assert.deepEqual(await evaluate(), []);
  input.proposal = "Coffee at Test Park";
  assert.deepEqual(await evaluate(), []);
  input.proposal = " TEST  Park ";
  assert.deepEqual(await evaluate(), [
    {
      ...option,
      start: 621,
      duration: 258,
      activity: listing.activity,
      point: { lat: listing.lat, lon: listing.lon },
    },
  ]);
  input.proposal = "Picnic";
  listing.free = false;
  assert.deepEqual(await evaluate(), []);
  listing.free = true;
  input.answers[0] = {
    ...answer,
    details: { accessibility: { text: "Step-free", firm: true } },
  };
  assert.deepEqual(await evaluate(), []);
  input.answers[0] = { ...answer, trip: { ...trip, travel: null } };
  assert.deepEqual(await evaluate(), []);
});

test("visits use the shared window, capped by everyone's return and last entry as a latest start", async () => {
  const input: Input = {
    destination,
    revision: "test",
    answers: [answer, answer],
  };
  const listing = {
    ...option,
    activity: "park" as const,
    lat: 51.5,
    lon: -0.1,
    free: true,
    hours: [540, 1020] as [number, number],
    facts: { lastEntry: 700 },
    checked: now,
  };
  const route = async () => ({
    status: "ok" as const,
    value: { minutes: 21, meters: 100, fare: null },
  });
  const evaluate = () =>
    evaluateListings(input, [listing], async () => true, [route, route], now);
  // Start on arrival and leave enough time for the 21-minute trip home.
  const [visit] = await evaluate();
  assert.equal(visit?.start, 621);
  assert.equal(visit?.duration, 258);
  assert.equal(visit?.facts?.lastEntry, 700);
  listing.hours = [618, 644];
  listing.facts.lastEntry = 621;
  assert.equal((await evaluate())[0]?.duration, 23);
  // Arriving after last entry rejects instead of clipping the visit.
  listing.facts.lastEntry = 620;
  assert.deepEqual(await evaluate(), []);
});

test("meal proposals intersect venue hours and every private availability window", async () => {
  const restaurant = {
    ...option,
    activity: "restaurant" as const,
    lat: 51.5,
    lon: -0.1,
    free: true,
    hours: [540, 1320] as [number, number],
    checked: now,
  };
  const route = async () => ({
    status: "ok" as const,
    value: { minutes: 10, meters: 100, fare: null },
  });
  const late = { ...answer, trip: { ...trip, until: 1200 } };
  const input: Input = {
    revision: "test",
    destination,
    answers: [answer, late],
    proposal: "Dinner",
  };
  const run = () =>
    evaluateListings(
      input,
      [restaurant],
      async () => true,
      [route, route],
      now,
    );
  assert.deepEqual(await run(), []);
  input.answers = [late, late];
  assert.equal((await run())[0]?.start, 17 * 60);
  restaurant.hours = [540, 17 * 60];
  assert.deepEqual(await run(), []);
});
test("select the outing weekday, including ranges across Sunday", () => {
  const hours = "Tu-Fr 09:00-16:30; Sa-Mo 12:00-17:00";
  assert.deepEqual(regularHours(hours, "2027-01-07"), [540, 990]);
  assert.deepEqual(regularHours(hours, "2027-01-10"), [720, 1020]);
  for (const rule of [
    "Mo-We 09:00-18:00",
    "Mo-Su 09:00-18:00; Th off",
    "Mo-Su 09:00-18:00; PH off",
    "Th 09:00-18:00; Dec 32 off",
  ])
    assert.equal(regularHours(rule, "2027-01-07"), null);
});
test("live-shaped Geoapify detail identifiers and two-way routing, rejecting a mismatched venue", async () => {
  mock.timers.enable({ apis: ["Date"], now });
  const input: Input = {
    destination,
    revision: "test",
    answers: [answer, answer],
  };
  const env = { GEOAPIFY_API_KEY: "fake", OPENROUTESERVICE_API_KEY: "fake" };
  const poi = {
    lat: 51.51,
    lon: -0.12,
    name: option.name,
    country_code: "gb",
    categories: ["leisure.park"],
    place_id: "search",
  };
  const extra: Record<string, string> = {};
  let hours: string | undefined = "Tu-Fr 09:00-17:00";
  let name = poi.name,
    routes = 0;
  const request: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname;
    if (path === "/v2/places")
      return Response.json({ features: [{ properties: poi }] });
    if (path === "/v2/place-details")
      return Response.json({
        features: [
          {
            properties: {
              ...poi,
              name,
              place_id: "canonical",
              opening_hours: hours,
              datasource: {
                raw: { osm_type: "w", osm_id: 123, fee: "no", ...extra },
              },
            },
          },
        ],
      });
    routes++;
    return Response.json(
      path === "/v1/routing"
        ? { features: [{ properties: { time: 1200, distance: 1000 } }] }
        : { routes: [{ summary: { duration: 600, distance: 800 } }] },
    );
  };
  const search = (diagnostic?: PlanDiagnostic) =>
    discover(input, env, async () => true, request, undefined, diagnostic);
  const mapped = {
    ...option,
    facts: {
      checked: now,
      admissionMinor: 0,
      evidence: [
        {
          key: "admissionMinor",
          source: "OpenStreetMap",
          checked: now,
          day: destination.day,
        },
      ],
    },
    start: 620,
    duration: 260,
    activity: "park",
    point: { lat: poi.lat, lon: poi.lon },
  };
  const found: PlanDiagnostic = {};
  assert.deepEqual(await search(found), [mapped]);
  assert.equal(found.reason, "found");
  assert.equal(found.detail, undefined);
  assert.equal(found.stage, undefined);
  assert.equal(found.provider, undefined);
  assert.equal(found.searches, 1);
  assert.equal(found.details, 1);
  assert.equal(found.leads, 1);
  assert.equal(found.candidates, 1);
  assert.equal(found.routes, 2);
  assert.equal(found.options, 1);
  assert.equal(found.research, "off");
  assert.doesNotMatch(
    JSON.stringify(found),
    /Private area|2750|51\.52|Test park|private-revision|journey/i,
  );
  const skipped = testInput();
  skipped.answers[0]!.trip!.travel = null;
  const costs: Cost[][] = [];
  const venues = (diagnostic: PlanDiagnostic = {}) =>
    discover(
      skipped,
      env,
      async () => true,
      request,
      costs,
      diagnostic,
      "includeVenues",
    );
  assert.equal((await venues())[0]?.venueOnly, "idea");
  assert.deepEqual(
    costs[0],
    skipped.answers.map(() => ({
      travelMinor: null,
      admissionMinor: 0,
      estimated: false,
    })),
  );
  for (const a of skipped.answers) a.trip!.budgetMinor = "flexible";
  assert.equal((await venues())[0]?.venueOnly, "review");
  hours = undefined;
  const tentativeReport: PlanDiagnostic = {};
  const [proposed] = await venues(tentativeReport);
  assert.equal(tentativeReport.candidates, 1);
  assert.equal(tentativeReport.rejected, 0);
  assert.equal(proposed?.hoursUnverified, true);
  assert.equal(proposed?.venueOnly, "review");
  assert.equal(proposed?.start, 600);
  assert.equal(proposed?.facts?.siteHours, undefined);
  assert.deepEqual(await search(), []);
  hours = "Mo-We 09:00-18:00";
  assert.deepEqual(await venues(), []);
  hours = "unknown";
  assert.deepEqual(await venues(), []);
  hours = undefined;
  skipped.answers[1]!.details = {
    needs: { text: "must have shade", firm: true },
  };
  assert.equal((await venues())[0]?.venueOnly, "idea");
  skipped.answers[1]!.trip!.until = 650;
  assert.equal((await venues())[0]?.duration, 50);
  skipped.answers[0]!.trip!.from = 650;
  assert.deepEqual(await venues(), []);
  hours = "Tu-Fr 09:00-17:00";
  assert.equal(routes, 4);
  for (const key of [
    "fee:conditional",
    "charge",
    "charge:conditional",
    "access:conditional",
    "opening_hours:conditional",
  ]) {
    extra[key] = "restricted";
    assert.deepEqual(await search(), []);
    delete extra[key];
  }
  name = "Different park";
  assert.deepEqual(await search(), []);
  assert.equal(routes, 4);
  name = poi.name;
  input.proposal = "Picnic at Test Park";
  input.answers = [answer, answer].map((a) => ({
    ...a,
    trip: { ...trip, interest: "cinema" },
  }));
  const check: typeof fetch = async (url, init) => {
    const target = new URL(String(url));
    if (target.pathname === "/v2/places")
      assert.equal(target.searchParams.get("categories"), "leisure.park");
    assert.doesNotMatch(decodeURIComponent(target.href), /picnic|test.park/i);
    return request(url, init);
  };
  assert.deepEqual(await discover(input, env, async () => true, check), [
    mapped,
  ]);
  input.proposal = "Picnic at Test Park West";
  assert.deepEqual(await discover(input, env, async () => true, check), []);
  assert.equal(routes, 8);

  // An exact name alone can fall outside everyone's favourite categories.
  input.proposal = "Test Park";
  const categories = new Set<string>();
  const byName: typeof fetch = async (url, init) => {
    const target = new URL(String(url));
    if (target.pathname === "/v2/places") {
      const category = target.searchParams.get("categories")!;
      categories.add(category);
      if (category !== "leisure.park") return Response.json({ features: [] });
    }
    return request(url, init);
  };
  assert.deepEqual(await discover(input, env, async () => true, byName), [
    mapped,
  ]);
  assert.ok(categories.has("entertainment.cinema"));
  assert.ok(categories.has("leisure.park"));
});

test("search diagnostics separate preflight causes without leaking private inputs", async () => {
  mock.timers.enable({ apis: ["Date"], now });
  const env = { GEOAPIFY_API_KEY: "test" };
  const request = (async () => {
    throw new Error("No provider request expected");
  }) as typeof fetch;
  const cases: Array<{
    label: string;
    reason?: string;
    detail: string;
    env?: Record<string, string | undefined>;
    change: (input: Input) => void;
  }> = [
    {
      label: "missing key",
      env: {},
      reason: "configuration",
      detail: "missing_geoapify_key",
      change: () => {},
    },
    {
      label: "invalid destination",
      reason: "invalid_input",
      detail: "destination_invalid",
      change: (input) => {
        input.destination.city = "";
      },
    },
    {
      label: "destination currency",
      reason: "invalid_input",
      detail: "currency_mismatch",
      change: (input) => {
        input.destination.currency = "USD";
      },
    },
    {
      label: "past date",
      reason: "invalid_input",
      detail: "past_date",
      change: (input) => {
        input.destination.day = "2026-12-25";
      },
    },
    {
      label: "participant count",
      reason: "invalid_input",
      detail: "participant_count",
      change: (input) => {
        input.answers.pop();
      },
    },
    {
      label: "clock change",
      reason: "invalid_input",
      detail: "clock_change",
      change: (input) => {
        input.destination.day = "2027-03-28";
      },
    },
    {
      label: "missing consent",
      reason: "consent",
      detail: "missing_travel_consent",
      change: (input) => {
        input.answers[0]!.trip!.travel = null;
      },
    },
    {
      label: "answer currency",
      reason: "invalid_input",
      detail: "currency_mismatch",
      change: (input) => {
        input.answers[0]!.trip!.currency = "USD";
      },
    },
    {
      label: "firm need",
      reason: "firm_need",
      detail: "firm_need_unverified",
      change: (input) => {
        input.answers[0]!.details = {
          accessibility: { text: "Step free", firm: true },
        };
      },
    },
  ];
  for (const c of cases) {
    const input = testInput();
    c.change(input);
    const diagnostic: PlanDiagnostic = {};
    assert.deepEqual(
      await discover(
        input,
        c.env ?? env,
        async () => true,
        request,
        undefined,
        diagnostic,
      ),
      [],
      c.label,
    );
    assert.equal(diagnostic.reason, c.reason, c.label);
    assert.equal(diagnostic.detail, c.detail, c.label);
    assert.equal(diagnostic.stage, "preflight", c.label);
    assert.equal(diagnostic.options, 0, c.label);
    assert.equal(diagnostic.searches, undefined, c.label);
    assert.doesNotMatch(
      JSON.stringify(diagnostic),
      /London|private|revision|51\.52|GBP|Step free|2750|Private area/i,
      c.label,
    );
  }
});

test("evaluation diagnostics classify filters, feasibility, routing, cancellation and success", async () => {
  mock.timers.enable({ apis: ["Date"], now });
  const listing = () => ({
    ...option,
    activity: "park" as const,
    lat: 51.5,
    lon: -0.1,
    free: true,
    paidMinor: undefined as number | undefined,
    hours: [540, 1020] as [number, number],
    checked: now,
  });
  const ok = async () => ({
    status: "ok" as const,
    value: { minutes: 12, meters: 100, fare: null },
  });
  const unavailable = async () => ({ status: "unavailable" as const });
  const quota = async () => ({ status: "quota" as const });
  const unused = async (): Promise<never> => {
    throw new Error("Route should not run");
  };
  const evaluate = async (
    change: (input: Input) => void = () => {},
    listings = [listing()],
    providers: Parameters<typeof evaluateListings>[3] = [ok, ok],
    current = async () => true,
  ) => {
    const input = testInput();
    change(input);
    const diagnostic: PlanDiagnostic = {};
    const result = await evaluateListings(
      input,
      listings,
      current,
      providers,
      now,
      undefined,
      diagnostic,
    );
    return { result, diagnostic };
  };
  const preflight: Array<[string, string, (input: Input) => void]> = [
    ["destination_invalid", "invalid_input", (i) => (i.destination.city = "")],
    [
      "currency_mismatch",
      "invalid_input",
      (i) => (i.destination.currency = "USD"),
    ],
    ["past_date", "invalid_input", (i) => (i.destination.day = "2026-12-25")],
    [
      "clock_change",
      "invalid_input",
      (i) => (i.destination.day = "2027-03-28"),
    ],
    ["participant_count", "invalid_input", (i) => i.answers.pop()],
    [
      "missing_travel_consent",
      "consent",
      (i) => (i.answers[0]!.trip!.travel = null),
    ],
    [
      "firm_need_unverified",
      "firm_need",
      (i) => {
        i.answers[0]!.details = {
          accessibility: { text: "Step free", firm: true },
        };
      },
    ],
  ];
  for (const [detail, reason, change] of preflight) {
    const { result, diagnostic } = await evaluate(
      change,
      [listing()],
      [unused, unused],
    );
    assert.deepEqual(result, [], detail);
    assert.equal(diagnostic.reason, reason, detail);
    assert.equal(diagnostic.detail, detail, detail);
    assert.equal(diagnostic.stage, "preflight", detail);
    assert.equal(diagnostic.options, 0, detail);
  }
  const failures: Array<{
    label: string;
    reason: string;
    detail: string;
    stage: string;
    change?: (input: Input) => void;
    listings?: ReturnType<typeof listing>[];
    providers?: Parameters<typeof evaluateListings>[3];
    current?: () => Promise<boolean>;
  }> = [
    {
      label: "no venues",
      reason: "no_candidates",
      detail: "no_venues",
      stage: "filter",
      listings: [],
    },
    {
      label: "proposal mismatch",
      reason: "no_candidates",
      detail: "proposal_mismatch",
      stage: "filter",
      change: (i) => (i.proposal = "Coffee"),
    },
    {
      label: "stale evidence",
      reason: "no_candidates",
      detail: "stale_evidence",
      stage: "filter",
      listings: [{ ...listing(), checked: now - 16 * 60000 }],
    },
    {
      label: "access",
      reason: "no_feasible_plan",
      detail: "access_requirements",
      stage: "filter",
      change: (i) => (i.answers[0]!.trip!.travel!.mode = "wheelchair"),
    },
    {
      label: "budget",
      reason: "no_feasible_plan",
      detail: "budget",
      stage: "filter",
      listings: [{ ...listing(), free: false, paidMinor: 5000 }],
      providers: [unused, unused],
    },
    {
      label: "schedule",
      reason: "no_feasible_plan",
      detail: "schedule",
      stage: "filter",
      listings: [{ ...listing(), hours: [900, 930] }],
      providers: [unused, unused],
    },
    {
      label: "route unavailable",
      reason: "provider",
      detail: "unavailable",
      stage: "routing",
      providers: [unavailable, ok],
    },
    {
      label: "route quota",
      reason: "provider",
      detail: "quota",
      stage: "routing",
      providers: [quota, ok],
    },
    {
      label: "cancelled",
      reason: "cancelled",
      detail: "stale_revision",
      stage: "routing",
      current: async () => false,
    },
  ];
  for (const c of failures) {
    const { result, diagnostic } = await evaluate(
      c.change,
      c.listings ?? [listing()],
      c.providers ?? [ok, ok],
      c.current,
    );
    assert.deepEqual(result, [], c.label);
    assert.equal(diagnostic.reason, c.reason, c.label);
    assert.equal(diagnostic.detail, c.detail, c.label);
    assert.equal(diagnostic.stage, c.stage, c.label);
    assert.equal(diagnostic.options, 0, c.label);
  }
  const { result, diagnostic } = await evaluate();
  assert.equal(result.length, 1);
  assert.equal(diagnostic.reason, "found");
  assert.equal(diagnostic.detail, undefined);
  assert.equal(diagnostic.stage, undefined);
  assert.equal(diagnostic.provider, undefined);
  assert.equal(diagnostic.routes, 2);
  assert.equal(diagnostic.options, 1);
  assert.doesNotMatch(
    JSON.stringify(diagnostic),
    /Private area|2750|51\.52|Test park|private-revision|journey/i,
  );
});

test("discovery diagnostics record provider, candidate and screening outcomes", async () => {
  mock.timers.enable({ apis: ["Date"], now });
  const env = { GEOAPIFY_API_KEY: "test", OPENROUTESERVICE_API_KEY: "test" };
  const poi = {
    lat: destination.lat,
    lon: destination.lon,
    name: "Test park",
    country_code: "gb",
    categories: ["leisure.park"],
    place_id: "search",
  };
  const lead = () => Response.json({ features: [{ properties: poi }] });
  for (const [make, detail] of [
    [() => new Response("busy", { status: 429 }), "quota"],
    [() => new Response("down", { status: 503 }), "unavailable"],
    [() => new Response("denied", { status: 401 }), "configuration"],
    [() => Response.json({ features: "bad" }), "invalid_response"],
  ] as const) {
    let calls = 0;
    const diagnostic: PlanDiagnostic = {};
    assert.deepEqual(
      await discover(
        testInput(),
        env,
        async () => true,
        async () => {
          calls++;
          return make();
        },
        undefined,
        diagnostic,
      ),
      [],
    );
    assert.equal(diagnostic.reason, "provider");
    assert.equal(diagnostic.detail, detail);
    assert.equal(diagnostic.stage, "places");
    assert.equal(diagnostic.provider, "geoapify");
    assert.equal(diagnostic.searches, 1);
    assert.equal(diagnostic.options, 0);
    assert.equal(calls, 1);
  }
  const run = async (request: typeof fetch) => {
    const diagnostic: PlanDiagnostic = {};
    const result = await discover(
      testInput(),
      env,
      async () => true,
      request,
      undefined,
      diagnostic,
    );
    return { result, diagnostic };
  };
  const detailFailure = await run(async (url) => {
    const path = new URL(String(url)).pathname;
    if (path === "/v2/places") return lead();
    if (path === "/v2/place-details")
      return new Response("busy", { status: 429 });
    throw new Error("unexpected " + path);
  });
  assert.deepEqual(detailFailure.result, []);
  assert.equal(detailFailure.diagnostic.reason, "provider");
  assert.equal(detailFailure.diagnostic.detail, "quota");
  assert.equal(detailFailure.diagnostic.stage, "details");
  assert.equal(detailFailure.diagnostic.provider, "geoapify");
  assert.equal(detailFailure.diagnostic.searches, 1);
  assert.equal(detailFailure.diagnostic.details, 1);
  assert.equal(detailFailure.diagnostic.leads, 1);
  const noVenues = await run(async () => Response.json({ features: [] }));
  assert.deepEqual(noVenues.result, []);
  assert.equal(noVenues.diagnostic.reason, "no_candidates");
  assert.equal(noVenues.diagnostic.detail, "no_venues");
  assert.equal(noVenues.diagnostic.stage, "places");
  assert.equal(noVenues.diagnostic.searches, 2);
  assert.equal(noVenues.diagnostic.leads, 0);
  assert.equal(noVenues.diagnostic.options, 0);
  const noEligible = await run(async (url) => {
    const path = new URL(String(url)).pathname;
    if (path === "/v2/places") return lead();
    if (path === "/v2/place-details") return Response.json({ features: [] });
    throw new Error("unexpected " + path);
  });
  assert.deepEqual(noEligible.result, []);
  assert.equal(noEligible.diagnostic.reason, "no_candidates");
  assert.equal(noEligible.diagnostic.detail, "no_eligible_venues");
  assert.equal(noEligible.diagnostic.stage, "details");
  assert.equal(noEligible.diagnostic.leads, 1);
  assert.equal(noEligible.diagnostic.rejected, 1);
  const notScheduled = await run(async (url) => {
    const path = new URL(String(url)).pathname;
    if (path === "/v2/places") return lead();
    if (path === "/v2/place-details")
      return Response.json({
        features: [
          {
            properties: {
              ...poi,
              opening_hours: "Mo-Su 15:00-15:30",
              datasource: {
                raw: { osm_type: "n", osm_id: 123, fee: "no" },
              },
            },
          },
        ],
      });
    throw new Error("unexpected " + path);
  });
  assert.deepEqual(notScheduled.result, []);
  assert.equal(notScheduled.diagnostic.reason, "no_feasible_plan");
  assert.equal(notScheduled.diagnostic.detail, "schedule");
  assert.equal(notScheduled.diagnostic.stage, "filter");
  assert.equal(notScheduled.diagnostic.candidates, 0);
  assert.equal(notScheduled.diagnostic.options, 0);
});

test("search diagnostics stay server-side after release and on timeout", async () => {
  const released = await ready();
  const diagnostic = {
    reason: "provider" as const,
    detail: "quota" as const,
    stage: "places" as const,
    provider: "geoapify" as const,
    searches: 2,
    leads: 0,
    options: 0,
    research: "off" as const,
  };
  assert.equal(
    await released.t.mutation(internal.planning.release, {
      ...released.args,
      options: [],
      diagnostic,
    }),
    true,
  );
  const stored = await released.t.query(internal.planning.diagnose, {
    roomId: released.host.roomId,
  });
  assert.equal(stored?.state, "done");
  assert.deepEqual(stored?.diagnostic, diagnostic);
  const shared = await released.read();
  assert.equal(shared.searching, undefined);
  assert.doesNotMatch(
    JSON.stringify(shared),
    /diagnostic|quota|geoapify|research|searches/,
  );

  mock.timers.reset();
  const timedOut = await ready();
  mock.timers.tick(121000);
  assert.equal(await timedOut.release(), false);
  mock.timers.tick(15000);
  await timedOut.t.finishInProgressScheduledFunctions();
  assert.deepEqual((await timedOut.read()).reveal?.options, []);
  const timeout = await timedOut.t.query(internal.planning.diagnose, {
    roomId: timedOut.host.roomId,
  });
  assert.equal(timeout?.state, "done");
  assert.equal(timeout?.diagnostic?.reason, "timeout");
  assert.equal(timeout?.diagnostic?.detail, "deadline");
  assert.equal(timeout?.diagnostic?.stage, "worker");
  assert.equal(timeout?.diagnostic?.options, 0);
  assert.doesNotMatch(
    JSON.stringify(timeout),
    /Private area|2750|consent|51\.52|revision|journey/,
  );
});

test("worker exceptions persist a coarse diagnostic and no private fields", async () => {
  const { t, host, read } = await ready();
  const revision = await t.run(async (ctx) => {
    const previous = await ctx.db.query("searches").unique();
    assert.ok(previous);
    await ctx.db.delete(previous._id);
    const id = await ctx.db.insert("searches", {
      roomId: previous.roomId,
      round: previous.round,
      revision: previous.revision,
      started: Date.now(),
      state: "pending",
    });
    return { id, revision: previous.revision };
  });
  const oldEnv = process.env;
  const error = console.error,
    warn = console.warn;
  console.error = () => {};
  console.warn = () => {};
  try {
    Object.defineProperty(process, "env", {
      configurable: true,
      value: new Proxy(oldEnv, {
        get(target, property, receiver) {
          if (property === "GEOAPIFY_API_KEY")
            throw new Error("synthetic failure");
          return Reflect.get(target, property, receiver);
        },
      }),
    });
    await t.action(internal.planWorker.run, revision);
  } finally {
    Object.defineProperty(process, "env", {
      configurable: true,
      value: oldEnv,
    });
    console.error = error;
    console.warn = warn;
  }
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  const result = await t.query(internal.planning.diagnose, {
    roomId: host.roomId,
  });
  assert.equal(result?.state, "done");
  assert.equal(result?.diagnostic?.reason, "error");
  assert.equal(result?.diagnostic?.detail, "worker_exception");
  assert.equal(result?.diagnostic?.stage, "worker");
  assert.equal(result?.diagnostic?.options, 0);
  assert.doesNotMatch(
    JSON.stringify(result),
    /Private area|2750|consent|51\.52|revision|journey|synthetic failure/,
  );
  const shared = await read();
  assert.equal(shared.searching, undefined);
  assert.doesNotMatch(JSON.stringify(shared), /diagnostic|worker_exception/);
});

test("a timed-out job gives a batched gap and rejects late results", async () => {
  const { t, release, read } = await ready();
  mock.timers.tick(121000);
  assert.equal(await release(), false);
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  assert.deepEqual((await read()).reveal?.options, []);
});

test("explicit closures and shorter special openings can only restrict the normal window", () => {
  const hours = "Fr 10:00-20:30; Dec 24-26 off; 2027 Jan 01 09:00-17:00";
  assert.equal(regularHours(hours, "2026-12-25"), null);
  assert.deepEqual(regularHours(hours, "2027-01-01"), [600, 1020]);
  assert.deepEqual(regularHours(hours, "2027-01-08"), [600, 1230]);
  assert.equal(regularHours("24/7; Dec 24-26 off", "2026-12-26"), null);
  assert.equal(regularHours("24/7; Dec 25 off; PH off", "2026-12-30"), null);
  assert.equal(
    regularHours("Mo 10:00-17:00; Jan 01 10:00-12:00", "2027-01-01"),
    null,
  );
});

test("three stops include transfers, all four flat fares and a shorter fallback", async () => {
  const traveler = {
    ...answer,
    trip: {
      ...trip,
      until: 1080,
      travel: { ...trip.travel, mode: "drive" as const, fixedFareMinor: 700 },
      budgetMinor: 2800,
    },
  };
  const input: Input = {
    destination: { ...destination, stops: 3 },
    revision: "test",
    answers: [traveler, traveler],
  };
  const venues = [0, 1, 2].map((i) => ({
    name: "Museum " + i,
    url: option.url + i,
    activity: "museum" as const,
    lat: 51.5 + i / 100,
    lon: -0.1,
    free: true,
    hours: [540, 1100] as [number, number],
    checked: now,
  }));
  const route = async () => ({
    status: "ok" as const,
    value: { minutes: 12, meters: 100, fare: null },
  });
  const search = () =>
    evaluateListings(input, venues, async () => true, [route, route], now);
  const results = await search();
  assert.equal(results.length, 1);
  const result = results[0]!;
  assert.deepEqual(
    [result, ...result.onward!].map((v) => v.point),
    venues.map(({ lat, lon }) => ({ lat, lon })),
  );
  assert.deepEqual(
    [result.start, ...result.onward!.map((s) => s.start)],
    [612, 768, 924],
  );
  const stops = [result, ...result.onward!];
  assert.ok(stops.every((s) => s.duration >= 60));
  assert.ok(stops.at(-1)!.start + stops.at(-1)!.duration <= 1080 - 12);
  assert.doesNotMatch(
    JSON.stringify(result),
    /fixedFare|2800|700|Private area/,
  );
  const mixed = await evaluateListings(
    input,
    venues.map((v, i) =>
      i === 1
        ? {
            ...v,
            facts: {
              sessions: [{ title: "Short film", start: 800, duration: 40 }],
            },
          }
        : v,
    ),
    async () => true,
    [route, route],
    now,
  );
  const fixed = mixed[0]?.onward?.[0];
  assert.equal(fixed?.start, 800);
  assert.equal(fixed?.duration, 40);
  assert.ok(mixed[0]!.duration > 60);
  assert.ok(mixed[0]!.start + mixed[0]!.duration + 12 <= 800);
  const deeper = Array.from({ length: 6 }, (_, i) => ({
    ...venues[0]!,
    name: "Museum " + i,
    url: option.url + i,
    lat: 51.5 + i / 100,
    free: i % 2 === 0,
  }));
  // Every adjacent triple contains an unpriced venue. The only eligible
  // combination uses positions 1, 3 and 5 in the larger pool.
  const expanded = await evaluateListings(
    input,
    deeper,
    async () => true,
    [route, route],
    now,
    [],
    {},
    6,
  );
  assert.equal(expanded.length, 1);
  assert.deepEqual(
    [expanded[0]!, ...expanded[0]!.onward!].map((v) => v.name).sort(),
    ["Museum 0", "Museum 2", "Museum 4"],
  );
  traveler.trip.budgetMinor = 2799;
  assert.equal((await search())[0]?.onward?.length, 1);
  traveler.trip.budgetMinor = 1399;
  assert.deepEqual(await search(), []);
});

test("only the authenticated member receives their own private estimate and changes invalidate it", async () => {
  const { t, args, host, guest, read } = await ready();
  const first = { travelMinor: 500, estimated: true, admissionMinor: null },
    second = { travelMinor: 1250, estimated: false, admissionMinor: 300 };
  const release = (
    costs: (typeof first)[][] | [typeof first, typeof second][],
  ) =>
    t.mutation(internal.planning.release, {
      ...args,
      options: [option],
      costs,
    });
  assert.equal(await release([[first]]), false);
  assert.equal(await release([[first, second]]), true);
  const snapshot = await read(),
    expires = snapshot.reveal!.expires;
  assert.doesNotMatch(
    JSON.stringify(snapshot),
    /travelMinor|admissionMinor|estimated/,
  );
  assert.deepEqual(await t.query(api.planning.mine, { ...host, expires }), [
    first,
  ]);
  assert.deepEqual(await t.query(api.planning.mine, { ...guest, expires }), [
    second,
  ]);
  assert.equal(
    await t.query(api.planning.mine, { ...guest, expires: expires - 1 }),
    null,
  );
  await assert.rejects(
    t.query(api.planning.mine, { ...guest, session: "bogus", expires }),
  );
  await t.mutation(api.guests.save, { ...host, answer });
  assert.equal(await t.query(api.planning.mine, { ...guest, expires }), null);
});

test("a new UTC day resets the daily run count but preserves the cooldown", async () => {
  const { t, host, args } = await ready();
  // Isolate the cross-room guard from the previous job in this room.
  await t.run(async (ctx) => {
    await ctx.db.delete(args.id);
    const daily = await ctx.db.query("searchUsage").unique();
    assert.ok(daily);
    await ctx.db.patch(daily._id, {
      runs: 8,
      last: Date.parse("2026-12-26T23:59:50Z"),
    });
  });
  const attempt = () => t.mutation(api.planning.request, host);
  mock.timers.setTime(Date.parse("2026-12-27T00:00:10Z"));
  await assert.rejects(attempt(), /Search limit/);
  mock.timers.setTime(Date.parse("2026-12-27T00:02:00Z"));
  await attempt();
  const usage = await t.run((ctx) =>
    ctx.db.query("searchUsage").withIndex("by_day").order("desc").first(),
  );
  assert.equal(usage?.runs, 1);
});
test("eight searches exhaust the daily allowance even after cooldown", async () => {
  const { t, host } = await ready();
  await t.run(async (ctx) => {
    const daily = await ctx.db.query("searchUsage").unique();
    assert.ok(daily);
    await ctx.db.patch(daily._id, { runs: 8 });
  });
  mock.timers.setTime(now + 300000);
  await assert.rejects(t.mutation(api.planning.request, host), /Search limit/);
});
test("a metered rate cannot clear a firm cap, even for a free park", async () => {
  const input: Input = {
    destination,
    revision: "test",
    answers: [
      answer,
      {
        ...answer,
        trip: {
          ...trip,
          travel: {
            ...trip.travel,
            mode: "drive",
            rate: { kmMinor: 1, baseMinor: 0 },
          },
        },
      },
    ],
  };
  const listing = {
    ...option,
    activity: "park" as const,
    lat: 51.5,
    lon: -0.1,
    free: true,
    hours: [540, 1020] as [number, number],
    checked: now,
  };
  const measure = async () => ({
    status: "ok" as const,
    value: { minutes: 10, meters: 100, fare: null },
  });
  assert.deepEqual(
    await evaluateListings(
      input,
      [listing],
      async () => true,
      [measure, measure],
      now,
    ),
    [],
  );
});

test("wheelchair mode requires both entrance evidence and a complete trip", async () => {
  const wheelchair = {
    ...answer,
    trip: { ...trip, travel: { ...trip.travel, mode: "wheelchair" as const } },
  };
  const input: Input = {
    destination,
    answers: [answer, wheelchair],
    revision: "test",
  };
  const listing = {
    ...option,
    activity: "park" as const,
    lat: 51.5,
    lon: -0.1,
    free: true,
    hours: [540, 1020] as [number, number],
    checked: now,
    facts: { wheelchair: true, stepFree: false },
  };
  let calls = 0;
  const route = async () => {
    calls++;
    return {
      status: "ok" as const,
      value: { minutes: 10, meters: 100, fare: null },
    };
  };
  const run = () =>
    evaluateListings(input, [listing], async () => true, [route, route], now);
  assert.deepEqual(await run(), []);
  assert.equal(calls, 0);
  listing.facts.stepFree = true;
  assert.equal((await run()).length, 1);
  assert.equal(calls, 8);
});

test("only valid, mutually exclusive fare guarantees and rates can be confirmed", async () => {
  const { t, guest } = await ready();
  const drive = { ...trip.travel, mode: "drive" as const };
  const save = (
    travel: NonNullable<Input["answers"][number]["trip"]>["travel"],
  ) =>
    t.mutation(api.guests.save, {
      ...guest,
      answer: { ...answer, trip: { ...trip, travel } },
    });
  for (const travel of [
    { ...drive, maxFareMinor: 0 },
    { ...drive, maxFareMinor: 30.1 },
    { ...drive, maxFareMinor: 50, fixedFareMinor: 45 },
    { ...drive, maxFareMinor: 45, rate: { baseMinor: 0, kmMinor: 3 } },
    { ...drive, rate: { baseMinor: 0, kmMinor: 2, minuteMinor: -1 } },
    { ...trip.travel, maxFareMinor: 20 },
  ]) {
    await assert.rejects(save(travel));
  }
  await save({ ...drive, maxFareMinor: 500 });
  await save({ ...drive, rate: { baseMinor: 0, kmMinor: 0, minuteMinor: 30 } });
});

test("after the deadline a nonresponding host can plan without seeing anyone’s costs", async () => {
  const { t, host, guest, third, args, read } = await ready(false, true);
  const first = { travelMinor: 123, estimated: true, admissionMinor: null };
  const second = { ...first, travelMinor: 789 };
  assert.equal(
    (await t.query(internal.planning.load, args))?.answers.length,
    2,
  );
  assert.equal(
    await t.mutation(internal.planning.release, {
      ...args,
      options: [option],
      costs: [[first, second]],
    }),
    true,
  );
  const expires = (await read()).reveal!.expires;
  assert.equal(await t.query(api.planning.mine, { ...host, expires }), null);
  assert.deepEqual(await t.query(api.planning.mine, { ...guest, expires }), [
    first,
  ]);
  assert.deepEqual(await t.query(api.planning.mine, { ...third, expires }), [
    second,
  ]);
});

test("rough targets and needs stay private and cannot coexist with a numeric cap", async () => {
  const { t, guest, host, read } = await ready();
  const changed = {
    ...answer,
    trip: {
      ...trip,
      interest: "any" as const,
      budgetMinor: "flexible" as const,
      targetMinor: 2500,
    },
    details: { needs: { text: "Quiet table", firm: false } },
  };
  for (const invalid of [
    { budgetMinor: 2700 },
    { targetMinor: -1 },
    { targetMinor: 2.5 },
  ]) {
    await assert.rejects(
      t.mutation(api.guests.save, {
        ...guest,
        answer: { ...changed, trip: { ...changed.trip, ...invalid } },
      }),
    );
  }
  await t.mutation(api.guests.save, { ...guest, answer: changed });
  const resume = ({ roomId, session }: typeof guest) =>
    t.query(api.guests.resume, { roomId, session });
  assert.deepEqual((await resume(guest)).answer, changed);
  for (const payload of [await resume(host), await read()])
    assert.doesNotMatch(JSON.stringify(payload), /Quiet table|targetMinor/);
});

async function deciding(partial = false, count = 3) {
  const { t, args, host, guest, third, read } = await ready(false, partial);
  const options = Array.from({ length: count }, (_, i) => ({
    ...option,
    name: "Park " + i,
    start: 630 + i * 15,
  }));
  assert.ok(
    await t.mutation(internal.planning.release, {
      ...args,
      options,
      costs: options.map((_, i) =>
        [100, 200].map((n) => ({
          travelMinor: n + i,
          admissionMinor: 0,
          estimated: false,
        })),
      ),
    }),
  );
  const expires = (await read()).reveal!.expires;
  const start = { minutes: 2, expires };
  await assert.rejects(t.mutation(api.decisions.start, { ...guest, ...start }));
  await t.mutation(api.decisions.start, { ...host, ...start });
  async function view({ roomId, session } = host) {
    const { viewer } = await t.mutation(api.guests.connect, {
      roomId,
      session,
    });
    return (await t.query(api.guests.watch, { roomId, viewer }))!;
  }
  async function tick(ms = 15000) {
    mock.timers.tick(ms);
    await t.finishInProgressScheduledFunctions();
  }
  const respond = (who: typeof guest, version: number, choice: number | null) =>
    t.mutation(api.decisions.respond, { ...who, choice, version });
  async function pair(v: number, a: number | null, b: number | null) {
    await respond(partial ? third : host, v, a);
    await respond(guest, v, b);
    await tick();
  }
  async function ballot() {
    for (let i = 0; i < count; i++) {
      const current = (await view()).decision!.current;
      assert.equal(current.stage, "review");
      assert.deepEqual(current.choices, [i]);
      await pair(i + 1, i, null);
    }
    assert.equal((await view()).decision?.current.stage, "vote");
  }
  return { t, host, guest, third, view, tick, respond, pair, ballot };
}
test("D01 D10 only explicit unanimity among frozen respondents confirms", async () => {
  const { view, respond, t, host, third, guest, tick } = await deciding(true);
  await assert.rejects(respond(host, 1, 0));
  await assert.rejects(t.mutation(api.guests.save, { ...host, answer }));
  await respond(third, 1, 0);
  await tick();
  assert.equal((await view()).phase, "planning");
  await respond(guest, 1, 0);
  await assert.rejects(
    t.mutation(api.decisions.reopen, { ...host, version: 1 }),
  );
  await tick();
  assert.equal((await view()).decision?.winner?.name, "Park 0");
  await assert.rejects(
    t.mutation(api.decisions.reopen, { ...host, version: 2 }),
  );
});
test("D03 hidden votes, stale versions, duplicate votes and abstention", async () => {
  const { view, respond, host, guest, tick, ballot, t } = await deciding();
  await ballot();
  await assert.rejects(respond(guest, 3, 2));
  await assert.rejects(respond(guest, 4, 3));
  const before = await view(host);
  await respond(guest, 4, 2);
  assert.deepEqual(await view(host), before);
  const own = await view(guest);
  assert.equal(own.decision?.submitted, true);
  assert.deepEqual(Object.keys(own.decision!).sort(), [
    "current",
    "eligible",
    "submitted",
  ]);
  assert.equal(
    await t.query(api.guests.watch, {
      roomId: host.roomId,
      viewer: "0".repeat(64),
    }),
    null,
  );
  await assert.rejects(respond(guest, 4, 0));
  await respond(host, 4, null);
  await tick();
  assert.equal((await view()).decision?.winner?.name, "Park 2");
});
for (const consent of [false, true])
  test(
    "D11 tied leaders only, second tie and wheel consent " + consent,
    async () => {
      const { view, respond, host, ballot, pair } = await deciding();
      await ballot();
      await pair(4, 0, 2);
      assert.deepEqual((await view()).decision?.current.choices, [0, 2]);
      await assert.rejects(respond(host, 5, 1));
      await pair(5, 2, 0);
      assert.equal((await view()).decision?.current.stage, "wheel");
      await pair(6, 1, consent ? 1 : null);
      if (consent)
        assert.match((await view()).decision!.winner!.name, /^Park [02]$/);
      else assert.equal((await view()).round, 2);
    },
  );
test("D11 zero votes reopen suggestions", async () => {
  const { view, pair, ballot } = await deciding();
  await ballot();
  await pair(4, null, null);
  assert.equal((await view()).round, 2);
});
test("D03 deadline closes with only votes cast", async () => {
  const { view, host, respond, ballot, tick } = await deciding();
  await ballot();
  await respond(host, 4, 1);
  await tick(120000);
  assert.equal((await view()).decision?.winner?.name, "Park 1");
});
test("D09 membership change invalidates an unconfirmed decision", async () => {
  const { view, host, respond, t, tick, guest } = await deciding();
  await respond(host, 1, 0);
  await respond(guest, 1, 0);
  await t.run(async (ctx) => {
    const m = (await ctx.db.query("members").collect()).find(
      (m) => m.role === "guest",
    )!;
    await ctx.db.patch(m._id, { active: false });
  });
  await tick();
  assert.equal((await view()).round, 2);
});
test("D01 host reopening clears choices, rejects old responses and starts a new round", async () => {
  const { view, host, guest, t, respond } = await deciding();
  await assert.rejects(
    t.mutation(api.decisions.reopen, { ...guest, version: 1 }),
  );
  await t.mutation(api.decisions.reopen, { ...host, version: 1 });
  await assert.rejects(respond(guest, 1, 0));
  assert.equal((await view()).round, 2);
  assert.equal((await view()).reveal, undefined);
});
test("D10 no feasible alternative reopens suggestions", async () => {
  const { view, pair } = await deciding(false, 1);
  await pair(1, 0, null);
  assert.equal((await view()).round, 2);
});
test("Private suggestions reorder verified alternatives once without counting as approval", async () => {
  const { t, host, guest, view, tick, respond, pair } = await deciding();
  const adjust = (preferred: number) =>
    t.mutation(api.decisions.respond, {
      ...guest,
      version: 1,
      choice: null,
      preferred,
    });
  await assert.rejects(adjust(0));
  await assert.rejects(adjust(12));
  await adjust(2);
  await respond(host, 1, 0);
  await tick();
  assert.deepEqual((await view()).decision?.current.choices, [2]);
  await pair(2, 2, null);
  assert.deepEqual((await view()).decision?.current.choices, [1]);
  await pair(3, 1, null);
  assert.equal((await view()).decision?.current.stage, "vote");
});
test("Only eligible reviewers may dictate a private adjustment before responding", async () => {
  const { t, host, guest, respond } = await deciding(true);
  const begin = (who: typeof guest) =>
    t.mutation(internal.guests.beginTurn, { ...who, voice: true });
  await assert.rejects(begin(host));
  await assert.rejects(t.mutation(internal.guests.beginTurn, guest));
  const id = await begin(guest);
  assert.ok(id);
  assert.ok(
    await t.mutation(internal.guests.finishTurn, { ...guest, id, voice: true }),
  );
  await respond(guest, 1, null);
  await assert.rejects(begin(guest));
});

test("D14 private RSVP and winning estimate survive offer expiry, but never a new round", async () => {
  const { t, host, guest, view, pair, tick } = await deciding();
  const reply = { ...guest, reply: "Going" as const };
  await assert.rejects(t.mutation(api.decisions.rsvp, reply));
  await pair(1, 0, null);
  await pair(2, 1, 1);
  await tick(901000);
  const before = await view(host);
  assert.equal(before.decision?.winner?.name, "Park 1");
  assert.equal(before.reveal, undefined);
  assert.equal(
    (await t.query(api.decisions.myPlan, guest)).cost?.travelMinor,
    201,
  );
  assert.equal(
    (await t.query(api.decisions.myPlan, host)).cost?.travelMinor,
    101,
  );
  await t.mutation(api.decisions.rsvp, reply);
  await t.mutation(api.decisions.rsvp, { ...reply, reply: "Maybe" });
  assert.equal((await t.query(api.decisions.myPlan, guest)).reply, "Maybe");
  assert.equal((await t.query(api.decisions.myPlan, host)).reply, undefined);
  assert.deepEqual(await view(host), before);
  await assert.rejects(
    t.query(api.decisions.myPlan, { ...guest, session: "f".repeat(64) }),
  );
  await assert.rejects(t.mutation(api.decisions.revise, guest));
  await t.mutation(api.decisions.revise, host);
  assert.equal((await view()).round, 2);
  assert.equal((await view()).decision, undefined);
  await assert.rejects(t.query(api.decisions.myPlan, guest));
  await assert.rejects(t.mutation(api.decisions.rsvp, reply));
});
test("D14 late admission requires host approval and single use proof, preserves the outcome", async () => {
  const { t, view, host, guest, pair } = await deciding();
  const { roomId } = host;
  const request = { roomId, name: "Late friend" };
  await assert.rejects(t.mutation(api.guests.requestEntry, request));
  await pair(1, 0, 0);
  const winner = (await view()).decision;
  const { token, code } = await t.mutation(api.guests.requestEntry, request);
  const claim = { roomId, token };
  assert.equal(await t.mutation(api.guests.claimEntry, claim), null);
  assert.equal((await view(guest)).requests, undefined);
  const row = (await view()).requests![0]!;
  assert.equal(row.code, code);
  const approve = { roomId, id: row.id, allow: true };
  await assert.rejects(
    t.mutation(api.guests.admit, { ...approve, session: guest.session }),
  );
  await t.mutation(api.guests.admit, { ...approve, session: host.session });
  await assert.rejects(
    t.mutation(api.guests.claimEntry, { roomId, token: "b".repeat(64) }),
  );
  const late = await t.mutation(api.guests.claimEntry, claim);
  assert.ok(late);
  await assert.rejects(t.mutation(api.guests.claimEntry, claim));
  const auth = { roomId, session: late.session, round: 1 };
  assert.deepEqual(await t.query(api.decisions.myPlan, auth), {});
  await t.mutation(api.decisions.rsvp, { ...auth, reply: "Can’t make it" });
  assert.deepEqual((await view()).decision, winner);
  assert.equal((await view(auth)).decision?.eligible, false);
});

test("venue ideas cannot be submitted to a binding vote", async () => {
  const { t, args, read, host } = await ready();
  assert.ok(
    await t.mutation(internal.planning.release, {
      ...args,
      options: [{ ...option, venueOnly: "idea", costIncomplete: true }],
    }),
  );
  const expires = (await read()).reveal!.expires;
  await assert.rejects(
    t.mutation(api.decisions.start, { ...host, minutes: 2, expires }),
  );
});

test("ten eligible museums reach a stable pool and preserve free admission", async () => {
  mock.timers.enable({ apis: ["Date"], now });
  const input = testInput();
  for (const a of input.answers) {
    a.trip!.travel = null;
    a.trip!.budgetMinor = "flexible";
    a.trip!.interest = "museum";
  }
  const hits = Array.from({ length: 10 }, (_, i) => ({
    lat: 51.51 + i / 1000,
    lon: -0.12,
    name: "Museum " + i,
    country_code: "gb",
    categories: ["entertainment.museum"],
    place_id: String(i + 1),
  }));
  const request: typeof fetch = async (url) => {
    const u = new URL(String(url));
    const id = Number(u.searchParams.get("id"));
    return Response.json({
      features: id
        ? [
            {
              properties: {
                ...hits.find((h) => h.place_id === String(id)),
                opening_hours: "Tu-Fr 09:00-17:00",
                datasource: { raw: { osm_type: "w", osm_id: id, fee: "no" } },
              },
            },
          ]
        : hits.map((properties) => ({ properties })),
    });
  };
  const run = () =>
    discover(
      input,
      { GEOAPIFY_API_KEY: "fake" },
      async () => true,
      request,
      [],
      {},
      "includeVenues",
    );
  const pool = await run();
  assert.equal(pool.length, 10);
  assert.equal(pool[0]?.facts?.admissionMinor, 0);
  hits.reverse();
  // Keep the detail response associated with the same provider identity.
  assert.equal(new Set(pool.map((v) => v.url)).size, 10);
  assert.deepEqual(await run(), pool);
});

test("a later venue starts a frozen three-choice review with its own private costs", async () => {
  const { t, args, host, guest, read } = await ready();
  const pool = Array.from({ length: 10 }, (_, i) => ({
    ...option,
    url: option.url + i,
    name: "Museum " + i,
  }));
  const costs = pool.map((_, i) =>
    [100, 200].map((n) => ({
      travelMinor: n + i,
      admissionMinor: 0,
      estimated: false,
    })),
  );
  assert.ok(
    await t.mutation(internal.planning.release, {
      ...args,
      options: pool.slice(0, 3),
      more: pool.slice(3),
      costs,
    }),
  );
  const { expires, options, more } = (await read()).reveal!;
  assert.equal(options.length, 3);
  assert.equal(more?.length, 7);
  const start = { expires, minutes: 2, selected: pool[7]!.url };
  await assert.rejects(t.mutation(api.decisions.start, { ...guest, ...start }));
  await assert.rejects(
    t.mutation(api.decisions.start, { ...host, ...start, selected: "unknown" }),
  );
  await t.mutation(api.decisions.start, { ...host, ...start });
  const frozen = (await read()).reveal!;
  assert.deepEqual(frozen.options, [pool[7], pool[0], pool[1]]);
  assert.equal(frozen.more, undefined);
  assert.equal(
    await t.query(api.planning.mine, {
      ...host,
      expires,
      expected: pool.map((v) => v.url),
    }),
    null,
  );
  assert.deepEqual(await t.query(api.planning.mine, { ...guest, expires }), [
    costs[7]![1],
    costs[0]![1],
    costs[1]![1],
  ]);
  await assert.rejects(t.mutation(api.decisions.start, { ...host, ...start }));
  for (const auth of [guest, host])
    await t.mutation(api.decisions.respond, { ...auth, version: 1, choice: 0 });
  mock.timers.tick(15000);
  await t.finishInProgressScheduledFunctions();
  const { viewer } = await t.mutation(api.guests.connect, {
    roomId: host.roomId,
    session: host.session,
  });
  assert.equal(
    (await t.query(api.guests.watch, { roomId: host.roomId, viewer }))?.decision
      ?.winner?.url,
    pool[7]!.url,
  );
  assert.equal(
    (await t.query(api.decisions.myPlan, guest)).cost?.travelMinor,
    207,
  );
  assert.equal(
    (await t.query(api.decisions.myPlan, host)).cost?.travelMinor,
    107,
  );
});
test("review rechecks a firm limit even when a quote was incorrectly marked eligible", async () => {
  const { t, args, host, read } = await ready();
  const costs = [
    [100, 2800].map((travelMinor) => ({
      travelMinor,
      admissionMinor: 0,
      estimated: false,
    })),
  ];
  await t.mutation(internal.planning.release, {
    ...args,
    options: [option],
    costs,
  });
  const expires = (await read()).reveal!.expires;
  await assert.rejects(
    t.mutation(api.decisions.start, { ...host, minutes: 2, expires }),
  );
});

test("remove a late screening including the ride home without losing the venue", async () => {
  const input = testInput();
  for (const a of input.answers) {
    a.trip!.until = 1200;
    a.trip!.budgetMinor = "flexible";
    a.trip!.interest = "cinema";
  }
  const sessions = [900, 1065, 1080].map((start) => ({
    title: "Morning Light",
    start,
    duration: 125,
  }));
  const listing = {
    ...option,
    activity: "cinema" as const,
    lat: 51.5,
    lon: -0.1,
    free: false,
    hours: [540, 1350] as [number, number],
    checked: now,
    facts: { sessions },
  };
  const measure = async () => ({
    status: "ok" as const,
    value: { minutes: 20, meters: 100, fare: null },
  });
  const [venue] = await evaluateListings(
    input,
    [listing],
    async () => true,
    [measure, measure],
    now,
  );
  assert.equal(venue?.duration, 125);
  assert.equal(venue?.start, 900);
  assert.deepEqual(venue?.facts?.sessions, [sessions[0]]);
});
test("the host can only bind an offered slot and the frozen slate keeps one time", async () => {
  const { t, host, args, read } = await ready();
  const sessions = [630, 735].map((start) => ({
    title: "Morning Light",
    start,
    duration: 90,
  }));
  await t.mutation(internal.planning.release, {
    ...args,
    options: [
      { ...option, activity: "cinema", duration: 90, facts: { sessions } },
    ],
    costs: [
      [100, 200].map((travelMinor) => ({
        travelMinor,
        admissionMinor: 300,
        estimated: false,
      })),
    ],
  });
  const start = {
    ...host,
    selected: option.url,
    expires: (await read()).reveal!.expires,
    minutes: 1,
  };
  for (const slot of [-1, 2, 1.5])
    await assert.rejects(t.mutation(api.decisions.start, { ...start, slot }));
  await t.mutation(api.decisions.start, { ...start, slot: 1 });
  const [chosen] = (await read()).reveal!.options;
  assert.equal(chosen?.start, 735);
  assert.deepEqual(chosen?.facts?.sessions, [sessions[1]]);
});
