import { listingDescription } from "../venue-copy.ts";
import { parseProposal } from "./proposal.ts";
import { researchAgent, type Coverage, type Choice } from "./researchAgent.ts";
import { regularHours } from "./hours.ts";
import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";
import {
  type Group,
  type Plan,
  type Venue,
  shortlist,
  travelComparison,
} from "./discovery.ts";
import { point, location, localDay, elapsed } from "./location.ts";
import {
  distanceMeters,
  nearby,
  places,
  read,
  type Category,
  type Place,
} from "./live.ts";
import { siteReader } from "./venueSite.ts";
import { minorUnits } from "../money.ts";
import { meteredEstimate, routing, roundTrip } from "./travel.ts";
import {
  providerDetail,
  recordFailure,
  recordFound,
  type DiagnosticDetail,
  type PlanDiagnostic,
} from "./diagnostic.ts";
import type { Doc } from "../../convex/_generated/dataModel.js";

type Destination = NonNullable<Doc<"rooms">["destination"]>;
export type Cost = {
  travelMinor: number | null;
  admissionMinor: number | null;
  estimated: boolean;
  ceiling?: boolean;
};
type Answer = Doc<"privateReplies">["answer"];
export type Input = {
  proposal?: string;
  destination: Destination;
  answers: Answer[];
  revision: string;
};
type PublicFacts = {
  dayPassMinor?: number;
  evidence?: { key: string; source: string; checked: number; day: string }[];
  sessions?: import("./venueSite.ts").Session[];
  checked?: number;
  site?: string;
  menuHighMinor?: number;
  rate?: import("./venueSite.ts").Facts["rate"];
  hireMinor?: number;
  listedAdmissionMinor?: number;
  priceConflict?: boolean;
  admissionMinor?: number;
  menuMinor?: number;
  wheelchair?: boolean;
  siteHours?: boolean;
  lastEntry?: number;
  setMealMinor?: number;
  mealTotal?: boolean;
  chargeMinor?: number;
  extraCharge?: boolean;
  stepFree?: boolean;
  accessibleToilet?: boolean;
};
type Visit = {
  activity: Category;
  about?: string;
  point: { lat: number; lon: number };
  beach?: boolean;
  facts?: PublicFacts;
  name: string;
  url: string;
  start: number;
  duration: number;
};
export type Suggestion = Visit & {
  hoursUnverified?: true;
  venueOnly?: "idea" | "review";
  onward?: Visit[];
  costIncomplete: boolean;
  comparison?: "tradeoff" | "shorter";
};
type Listing = {
  about?: string;
  facts?: PublicFacts;
  paidMinor?: number;
  name: string;
  url: string;
  lat: number;
  lon: number;
  activity: Category;
  hours: [number, number];
  free: boolean;
  checked: number;
};
const details = z.object({
  features: z
    .array(
      z.object({
        properties: point.extend({
          name: z.string(),
          country_code: z.string(),
          city: z.string().optional(),
          street: z.string().optional(),
          housenumber: z.string().optional(),
          opening_hours: z.string().optional(),
          place_id: z.string(),
          website: z.unknown().optional(),
          datasource: z.object({
            raw: z.object({
              osm_id: z.union([z.string(), z.number()]),
              osm_type: z.string(),
              cuisine: z.unknown().optional(),
              museum: z.unknown().optional(),
              outdoor_seating: z.unknown().optional(),
              surface: z.unknown().optional(),
              website: z.unknown().optional(),
              wheelchair: z.unknown().optional(),
              opening_hours: z.string().optional(),
              fee: z.string().optional(),
              "fee:conditional": z.unknown().optional(),
              charge: z.unknown().optional(),
              "charge:conditional": z.unknown().optional(),
              "access:conditional": z.unknown().optional(),
              "opening_hours:conditional": z.unknown().optional(),
              access: z.string().optional(),
            }),
          }),
        }),
      }),
    )
    .max(8),
});

export { regularHours } from "./hours.ts";
export async function inspectListing(
  hit: Place,
  destination: Destination,
  activity: Category,
  key: string,
  request: typeof fetch,
  checkSite: ReturnType<typeof siteReader>,
  missingHours?: (
    url: string,
    about: string | undefined,
    listing: Omit<Listing, "hours">,
  ) => void,
  diagnostic?: PlanDiagnostic,
  eventName?: string,
) {
  const id = decodeURIComponent(new URL(hit.source).hash.slice(1));
  const url = new URL("https://api.geoapify.com/v2/place-details");
  url.search = new URLSearchParams({
    id,
    features: "details",
    apiKey: key,
  }).toString();
  const res = await read(url, request, details);
  if (res.status !== "ok") {
    if (res.status === "invalid" || res.status === "empty") return null;
    recordFailure(
      diagnostic,
      "provider",
      providerDetail(res.status),
      "details",
      "geoapify",
    );
    return "stop";
  }
  // Geoapify can re-encode place IDs in details. Require a single
  // matching public venue at the same location before using its tags.
  const props = res.value.features[0]?.properties;
  if (
    res.value.features.length !== 1 ||
    !props ||
    props.country_code.toUpperCase() !== destination.country ||
    props.name.trim() !== hit.name ||
    !nearby(props, hit, 25)
  )
    return null;
  const raw = props.datasource.raw;
  const kind = new Map([
    ["w", "way"],
    ["r", "relation"],
    ["n", "node"],
    ["way", "way"],
    ["node", "node"],
    ["relation", "relation"],
  ]).get(raw.osm_type);
  if (
    !kind ||
    raw["access:conditional"] !== undefined ||
    raw["opening_hours:conditional"] !== undefined ||
    (raw.opening_hours !== undefined &&
      props.opening_hours !== undefined &&
      raw.opening_hours !== props.opening_hours) ||
    !/^[1-9]\d*$/.test(String(raw.osm_id)) ||
    (raw.access && !["yes", "public", "permissive"].includes(raw.access))
  )
    return null;
  const about = listingDescription(activity, raw);
  const rules = raw.opening_hours ?? props.opening_hours;
  const mapped = rules ? regularHours(rules, destination.day) : null;
  if (rules && !mapped) return null;
  let host: string | undefined;
  const site = await checkSite(
    raw.website ?? props.website,
    {
      name: hit.name,
      lat: hit.lat,
      lon: hit.lon,
      activity,
      eventName,
      // Only public listing fields enter a search, never a room-supplied city.
      locality: props.city,
      country: props.country_code,
      street: props.street,
      house: props.housenumber,
    },
    destination,
    (value) => {
      host = value;
    },
  );
  if (site === "closed") return null;
  const scheduled = activity === "event" || activity === "concert";
  if (scheduled && !site?.sessions?.length) return null;
  if (hit.hotel) {
    // Hotel reception hours and room rates never establish public access.
    if (activity === "restaurant" && !site?.menu && !site?.setMeal) return null;
    if (
      activity === "swim" &&
      (site?.dayPass === undefined || site.priceConflict)
    )
      return null;
  }
  const hours =
    scheduled && site?.sessions
      ? ([
          Math.min(...site.sessions.map((s) => s.start)),
          Math.max(...site.sessions.map((s) => s.start + s.duration)),
        ] as [number, number])
      : hit.hotel
        ? undefined
        : (mapped ?? site?.hours);
  if (scheduled && hours && mapped && !hit.hotel) {
    hours[0] = Math.max(hours[0], mapped[0]);
    hours[1] = Math.min(hours[1], mapped[1]);
    if (hours[1] <= hours[0]) return null;
  }
  if (hours && site?.hours) {
    hours[0] = Math.max(hours[0], site.hours[0]);
    hours[1] = Math.min(hours[1], site.hours[1]);
    if (hours[1] <= hours[0]) return null;
  }
  const facts: PublicFacts = {};
  if (host) facts.site = host;
  if (site?.dayPass !== undefined && !site.priceConflict)
    facts.dayPassMinor = site.dayPass;
  if (site?.sessions) facts.sessions = site.sessions;
  if (site?.rate) facts.rate = site.rate;
  if (site?.hire !== undefined) facts.hireMinor = site.hire;
  if (site?.menuHigh !== undefined) facts.menuHighMinor = site.menuHigh;
  if (site?.lastEntry !== undefined) {
    facts.lastEntry = site.lastEntry;
    if (hours && site.lastEntry < hours[0]) return null;
  }
  if (site?.setMeal !== undefined) facts.setMealMinor = site.setMeal;
  if (site?.extraCharge) facts.extraCharge = true;
  if (site?.chargeMinor !== undefined) facts.chargeMinor = site.chargeMinor;
  if (site?.stepFree !== undefined) facts.stepFree = site.stepFree;
  if (site?.accessibleToilet !== undefined)
    facts.accessibleToilet = site.accessibleToilet;
  if (site?.hours && !hit.hotel) facts.siteHours = true;
  if (site?.menu !== undefined) facts.menuMinor = site.menu;
  if (site?.accessible === true && raw.wheelchair === "yes")
    facts.wheelchair = true;
  if (site?.accessible === false || raw.wheelchair === "no")
    facts.wheelchair = false;
  const unconditional =
    !hit.hotel &&
    activity !== "swim" &&
    !site?.sessions &&
    !site?.rate &&
    !site?.extraCharge &&
    !site?.priceConflict &&
    raw["fee:conditional"] === undefined &&
    raw["charge:conditional"] === undefined;
  const charge =
    typeof raw.charge === "string"
      ? /^(\d+(?:\.\d+)?) ([A-Z]{3})$/.exec(raw.charge)
      : null;
  const admission =
    unconditional &&
    raw.fee === "yes" &&
    charge &&
    charge[2] === destination.currency &&
    site?.admission &&
    minorUnits(charge[1]!, destination) === site.admission
      ? site.admission
      : undefined;
  if (admission !== undefined) facts.admissionMinor = admission;
  const meal =
    unconditional &&
    (activity === "restaurant" || activity === "cafe") &&
    raw.charge === undefined &&
    (raw.fee === undefined || raw.fee === "no") &&
    site?.mealTotal &&
    !site.paid
      ? site.setMeal
      : undefined;
  if (meal !== undefined) facts.mealTotal = true;
  const paidMinor = meal ?? admission;
  const free =
    unconditional &&
    !site?.paid &&
    !site?.admission &&
    raw.fee === "no" &&
    raw.charge === undefined &&
    ["park", "museum"].includes(activity);
  if (free) facts.admissionMinor = 0;
  if (
    site?.priceConflict ||
    (raw.fee === "no" && site?.paid) ||
    (raw.fee === "yes" && site?.admission === 0) ||
    (site?.admission !== undefined &&
      charge &&
      (charge[2] !== destination.currency ||
        minorUnits(charge[1]!, destination) !== site.admission))
  )
    facts.priceConflict = true;
  else if (
    !facts.sessions &&
    admission === undefined &&
    !free &&
    site?.admission !== undefined &&
    raw["fee:conditional"] === undefined &&
    raw["charge:conditional"] === undefined &&
    !raw.charge
  )
    facts.listedAdmissionMinor = site.admission;
  if (Object.keys(facts).length) {
    facts.checked = hit.checked;
    const checked = Date.now();
    const evidence = Object.keys(facts)
      .filter(
        (k) =>
          ![
            "checked",
            "site",
            "mealTotal",
            "menuHighMinor",
            "priceConflict",
          ].includes(k),
      )
      .map((key) => {
        const fromMap =
          (key === "admissionMinor" && free) ||
          (key === "wheelchair" && site?.accessible === undefined);
        const both =
          (key === "admissionMinor" && !free) ||
          (key === "wheelchair" && facts.wheelchair === true);
        return {
          key,
          source:
            fromMap || !host
              ? "OpenStreetMap"
              : both
                ? "OpenStreetMap + " + host
                : host,
          checked: fromMap || !host ? hit.checked : checked,
          day: destination.day,
        };
      });
    if (evidence.length) facts.evidence = evidence;
  }
  const listing = {
    ...(about ? { about } : {}),
    ...(Object.keys(facts).length ? { facts } : {}),
    ...(paidMinor !== undefined ? { paidMinor } : {}),
    name: hit.name,
    lat: hit.lat,
    lon: hit.lon,
    activity,
    checked: hit.checked,
    url: "https://www.openstreetmap.org/" + kind + "/" + raw.osm_id,
    free,
  };
  if (!hours) {
    if (!rules || hit.hotel) missingHours?.(listing.url, about, listing);
    return null;
  }
  return { ...listing, hours };
}

function fareBound(travel: NonNullable<Answer["trip"]>["travel"]) {
  if (!travel) return;
  return travel.mode === "drive"
    ? (travel.fixedFareMinor ?? travel.maxFareMinor)
    : 0;
}
function supportsAccess(input: Input, item: Pick<Listing, "facts">) {
  return (
    !input.answers.some((a) => a.trip?.travel?.mode === "wheelchair") ||
    (item.facts?.wheelchair === true && item.facts.stepFree === true)
  );
}
// Screen against guaranteed amounts before expensive route validation.
export function costFit(
  input: Input,
  items: Pick<Listing, "free" | "paidMinor">[],
) {
  const admission = items.reduce(
    (sum, x) => sum + (x.free ? 0 : (x.paidMinor ?? 0)),
    0,
  );
  let missing = false,
    constrained = false;
  for (const { trip } of input.answers) {
    if (!trip || trip.budgetMinor === "flexible") continue;
    constrained = true;
    const fare = fareBound(trip.travel);
    const total = admission + (fare ?? 0) * (items.length + 1);
    if (!Number.isSafeInteger(total) || total > trip.budgetMinor)
      return "overBudget";
    if (
      fare === undefined ||
      items.some((x) => !x.free && x.paidMinor === undefined)
    )
      missing = true;
  }
  return missing ? "unverified" : constrained ? "fits" : "flexible";
}
function matchProposal(
  item: Listing,
  idea: ReturnType<typeof parseProposal>,
): Listing | null {
  if (!idea) return item;
  if (
    (idea.mixed && !idea.mixed.includes(item.activity)) ||
    (idea.category && idea.category !== item.activity) ||
    !idea.accepts(item.name)
  )
    return null;
  if (!idea.hours) return item;
  const start = Math.max(item.hours[0], idea.hours[0]);
  const end = Math.min(item.hours[1], idea.hours[1]);
  return end > start ? { ...item, hours: [start, end] } : null;
}
// Fixed sessions must fit in full.
// Do not project discarded slots or the personal reason they failed.
function available(item: Pick<Listing, "facts">, from: number, until: number) {
  return item.facts?.sessions?.filter(
    (slot) =>
      slot.start >= from &&
      slot.start <= (item.facts?.lastEntry ?? 1440) &&
      slot.start + slot.duration <= until,
  );
}
type ScreenResult = "ok" | "access" | "budget" | "schedule";
function screen(input: Input, items: Listing[]): ScreenResult {
  if (!items.every((x) => supportsAccess(input, x))) return "access";
  const fit = costFit(input, items);
  if (fit === "overBudget" || fit === "unverified") return "budget";
  let t = Math.max(...input.answers.map((a) => a.trip!.from));
  const end = Math.min(...input.answers.map((a) => a.trip!.until));
  for (const x of items) {
    const slots = available(
      x,
      Math.max(t, x.hours[0]),
      Math.min(end, x.hours[1]),
    );
    if (slots && !slots.length) return "schedule";
    if (!slots && Math.max(t, x.hours[0]) > (x.facts?.lastEntry ?? 1440))
      return "schedule";
    t = slots
      ? Math.min(...slots.map((o) => o.start + o.duration))
      : Math.max(t, x.hours[0]) + 1;
    if (t > Math.min(end, x.hours[1])) return "schedule";
  }
  return "ok";
}
function canSchedule(input: Input, items: Listing[]) {
  return screen(input, items) === "ok";
}
// Optimistic ordering only. Actual travel and fairness stay in evaluateListings.
function comparePool(input: Input, pool: Listing[]) {
  let best: Listing[] = [],
    shortest = Infinity,
    closePairs = 0;
  for (const [i, a] of pool.entries())
    for (const b of pool.slice(i + 1)) if (nearby(a, b, 2000)) closePairs++;
  function visit(path: Listing[], meters: number) {
    if (
      path.length > best.length ||
      (path.length === best.length && meters < shortest)
    ) {
      best = path;
      shortest = meters;
    }
    if (path.length === (input.destination.stops ?? 1)) return;
    for (const x of pool) {
      if (path.includes(x)) continue;
      const next = [...path, x];
      if (canSchedule(input, next))
        visit(
          next,
          meters + (path.length ? distanceMeters(path.at(-1)!, x) : 0),
        );
    }
  }
  visit([], 0);
  return { best, closePairs };
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 300));
// A time to consider at the venue. It says nothing about anyone's journey.
function venueSlot(
  input: Input,
  item: Omit<Listing, "hours">,
  now: number,
  window: readonly number[],
) {
  const { day, zone } = input.destination;
  const local =
    Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(zone);
  if (
    day < local.toPlainDate().toString() ||
    item.checked > now ||
    now - item.checked > 900000
  )
    return;
  const earliest =
    day === local.toPlainDate().toString()
      ? local.hour * 60 + local.minute + 1
      : 0;
  const from = Math.max(
    earliest,
    window[0]!,
    ...input.answers.map((a) => a.trip!.from),
  );
  const until = Math.min(
    window[1]!,
    ...input.answers.map((a) => a.trip!.until),
  );
  const sessions = available(item, from, until);
  if (sessions)
    return sessions.length
      ? { start: sessions[0]!.start, duration: sessions[0]!.duration, sessions }
      : undefined;
  const start = from;
  if (start >= until || start > (item.facts?.lastEntry ?? 1440)) return;
  return { start, duration: until - start, sessions: undefined };
}
export async function discover(
  input: Input,
  env: Record<string, string | undefined>,
  current: () => Promise<boolean>,
  request: typeof fetch = fetch,
  costs?: Cost[][],
  diagnostic?: PlanDiagnostic,
  mode: "verified" | "includeVenues" = "verified",
) {
  const place = location.safeParse(input.destination).data;
  const key = env.GEOAPIFY_API_KEY;
  if (!place) {
    recordFailure(
      diagnostic,
      "invalid_input",
      "destination_invalid",
      "preflight",
    );
    return [];
  }
  if (!key) {
    recordFailure(
      diagnostic,
      "configuration",
      "missing_geoapify_key",
      "preflight",
    );
    return [];
  }
  if (
    place.currency !== input.destination.currency ||
    place.digits !== input.destination.digits
  ) {
    recordFailure(
      diagnostic,
      "invalid_input",
      "currency_mismatch",
      "preflight",
    );
    return [];
  }
  if (input.destination.day < localDay(place.zone, Date.now())) {
    recordFailure(diagnostic, "invalid_input", "past_date", "preflight");
    return [];
  }
  if (input.answers.length < 2 || input.answers.length > 12) {
    recordFailure(
      diagnostic,
      "invalid_input",
      "participant_count",
      "preflight",
    );
    return [];
  }
  try {
    if (elapsed(input.destination.day, place.zone, 1440) !== 1440) {
      recordFailure(diagnostic, "invalid_input", "clock_change", "preflight");
      return [];
    }
  } catch {
    recordFailure(diagnostic, "invalid_input", "clock_change", "preflight");
    return [];
  }
  const firm = input.answers.some((a) =>
    Object.values(a.details ?? {}).some((d) => d?.firm),
  );
  const capped = input.answers.some(
    (a) => typeof a.trip?.budgetMinor === "number",
  );
  const venues =
    mode === "includeVenues" &&
    (firm ||
      input.answers.some(
        ({ trip }) =>
          !trip?.travel?.consent ||
          (trip.budgetMinor !== "flexible" &&
            fareBound(trip.travel) === undefined),
      ));
  const votes = new Map<Category, number>();
  for (const { trip, details } of input.answers) {
    if (!trip || (!venues && !trip.travel?.consent)) {
      recordFailure(
        diagnostic,
        "consent",
        "missing_travel_consent",
        "preflight",
      );
      return [];
    }
    if (trip.currency !== place.currency) {
      recordFailure(
        diagnostic,
        "invalid_input",
        "currency_mismatch",
        "preflight",
      );
      return [];
    }
    if (!venues && Object.values(details ?? {}).some((item) => item?.firm)) {
      recordFailure(
        diagnostic,
        "firm_need",
        "firm_need_unverified",
        "preflight",
      );
      return [];
    }
    if (
      mode === "includeVenues" &&
      /\bbeach(?:es)?\b/i.test(details?.interests?.text ?? "")
    )
      votes.set("beach", (votes.get("beach") ?? 0) + 1);
    if (trip.interest !== "any")
      votes.set(trip.interest, (votes.get(trip.interest) ?? 0) + 1);
  }
  const idea = parseProposal(input.proposal);
  if (idea?.mixed) {
    votes.clear();
    for (const category of idea.mixed) votes.set(category, 1);
  } else if (idea?.category) {
    votes.clear();
    votes.set(idea.category, 1);
  } else if (idea || !votes.size) {
    // Give each supported category one local search before widening.
    for (const category of [
      "park",
      "museum",
      "cinema",
      "restaurant",
      "cafe",
    ] as const)
      if (!votes.has(category)) votes.set(category, 0);
  }
  const checkSite = siteReader(env.FIRECRAWL_API_KEY, request, current);
  const requested = input.destination.stops ?? 1;
  // A single search supplies both the initial reveal and its reserve.
  const broaden = mode === "includeVenues" && (requested === 1 || venues);
  const multi = mode === "includeVenues" && requested > 1 && !venues;
  const limit = broaden ? 10 : multi ? 6 : requested > 1 ? 3 : 2;
  const groups = [...votes]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([activity]) => ({
      activity,
      queue: [] as Place[],
      firstPage: undefined as number | undefined,
      widened: false,
      paged: false,
      added: 0,
      rejected: 0,
    }));
  type Bucket = (typeof groups)[number];
  let stopped = false,
    detailsLeft = broaden ? limit : 9,
    searchesLeft = 6;
  const examined = new Set<string>();
  const leads: Place[] = [];
  const identity = (name: string) =>
    name
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\p{P}\s]+/gu, "");
  const duplicate = (h: Place) =>
    leads.some(
      (x) =>
        x.source === h.source ||
        (identity(x.name) &&
          identity(x.name) === identity(h.name) &&
          nearby(x, h, 25)),
    );
  const found = new Map<string, Listing>();
  const eligible: Listing[] = [];
  // Never pass unverified hours into the verified itinerary engine.
  const tentative = new Map<string, Omit<Listing, "hours">>();
  const screened = { access: 0, budget: 0, schedule: 0, proposal: 0 };
  const bump = (key: "searches" | "details" | "leads" | "rejected", by = 1) => {
    if (diagnostic) diagnostic[key] = (diagnostic[key] ?? 0) + by;
  };
  let comparison: ReturnType<typeof comparePool> | undefined;
  let submitted: Suggestion[] | undefined;
  const primary =
    idea || broaden
      ? groups.slice(0, 6)
      : groups.slice(0, Math.max(2, requested));
  const pending = (g: Bucket) => g.queue.filter((h) => !examined.has(h.source));
  async function search(g: Bucket, mode: "initial" | "wide" | "page") {
    if (stopped || !detailsLeft || !searchesLeft) return;
    if (searchesLeft < 6) await pause();
    if (!(await current())) {
      stopped = true;
      recordFailure(
        diagnostic,
        "cancelled",
        "stale_revision",
        "places",
        undefined,
        true,
      );
      return;
    }
    searchesLeft--;
    bump("searches");
    if (mode === "wide") g.widened = true;
    if (mode === "page") g.paged = true;
    const hits = await places(
      place!,
      g.activity,
      key,
      request,
      mode === "wide" ? 10000 : 5000,
      mode === "page" ? 10 : 0,
      idea?.named,
    );
    if (hits.status !== "ok" && hits.status !== "empty") {
      stopped = true;
      recordFailure(
        diagnostic,
        "provider",
        providerDetail(hits.status),
        "places",
        "geoapify",
      );
      return;
    }
    const items = hits.status === "ok" ? hits.value : [];
    if (broaden || multi)
      items.sort(
        (a, b) =>
          distanceMeters(place!, a) - distanceMeters(place!, b) ||
          a.source.localeCompare(b.source),
      );
    if (mode === "initial") g.firstPage = items.length;
    const known = new Set(g.queue.map((h) => h.source));
    const fresh = items.filter((h) => {
      if (
        (idea && !idea.accepts(h.name)) ||
        known.has(h.source) ||
        examined.has(h.source) ||
        duplicate(h)
      )
        return false;
      leads.push(h);
      return true;
    });
    g.added = fresh.length;
    bump("leads", fresh.length);
    // Sample across page two instead of spending every lookup on adjacent hits.
    if (mode === "page") {
      const n = Math.min(detailsLeft, fresh.length);
      const sampled = Array.from({ length: n }, (_, i) => {
        const start = Math.floor((i * fresh.length) / n);
        const end = Math.floor(((i + 1) * fresh.length) / n);
        return fresh[Math.floor((start + end - 1) / 2)]!;
      });
      g.queue.unshift(...sampled, ...fresh.filter((h) => !sampled.includes(h)));
    } else g.queue.unshift(...fresh);
  }
  const enough = () =>
    venues || broaden || multi
      ? eligible.length >= limit
      : eligible.length >= requested &&
        comparePool(input, eligible).best.length >= requested;
  const full = () => eligible.length >= limit && enough();
  async function inspect(g: Bucket, count: number, first = false) {
    while (!stopped && g.queue.length && count && detailsLeft && !full()) {
      const hit = g.queue.shift()!;
      if (examined.has(hit.source)) continue;
      examined.add(hit.source);
      count--;
      detailsLeft--;
      bump("details");
      await pause();
      if (!(await current())) {
        stopped = true;
        recordFailure(
          diagnostic,
          "cancelled",
          "stale_revision",
          "details",
          undefined,
          true,
        );
        return;
      }
      const item = await inspectListing(
        hit,
        input.destination,
        g.activity,
        key!,
        request,
        checkSite,
        mode === "includeVenues"
          ? (url, _about, listing) => {
              if (
                supportsAccess(input, listing) &&
                costFit(input, [listing]) !== "overBudget"
              )
                tentative.set(url, listing);
            }
          : undefined,
        diagnostic,
        idea?.eventName,
      );
      if (item === "stop") {
        if (diagnostic && !diagnostic.reason)
          recordFailure(
            diagnostic,
            "provider",
            "unavailable",
            "details",
            "geoapify",
          );
        stopped = true;
        return;
      }
      if (!item || found.has(item.url)) {
        g.rejected++;
        bump("rejected");
        continue;
      }
      found.set(item.url, item);
      const candidate = matchProposal(item, idea);
      if (!candidate) {
        screened.proposal++;
        bump("rejected");
        continue;
      }
      const fit = !venues
        ? screen(input, [candidate])
        : !supportsAccess(input, candidate)
          ? "access"
          : costFit(input, [candidate]) === "overBudget"
            ? "budget"
            : venueSlot(input, candidate, Date.now(), candidate.hours) ===
                undefined
              ? "schedule"
              : "ok";
      if (fit !== "ok") {
        screened[fit]++;
        bump("rejected");
        continue;
      }
      eligible.push(candidate);
      if (diagnostic) diagnostic.candidates = eligible.length;
      if (comparison) comparison = comparePool(input, eligible);
      if (first && primary.length > 1) break;
    }
  }
  for (const g of primary) {
    if (stopped || !detailsLeft || full() || (idea && enough())) break;
    await search(g, "initial");
    await inspect(g, primary.length === 1 ? 4 : 2, true);
  }
  // Exhaust distinct nearby leads fairly before using another provider page.
  if (broaden || multi) {
    while (
      !stopped &&
      !full() &&
      detailsLeft &&
      primary.some((g) => pending(g).length)
    ) {
      for (const g of primary) await inspect(g, 1);
    }
  }
  const status = (): Coverage => ({
    available: eligible.length,
    needed: requested,
    groups: groups.map((g) => ({
      firstPage: g.firstPage,
      unsearched: g.firstPage === undefined,
      nearby: pending(g).length,
      nearCentre: pending(g).filter((h) => nearby(place!, h, 2000)).length,
      added: g.added,
      rejected: g.rejected,
      canWiden: !g.widened,
      canPage: !g.paged && (g.firstPage ?? 0) >= 8,
    })),
    evidence: {
      searchesLeft,
      detailsLeft,
      candidates: [...found.values()].map((item) => ({
        group: groups.findIndex((g) => g.activity === item.activity),
        hours: item.hours,
        distance: nearby(place!, item, 2000)
          ? "under2km"
          : nearby(place!, item)
            ? "under5km"
            : "outer",
        costFit: costFit(input, [item]),
        priceKnown: item.free || item.paidMinor !== undefined,
        accessKnown: item.facts?.wheelchair !== undefined,
        menuKnown:
          item.facts?.menuMinor !== undefined ||
          item.facts?.setMealMinor !== undefined,
        lastEntry: item.facts?.lastEntry,
        extraCharge: !!item.facts?.extraCharge,
        stepFree: item.facts?.stepFree,
        accessibleToilet: item.facts?.accessibleToilet,
      })),
      comparison: comparison && {
        maxStops: comparison.best.length,
        closePairs: comparison.closePairs,
      },
    },
  });
  const finish = (result: Suggestion[]) => {
    if (broaden && result.length > 1) {
      // Move quotes with their venues. Preserve the route engine's winner.
      const ranked = result.map((option, i) => ({ option, quote: costs?.[i] }));
      if (venues || result[0]?.hoursUnverified)
        ranked.sort(
          ({ option: a }, { option: b }) =>
            (votes.get(b.activity) ?? 0) - (votes.get(a.activity) ?? 0) ||
            Number(
              b.facts?.admissionMinor !== undefined || !!b.facts?.mealTotal,
            ) -
              Number(
                a.facts?.admissionMinor !== undefined || !!a.facts?.mealTotal,
              ) ||
            Number(!!b.facts?.siteHours) - Number(!!a.facts?.siteHours) ||
            a.url.localeCompare(b.url),
        );
      const first = ranked[0]!.option;
      const other = ranked.findIndex(
        ({ option }) =>
          option.activity !== first.activity &&
          option.costIncomplete === first.costIncomplete,
      );
      if (other > 1) {
        ranked.splice(1, 0, ranked.splice(other, 1)[0]!);
        delete first.comparison;
      }
      const comparable = (o: Suggestion) =>
        o.facts?.mealTotal ? o.facts.setMealMinor : o.facts?.admissionMinor;
      const price = comparable(first);
      if (price !== undefined) {
        let cheaper = -1,
          lowest = price;
        for (const [i, { option }] of ranked.entries()) {
          const amount = comparable(option);
          if (
            option.activity === first.activity &&
            !!option.facts?.mealTotal === !!first.facts?.mealTotal &&
            amount !== undefined &&
            amount < lowest
          ) {
            lowest = amount;
            cheaper = i;
          }
        }
        if (cheaper > 2) ranked.splice(2, 0, ranked.splice(cheaper, 1)[0]!);
      }
      result = ranked.map((x) => x.option);
      if (costs) costs.splice(0, costs.length, ...ranked.map((x) => x.quote!));
    }
    if (result.length) {
      // Missing hours exclude a listing from verified ranking. A listing
      // actually returned as a suggestion is not a rejected result.
      if (diagnostic && result[0]?.hoursUnverified) {
        diagnostic.candidates = result.length;
        diagnostic.rejected = Math.max(
          0,
          (diagnostic.rejected ?? 0) - result.length,
        );
      }
      recordFound(diagnostic, result.length);
    } else if (diagnostic && !diagnostic.reason)
      recordFailure(diagnostic, "no_feasible_plan", "unclassified", "ranking");
    else if (diagnostic) diagnostic.options = 0;
    return result;
  };
  const finalize = async () => {
    if (stopped || !(await current())) {
      if (diagnostic && !diagnostic.reason)
        recordFailure(
          diagnostic,
          stopped ? "provider" : "cancelled",
          stopped ? "unavailable" : "stale_revision",
          stopped ? "details" : "preflight",
        );
      return [];
    }
    if (diagnostic) diagnostic.candidates = eligible.length;
    if (diagnostic && !eligible.length && !diagnostic.reason) {
      if (!found.size) {
        recordFailure(
          diagnostic,
          "no_candidates",
          diagnostic.leads ? "no_eligible_venues" : "no_venues",
          diagnostic.leads ? "details" : "places",
        );
      } else {
        const pick = (
          Object.entries(screened) as [keyof typeof screened, number][]
        )
          .sort((a, b) => b[1] - a[1])
          .find(([, count]) => count > 0)?.[0];
        if (pick === "proposal")
          recordFailure(
            diagnostic,
            "no_candidates",
            "proposal_mismatch",
            "filter",
          );
        else if (pick === "access")
          recordFailure(
            diagnostic,
            "no_feasible_plan",
            "access_requirements",
            "filter",
          );
        else if (pick === "budget")
          recordFailure(diagnostic, "no_feasible_plan", "budget", "filter");
        else if (pick === "schedule")
          recordFailure(diagnostic, "no_feasible_plan", "schedule", "filter");
        else
          recordFailure(
            diagnostic,
            "no_feasible_plan",
            "unclassified",
            "filter",
          );
      }
    }
    const unverified = !eligible.length && tentative.size > 0;
    if (venues || unverified) {
      const options: Suggestion[] = [];
      const pool: Array<Omit<Listing, "hours"> & { hours?: Listing["hours"] }> =
        unverified ? [...tentative.values()] : eligible;
      for (const item of pool) {
        // With no listed hours, propose only a time the group shares.
        const window = item.hours ?? idea?.hours ?? [0, 1440];
        const slot = venueSlot(input, item, Date.now(), window);
        if (!slot) continue;
        const { start, duration, sessions } = slot;
        const { name, url, activity, lat, lon, about, facts } = item;
        options.push({
          name,
          url,
          activity,
          point: { lat, lon },
          ...(about ? { about } : {}),
          ...(facts
            ? { facts: sessions ? { ...facts, sessions } : facts }
            : {}),
          start,
          duration,
          ...(unverified ? { hoursUnverified: true as const } : {}),
          venueOnly: firm || capped ? "idea" : "review",
          costIncomplete: true,
        });
        costs?.push(
          input.answers.map(() => ({
            travelMinor: null,
            admissionMinor: item.free ? 0 : (item.paidMinor ?? null),
            estimated: false,
          })),
        );
        if (options.length === limit) break;
      }
      return options;
    }
    const { best } = comparison ?? comparePool(input, eligible);
    const pool = [...best, ...eligible.filter((x) => !best.includes(x))];
    return evaluateListings(
      input,
      pool,
      current,
      routing(env, request),
      Date.now(),
      costs,
      diagnostic,
      broaden || multi ? limit : 3,
    );
  };
  async function apply({ move, group: index }: Choice) {
    const g = groups[index];
    if (!g || stopped) return;
    if (move === "compareCandidates") {
      comparison = comparePool(input, eligible);
      return;
    }
    if (move === "checkFeasibility") {
      // Terminal tool. Never send route results or personal charges to the model.
      submitted = [];
      submitted = await finalize();
      return;
    }
    if (!detailsLeft) return;
    if (move === "verifyVenue") {
      const distance = (h: Place) =>
        Math.min(...[...found.values()].map((x) => distanceMeters(h, x)));
      g.queue.sort((a, b) => distance(a) - distance(b));
      await inspect(g, 1);
      return;
    }
    if (move === "inspectNearby") {
      await inspect(g, 2);
      return;
    }
    if (!searchesLeft) return;
    if (move === "searchByCategory" && g.firstPage === undefined)
      await search(g, "initial");
    else if (move === "nextPage" && !g.paged && (g.firstPage ?? 0) >= 8) {
      // Preserve nearby coverage while reserving at least three lookups for page two.
      await inspect(g, Math.min(2, Math.max(0, detailsLeft - 3)));
      if (stopped || enough()) return;
      await search(g, "page");
    } else if (move === "searchWider" && !g.widened) await search(g, "wide");
    else return;
    if (g.added) await inspect(g, move === "nextPage" ? 5 : 4);
  }
  if (
    env.HUDDLE_RESEARCH_AGENT === "on" &&
    !stopped &&
    detailsLeft &&
    !enough()
  ) {
    const report = await researchAgent(
      {
        current: async () =>
          !stopped && submitted === undefined && (await current()),
        status,
        apply,
      },
      env,
      request,
    );
    if (diagnostic) diagnostic.research = report.reason;
  } else if (diagnostic) {
    if (env.HUDDLE_RESEARCH_AGENT !== "on") diagnostic.research = "off";
    else if (!stopped && enough()) diagnostic.research = "covered";
  }
  if (submitted !== undefined) {
    if (!(await current())) {
      recordFailure(
        diagnostic,
        "cancelled",
        "stale_revision",
        "preflight",
        undefined,
        true,
      );
      return [];
    }
    return finish(submitted);
  }
  // Same budgets and queues for rules, failed calls and partial research.
  for (const [group, g] of groups.entries()) {
    if (stopped || !detailsLeft || enough()) break;
    if (g.firstPage === undefined)
      await apply({ move: "searchByCategory", group });
    if (!enough() && !g.paged && (g.firstPage ?? 0) >= 8)
      await apply({ move: "nextPage", group });
    if (!enough() && !g.widened) await apply({ move: "searchWider", group });
    if (!enough()) await inspect(g, detailsLeft);
  }
  return finish(await finalize());
}

type ScheduleItem = Pick<Listing, "hours" | "facts">;
function scheduleStops(
  items: ScheduleItem[],
  depart: number,
  betweenTravel: number[],
  returnEnd: number,
  durations: number[],
) {
  const starts: number[] = [];
  const sessions: ReturnType<typeof available>[] = [];
  let end = 0;
  for (const [i, item] of items.entries()) {
    const ready = i === 0 ? depart : end + betweenTravel[i]!;
    const from = Math.max(item.hours[0], ready);
    const slots = available(item, from, Math.min(item.hours[1], returnEnd));
    if (slots && !slots.length) return null;
    // For a route, the earliest finish leaves the most time for later stops.
    if (slots && items.length > 1)
      slots.sort((a, b) => a.start + a.duration - (b.start + b.duration));
    sessions.push(slots);
    const start = slots?.[0]?.start ?? from;
    if (slots) durations[i] = slots[0]!.duration;
    if (item.facts?.lastEntry !== undefined && start > item.facts.lastEntry)
      return null;
    end = start + durations[i]!;
    if (end > item.hours[1] || end > returnEnd) return null;
    starts.push(start);
  }
  return { starts, durations, sessions };
}
// Share usable time between flexible stops at minute precision
// evenly without pushing any stop past its closing time, last entry or the
// group's latest return deadline.
function allocateStops(
  items: ScheduleItem[],
  depart: number,
  betweenTravel: number[],
  returnEnd: number,
) {
  const durations = items.map(() => 1);
  if (!scheduleStops(items, depart, betweenTravel, returnEnd, durations))
    return null;
  const active = items.map((item) => !item.facts?.sessions);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [i] of items.entries()) {
      if (!active[i]) continue;
      durations[i]!++;
      if (scheduleStops(items, depart, betweenTravel, returnEnd, durations)) {
        changed = true;
      } else {
        durations[i]!--;
        active[i] = false;
      }
    }
  }
  return scheduleStops(items, depart, betweenTravel, returnEnd, durations);
}

export async function evaluateListings(
  input: Input,
  listings: Listing[],
  current: () => Promise<boolean>,
  providers: Parameters<typeof roundTrip>[3],
  now = Date.now(),
  costs?: Cost[][],
  diagnostic?: PlanDiagnostic,
  depth = 3,
) {
  const fail = (
    reason: Parameters<typeof recordFailure>[1],
    detail: DiagnosticDetail,
    stage?: Parameters<typeof recordFailure>[3],
    provider?: Parameters<typeof recordFailure>[4],
  ) => recordFailure(diagnostic, reason, detail, stage, provider, true);
  const result = (items: Suggestion[]) => {
    if ((input.destination.stops ?? 1) > 1) {
      // Multi-stop plans share first stops. Never publish them as a URL-keyed reserve.
      items = items.slice(0, 3);
      if (costs) costs.length = items.length;
    }
    if (items.length) recordFound(diagnostic, items.length);
    else if (diagnostic && !diagnostic.reason)
      recordFailure(diagnostic, "no_feasible_plan", "final_checks", "ranking");
    return items;
  };
  const { destination: place, revision, answers } = input;
  const { day, currency, zone } = place;
  const checked = location.safeParse(place).data;
  if (!checked) {
    fail("invalid_input", "destination_invalid", "preflight");
    return result([]);
  }
  if (checked.currency !== currency || checked.digits !== place.digits) {
    fail("invalid_input", "currency_mismatch", "preflight");
    return result([]);
  }
  if (answers.length < 2 || answers.length > 12) {
    fail("invalid_input", "participant_count", "preflight");
    return result([]);
  }
  const room: Group = { place, day, revision, members: {} };
  for (const [i, { trip, details }] of answers.entries()) {
    if (!trip?.travel?.consent) {
      fail("consent", "missing_travel_consent", "preflight");
      return result([]);
    }
    if (trip.currency !== currency) {
      fail("invalid_input", "currency_mismatch", "preflight");
      return result([]);
    }
    if (Object.values(details ?? {}).some((x) => x?.firm)) {
      fail("firm_need", "firm_need_unverified", "preflight");
      return result([]);
    }
    room.members["m" + i] = {
      from: trip.from,
      until: trip.until,
      budgetMinor: trip.budgetMinor,
      targetMinor: trip.targetMinor,
    };
  }
  const evidence = new Map<string, Venue>(),
    plans: Plan[] = [];
  const options = new Map<string, Omit<Suggestion, "costIncomplete">>();
  const quotes = new Map<string, Cost[]>();
  const best = () => {
    if (costs) costs.length = 0;
    const seen = new Set<string>();
    const selected: Plan[] = [];
    const approved: Suggestion[] = shortlist(
      room,
      evidence,
      now,
      plans,
      depth,
    ).flatMap(({ id, costIncomplete }) => {
      const option = options.get(id)!;
      const key = JSON.stringify(
        [option, ...(option.onward ?? [])].map((s) => s.url).sort(),
      );
      if (seen.has(key)) return [];
      seen.add(key);
      selected.push(plans.find((p) => p.id === id)!);
      costs?.push(quotes.get(id)!);
      return [{ ...option, costIncomplete }];
    });
    if (
      approved.length >= 2 &&
      approved[0]!.costIncomplete === approved[1]!.costIncomplete
    ) {
      const comparison = travelComparison(selected[0]!, selected[1]!);
      if (comparison) approved[0]!.comparison = comparison;
    }
    return approved;
  };
  const today = localDay(zone, now);
  // Same-day runs must leave time to depart after publication. Reject local
  // clock changes until the UI can disambiguate them.
  try {
    if (day < today) {
      fail("invalid_input", "past_date", "preflight");
      return result([]);
    }
    if (elapsed(day, zone, 1440) !== 1440) {
      fail("invalid_input", "clock_change", "preflight");
      return result([]);
    }
  } catch {
    fail("invalid_input", "clock_change", "preflight");
    return result([]);
  }
  const instant =
    Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(zone);
  const localNow = day === today ? instant.hour * 60 + instant.minute + 1 : 0;
  // Share identical directed legs only within this revision. Each lookup
  // still passes the consent check in roundTrip, even on cache hits.
  const bounded = (measure: (typeof providers)[0]): typeof measure => {
    const cache = new Map<string, ReturnType<typeof measure>>();
    return async (a, b, mode) => {
      const key = JSON.stringify([mode, a.lat, a.lon, b.lat, b.lon]);
      const cached = cache.get(key);
      if (cached) return cached;
      if (cache.size >= 32) return { status: "quota" };
      await pause();
      if (!(await current())) return { status: "unavailable" };
      const result = measure(a, b, mode);
      cache.set(key, result);
      return result;
    };
  };
  const services: typeof providers = [
    bounded(providers[0]),
    bounded(providers[1]),
  ];
  const idea = parseProposal(input.proposal);
  const pool: Listing[] = [];
  let proposalMiss = 0,
    accessMiss = 0,
    staleMiss = 0;
  for (const item of listings) {
    const matched = matchProposal(item, idea);
    if (!matched) {
      proposalMiss++;
      continue;
    }
    if (!supportsAccess(input, matched)) {
      accessMiss++;
      continue;
    }
    if (!(matched.checked <= now && now - matched.checked <= 15 * 60000)) {
      staleMiss++;
      continue;
    }
    if (pool.length < depth) pool.push(matched);
  }
  if (!pool.length) {
    if (!listings.length) fail("no_candidates", "no_venues", "filter");
    else if (proposalMiss === listings.length)
      fail("no_candidates", "proposal_mismatch", "filter");
    else if (accessMiss)
      fail("no_feasible_plan", "access_requirements", "filter");
    else if (staleMiss) fail("no_candidates", "stale_evidence", "filter");
    else fail("no_candidates", "no_eligible_venues", "filter");
    return result([]);
  }
  const requested = place.stops ?? 1;
  let budgetFailures = 0,
    scheduleFailures = 0,
    routeFailures = 0,
    lastRouteFailure: DiagnosticDetail | undefined;
  // Prefer the requested length. Fall back to shorter itineraries only
  // when none fit every member, including the last leg home.
  for (let size = Math.min(requested, pool.length); size > 0; size--) {
    const candidates = pool.map((_, i) =>
      [...pool.slice(i), ...pool.slice(0, i)].slice(0, size),
    );
    if (pool.length === 3 && size > 1)
      candidates.push(...candidates.map((items) => [...items].reverse()));
    if (pool.length > 3 && size > 1) {
      // Cover every starting point, then try non-adjacent combinations before
      // falling back to shorter trips. Shared leg cache still bounds routing.
      const seen = new Set(
        candidates.map((path) => path.map((x) => x.url).join("|")),
      );
      const extend = (path: Listing[]) => {
        if (path.length === size) {
          const key = path.map((x) => x.url).join("|");
          if (!seen.has(key) && canSchedule(input, path)) {
            seen.add(key);
            candidates.push(path);
          }
          return;
        }
        for (const x of pool) if (!path.includes(x)) extend([...path, x]);
      };
      extend([]);
    }
    for (const [index, items] of candidates.entries()) {
      if (plans.length >= 24) break;
      const fit = screen(input, items);
      if (fit === "budget") {
        budgetFailures++;
        continue;
      }
      if (fit === "schedule") {
        scheduleFailures++;
        continue;
      }
      if (fit === "access") continue;
      const id = "p" + size + "_" + index;
      const journeys: Plan["journeys"] = {};
      const privateCosts: Cost[] = [];
      const admissions = items.reduce(
        (sum, x) => sum + (x.free ? 0 : (x.paidMinor ?? NaN)),
        0,
      );
      for (const [i, answer] of answers.entries()) {
        const { travel, interest } = answer.trip!;
        const { mode, lat, lon } = travel!;
        const fare = fareBound(travel);
        if (!(await current())) {
          fail("cancelled", "stale_revision", "routing");
          return result([]);
        }
        if (diagnostic) diagnostic.routes = (diagnostic.routes ?? 0) + 1;
        const route = await roundTrip(
          { lat, lon },
          items,
          mode,
          services,
          current,
          true,
        );
        if (route.status === "quota" || route.status === "configuration") {
          const approved = best();
          if (!approved.length)
            fail("provider", providerDetail(route.status), "routing");
          return result(approved);
        }
        if (route.status !== "ok") {
          if (!(await current())) {
            fail("cancelled", "stale_revision", "routing");
            return result([]);
          }
          routeFailures++;
          lastRouteFailure = providerDetail(route.status);
          break;
        }
        const total =
          fare !== undefined
            ? fare * route.legs.length
            : travel?.rate
              ? meteredEstimate(route.legs, travel.rate)
              : null;
        privateCosts.push({
          travelMinor: Number.isSafeInteger(total) ? total : null,
          admissionMinor: Number.isSafeInteger(admissions) ? admissions : null,
          estimated: fare === undefined && !!travel?.rate,
          ...(travel?.maxFareMinor !== undefined ? { ceiling: true } : {}),
        });
        const legs = route.legs.map(({ minutes }) => ({
          minutes,
          fare: fare === undefined ? null : { currency, minor: fare },
        }));
        journeys["m" + i] = {
          legs,
          requirementsMet: true,
          fit:
            interest === "any" ||
            items.some((item) => item.activity === interest)
              ? 100
              : 0,
        };
      }
      if (Object.keys(journeys).length !== answers.length) continue;
      const legMinutes = (key: string, j: number) =>
        journeys[key]!.legs[j]!.minutes;
      const depart = Math.max(
        ...answers.map(
          ({ trip }, i) =>
            Math.max(trip!.from, localNow) + legMinutes("m" + i, 0),
        ),
      );
      const betweenTravel = items.map((_, j) =>
        j === 0
          ? 0
          : Math.max(...answers.map((_, i) => legMinutes("m" + i, j))),
      );
      const returnEnd = Math.min(
        ...answers.map(
          ({ trip }, i) => trip!.until - legMinutes("m" + i, items.length),
        ),
      );
      const scheduled = allocateStops(items, depart, betweenTravel, returnEnd);
      if (!scheduled) {
        scheduleFailures++;
        continue;
      }
      const visits: Visit[] = [];
      const stops: Plan["stops"] = [];
      for (const [j, item] of items.entries()) {
        const venue = id + "_" + j;
        const start = scheduled.starts[j]!;
        const duration = scheduled.durations[j]!;
        const sessions = scheduled.sessions[j];
        evidence.set(venue, {
          day,
          revision,
          source: item.url,
          checked: item.checked,
          admission:
            item.paidMinor !== undefined
              ? { minor: item.paidMinor, currency }
              : item.free
                ? { minor: 0, currency }
                : null,
          hours: item.hours,
          ...(sessions ? { session: { start, duration } } : {}),
          ...(item.facts?.lastEntry !== undefined
            ? { lastEntry: item.facts.lastEntry }
            : {}),
        });
        stops.push({ venue, start, duration });
        visits.push({
          activity: item.activity,
          ...(item.about ? { about: item.about } : {}),
          point: { lat: item.lat, lon: item.lon },
          ...(item.activity === "beach" ? { beach: true } : {}),
          ...(item.facts
            ? {
                facts: sessions
                  ? {
                      ...item.facts,
                      sessions:
                        items.length > 1 ? sessions.slice(0, 1) : sessions,
                    }
                  : item.facts,
              }
            : {}),
          name: item.name,
          url: item.url,
          start,
          duration,
        });
      }
      if (visits.length !== items.length) {
        scheduleFailures++;
        continue;
      }
      quotes.set(id, privateCosts);
      plans.push({ id, revision, stops, journeys });
      options.set(id, {
        ...visits[0]!,
        ...(size > 1 ? { onward: visits.slice(1) } : {}),
      });
      if (
        size > 1 &&
        answers.length > 4 &&
        shortlist(room, evidence, now, plans).length >= 3
      )
        break;
    }
    const approved = best();
    if (approved.length) return result(approved);
  }
  if (routeFailures && routeFailures > budgetFailures + scheduleFailures)
    fail("provider", lastRouteFailure ?? "routing_failed", "routing");
  else if (budgetFailures && budgetFailures >= scheduleFailures)
    fail("no_feasible_plan", "budget", "filter");
  else if (scheduleFailures) fail("no_feasible_plan", "schedule", "filter");
  else fail("no_feasible_plan", "final_checks", "ranking");
  return result([]);
}
