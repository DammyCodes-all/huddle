import { Temporal } from "@js-temporal/polyfill";
import type { DefaultTreeAdapterMap } from "parse5";
import { minorUnits } from "../money.ts";
import type { Facts, Day } from "./venueSite.ts";

type Node = DefaultTreeAdapterMap["node"];
const tidy = (s: string) => s.normalize("NFKC").replace(/\s+/gu, " ").trim();
const blocks = new Set(
  "p br div li tr article main section h1 h2 h3 h4 h5 address dt dd hr".split(
    " ",
  ),
);
const skip = new Set(
  "script style noscript template svg img picture video audio iframe object canvas del s strike form".split(
    " ",
  ),
);

// Read visible labels in document order. Keep menu rows together, never
// concatenate adjacent paragraphs into a fabricated price or time interval.
export function visible(root: Node) {
  const lines: string[] = [],
    names: string[] = [],
    addresses: string[] = [],
    links: { label: string; href: string }[] = [];
  let canonical = "",
    geo = "",
    line = "",
    title: string | undefined,
    address: string | undefined,
    anchor: { label: string; href: string } | undefined;
  function flush() {
    const text = tidy(line);
    if (text && text.length <= 280) lines.push(text);
    line = "";
  }
  function walk(node: Node, depth: number) {
    if (depth > 80 || lines.length > 3000) return;
    if ("value" in node) {
      line += node.value;
      if (title !== undefined) title += node.value;
      if (address !== undefined) address += node.value;
      if (anchor) anchor.label += node.value;
      return;
    }
    if (!("childNodes" in node)) return;
    const tag = "tagName" in node ? node.tagName : "";
    const attr = (name: string) =>
      "attrs" in node
        ? node.attrs.find((a) => a.name === name)?.value
        : undefined;
    if (
      skip.has(tag) ||
      attr("hidden") !== undefined ||
      attr("aria-hidden") === "true" ||
      /display\s*:\s*none|visibility\s*:\s*hidden/i.test(attr("style") ?? "")
    )
      return;
    if (tag === "link" && attr("rel") === "canonical")
      canonical = attr("href") ?? "";
    if (tag === "meta" && attr("name") === "geo.position")
      geo = attr("content") ?? "";
    if (blocks.has(tag)) flush();
    if (tag === "td" || tag === "th") line += " ";
    if (tag === "br" && address !== undefined) address += " ";
    if (tag === "title" || tag === "h1") title = "";
    if (tag === "address") address = "";
    if (tag === "a") anchor = { label: "", href: attr("href") ?? "" };
    for (const child of node.childNodes) walk(child, depth + 1);
    if (tag === "a" && anchor) {
      if (links.length < 200 && anchor.href)
        links.push({ label: tidy(anchor.label), href: anchor.href });
      anchor = undefined;
    }
    if (tag === "title" || tag === "h1") {
      names.push(tidy(title ?? ""));
      title = undefined;
      line = "";
    }
    if (tag === "address") {
      addresses.push(tidy(address ?? ""));
      address = undefined;
    }
    if (blocks.has(tag)) flush();
  }
  walk(root, 0);
  flush();
  return { lines, names, addresses, links, canonical, geo };
}

const weekday =
  "Monday Tuesday Wednesday Thursday Friday Saturday Sunday".split(" ");
const months =
  "January February March April May June July August September October November December".split(
    " ",
  );
function applies(label: string, day: Temporal.PlainDate) {
  if (/^(daily|every day|open daily|open|opening hours|hours)$/i.test(label))
    return true;
  if (/^\d{4}-\d\d-\d\d$/.test(label)) return label === day.toString();
  const parts = label.toLowerCase().split(/\s*(?:-| to )\s*/);
  const indices = parts.map((p) =>
    weekday.findIndex((x) =>
      [x.toLowerCase(), x.slice(0, 3).toLowerCase()].includes(p),
    ),
  );
  if (parts.length > 2 || indices.includes(-1)) return;
  const a = indices[0]! + 1,
    b = indices.at(-1)! + 1;
  return a <= b
    ? day.dayOfWeek >= a && day.dayOfWeek <= b
    : day.dayOfWeek >= a || day.dayOfWeek <= b;
}
function clock(s: string) {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/i.exec(s.trim());
  if (!m) return;
  const h = Number(m[1]),
    min = Number(m[2] ?? 0);
  if (min > 59) return;
  if (m[3])
    return h >= 1 && h <= 12
      ? ((h % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + min
      : undefined;
  if (m[2] && h < 24) return h * 60 + min;
}
function money(s: string, d: Day) {
  const m =
    /^([A-Z]{3}|₦|£|€|\$|¥|₵)\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/u.exec(
      s,
    );
  if (!m) return;
  const symbols: Record<string, string> = {
    "₦": "NGN",
    "£": "GBP",
    "€": "EUR",
    $: "USD",
    "¥": "JPY",
    "₵": "GHS",
  };
  if ((symbols[m[1]!] ?? m[1]) !== d.currency) return;
  return minorUnits(m[2]!.replaceAll(",", ""), d) ?? undefined;
}
const time = "(\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm)?)";
const range = new RegExp(
  "^(.{1,36}?)[: ]+\\s*" + time + "\\s*(?:-|to)\\s*" + time + "$",
  "i",
);
const last = new RegExp(
  "^last (?:entry|admission)(?: at)?[: ]+\\s*" + time + "$",
  "i",
);

export function readText(
  lines: string[],
  d: Day,
  food: boolean,
  menuPage = false,
): Facts | "closed" {
  const day = Temporal.PlainDate.from(d.day);
  const facts: Facts = {};
  const admissions = new Set<number>(),
    meals = new Set<number>();
  let stale = false,
    menu = menuPage,
    invalidPrice = false;
  for (const [index, raw] of lines.entries()) {
    const unrelated =
      /^(?:box office|office|enquiries|gift shop|shop|customer service|ticket office|reception|telephone|parking)(?: hours| opening hours)?[: ]*$/i;
    if (
      unrelated.test(lines[index - 1] ?? "") &&
      (/\d[:.]\d\d/.test(raw) || /closed/i.test(raw))
    )
      continue;
    // A Friday extension never grants extra time. An earlier cutoff
    // still restricts the window on that day.
    const line = raw
      .replace(
        /^(Daily: \d{1,2}[.:]\d{2}[-–]|Last entry: )(\d{1,2}[.:]\d{2})\s+\(Fridays: (\d{1,2}[.:]\d{2})\)$/i,
        (_, prefix: string, normal: string, friday: string) =>
          prefix +
          (day.dayOfWeek === 5 && (clock(friday) ?? 0) < (clock(normal) ?? 0)
            ? friday
            : normal),
      )
      .replace(/^The (?:museum|park|gallery|restaurant) is closed /i, "Closed ")
      .replace(/[–—−]/g, "-")
      .replace(/[.]$/, "")
      .trim();
    if (
      /^(?:our |food |lunch |dinner )?menu$|^(?:main courses|mains|entrees)$/i.test(
        line,
      )
    )
      menu = true;
    if (
      /^(?:prices|menu|set menu|set meal|prix fixe|admission|tickets|rates|offers?|valid|expires?)\b/i.test(
        line,
      )
    ) {
      const until = /\b(?:until|through|expires?)[: ]+(\d{4}-\d\d-\d\d)/i.exec(
        line,
      );
      const from = /\bfrom (\d{4}-\d\d-\d\d)/i.exec(line);
      if (
        (until && until[1]! < d.day) ||
        (from && from[1]! > d.day) ||
        (!until &&
          !from &&
          /\b20\d\d\b/.test(line) &&
          !line.includes(String(day.year)) &&
          !/[₦£€$¥₵]|\b[A-Z]{3}\s*\d/.test(line))
      )
        stale = true;
    }
    if (
      /^(?:temporarily closed|permanently closed|closed until further notice|closed for renovations?)$/i.test(
        line,
      )
    )
      return "closed";
    const closure =
      /^closed(?: on)?[: ]+(.+)$/i.exec(line)?.[1] ??
      /^(.+?)[: ]+closed$/i.exec(line)?.[1];
    if (closure) {
      const month = months[day.month - 1]!;
      const dates = /^(\d{1,2})\s*-\s*(\d{1,2}) ([a-z]+)(?: (\d{4}))?$/i.exec(
        closure,
      );
      if (
        dates &&
        (!dates[4] || Number(dates[4]) === day.year) &&
        dates[3]!.toLowerCase() === month.toLowerCase() &&
        day.day >= Number(dates[1]) &&
        day.day <= Number(dates[2])
      )
        return "closed";
      if (
        applies(closure, day) ||
        closure === day.toString() ||
        [day.day + " " + month, month + " " + day.day].some((x) =>
          [x, x + " " + day.year, x + ", " + day.year].includes(closure),
        )
      )
        return "closed";
      const period =
        /^(\d{4}-\d\d-\d\d) (?:to|through|-) (\d{4}-\d\d-\d\d)$/.exec(closure);
      if (period && period[1]! <= d.day && d.day <= period[2]!) return "closed";
    }
    const hours = range.exec(
      line
        .replace(
          /^(?:(?:park|museum|restaurant) )?(?:opening hours|visiting hours)[: ]+(?=[a-z]{3})/i,
          "",
        )
        .replace(/\s*\|\s*/g, " "),
    );
    if (hours && applies(hours[1]!, day)) {
      const open = clock(hours[2]!),
        close = clock(hours[3]!);
      if (open === undefined || close === undefined || open >= close)
        return "closed";
      facts.hours = [
        Math.max(open, facts.hours?.[0] ?? 0),
        Math.min(close, facts.hours?.[1] ?? 1440),
      ];
      if (facts.hours[0] >= facts.hours[1]) return "closed";
    }
    const entry = last.exec(line);
    if (entry) {
      const cutoff = clock(entry[1]!);
      if (cutoff === undefined) return "closed";
      facts.lastEntry = Math.min(cutoff, facts.lastEntry ?? 1440);
    }
    if (
      /^(?:wheelchair accessible|wheelchair access: yes|accessible by wheelchair)$/i.test(
        line,
      )
    )
      facts.accessible ??= true;
    if (
      /^(?:not wheelchair accessible|no wheelchair access|wheelchair access: no|steps only)$/i.test(
        line,
      )
    )
      facts.accessible = false;
    if (/^(?:step-free (?:access|entrance)|level access entrance)$/i.test(line))
      facts.stepFree ??= true;
    if (/^(?:no step-free (?:access|entrance)|steps only)$/i.test(line))
      facts.stepFree = false;
    if (
      /^(?:accessible (?:toilets?|restrooms?)|wheelchair accessible toilets?)$/i.test(
        line,
      )
    )
      facts.accessibleToilet ??= true;
    if (/^no accessible (?:toilets?|restrooms?)$/i.test(line))
      facts.accessibleToilet = false;
    if (
      /\b(?:service charge|booking fee|mandatory fee|cover charge|minimum spend|compulsory charge|supplementary charge|surcharge|plus tax|excluding (?:tax|vat))\b/i.test(
        line,
      ) &&
      !/^(.+?) including (?:all )?(?:taxes|tax|vat) and (?:all )?service charges?$/i.test(
        line,
      ) &&
      !/^no (service charge|booking fee|cover charge)$/i.test(line)
    ) {
      facts.extraCharge = true;
      const fee =
        /^(?:mandatory |compulsory )?(?:booking fee|cover charge|service charge|mandatory fee)[: ]+(.+)$/i.exec(
          line,
        );
      const amount = fee && money(fee[1]!, d);
      if (amount) {
        if (facts.chargeMinor !== undefined && facts.chargeMinor !== amount)
          facts.priceConflict = true;
        facts.chargeMinor = amount;
      }
    }
    if (
      !food &&
      /^(?:free (?:general )?(?:admission|entry)|(?:general )?(?:admission|entry):? free)$/i.test(
        line,
      )
    )
      admissions.add(0);
    const admission =
      /^(?:(?:adult |standard )?(?:general admission|admission|entry fee)|adults?)[: ]+(.+)$/i.exec(
        line,
      );
    if (
      !food &&
      admission &&
      /[0-9₦£€$¥₵]|charge|ticket|paid/i.test(admission[1]!) &&
      !/^free$/i.test(admission[1]!)
    ) {
      const amount = money(
        admission[1]!.split(
          /\s+·\s+(?=(?:[A-Z]{3}|[₦£€$¥₵])\s*[\d,.]+ children\b)/,
        )[0]!,
        d,
      );
      if (amount === undefined) invalidPrice = true;
      else admissions.add(amount);
      if (amount !== 0) facts.paid = true;
    }
    // Explicit unit and party size only. A group rate is never an
    // individual upper bound, even if we know how many people replied.
    const rate =
      /^(?:price |rate )?per (lane|group|session|game|team): (.+?)(?:[ ,·]+up to ([1-9]\d?) (?:people|players|guests))?$/i.exec(
        line,
      );
    if (!food && rate) {
      const minor = money(rate[2]!, d);
      const unit = rate[1]!.toLowerCase() as NonNullable<Facts["rate"]>["unit"];
      const capacity = rate[3] ? Number(rate[3]) : undefined;
      if (
        !minor ||
        (facts.rate &&
          (facts.rate.minor !== minor ||
            facts.rate.unit !== unit ||
            facts.rate.capacity !== capacity))
      )
        invalidPrice = true;
      else facts.rate = { unit, minor, ...(capacity ? { capacity } : {}) };
    }
    const hire = /^optional equipment hire per person: (.+)$/i.exec(line);
    if (!food && hire) {
      const value = money(hire[1]!, d);
      if (!value || (facts.hire !== undefined && value !== facts.hire))
        invalidPrice = true;
      else facts.hire = value;
    }
    if (!food) continue;
    if (
      /\b(?:weekdays? only|weekends? only|lunch only|dinner only|subject to availability|minimum (?:of )?\d+ (?:people|guests|persons)|per table|plus (?:service|fees))\b/i.test(
        line,
      )
    )
      invalidPrice = true;
    // A single explicit unconditional package, including mandatory charges.
    const inclusive =
      /^(?:set meal|set menu|prix fixe) per person: (.+?)[, ]+including (?:all )?(?:taxes|tax|vat) and (?:all )?(?:service charges?|fees)$/i.exec(
        line,
      );
    if (inclusive) {
      const value = money(inclusive[1]!, d);
      if (value) {
        meals.add(value);
        facts.mealTotal = true;
      } else invalidPrice = true;
      continue;
    }
    const item =
      /^([\p{L}][\p{L}\p{M} '&()-]{1,65}?)(?:\s*[:.-]\s*|\s+)((?:[A-Z]{3}|[₦£€$¥₵])\s*[\d,.]+)$/u.exec(
        line,
      );
    if (!item) continue;
    const amount = money(item[2]!, d);
    if (!amount) continue;
    if (
      /^(?:set (?:meal|menu)|fixed price (?:meal|menu)|prix fixe)(?: per person)?$/i.test(
        item[1]!,
      )
    )
      meals.add(amount);
    else if (
      menu &&
      !/\b(?:charge|fee|tax|vat|minimum|deposit|from|per|discount|extra|tip|delivery|total|admission|adults?)\b/i.test(
        item[1]!,
      )
    ) {
      const high = Math.max(facts.menuHigh ?? facts.menu ?? 0, amount);
      facts.menu = Math.min(facts.menu ?? Infinity, amount);
      if (high > facts.menu) facts.menuHigh = high;
    }
  }
  if (stale) {
    delete facts.menu;
    delete facts.menuHigh;
    delete facts.rate;
    delete facts.hire;
    delete facts.chargeMinor;
    facts.priceConflict = true;
  }
  if (invalidPrice || admissions.size > 1 || meals.size > 1)
    facts.priceConflict = true;
  if (facts.priceConflict) {
    delete facts.menu;
    delete facts.menuHigh;
    delete facts.rate;
    delete facts.hire;
    delete facts.chargeMinor;
  }
  if (!facts.priceConflict) {
    if (admissions.size === 1) facts.admission = [...admissions][0]!;
    if (meals.size === 1) facts.setMeal = [...meals][0]!;
  }
  if (facts.priceConflict || facts.extraCharge || !facts.setMeal)
    delete facts.mealTotal;
  return facts;
}
