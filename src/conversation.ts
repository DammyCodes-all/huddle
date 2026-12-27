import { minorUnits } from "./money.ts";

// A range must specify both ends. Never guess an overnight stay or an ambiguous AM/PM.
export function timeRange(text: string) {
  if (/^all day[.!]?$/i.test(text.trim())) return { from: 0, until: 1440 };
  const parts = text
    .trim()
    .toLowerCase()
    .replace(/[.!]$/, "")
    .replace(/^from\s+/, "")
    .split(/\s*(?:–|—|-|\bto\b|\buntil\b)\s*/);
  if (parts.length !== 2) return null;
  function minutes(part: string) {
    const m = /^(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/.exec(part);
    if (!m) return null;
    let h = Number(m[1]);
    if (m[3]) {
      if (h < 1 || h > 12) return null;
      h = (h % 12) + (m[3] === "pm" ? 12 : 0);
    }
    if (h > 23 && part !== "24:00") return null;
    return h * 60 + Number(m[2] ?? 0);
  }
  const [a, b] = parts as [string, string];
  // A shared suffix in “5–9 pm” is safe only within the same half-day.
  const suffix = b.match(/(am|pm)$/)?.[1];
  if (!suffix && /[ap]m$/.test(a)) return null;
  const from = minutes(suffix && !/[ap]m$/.test(a) ? a + suffix : a),
    until = minutes(b);
  return from !== null && until !== null && from < until
    ? { from, until }
    : null;
}

export function parseBudget(
  text: string,
  dest: { digits: number; currency: string },
) {
  let value = text
    .trim()
    .toLowerCase()
    .replace(/[.!]$/, "")
    .replace(/^(?:my budget is |i can spend |i have )/, "")
    .replace(/^(?:around|about) /, "")
    .replace(/,? including (?:my |the )?ride home$/, "");
  if (dest.currency === "NGN")
    value = value.replace(/^₦\s*/, "").replace(/\s*naira$/, "");
  if (value.startsWith(dest.currency.toLowerCase()))
    value = value.slice(3).trim();
  const words =
    "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
      " ",
    );
  value = value.replace(/^([a-z]+) thousand$/, (phrase, word: string) => {
    const units = words.indexOf(word) + 1;
    return units ? units + "k" : phrase;
  });
  const match = /^(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s*(k|thousand))?$/.exec(
    value,
  );
  if (!match) return null;
  const whole = match[1]!.replaceAll(",", "");
  const decimals = match[2]?.slice(1) ?? "";
  if (!match[3]) return minorUnits(value.replaceAll(",", ""), dest);
  const padded = decimals.padEnd(3, "0");
  return minorUnits(
    whole +
      padded.slice(0, 3) +
      (padded.length > 3 ? "." + padded.slice(3) : ""),
    dest,
  );
}
