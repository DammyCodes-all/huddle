import { elapsed, localDay, location } from "./location.ts";
import { z } from "zod";

// Private server inputs only. The planner can select IDs from a trusted pool.
// Times are local wall minutes. All costs use the outing currency’s minor units.
const id = z.string().regex(/^[a-z0-9_-]{1,64}$/);
const minute = z.int().min(0).max(1440);
const price = z
  .strictObject({
    currency: z.string().length(3),
    minor: z.int().nonnegative(),
  })
  .nullable();
const leg = z.strictObject({ minutes: minute, fare: price });
const plan = z.strictObject({
  id,
  revision: id,
  stops: z
    .array(
      z.strictObject({ venue: id, start: minute, duration: minute.min(1) }),
    )
    .min(1)
    .max(3),
  journeys: z.record(
    id,
    z.strictObject({
      legs: z.array(leg).min(2).max(4),
      requirementsMet: z.literal(true),
      fit: z.int().min(0).max(100),
    }),
  ),
});
export type Plan = z.infer<typeof plan>;
const venueEvidence = z.strictObject({
  revision: id,
  source: z.url({ protocol: /^https$/ }),
  checked: z.int().nonnegative(),
  admission: price,
  day: z.iso.date(),
  hours: z.tuple([minute, minute]).nullable(),
  lastEntry: minute.optional(),
  session: z
    .strictObject({ start: minute, duration: minute.min(1) })
    .optional(),
});
export type Venue = z.infer<typeof venueEvidence>;
const group = z.strictObject({
  revision: id,
  day: z.iso.date(),
  place: location,
  members: z.record(
    id,
    z.strictObject({
      from: minute,
      until: minute,
      targetMinor: z.int().nonnegative().optional(),
      budgetMinor: z.union([z.int().nonnegative(), z.literal("flexible")]),
    }),
  ),
});
export type Group = z.input<typeof group>;

function evaluate(
  candidate: Plan,
  room: Group,
  evidence: ReadonlyMap<string, Venue>,
  now: number,
) {
  const people = Object.entries(room.members);
  const { stops, journeys } = candidate;
  if (
    candidate.revision !== room.revision ||
    Object.keys(journeys).length !== people.length
  )
    return;
  const place = location.parse(room.place);
  if (!place) return;
  const at = (minute: number) => elapsed(room.day, place.zone, minute);
  const schedule = [];
  let admission = 0,
    gap = false;
  for (const stop of stops) {
    const venue = venueEvidence.safeParse(evidence.get(stop.venue)).data;
    if (
      !venue?.hours ||
      venue.revision !== room.revision ||
      venue.day !== room.day ||
      venue.checked > now ||
      now - venue.checked > 15 * 60_000
    )
      return;
    const start = at(stop.start);
    const end = start + stop.duration;
    if (
      (venue.session &&
        (stop.start !== venue.session.start ||
          stop.duration !== venue.session.duration)) ||
      start < at(venue.hours[0]) ||
      end > at(venue.hours[1]) ||
      (venue.lastEntry !== undefined && stop.start > venue.lastEntry)
    )
      return;
    schedule.push({ start, end });
    if (venue.admission === null) gap = true;
    else if (venue.admission.currency !== place.currency) return;
    else admission += venue.admission.minor;
  }
  let missing = false,
    longest = 0,
    travel = 0,
    pressure = 0,
    missedTargets = 0,
    worstFit = 100,
    fit = 0;
  for (const [key, person] of people) {
    const journey = journeys[key];
    if (
      !Object.hasOwn(journeys, key) ||
      !journey ||
      journey.legs.length !== stops.length + 1
    )
      return;
    let time = at(person.from),
      cost = admission,
      unknown = gap,
      minutes = 0;
    for (const [i, leg] of journey.legs.entries()) {
      minutes += leg.minutes;
      time += leg.minutes;
      if (leg.fare === null) unknown = true;
      else if (leg.fare.currency !== place.currency) return;
      else cost += leg.fare.minor;
      const stop = schedule[i];
      if (stop) {
        if (time > stop.start) return;
        time = stop.end;
      }
    }
    if (time > at(person.until) || !Number.isSafeInteger(cost)) return;
    if (person.budgetMinor !== "flexible") {
      const cap = person.budgetMinor;
      if (unknown || !Number.isSafeInteger(cap) || cost > cap) return;
      pressure = Math.max(pressure, cap === 0 ? 0 : cost / cap);
    }
    // A rough target can break an otherwise equal tie, never rule out a plan.
    if (
      person.targetMinor !== undefined &&
      (unknown || cost > person.targetMinor)
    )
      missedTargets++;
    if (unknown) missing = true;
    longest = Math.max(longest, minutes);
    travel += minutes;
    worstFit = Math.min(worstFit, journey.fit);
    fit += journey.fit;
  }
  return {
    id: candidate.id,
    missing,
    longest,
    pressure,
    missedTargets,
    worstFit,
    travel,
    fit,
  };
}

// Experimental order. Totals compare averages because the roster is fixed.
// Never expose participant data, rejection reasons or scores to the planner.
export function shortlist(
  room: Group,
  evidence: ReadonlyMap<string, Venue>,
  now: number,
  pool: readonly Plan[],
  depth = 3,
) {
  const parsed = group.safeParse(room);
  if (
    !parsed.success ||
    !parsed.data.place ||
    !Number.isSafeInteger(now) ||
    now < 0 ||
    now > 8640000000000000 ||
    room.day < localDay(parsed.data.place.zone, now) ||
    pool.length > 24
  )
    return [];
  const count = Object.keys(room.members).length;
  if (count < 2 || count > 12) return [];
  const seen = new Set<string>();
  const approved = [];
  for (const input of pool) {
    const candidate = plan.safeParse(input).data;
    if (!candidate) continue;
    if (seen.has(candidate.id)) return [];
    seen.add(candidate.id);
    try {
      const score = evaluate(candidate, room, evidence, now);
      if (score) approved.push(score);
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      // The local time falls in a clock transition.
    }
  }
  return approved
    .sort(
      (a, b) =>
        Number(a.missing) - Number(b.missing) ||
        a.longest - b.longest ||
        a.pressure - b.pressure ||
        b.worstFit - a.worstFit ||
        a.travel - b.travel ||
        b.fit - a.fit ||
        a.missedTargets - b.missedTargets ||
        a.id.localeCompare(b.id),
    )
    .slice(0, Math.min(depth, 10))
    .map(({ id, missing }) => ({ id, costIncomplete: missing }));
}

// Only compare the two published choices. Suppress comparisons in small rooms.
// Never send journey times, identities, budget pressure or rejected candidates.
export function travelComparison(winner: Plan, alternative: Plan) {
  const totals = (plan: Plan) =>
    Object.values(plan.journeys).map((person) =>
      person.legs.reduce((sum, leg) => sum + leg.minutes, 0),
    );
  const a = totals(winner),
    b = totals(alternative);
  if (a.length < 4 || a.length !== b.length || Math.max(...a) >= Math.max(...b))
    return;
  const sum = (values: number[]) =>
    values.reduce((total, value) => total + value, 0);
  return sum(a) > sum(b) ? ("tradeoff" as const) : ("shorter" as const);
}
