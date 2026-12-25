import { z } from "zod";

// Private server inputs only. The planner can select IDs from a trusted pool.
// Times are minutes from midnight in Africa/Lagos. Money is integer kobo.
const id = z.string().regex(/^[a-z0-9_-]{1,64}$/);
const minute = z.int().min(0).max(1440);
const price = z.int().nonnegative().nullable();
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
export type Venue = {
  name: string;
  source: string;
  checked: string;
  // Reviewed standard adult admission only. No ticketed events or optional extras.
  admission: number | null;
  hours: Partial<Record<number, readonly [number, number]>>;
};
const group = z.strictObject({
  revision: id,
  day: z.iso.date(),
  today: z.iso.date(),
  members: z.record(
    id,
    z.strictObject({
      from: minute,
      until: minute,
      budgetNaira: z.union([z.int().nonnegative(), z.literal("flexible")]),
    }),
  ),
});
export type Group = z.infer<typeof group>;

function evaluate(
  candidate: Plan,
  room: Group,
  catalogue: ReadonlyMap<string, Venue>,
) {
  const people = Object.entries(room.members);
  const { stops, journeys } = candidate;
  if (
    candidate.revision !== room.revision ||
    Object.keys(journeys).length !== people.length
  )
    return;
  const weekday = new Date(room.day).getUTCDay();
  let admission = 0,
    gap = false;
  for (const stop of stops) {
    const venue = catalogue.get(stop.venue);
    const hours = venue?.hours[weekday];
    if (
      !venue ||
      !hours ||
      !venue.source.startsWith("https://") ||
      !z.iso.date().safeParse(venue.checked).success ||
      venue.checked > room.today ||
      Date.parse(room.day) - Date.parse(venue.checked) > 30 * 86400000 ||
      stop.start < hours[0] ||
      stop.start + stop.duration > hours[1]
    )
      return;
    if (venue.admission === null) gap = true;
    else if (!Number.isSafeInteger(venue.admission) || venue.admission < 0)
      return;
    else admission += venue.admission;
  }
  let missing = false,
    longest = 0,
    travel = 0,
    pressure = 0,
    worstFit = 100,
    fit = 0;
  for (const [key, person] of people) {
    const journey = journeys[key];
    if (!journey || journey.legs.length !== stops.length + 1) return;
    let time = person.from,
      cost = admission,
      unknown = gap,
      minutes = 0;
    for (const [i, leg] of journey.legs.entries()) {
      minutes += leg.minutes;
      time += leg.minutes;
      if (leg.fare === null) unknown = true;
      else cost += leg.fare;
      const stop = stops[i];
      if (stop) {
        if (time > stop.start) return;
        time = stop.start + stop.duration;
      }
    }
    if (time > person.until || !Number.isSafeInteger(cost)) return;
    if (person.budgetNaira !== "flexible") {
      const cap = person.budgetNaira * 100;
      if (unknown || !Number.isSafeInteger(cap) || cost > cap) return;
      pressure = Math.max(pressure, cap === 0 ? 0 : cost / cap);
    }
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
    worstFit,
    travel,
    fit,
  };
}

// Experimental order. Totals compare averages because the roster is fixed.
// Never expose participant data, rejection reasons or scores to the planner.
export function shortlist(
  room: Group,
  catalogue: ReadonlyMap<string, Venue>,
  pool: readonly Plan[],
) {
  const parsed = group.safeParse(room);
  if (!parsed.success || room.day < room.today || pool.length > 24) return [];
  const count = Object.keys(room.members).length;
  if (count < 2 || count > 12) return [];
  const seen = new Set<string>();
  const approved = [];
  for (const input of pool) {
    const candidate = plan.safeParse(input).data;
    if (!candidate) continue;
    if (seen.has(candidate.id)) return [];
    seen.add(candidate.id);
    const score = evaluate(candidate, room, catalogue);
    if (score) approved.push(score);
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
        a.id.localeCompare(b.id),
    )
    .slice(0, 3)
    .map(({ id, missing }) => ({ id, costIncomplete: missing }));
}
