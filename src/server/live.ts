import { z } from "zod";
import { location, point, type Location, type Point } from "./location.ts";

const agent =
  "HuddleDevelopment/0.1 (https://github.com/DammyCodes-all/huddle)";
const category = {
  museum: "entertainment.museum",
  park: "leisure.park",
  restaurant: "catering.restaurant",
  cafe: "catering.cafe",
  cinema: "entertainment.cinema",
};
export type Activity = keyof typeof category | "landmark";
export type Place = Point & {
  name: string;
  source: string;
  provider: "Geoapify" | "Wikipedia";
  checked: number;
};
type Failure = {
  status: "quota" | "unavailable" | "configuration" | "invalid" | "empty";
};
type Result<T> = Failure | { status: "ok"; value: T };
const label = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^<>\x00-\x1f]+$/);
const city = z.object({
  name: label,
  country_code: z.string(),
  timezone: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  feature_code: z.string().startsWith("PPL"),
});
const wiki = point.extend({ pageid: z.int().positive(), title: label });
const poi = point.extend({
  name: label,
  country_code: z.string(),
  categories: z.array(z.string()),
  place_id: z.string().min(1).max(512),
});
const route = z.object({
  time: z.number().positive().max(86400),
  distance: z.number().nonnegative(),
});

async function read<T>(
  url: URL,
  request: typeof fetch,
  schema: z.ZodType<T>,
): Promise<Result<T>> {
  try {
    const res = await request(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
      headers: { "User-Agent": agent, Accept: "application/json" },
    });
    if (res.status === 429) return { status: "quota" };
    if ([401, 403].includes(res.status)) return { status: "configuration" };
    if (!res.ok) return { status: "unavailable" };
    const parsed = schema.safeParse(await res.json());
    return parsed.success
      ? { status: "ok", value: parsed.data }
      : { status: "invalid" };
  } catch {
    return { status: "unavailable" };
  }
}

// Development only. Search explicitly submitted city names, never participant origins.
export async function cities(
  query: string,
  country: string,
  request: typeof fetch = fetch,
): Promise<Result<Location[]>> {
  if (
    !/^[\p{L}\p{M} .’'-]{2,80}$/u.test(query.trim()) ||
    !/^[A-Z]{2}$/.test(country)
  )
    return { status: "invalid" };
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({
    name: query.trim(),
    countryCode: country,
    count: "10",
    language: "en",
    format: "json",
  }).toString();
  const result = await read(
    url,
    request,
    z.object({ results: z.array(z.unknown()).max(10).optional() }),
  );
  if (result.status !== "ok") return result;
  const value: Location[] = [];
  for (const row of result.value.results ?? []) {
    const match = city.safeParse(row).data;
    if (!match || match.country_code !== country) continue;
    const place = location.safeParse({
      city: match.name,
      country,
      zone: match.timezone,
      lat: match.latitude,
      lon: match.longitude,
    }).data;
    if (place) value.push(place);
  }
  return value.length ? { status: "ok", value } : { status: "empty" };
}
function nearby(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h)) <= 5000;
}
export async function places(
  center: Location,
  activity: Activity,
  key?: string,
  request: typeof fetch = fetch,
): Promise<Result<Place[]>> {
  const found: Place[] = [];
  const checked = Date.now();
  if (activity === "landmark") {
    // A geotagged article is only a lead. Exclude unrelated subjects and historical events.
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query",
      list: "geosearch",
      gscoord: center.lat + "|" + center.lon,
      gsradius: "5000",
      gslimit: "50",
      format: "json",
    }).toString();
    const res = await read(
      url,
      request,
      z.object({
        query: z.object({ geosearch: z.array(z.unknown()).max(50) }),
      }),
    );
    if (res.status !== "ok") return res;
    for (const row of res.value.query.geosearch) {
      const hit = wiki.safeParse(row).data;
      if (
        !hit ||
        !nearby(center, hit) ||
        !/\b(museum|park|gallery|gardens?|monument|palace|theatre|memorial|castle|cathedral|temple|mosque|shrine|aquarium|zoo)\b/i.test(
          hit.title,
        )
      )
        continue;
      found.push({
        lat: hit.lat,
        lon: hit.lon,
        name: hit.title,
        provider: "Wikipedia",
        source: "https://en.wikipedia.org/?curid=" + hit.pageid,
        checked,
      });
    }
  } else {
    if (!key) return { status: "configuration" };
    const url = new URL("https://api.geoapify.com/v2/places");
    url.search = new URLSearchParams({
      categories: category[activity],
      filter: "circle:" + center.lon + "," + center.lat + ",5000",
      bias: "proximity:" + center.lon + "," + center.lat,
      limit: "10",
      apiKey: key,
    }).toString();
    const res = await read(
      url,
      request,
      z.object({
        features: z.array(z.object({ properties: z.unknown() })).max(10),
      }),
    );
    if (res.status !== "ok") return res;
    for (const feature of res.value.features) {
      const hit = poi.safeParse(feature.properties).data;
      if (
        !hit ||
        hit.country_code.toUpperCase() !== center.country ||
        !nearby(center, hit) ||
        !hit.categories.includes(category[activity])
      )
        continue;
      found.push({
        lat: hit.lat,
        lon: hit.lon,
        name: hit.name,
        provider: "Geoapify",
        source:
          "https://www.geoapify.com/places-api/#" +
          encodeURIComponent(hit.place_id),
        checked,
      });
    }
  }
  const value = [...new Map(found.map((p) => [p.source, p])).values()].slice(
    0,
    10,
  );
  return value.length ? { status: "ok", value } : { status: "empty" };
}

// Pass two public points only. Driving time never implies an affordable fare.
export async function journey(
  from: Point,
  to: Point,
  mode: "walk" | "drive",
  key?: string,
  request: typeof fetch = fetch,
): Promise<Result<{ minutes: number; fare: null; meters: number }>> {
  if (!key) return { status: "configuration" };
  if (!point.safeParse(from).success || !point.safeParse(to).success)
    return { status: "invalid" };
  const url = new URL("https://api.geoapify.com/v1/routing");
  url.search = new URLSearchParams({
    waypoints: from.lat + "," + from.lon + "|" + to.lat + "," + to.lon,
    mode,
    apiKey: key,
  }).toString();
  const res = await read(
    url,
    request,
    z.object({ features: z.array(z.object({ properties: route })).max(5) }),
  );
  if (res.status !== "ok") return res;
  const leg = res.value.features[0]?.properties;
  return leg
    ? {
        status: "ok",
        value: {
          minutes: Math.ceil(leg.time / 60),
          meters: leg.distance,
          fare: null,
        },
      }
    : { status: "empty" };
}
