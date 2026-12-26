import { parse, type DefaultTreeAdapterMap } from "parse5";
import { z } from "zod";
import { Temporal } from "@js-temporal/polyfill";
import { minorUnits } from "../money.ts";
import { nearby, read, type Category } from "./live.ts";

type Target = { name: string; lat: number; lon: number; activity: Category };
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
// Only structured statements from one matching venue can constrain a visit.
// Page prose, model output and venue names alone cannot establish identity.
export function inspectPage(
  html: string,
  target: Target,
  d: Day,
): Facts | "closed" | undefined {
  const matches = entities(html).filter((entity) => {
    const geo = entity.geo;
    if (entity.name !== target.name || !row(geo)) return false;
    const lat = Number(geo.latitude),
      lon = Number(geo.longitude);
    return (
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180 &&
      nearby(target, { lat, lon }, 50)
    );
  });
  if (matches.length !== 1) return;
  const entity = matches[0]!;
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
    const menus = rows(entity.hasMenu);
    for (const menu of menus) {
      for (const section of [menu, ...rows(menu.hasMenuSection)]) {
        for (const item of rows(section.hasMenuItem)) {
          if (item["@type"] !== "MenuItem" || typeof item.name !== "string")
            continue;
          for (const offer of rows(item.offers)) {
            const amount = price(offer, d);
            if (amount && facts.menu === undefined) facts.menu = amount;
          }
        }
      }
    }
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
export function siteReader(key: string | undefined, request: typeof fetch) {
  let remaining = 0,
    started = false;
  return async (website: unknown, target: Target, d: Day) => {
    const url = siteUrl(website);
    if (!key || !url) return;
    const headers = {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    };
    if (!started) {
      started = true;
      const usage = await read(
        new URL("https://api.firecrawl.dev/v2/team/credit-usage"),
        request,
        z.object({
          success: z.literal(true),
          data: z.object({ remainingCredits: z.int().nonnegative() }),
        }),
        { headers },
      );
      if (usage.status !== "ok") return;
      remaining = Math.min(3, usage.value.data.remainingCredits - 1);
    }
    if (remaining <= 0) return;
    remaining--;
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
          proxy: "basic",
          maxAge: 0,
          timeout: 10000,
        }),
      },
    );
    if (page.status !== "ok") {
      if (page.status === "quota" || page.status === "configuration")
        remaining = 0;
      return;
    }
    const { metadata, rawHtml } = page.value.data;
    if (
      siteUrl(metadata.sourceURL) !== url ||
      siteUrl(metadata.url ?? metadata.sourceURL) !== url
    )
      return;
    return inspectPage(rawHtml, target, d);
  };
}
