import { z } from "zod";
import { location, point, type Location, type Point } from "./location.ts";

const agent =
  "HuddleDevelopment/0.1 (https://github.com/DammyCodes-all/huddle)";
const category = {
  swim: "sport.swimming_pool",
  concert: "entertainment.culture.theatre",
  event: "entertainment.culture",
  beach: "beach",
  bowling: "entertainment.bowling_alley",
  arcade: "entertainment.amusement_arcade",
  gallery: "entertainment.culture.gallery",
  waterpark: "entertainment.water_park",
  themepark: "entertainment.theme_park",
  zoo: "entertainment.zoo",
  aquarium: "entertainment.aquarium",
  golf: "entertainment.miniature_golf",
  escape: "entertainment.escape_game",
  mall: "commercial.shopping_mall",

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
  hotel?: boolean;
};
type Failure = {
  status: "quota" | "unavailable" | "configuration" | "invalid" | "empty";
};
export type Result<T> = Failure | { status: "ok"; value: T };
const label = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[^<>\x00-\x1f]+$/);
const city = z.object({
  name: label,
  admin1: label.optional(),
  admin2: label.optional(),
  population: z.number().optional(),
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

export async function read<T>(
  url: URL,
  request: typeof fetch,
  schema: z.ZodType<T>,
  options: {
    headers?: Record<string, string>;
    body?: string;
    timeout?: number;
  } = {},
): Promise<Result<T>> {
  try {
    const res = await request(url, {
      cache: "no-store",
      redirect: "error",
      method: options.body ? "POST" : "GET",
      body: options.body,
      signal: AbortSignal.timeout(options.timeout ?? 7000),
      headers: {
        "User-Agent": agent,
        Accept: "application/json",
        ...options.headers,
      },
    });
    if (res.status === 429 || res.status === 402) return { status: "quota" };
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
type Candidate = {
  place: Location;
  region?: string;
  rank: number;
  population: number;
};
function normalized(name: string) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ state$/, "");
}
async function candidates(
  query: string,
  country: string,
  request: typeof fetch = fetch,
): Promise<Result<Candidate[]>> {
  const [name, region, ...extra] = query.split(",").map((s) => s.trim());
  if (
    !name ||
    extra.length ||
    (region !== undefined && !region) ||
    query.length > 80
  )
    return { status: "invalid" };

  if (!/^[\p{L}\p{M} .’'-]{2,80}$/u.test(name) || !/^[A-Z]{2}$/.test(country))
    return { status: "invalid" };
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.search = new URLSearchParams({
    name,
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
  const value: Candidate[] = [];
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
    if (!place) continue;
    if (
      region &&
      ![match.admin1, match.admin2].some(
        (s) => s && normalized(s) === normalized(region),
      )
    )
      continue;
    const exact = normalized(name) === normalized(match.name);
    const district =
      match.admin2 && normalized(match.admin2) === normalized(match.name);
    value.push({
      place,
      region: match.admin1,
      rank: (exact ? 2 : 0) + (district ? 1 : 0),
      population: match.population ?? 0,
    });
  }
  return value.length ? { status: "ok", value } : { status: "empty" };
}
// Keep all candidates for internal discovery probes.
export async function cities(
  query: string,
  country: string,
  request: typeof fetch = fetch,
): Promise<Result<Location[]>> {
  const result = await candidates(query, country, request);
  return result.status === "ok"
    ? { status: "ok", value: result.value.map((row) => row.place) }
    : result;
}
export async function bestCity(
  query: string,
  country: string,
  request: typeof fetch = fetch,
) {
  const result = await candidates(query, country, request);
  if (result.status !== "ok") return result;
  const best = result.value.sort(
    (a, b) => b.rank - a.rank || b.population - a.population,
  )[0]!;
  return {
    status: "ok" as const,
    value: [{ ...best.place, region: best.region }],
  };
}
export function nearby(a: Point, b: Point, radius = 5000) {
  return distanceMeters(a, b) <= radius;
}
export function distanceMeters(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
}
export async function places(
  center: Location,
  activity: Activity,
  key?: string,
  request: typeof fetch = fetch,
  radius: 2000 | 5000 | 10000 | 25000 = 5000,
  offset: 0 | 10 = 0,
  named = false,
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
    const categories = [category[activity]];
    if (named && ["swim", "concert", "event", "restaurant"].includes(activity))
      categories.push("accommodation.hotel");
    if (activity === "event")
      categories.push(
        "entertainment.museum",
        "leisure.park",
        "sport.sports_centre",
        "catering.cafe",
      );
    const url = new URL("https://api.geoapify.com/v2/places");
    url.search = new URLSearchParams({
      categories: categories.join(","),
      filter: "circle:" + center.lon + "," + center.lat + "," + radius,
      bias: "proximity:" + center.lon + "," + center.lat,
      limit: "10",
      ...(offset ? { offset: String(offset) } : {}),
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
        !nearby(center, hit, radius) ||
        !categories.some((c) => hit.categories.includes(c))
      )
        continue;
      found.push({
        lat: hit.lat,
        lon: hit.lon,
        name: hit.name,
        provider: "Geoapify",
        ...(hit.categories.includes("accommodation.hotel")
          ? { hotel: true }
          : {}),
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
  mode: "walk" | "drive" | "wheelchair",
  key?: string,
  request: typeof fetch = fetch,
  provider: "geoapify" | "ors" = "geoapify",
): Promise<Result<{ minutes: number; fare: null; meters: number }>> {
  if (!key) return { status: "configuration" };
  if (!point.safeParse(from).success || !point.safeParse(to).success)
    return { status: "invalid" };
  if (provider === "ors") {
    const profile =
      mode === "wheelchair"
        ? "wheelchair"
        : mode === "walk"
          ? "foot-walking"
          : "driving-car";
    const url = new URL(
      "https://api.heigit.org/openrouteservice/v2/directions/" + profile,
    );
    const res = await read(
      url,
      request,
      z.object({
        routes: z
          .array(
            z.object({
              warnings: z.array(z.unknown()).optional(),
              summary: z.object({
                duration: route.shape.time,
                distance: route.shape.distance,
              }),
            }),
          )
          .max(5),
      }),
      {
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({
          coordinates: [
            [from.lon, from.lat],
            [to.lon, to.lat],
          ],
          ...(mode === "wheelchair"
            ? {
                radiuses: [25, 25],
                options: {
                  avoid_features: ["steps"],
                  profile_params: {
                    restrictions: {
                      maximum_incline: 6,
                      maximum_sloped_kerb: 0.03,
                      minimum_width: 1,
                    },
                  },
                },
              }
            : {}),
          instructions: false,
          geometry: false,
        }),
      },
    );
    if (res.status !== "ok") return res;
    // Missing restrictions, skipped segments or other warnings are not an access check.
    if (mode === "wheelchair" && res.value.routes[0]?.warnings?.length)
      return { status: "unavailable" };
    const leg = res.value.routes[0]?.summary;
    return leg
      ? {
          status: "ok",
          value: {
            minutes: Math.ceil(leg.duration / 60),
            meters: leg.distance,
            fare: null,
          },
        }
      : { status: "empty" };
  }
  if (mode === "wheelchair") return { status: "configuration" };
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

// Public search centres only. Fan out before widening so one busy area cannot
// consume every request. Never combine different countries or time zones.
export type Category = Exclude<Activity, "landmark">;
export async function explore(
  city: Location,
  centres: Point[],
  activities: Category[],
  key?: string,
  request: typeof fetch = fetch,
) {
  if (
    centres.length < 1 ||
    centres.length > 3 ||
    activities.length < 1 ||
    activities.length > 2 ||
    centres.some((p) => !point.safeParse(p).success || !nearby(city, p, 50000))
  )
    return { status: "invalid" as const, calls: 0, items: [] };
  const queue = centres.flatMap((center) =>
    [...new Set(activities)].map((activity) => ({
      center,
      activity,
      index: 0,
    })),
  );
  const radii = [2000, 5000, 10000, 25000] as const;
  const found = new Map<string, Place>();
  let calls = 0;
  while (queue.length && calls < 6) {
    const { center, activity, index } = queue.shift()!;
    if (calls) await new Promise((resolve) => setTimeout(resolve, 250));
    calls++;
    const result = await places(
      { ...city, lat: center.lat, lon: center.lon },
      activity,
      key,
      request,
      radii[index],
    );
    if (result.status !== "ok" && result.status !== "empty")
      return { status: result.status, calls, items: [] };
    if (result.status === "ok")
      for (const hit of result.value) found.set(hit.source, hit);
    if (
      index + 1 < radii.length &&
      (result.status !== "ok" || result.value.length < 3)
    )
      queue.push({ center, activity, index: index + 1 });
  }
  return {
    status: found.size ? ("ok" as const) : ("empty" as const),
    calls,
    items: [...found.values()],
  };
}
