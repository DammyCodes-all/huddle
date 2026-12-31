import type { Doc } from "../../convex/_generated/dataModel.js";
import { inspectListing } from "./itineraries.ts";
import { places, type Category } from "./live.ts";
import { location, localDay } from "./location.ts";
import { parseProposal } from "./proposal.ts";
import { siteReader } from "./venueSite.ts";

export async function browse(
  destination: NonNullable<Doc<"rooms">["destination"]>,
  proposal: string | undefined,
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
) {
  const city = location.parse(destination),
    key = env.GEOAPIFY_API_KEY;
  if (
    !key ||
    !city ||
    city.currency !== destination.currency ||
    city.digits !== destination.digits ||
    destination.day < localDay(city.zone, Date.now())
  )
    return [];
  const idea = parseProposal(proposal);
  const categories: Category[] =
    idea?.mixed ??
    (idea?.category
      ? [idea.category]
      : ["restaurant", "park", "cinema", "museum", "cafe"]);
  const check = siteReader(env.FIRECRAWL_API_KEY, request);
  const items: Doc<"explorations">["items"] = [];
  let remaining = 9;
  // Only public city coordinates and supported categories go to Places.
  for (const activity of categories) {
    const hits = await places(
      city,
      activity,
      key,
      request,
      idea?.category ? 10000 : 5000,
      0,
      idea?.named,
    );
    if (hits.status === "empty") continue;
    if (hits.status !== "ok") break;
    let count = 0;
    for (const hit of hits.value) {
      if (idea && !idea.accepts(hit.name)) continue;
      if (!remaining) return items;
      remaining--;
      let unverified: string | undefined;
      let evidence: (typeof items)[number]["facts"];
      let description: string | undefined;
      const item = await inspectListing(
        hit,
        destination,
        activity,
        key,
        request,
        check,
        (url, about, listing) => {
          evidence = listing.facts;
          unverified = url;
          description = about;
        },
        undefined,
        idea?.eventName,
      );
      if (item === "stop") return items;
      if (!item) {
        if (unverified && !items.some((x) => x.url === unverified)) {
          items.push({
            name: hit.name,
            url: unverified,
            ...(evidence ? { facts: evidence } : {}),
            ...(description ? { about: description } : {}),
            point: { lat: hit.lat, lon: hit.lon },
            checked: hit.checked,
            activity,
            siteHours: false,
            meal: false,
          });
          if (items.length === 6) return items;
          if (++count === 2 && !idea?.category) break;
        }
        continue;
      }
      if (items.some((x) => x.url === item.url)) continue;
      const opens = Math.max(item.hours[0], idea?.hours?.[0] ?? 0);
      const closes = Math.min(item.hours[1], idea?.hours?.[1] ?? 1440);
      if (closes - opens < (item.facts?.sessions ? 1 : 60)) continue;
      if (item.facts?.sessions) {
        item.facts.sessions = item.facts.sessions.filter(
          (s) =>
            s.start >= opens &&
            s.start + s.duration <= closes &&
            s.start <= (item.facts?.lastEntry ?? 1440),
        );
        if (!item.facts.sessions.length) continue;
      }
      const price = item.free ? 0 : item.paidMinor;
      items.push({
        name: item.name,
        url: item.url,
        ...(item.facts ? { facts: item.facts } : {}),
        ...(item.about ? { about: item.about } : {}),
        point: { lat: item.lat, lon: item.lon },
        checked: item.checked,
        activity,
        opens,
        closes,
        siteHours: !!item.facts?.siteHours,
        meal: !!item.facts?.mealTotal,
        ...(price === undefined ? {} : { price }),
      });
      if (items.length === 6) return items;
      if (++count === 2 && !idea?.category) break;
    }
  }
  return items;
}
