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
  const at = text.indexOf(" at ");
  const label = at < 0 ? text : text.slice(0, at);
  const activity = activities.get(label.replace(/^(?:a|an) /u, ""));
  const venue = !activity ? text : at < 0 ? undefined : text.slice(at + 4);
  return {
    ...activity,
    accepts(name: string) {
      return venue === undefined || normalize(name) === venue;
    },
  };
}
