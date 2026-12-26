import { regularHours } from "./hours.ts";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { z } from "zod";
import { Temporal } from "@js-temporal/polyfill";
import { minorUnits } from "../money.ts";
import { nearby, read, type Category } from "./live.ts";

type Target = {
  name: string;
  lat: number;
  lon: number;
  activity: Category;
  locality?: string;
  country?: string;
};
type Day = { day: string; currency: string; digits: number };
type Row = Record<string, unknown>;
function row(x: unknown): x is Row {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
const rows = (x: unknown) => (Array.isArray(x) ? x : [x]).filter(row);
export type Facts = {
  hours?: [number, number];
  admission?: number;
  menu?: number;
  accessible?: boolean;
  paid?: boolean;
};
export function siteUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 500 || !URL.canParse(value))
    return;
  const u = new URL(value);
  // Only the external scraper receives this public URL. Never fetch it here.
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    /\.(pdf|png|jpe?g|webp|tiff?|gif|svg|avif|zip|docx?)$/i.test(u.pathname) ||
    /(?:^|\.)(linkedin|x|twitter|instagram|facebook|tiktok|youtube|reddit|pinterest|tripadvisor|yelp|google|booking)\.com$/i.test(
      u.hostname,
    ) ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(u.hostname) ||
    /\.(localhost|local|lan|home|internal|invalid|test|onion|arpa)$/.test(
      u.hostname,
    )
  )
    return;
  return u.href;
}
function entities(html: string) {
  const root = parse(html);
  const pending: DefaultTreeAdapterMap["node"][] = [root];
  const found: Row[] = [];
  while (pending.length) {
    const node = pending.pop()!;
    if (
      "tagName" in node &&
      node.tagName === "script" &&
      node.attrs.some(
        (a) =>
          a.name === "type" && a.value.toLowerCase() === "application/ld+json",
      )
    ) {
      const content = node.childNodes[0];
      if (!content || !("value" in content)) continue;
      try {
        for (const item of rows(JSON.parse(content.value))) {
          found.push(item);
          for (const child of rows(item["@graph"])) found.push(child);
        }
      } catch {
        continue;
      }
    } else if ("childNodes" in node)
      for (const child of node.childNodes) pending.push(child);
  }
  return found;
}
function minutes(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(value)
  )
    return null;
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
}
function schedule(data: Row, day: string): Facts["hours"] | false {
  const weekday = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
  ][Temporal.PlainDate.from(day).dayOfWeek - 1];
  let window: Facts["hours"];
  if (data.openingHours !== undefined) {
    const values = Array.isArray(data.openingHours)
      ? data.openingHours
      : [data.openingHours];
    if (!values.length || !values.every((v) => typeof v === "string"))
      return false;
    const result = regularHours(values.join("; "), day);
    if (!result) return false;
    window = result;
  }
  for (const field of [
    "openingHoursSpecification",
    "specialOpeningHoursSpecification",
  ]) {
    if (data[field] === undefined) continue;
    let match = false;
    const rules = rows(data[field]);
    if (
      !rules.length ||
      rules.length !== (Array.isArray(data[field]) ? data[field].length : 1)
    )
      return false;
    for (const rule of rules) {
      const { validFrom, validThrough, dayOfWeek } = rule;
      if (field.startsWith("special") && (!validFrom || !validThrough))
        return false;
      if (validFrom !== undefined || validThrough !== undefined) {
        if (
          !z.iso.date().safeParse(validFrom).success ||
          !z.iso.date().safeParse(validThrough).success ||
          String(validFrom) > String(validThrough)
        )
          return false;
        if (day < String(validFrom) || day > String(validThrough)) continue;
      }
      if (
        dayOfWeek !== undefined &&
        !(Array.isArray(dayOfWeek) ? dayOfWeek : [dayOfWeek]).some((d) =>
          [
            weekday,
            "https://schema.org/" + weekday,
            "http://schema.org/" + weekday,
          ].includes(d),
        )
      )
        continue;
      const open = minutes(rule.opens),
        close = minutes(rule.closes);
      if (match || open === null || close === null || close <= open)
        return false;
      match = true;
      window = [
        Math.max(open, window?.[0] ?? 0),
        Math.min(close, window?.[1] ?? 1440),
      ];
      if (window[0] >= window[1]) return false;
    }
    if (!match && field === "openingHoursSpecification") return false;
  }
  return window;
}
function price(offer: Row, d: Day) {
  if (
    offer.priceCurrency !== d.currency ||
    !["number", "string"].includes(typeof offer.price)
  )
    return;
  if (
    offer.validFrom !== undefined &&
    (!z.iso.date().safeParse(offer.validFrom).success ||
      String(offer.validFrom) > d.day)
  )
    return;
  for (const key of ["validThrough", "priceValidUntil"])
    if (
      offer[key] !== undefined &&
      (!z.iso.date().safeParse(offer[key]).success ||
        String(offer[key]) < d.day)
    )
      return;
  if (
    offer.availability !== undefined &&
    offer.availability !== "https://schema.org/InStock"
  )
    return;
  return minorUnits(String(offer.price), d) ?? undefined;
}
// Standalone and embedded Schema.org menus use the same currency and date rules.
function sample(menus: Row[], d: Day) {
  for (const menu of menus) {
    for (const section of [menu, ...rows(menu.hasMenuSection)]) {
      for (const item of rows(section.hasMenuItem)) {
        if (
          item["@type"] !== "MenuItem" ||
          typeof item.name !== "string" ||
          !item.name.trim()
        )
          continue;
        for (const offer of rows(item.offers)) {
          const amount = price(offer, d);
          if (amount) return amount;
        }
      }
    }
  }
}

function sameSiteMenu(value: unknown, page: string) {
  const ref = row(value) ? (value.url ?? value["@id"]) : value;
  if (typeof ref !== "string" || !URL.canParse(ref, page)) return;
  const link = new URL(ref, page);
  if (link.href === page || link.origin !== new URL(page).origin) return;
  return siteUrl(link.href);
}

// An identified venue must explicitly link to this menu. Ignore generic
// price ranges, other merchants, and pages with multiple menu owners.
function linkedPrice(html: string, target: Target, d: Day) {
  const records = entities(html);
  const menus = records.filter((e) => e["@type"] === "Menu");
  if (menus.length !== 1) return;
  const menu = menus[0]!;
  const owners = rows(menu.provider);
  if (menu.provider !== undefined && owners.length !== 1) return;
  for (const owner of [
    ...owners,
    ...records.filter((item) =>
      ["Restaurant", "CafeOrCoffeeShop", "FoodEstablishment"].includes(
        String(item["@type"]),
      ),
    ),
  ]) {
    if (
      typeof owner.name !== "string" ||
      normalize(owner.name) !== normalize(target.name)
    )
      return;
    if (owner.geo !== undefined && !matchesLocation(owner, target)) return;
  }
  return sample(menus, d);
}

function matchesLocation(entity: Row, target: Target) {
  const geo = entity.geo;
  if (
    typeof entity.name !== "string" ||
    normalize(entity.name) !== normalize(target.name) ||
    !row(geo)
  )
    return false;
  for (const field of [geo.latitude, geo.longitude]) {
    if (
      typeof field !== "number" &&
      !(typeof field === "string" && /^-?\d+(?:\.\d+)?$/.test(field))
    )
      return false;
  }
  const lat = Number(geo.latitude),
    lon = Number(geo.longitude);
  return (
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    nearby(target, { lat, lon }, 50)
  );
}
// Only structured statements from one matching venue can constrain a visit.
// Page prose, model output and venue names alone cannot establish identity.
export function inspectPage(
  html: string,
  target: Target,
  d: Day,
  discoveredOrigin?: string,
  menuLink?: (ref: unknown) => void,
): Facts | "closed" | undefined {
  const matches = entities(html).filter((entity) =>
    matchesLocation(entity, target),
  );
  if (matches.length !== 1) return;
  const entity = matches[0]!;
  if (discoveredOrigin) {
    const declared = siteUrl(entity.url);
    if (!declared || new URL(declared).origin !== discoveredOrigin) return;
  }
  const hours = schedule(entity, d.day);
  if (hours === false) return "closed";
  const facts: Facts = {};
  if (hours) facts.hours = hours;
  const access = rows(entity.amenityFeature).filter(
    (x) =>
      typeof x.name === "string" && /^wheelchair accessible$/i.test(x.name),
  );
  if (access.length === 1 && typeof access[0]!.value === "boolean")
    facts.accessible = access[0]!.value;
  const admission = rows(entity.offers).filter(
    (x) =>
      typeof x.name === "string" &&
      /^(adult |standard )?general admission$/i.test(x.name),
  );
  if (
    entity.isAccessibleForFree === false ||
    admission.some((x) => Number(x.price) > 0)
  )
    facts.paid = true;
  if (admission.length === 1 && ["museum", "park"].includes(target.activity)) {
    const amount = price(admission[0]!, d);
    if (
      amount !== undefined &&
      !(amount === 0 && facts.paid) &&
      !(amount > 0 && entity.isAccessibleForFree === true)
    )
      facts.admission = amount;
  }
  // A single listed dish is an example, never the price of a full meal.
  if (["restaurant", "cafe"].includes(target.activity)) {
    const ref = entity.hasMenu ?? entity.menu;
    const amount = sample(rows(ref), d);
    if (amount) facts.menu = amount;
    else menuLink?.(ref);
  }
  return facts;
}
const response = z.object({
  success: z.literal(true),
  data: z.object({
    rawHtml: z.string().max(1500000),
    metadata: z.object({
      sourceURL: z.string(),
      url: z.string().optional(),
      statusCode: z.literal(200),
    }),
  }),
});
function normalize(name: string) {
  return name.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");
}
const web = z.object({
  success: z.literal(true),
  data: z.object({
    web: z
      .array(z.object({ url: z.string(), title: z.string().optional() }))
      .max(5),
  }),
});
function searchInput(target: Target) {
  const { country, locality } = target;
  if (!country || !/^[A-Za-z]{2}$/.test(country)) return;
  const clean = (s: string) =>
    s
      .replace(/[^\p{L}\p{N}\p{M} &’'()-]+/gu, " ")
      .trim()
      .slice(0, 100);
  const name = clean(target.name);
  if (name.length < 2) return;
  return {
    query: [
      '"' + name + '"',
      clean(locality ?? ""),
      country.toUpperCase(),
      "official",
    ]
      .filter(Boolean)
      .join(" "),
    country: country.toUpperCase(),
    limit: 5,
    sources: ["web"],
  };
}
// One allowance per room search. Search snippets never become venue facts.
export function siteReader(
  key: string | undefined,
  request: typeof fetch,
  current: () => Promise<boolean> = async () => true,
) {
  let balance: number | undefined,
    searches = 1,
    scrapes = 3,
    linkedMenus = 1;
  const headers = {
    Authorization: "Bearer " + key,
    "Content-Type": "application/json",
  };
  async function reserve(cost: number, extra = 0) {
    if (!(await current())) return false;
    if (balance === undefined) {
      const usage = await read(
        new URL("https://api.firecrawl.dev/v2/team/credit-usage"),
        request,
        z.object({
          success: z.literal(true),
          data: z.object({ remainingCredits: z.int().nonnegative() }),
        }),
        { headers },
      );
      balance =
        usage.status === "ok" ? usage.value.data.remainingCredits - 1 : 0;
    }
    if (balance < cost + extra) return false;
    balance -= cost;
    return true;
  }
  async function fetchPage(url: string) {
    if (!scrapes || !(await reserve(1))) return;
    scrapes--;
    const page = await read(
      new URL("https://api.firecrawl.dev/v2/scrape"),
      request,
      response,
      {
        headers,
        timeout: 12000,
        body: JSON.stringify({
          url,
          formats: ["rawHtml"],
          onlyMainContent: false,
          parsers: [],
          proxy: "basic",
          maxAge: 0,
          timeout: 10000,
        }),
      },
    );
    if (page.status !== "ok") {
      if (page.status === "quota" || page.status === "configuration")
        balance = 0;
      return;
    }
    const { metadata, rawHtml } = page.value.data;
    if (
      siteUrl(metadata.sourceURL) !== url ||
      siteUrl(metadata.url ?? metadata.sourceURL) !== url
    )
      return;
    return rawHtml;
  }
  async function scrape(
    url: string,
    target: Target,
    d: Day,
    discovered: boolean,
  ) {
    const html = await fetchPage(url);
    if (!html) return;
    let menu: string | undefined;
    const facts = inspectPage(
      html,
      target,
      d,
      discovered ? new URL(url).origin : undefined,
      (ref) => {
        menu = sameSiteMenu(ref, url);
      },
    );
    if (facts && facts !== "closed" && menu && linkedMenus && scrapes) {
      linkedMenus--;
      const page = await fetchPage(menu);
      const amount = page && linkedPrice(page, target, d);
      if (amount) facts.menu = amount;
    }
    return facts;
  }
  return async (website: unknown, target: Target, d: Day) => {
    if (!key || !scrapes) return;
    const direct = siteUrl(website);
    if (direct) {
      const facts = await scrape(direct, target, d, false);
      if (facts !== undefined) return facts;
    }
    const query = searchInput(target);
    if (!query || !searches || !scrapes || !(await reserve(2, 1))) return;
    searches--;
    const results = await read(
      new URL("https://api.firecrawl.dev/v2/search"),
      request,
      web,
      { headers, timeout: 10000, body: JSON.stringify(query) },
    );
    if (results.status !== "ok") {
      if (results.status === "quota" || results.status === "configuration")
        balance = 0;
      return;
    }
    const seen = new Set([direct]);
    for (const hit of results.value.data.web) {
      const url = siteUrl(hit.url);
      if (
        !url ||
        seen.has(url) ||
        !hit.title ||
        !normalize(hit.title).includes(normalize(target.name))
      )
        continue;
      seen.add(url);
      const facts = await scrape(url, target, d, true);
      if (facts !== undefined) return facts;
      if (!scrapes || !balance) break;
    }
  };
}
