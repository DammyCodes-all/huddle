import { visible, readText } from "./venueText.ts";
import { regularHours } from "./hours.ts";
import { parse, type DefaultTreeAdapterMap } from "parse5";
import { z } from "zod";
import { Temporal } from "@js-temporal/polyfill";
import { minorUnits } from "../money.ts";
import { nearby, read, type Category } from "./live.ts";

type Target = {
  eventName?: string;
  name: string;
  lat: number;
  lon: number;
  activity: Category;
  locality?: string;
  street?: string;
  house?: string;
  country?: string;
};
export type Day = {
  zone?: string;
  day: string;
  currency: string;
  digits: number;
};
type Row = Record<string, unknown>;
function row(x: unknown): x is Row {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
const rows = (x: unknown) => (Array.isArray(x) ? x : [x]).filter(row);
export type Session = {
  ticketMinor?: number;
  doors?: number;
  minimumAge?: number;
  title: string;
  start: number;
  duration: number;
};
export type Facts = {
  dayPass?: number;
  sessions?: Session[];
  hours?: [number, number];
  admission?: number;
  menu?: number;
  menuHigh?: number;
  rate?: {
    unit: "lane" | "group" | "session" | "game" | "team";
    minor: number;
    capacity?: number;
  };
  hire?: number;
  accessible?: boolean;
  paid?: boolean;
  lastEntry?: number;
  stepFree?: boolean;
  accessibleToilet?: boolean;
  extraCharge?: boolean;
  chargeMinor?: number;
  setMeal?: number;
  mealTotal?: boolean;
  priceConflict?: boolean;
};
export function siteUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 500 || !URL.canParse(value))
    return;
  const u = new URL(value);
  let path: string;
  try {
    path = decodeURIComponent(u.pathname);
  } catch {
    return;
  }
  // Only the external scraper receives this public URL. Never fetch it here.
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    /\.(pdf|png|jpe?g|webp|tiff?|gif|svg|avif|bmp|ico|heic|zip|docx?)(?:$|[;/])/i.test(
      path,
    ) ||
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
function entities(root: DefaultTreeAdapterMap["document"]) {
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
  const amounts = new Set<number>();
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
          if (amount) amounts.add(amount);
        }
      }
    }
  }
  if (amounts.size) {
    const menu = Math.min(...amounts);
    const high = Math.max(...amounts);
    return { menu, ...(high > menu ? { menuHigh: high } : {}) };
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
function linkedPrice(records: Row[], target: Target, d: Day) {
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
// Require a dated event at the matched branch, including standalone JSON-LD.
// Accept local wall time, or an explicit offset matching the destination.
function screenings(entity: Row, target: Target, d: Day, records: Row[]) {
  const sessions: Session[] = [];
  const minute = (raw: unknown) => {
    if (typeof raw !== "string") return null;
    // UTC timestamps can fall on either side of the venue's calendar day.
    const local = raw.startsWith(d.day + "T") ? minutes(raw.slice(11)) : null;
    if (local !== null) return local;
    if (!d.zone || !/T\d{2}:\d{2}(:00)?(Z|[+-]\d{2}:\d{2})$/.test(raw))
      return null;
    try {
      const at = Temporal.Instant.from(raw).toZonedDateTimeISO(d.zone);
      if (
        at.toPlainDate().toString() === d.day &&
        (raw.endsWith("Z") || raw.endsWith(at.offset))
      )
        return at.hour * 60 + at.minute;
    } catch {
      /* Ignore malformed instants. */
    }
    return null;
  };
  for (const event of [...rows(entity.event), ...records].slice(0, 64)) {
    const kind = event["@type"];
    const matchesType =
      target.activity === "cinema"
        ? kind === "ScreeningEvent"
        : target.activity === "concert"
          ? kind === "MusicEvent"
          : [
              "Event",
              "EducationEvent",
              "MusicEvent",
              "Festival",
              "TheaterEvent",
              "SocialEvent",
              "SportsEvent",
            ].includes(String(kind)) &&
            !!target.eventName &&
            typeof event.name === "string" &&
            normalize(event.name) === target.eventName;
    const offers = rows(event.offers);
    if (
      offers.length &&
      offers.every((o) =>
        [
          "https://schema.org/SoldOut",
          "https://schema.org/Discontinued",
        ].includes(String(o.availability)),
      )
    )
      continue;
    if (
      !matchesType ||
      !row(event.location) ||
      !matchesLocation(event.location, target) ||
      (event.eventStatus !== undefined &&
        event.eventStatus !== "https://schema.org/EventScheduled") ||
      (event.eventAttendanceMode !== undefined &&
        event.eventAttendanceMode !==
          "https://schema.org/OfflineEventAttendanceMode")
    )
      continue;
    const title = event.name,
      start = minute(event.startDate),
      end = minute(event.endDate);
    if (
      typeof title !== "string" ||
      !/^[\p{L}\p{N}][\p{L}\p{N} '’.,:!()&-]{0,79}$/u.test(title) ||
      start === null ||
      end === null ||
      end <= start ||
      end - start > 360
    )
      continue;
    if (
      !sessions.some(
        (x) =>
          x.start === start && x.title === title && x.duration === end - start,
      )
    ) {
      const ticket = offers.length === 1 ? price(offers[0]!, d) : undefined;
      const doors = minute(event.doorTime);
      const age =
        typeof event.typicalAgeRange === "string"
          ? /^(\d{1,2})-$/.exec(event.typicalAgeRange)
          : null;
      sessions.push({
        title,
        start,
        duration: end - start,
        ...(ticket !== undefined ? { ticketMinor: ticket } : {}),
        ...(doors !== null && doors <= start ? { doors } : {}),
        ...(age ? { minimumAge: Number(age[1]) } : {}),
      });
    }
  }
  return sessions
    .sort((a, b) => a.start - b.start || a.title.localeCompare(b.title))
    .slice(0, 16);
}
type Visible = ReturnType<typeof visible>;
function titled(name: string, target: Target) {
  return name
    .split(/\s+[|·–—-]\s+/u)
    .some((n) => normalize(n) === normalize(target.name));
}
function plainMatch(page: Visible, target: Target, origin?: string) {
  if (!page.names.some((n) => titled(n, target))) return false;
  if (origin) {
    const url = siteUrl(page.canonical);
    if (!url || new URL(url).origin !== origin) return false;
  }
  const coords = page.geo.split(";");
  if (coords.length === 2)
    return matchesLocation(
      {
        name: target.name,
        geo: { latitude: coords[0]?.trim(), longitude: coords[1]?.trim() },
      },
      target,
    );
  // Only use a street address for a direct link supplied by the map listing.
  if (origin || !target.street || !target.locality || !target.house)
    return false;
  const normalizeAddress = (s: string) =>
    " " +
    normalize(s)
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() +
    " ";
  return (
    page.addresses.length === 1 &&
    [target.house + " " + target.street, target.locality].every((piece) =>
      normalizeAddress(page.addresses[0]!).includes(normalizeAddress(piece)),
    )
  );
}
function mergeFacts(base: Facts, more: Facts | "closed"): Facts | "closed" {
  if (more === "closed") return "closed";
  const facts = { ...base };
  if (more.dayPass !== undefined) {
    if (facts.dayPass !== undefined && facts.dayPass !== more.dayPass)
      facts.priceConflict = true;
    else facts.dayPass = more.dayPass;
  }
  if (more.sessions && !facts.sessions) facts.sessions = more.sessions;
  if (more.hours) {
    facts.hours = [
      Math.max(base.hours?.[0] ?? 0, more.hours[0]),
      Math.min(base.hours?.[1] ?? 1440, more.hours[1]),
    ];
    if (facts.hours[0] >= facts.hours[1]) return "closed";
  }
  if (more.lastEntry !== undefined)
    facts.lastEntry = Math.min(more.lastEntry, base.lastEntry ?? 1440);
  if (
    facts.hours &&
    facts.lastEntry !== undefined &&
    facts.lastEntry < facts.hours[0]
  )
    return "closed";
  for (const key of ["accessible", "stepFree", "accessibleToilet"] as const) {
    if (more[key] !== undefined)
      facts[key] = base[key] === false ? false : more[key];
  }
  if (more.paid) facts.paid = true;
  if (more.extraCharge) facts.extraCharge = true;
  if (more.mealTotal) facts.mealTotal = true;
  for (const key of ["admission", "chargeMinor", "setMeal"] as const) {
    if (more[key] === undefined) continue;
    if (base[key] !== undefined && base[key] !== more[key])
      facts.priceConflict = true;
    else facts[key] = more[key];
  }
  if (more.rate) {
    if (
      facts.rate &&
      (facts.rate.minor !== more.rate.minor ||
        facts.rate.unit !== more.rate.unit ||
        facts.rate.capacity !== more.rate.capacity)
    )
      facts.priceConflict = true;
    else facts.rate = more.rate;
  }
  if (more.hire !== undefined) {
    if (facts.hire !== undefined && facts.hire !== more.hire)
      facts.priceConflict = true;
    else facts.hire = more.hire;
  }
  if (more.menu !== undefined) {
    const high = Math.max(
      facts.menuHigh ?? facts.menu ?? 0,
      more.menuHigh ?? more.menu,
    );
    facts.menu = Math.min(facts.menu ?? Infinity, more.menu);
    if (high > facts.menu) facts.menuHigh = high;
  }
  if (
    more.priceConflict ||
    facts.priceConflict ||
    (facts.paid && facts.admission === 0)
  ) {
    facts.priceConflict = true;
    delete facts.admission;
    delete facts.setMeal;
    delete facts.menu;
    delete facts.menuHigh;
    delete facts.rate;
    delete facts.hire;
    delete facts.chargeMinor;
  }
  if (facts.priceConflict || facts.extraCharge || facts.paid || !facts.setMeal)
    delete facts.mealTotal;
  return facts;
}
const foodVenue = (target: Target) =>
  ["restaurant", "cafe"].includes(target.activity);
export function inspectPage(
  html: string,
  target: Target,
  d: Day,
  discoveredOrigin?: string,
  menuLink?: (ref: unknown) => void,
  root = parse(html),
  page = visible(root),
): Facts | "closed" | undefined {
  const records = entities(root);
  const matches = records.filter((entity) => matchesLocation(entity, target));
  // A standalone listing on the matched venue's own site can prove an
  // event time. Do not treat the event page as general venue evidence.
  if (
    !matches.length &&
    !discoveredOrigin &&
    ["concert", "event", "cinema"].includes(target.activity)
  ) {
    const sessions = screenings({}, target, d, records);
    if (sessions.length) return { sessions };
  }
  const text = () => readText(page.lines, d, foodVenue(target));
  if (
    !matches.length &&
    !records.some((r) => r.geo !== undefined) &&
    plainMatch(page, target, discoveredOrigin)
  )
    return text();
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
  if (target.activity === "swim") {
    const passes = rows(entity.offers).filter(
      (o) =>
        typeof o.name === "string" &&
        /^(public |adult |non.resident )?(pool|swimming) day pass$/i.test(
          o.name,
        ),
    );
    const amount = passes.length === 1 ? price(passes[0]!, d) : undefined;
    if (amount !== undefined) facts.dayPass = amount;
  }
  if (["cinema", "concert", "event"].includes(target.activity)) {
    const sessions = screenings(entity, target, d, records);
    if (sessions.length) facts.sessions = sessions;
  }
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
  // Listed dishes are samples, never the price of a full meal.
  if (["restaurant", "cafe"].includes(target.activity)) {
    const ref = entity.hasMenu ?? entity.menu;
    const amount = sample(rows(ref), d);
    if (amount) Object.assign(facts, amount);
    else menuLink?.(ref);
  }
  const prose = text();
  if (
    prose !== "closed" &&
    prose.admission !== undefined &&
    admission.length &&
    facts.admission === undefined
  )
    prose.priceConflict = true;
  const merged = mergeFacts(facts, prose);
  if (
    merged !== "closed" &&
    entity.isAccessibleForFree === true &&
    merged.paid
  ) {
    merged.priceConflict = true;
    delete merged.admission;
  }
  return merged;
}
const response = z.object({
  success: z.literal(true),
  data: z.object({
    rawHtml: z.string().max(1500000),
    metadata: z.object({
      sourceURL: z.string(),
      url: z.string().optional(),
      statusCode: z.literal(200),
      contentType: z.string().optional(),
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
      target.activity === "swim"
        ? "pool day pass"
        : target.activity === "concert"
          ? "concert tickets"
          : target.activity === "event"
            ? "events"
            : foodVenue(target)
              ? "menu"
              : target.activity === "cinema"
                ? "showtimes"
                : "",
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
    linkedPages = 2;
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
      (metadata.contentType !== undefined &&
        !/^(?:text\/html|application\/xhtml\+xml)\b/i.test(
          metadata.contentType,
        )) ||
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
    const root = parse(html);
    const page = visible(root);
    const food = foodVenue(target);
    const links = new Map<string, boolean>();
    const add = (ref: unknown, isMenu: boolean) => {
      const href = sameSiteMenu(ref, url);
      if (href && !links.has(href)) links.set(href, isMenu);
    };
    let facts = inspectPage(
      html,
      target,
      d,
      discovered ? new URL(url).origin : undefined,
      (ref) => add(ref, true),
      root,
      page,
    );
    if (!facts || facts === "closed") return facts;
    // Reserve the first linked-page lookup for the experience itself.
    const priority = food
      ? /^(?:view |our |food |lunch |dinner )?menu$/i
      : target.activity === "swim"
        ? /^(?:pool|swimming|day passes|pool access)$/i
        : target.activity === "cinema"
          ? /^(?:showtimes|screenings|now showing)$/i
          : target.activity === "event" || target.activity === "concert"
            ? /^(?:events|concerts|what.s on|schedule)$/i
            : /^(?:admission|tickets|prices)$/i;
    for (const { label, href } of page.links)
      if (priority.test(label)) add(href, food);
    for (const { label, href } of page.links) {
      if (
        food &&
        !facts.menu &&
        /^(?:view |our |food |lunch |dinner )?menu$/i.test(label)
      )
        add(href, true);
      else if (
        /^(?:visit us|plan your visit|visitor information|opening hours|hours|admission|tickets(?: and prices)?|prices|accessibility|access information)$/i.test(
          label,
        )
      )
        add(href, false);
    }
    for (const [href, isMenu] of links) {
      if (!scrapes || !linkedPages) break;
      linkedPages--;
      const data = await fetchPage(href);
      if (!data) continue;
      const doc = parse(data);
      const records = entities(doc);
      const text = visible(doc);
      const owners = records.flatMap((r) =>
        r["@type"] === "Menu"
          ? rows(r.provider)
          : [
                "Restaurant",
                "CafeOrCoffeeShop",
                "FoodEstablishment",
                "Museum",
                "Park",
                "LocalBusiness",
                "MovieTheater",
                "Hotel",
                "MusicVenue",
                "PerformingArtsTheater",
                "PublicSwimmingPool",
              ].includes(String(r["@type"]))
            ? [r]
            : [],
      );
      if (
        owners.some(
          (o) =>
            typeof o.name !== "string" ||
            normalize(o.name) !== normalize(target.name) ||
            (o.geo !== undefined && !matchesLocation(o, target)),
        )
      )
        continue;
      if (text.canonical && siteUrl(text.canonical) !== href) continue;
      if (text.geo && !plainMatch(text, target)) continue;
      if (
        text.names.length &&
        !text.names.some(
          (n) =>
            titled(n, target) ||
            priority.test(n) ||
            /^(?:(?:our |food |lunch |dinner )?menu|admission|opening hours|accessibility|plan your visit|prices|tickets|visit us)$/i.test(
              n,
            ),
        )
      )
        continue;
      const linked = records.some(
        (r) =>
          matchesLocation(r, target) ||
          (row(r.location) && matchesLocation(r.location, target)),
      )
        ? inspectPage(data, target, d, undefined, undefined, doc, text)
        : readText(text.lines, d, food, isMenu);
      if (!linked) continue;
      if (linked === "closed") return "closed";
      if (isMenu && !linked.priceConflict) {
        const amount = linkedPrice(records, target, d);
        if (amount) Object.assign(linked, amount);
      }
      facts = mergeFacts(facts, linked);
      if (facts === "closed") return facts;
    }
    return facts;
  }
  return async (
    website: unknown,
    target: Target,
    d: Day,
    source?: (host: string) => void,
  ) => {
    if (!key || !scrapes) return;
    const direct = siteUrl(website);
    if (direct) {
      const facts = await scrape(direct, target, d, false);
      if (facts === "closed" || (facts && Object.keys(facts).length)) {
        source?.(new URL(direct).hostname);
        return facts;
      }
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
      if (facts === "closed" || (facts && Object.keys(facts).length)) {
        source?.(new URL(url).hostname);
        return facts;
      }
      if (!scrapes || !balance) break;
    }
  };
}
