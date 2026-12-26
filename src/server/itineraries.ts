import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";
import { type Group, type Plan, type Venue, shortlist } from "./discovery.ts";
import { point, location, localDay, elapsed } from "./location.ts";
import { nearby, places, read, type Category, type Place } from "./live.ts";
import { routing, roundTrip } from "./travel.ts";
import type { Doc } from "../../convex/_generated/dataModel.js";

type Destination = NonNullable<Doc<"rooms">["destination"]>;
type Answer = Doc<"privateReplies">["answer"];
export type Input = {
  destination: Destination;
  answers: Answer[];
  revision: string;
};
export type Suggestion = {
  name: string;
  url: string;
  start: number;
  duration: number;
  costIncomplete: boolean;
};
type Listing = {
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
          opening_hours: z.string().optional(),
          place_id: z.string(),
          datasource: z.object({
            raw: z.object({
              osm_id: z.union([z.string(), z.number()]),
              osm_type: z.string(),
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

// Accept one unambiguous interval for the selected weekday. Reject the
// entire expression on holidays, seasonal rules or unsupported syntax.
export function regularHours(
  value: string,
  day?: string,
): [number, number] | null {
  if (value === "24/7") return [0, 1440];
  // Dated overrides may only narrow ordinary hours. Never reopen a closed
  // weekday or guess the priority of overlapping exceptions.
  const weekly: string[] = [];
  let special: [number, number] | null = null;
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  for (const clause of value.split(/; */)) {
    const override =
      /^(?:(\d{4}) )?([A-Z][a-z]{2}) (\d{2})(?:-(\d{2}))? (off|\d{2}:\d{2}-\d{2}:\d{2})$/.exec(
        clause,
      );
    if (!override) {
      weekly.push(clause);
      continue;
    }
    if (!day || !weekly.length) return null;
    const date = Temporal.PlainDate.from(day);
    const month = months.indexOf(override[2]!) + 1;
    const first = Number(override[3]),
      last = Number(override[4] ?? override[3]);
    if (
      !month ||
      first < 1 ||
      last < first ||
      last >
        Temporal.PlainYearMonth.from({
          year: Number(override[1] ?? 2000),
          month,
        }).daysInMonth
    )
      return null;
    if (
      (override[1] && Number(override[1]) !== date.year) ||
      month !== date.month ||
      date.day < first ||
      date.day > last
    )
      continue;
    if (special || override[5] === "off") return null;
    special = regularHours(override[5]!);
    if (!special) return null;
  }
  if (weekly.length === 1 && weekly[0] === "24/7") return special ?? [0, 1440];
  const weekdays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  const target = day ? Temporal.PlainDate.from(day).dayOfWeek - 1 : 0;
  let result: [number, number] | null = null;
  let matched = false;
  for (const rule of weekly) {
    const match =
      /^(?:([A-Z][a-z])(?:-([A-Z][a-z]))? )?(off|([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d))$/.exec(
        rule,
      );
    if (!match) return null;
    const first = weekdays.indexOf(match[1] ?? "Mo"),
      last = weekdays.indexOf(match[2] ?? match[1] ?? "Su");
    if (first < 0 || last < 0 || (!day && (first !== 0 || last !== 6)))
      return null;
    if ((target - first + 7) % 7 > (last - first + 7) % 7) continue;
    if (matched) return null;
    matched = true;
    if (match[3] === "off") continue;
    const open = Number(match[4]) * 60 + Number(match[5]),
      close = Number(match[6]) * 60 + Number(match[7]);
    if (close <= open) return null;
    result = [open, close];
  }
  if (result && special) {
    const open = Math.max(result[0], special[0]),
      close = Math.min(result[1], special[1]);
    return open < close ? [open, close] : null;
  }
  return result;
}
async function inspect(
  hit: Place,
  destination: Destination,
  activity: Category,
  key: string,
  request: typeof fetch,
) {
  const id = decodeURIComponent(new URL(hit.source).hash.slice(1));
  const url = new URL("https://api.geoapify.com/v2/place-details");
  url.search = new URLSearchParams({
    id,
    features: "details",
    apiKey: key,
  }).toString();
  const res = await read(url, request, details);
  if (res.status !== "ok")
    return res.status === "invalid" || res.status === "empty" ? null : "stop";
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
  const hours = regularHours(
    raw.opening_hours ?? props.opening_hours ?? "",
    destination.day,
  );
  if (!hours) return null;
  return {
    name: hit.name,
    lat: hit.lat,
    lon: hit.lon,
    activity,
    hours,
    checked: hit.checked,
    url: "https://www.openstreetmap.org/" + kind + "/" + raw.osm_id,
    free:
      raw.fee === "no" &&
      raw.charge === undefined &&
      raw["charge:conditional"] === undefined &&
      raw["fee:conditional"] === undefined &&
      ["park", "museum"].includes(activity),
  };
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 300));
export async function discover(
  input: Input,
  env: Record<string, string | undefined>,
  current: () => Promise<boolean>,
  request: typeof fetch = fetch,
) {
  const place = location.parse(input.destination);
  const key = env.GEOAPIFY_API_KEY;
  if (
    !place ||
    !key ||
    place.currency !== input.destination.currency ||
    place.digits !== input.destination.digits ||
    input.destination.day < localDay(place.zone, Date.now())
  )
    return [];
  const votes = new Map<Category, number>();
  for (const { trip, details } of input.answers) {
    if (
      !trip?.travel?.consent ||
      trip.currency !== place.currency ||
      Object.values(details ?? {}).some((item) => item?.firm)
    )
      return [];
    votes.set(trip.interest, (votes.get(trip.interest) ?? 0) + 1);
  }
  // At most 32 directed requests per routing service for a room.
  const limit = input.answers.length > 8 ? 1 : 2;
  const listings: Listing[] = [];
  const seen = new Set<string>();
  const activities = [...votes]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 2);
  for (const [activity] of activities) {
    if (listings.length >= limit) break;
    if (!(await current())) return [];
    const hits = await places(place, activity, key, request);
    if (hits.status === "empty") continue;
    if (hits.status !== "ok") return [];
    for (const hit of hits.value.slice(0, 4)) {
      await pause();
      if (!(await current())) return [];
      const item = await inspect(
        hit,
        input.destination,
        activity,
        key,
        request,
      );
      if (item === "stop") return [];
      if (!item || seen.has(item.url)) continue;
      if (
        input.answers.some(
          ({ trip }) =>
            trip &&
            ((trip.budgetMinor !== "flexible" &&
              (!item.free || trip.travel?.mode !== "walk")) ||
              Math.max(item.hours[0], trip.from) + 60 >
                Math.min(item.hours[1], trip.until)),
        )
      )
        continue;
      seen.add(item.url);
      listings.push(item);
      if (listings.length >= limit || activities.length === 2) break;
    }
  }
  return evaluateListings(input, listings, current, routing(env, request));
}

export async function evaluateListings(
  input: Input,
  listings: Listing[],
  current: () => Promise<boolean>,
  providers: Parameters<typeof roundTrip>[3],
  now = Date.now(),
) {
  const { destination: place, revision, answers } = input;
  const { day, currency, zone } = place;
  const checked = location.parse(place);
  if (
    !checked ||
    checked.currency !== currency ||
    checked.digits !== place.digits ||
    answers.length < 2 ||
    answers.length > 12
  )
    return [];
  const room: Group = { place, day, revision, members: {} };
  for (const [i, { trip, details }] of answers.entries()) {
    if (
      !trip?.travel?.consent ||
      trip.currency !== currency ||
      Object.values(details ?? {}).some((x) => x?.firm)
    )
      return [];
    room.members["m" + i] = {
      from: trip.from,
      until: trip.until,
      budgetMinor: trip.budgetMinor,
    };
  }
  const evidence = new Map<string, Venue>(),
    plans: Plan[] = [];
  const options = new Map<string, Omit<Suggestion, "costIncomplete">>();
  const today = localDay(zone, now);
  // Same-day runs must leave time to depart after publication. Reject local
  // clock changes until the UI can disambiguate them.
  if (day < today || elapsed(day, zone, 1440) !== 1440) return [];
  const instant =
    Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(zone);
  const localNow = day === today ? instant.hour * 60 + instant.minute + 15 : 0;
  for (const [index, item] of listings.slice(0, 2).entries()) {
    if (item.checked > now || now - item.checked > 15 * 60_000) continue;
    const id = "p" + index;
    const journeys: Plan["journeys"] = {};
    let earliest = item.hours[0];
    for (const [i, answer] of answers.entries()) {
      const { travel, from, interest, budgetMinor } = answer.trip!;
      const { mode, lat, lon } = travel!;
      if (budgetMinor !== "flexible" && (!item.free || mode !== "walk")) break;
      await pause();
      if (!(await current())) return [];
      const route = await roundTrip(
        { lat, lon },
        [item],
        mode,
        providers,
        current,
      );
      if (route.status !== "ok") return [];
      const legs = route.legs.map(({ minutes }) => ({
        minutes,
        fare: mode === "walk" ? { currency, minor: 0 } : null,
      }));
      earliest = Math.max(
        earliest,
        Math.max(from, localNow) + legs[0]!.minutes,
      );
      journeys["m" + i] = {
        legs,
        requirementsMet: true,
        fit: interest === item.activity ? 100 : 0,
      };
    }
    if (Object.keys(journeys).length !== answers.length) continue;
    const start = Math.ceil(earliest / 15) * 15,
      duration = 60;
    evidence.set(id, {
      day,
      revision,
      source: item.url,
      checked: item.checked,
      admission: item.free ? { minor: 0, currency } : null,
      hours: item.hours,
    });
    plans.push({
      id,
      revision,
      stops: [{ venue: id, start, duration }],
      journeys,
    });
    options.set(id, { name: item.name, url: item.url, start, duration });
  }
  return shortlist(room, evidence, now, plans).map(
    ({ id, costIncomplete }) => ({ ...options.get(id)!, costIncomplete }),
  );
}
