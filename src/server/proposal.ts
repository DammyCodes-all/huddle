import type { Category } from "./live.ts";

type Activity = { category: Category; hours?: [number, number] };
const activities = new Map<string, Activity>();
function register(
  category: Category,
  labels: string[],
  hours?: [number, number],
) {
  for (const label of labels) activities.set(label, { category, hours });
}
register("beach", [
  "beach",
  "beach day",
  "beach outing",
  "beach trip",
  "day at the beach",
  "trip to the beach",
  "go to the beach",
  "beach hangout",
  "beach picnic",
  "beaches",
]);
register("swim", [
  "swimming",
  "swim",
  "pool day",
  "pool day pass",
  "go swimming",
]);
register("concert", ["concert", "live concert", "live music"]);
register("bowling", ["bowling", "go bowling", "bowling night"]);
register("arcade", ["arcade", "arcade games", "arcade night"]);
register("gallery", ["art gallery", "gallery", "gallery visit"]);
register("waterpark", ["water park", "waterpark"]);
register("themepark", ["theme park", "amusement park"]);
register("zoo", ["zoo", "zoo visit"]);
register("aquarium", ["aquarium"]);
register("golf", ["mini golf", "miniature golf"]);
register("escape", ["escape room", "escape game"]);
register("mall", ["mall", "shopping mall", "mall trip"]);
register("park", ["park", "picnic", "park picnic", "picnic in the park"]);
register("cinema", ["cinema", "movie", "movies", "film"]);
register("cinema", ["movie night"], [18 * 60, 24 * 60]);
register("museum", ["museum", "museum visit"]);
register("cafe", ["coffee", "coffee shop", "café", "cafe", "tea"]);
register("restaurant", ["meal", "restaurant", "eat out"]);
register("restaurant", ["breakfast"], [6 * 60, 11 * 60]);
register("restaurant", ["brunch"], [10 * 60, 14 * 60]);
register("restaurant", ["lunch"], [12 * 60, 16 * 60]);
register("restaurant", ["dinner"], [17 * 60, 24 * 60]);

function normalize(text: string) {
  return text.normalize("NFC").trim().toLowerCase().replace(/\s+/gu, " ");
}

// Unknown phrases stay intact as exact venue names. Never discard qualifiers
// or turn an unrecognised request into open discovery.
export function parseProposal(title?: string) {
  if (title === undefined) return undefined;
  const text = normalize(title);
  const cleanLabel = (value: string) =>
    value
      .replace(/^(?:let['’]s |lets )/u, "")
      .replace(/^(?:a|an) /u, "")
      .replace(/[!?]+$/u, "");
  const at = activities.has(cleanLabel(text)) ? -1 : text.indexOf(" at ");
  const label = at < 0 ? text : text.slice(0, at);
  // These are alternatives for a one-place room, never an implied itinerary.
  // Do not split a named business or discard a qualifier after "at".
  const pair = at < 0 ? cleanLabel(label).split(/ (?:and|or|&) /) : [];
  const alternatives = pair.map((x) =>
    x === "food"
      ? ("restaurant" as const)
      : activities.get(cleanLabel(x))?.category,
  );
  const mixed =
    alternatives.length === 2 &&
    alternatives.includes("beach") &&
    alternatives.includes("restaurant")
      ? (["beach", "restaurant"] as Category[])
      : undefined;
  const subject = cleanLabel(label);
  // Retain unfamiliar event subjects for local matching only. Do not send
  // the proposal text to a provider or accept a generic venue as the event.
  const eventName =
    /^[\p{L}\p{N}][\p{L}\p{N} ’'-]{0,55} (workshop|class|tour|lesson|festival|concert|performance|session)$/u.test(
      subject,
    ) && !activities.has(subject)
      ? subject
      : undefined;
  const activity = eventName
    ? { category: "event" as const }
    : activities.get(subject);
  const venue = mixed
    ? undefined
    : !activity
      ? text
      : at < 0
        ? undefined
        : text.slice(at + 4);
  return {
    ...activity,
    eventName,
    named: !!venue,
    mixed,
    accepts(name: string) {
      return venue === undefined || normalize(name) === venue;
    },
  };
}
