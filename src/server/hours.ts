import { Temporal } from "@js-temporal/polyfill";

// Accept one unambiguous interval for the selected weekday. Reject the
// entire expression on holidays, seasonal rules or unsupported syntax.
export function regularHours(
  value: string,
  day?: string,
): [number, number] | null {
  if (value === "24/7") return [0, 1440];
  // Dated overrides may only narrow ordinary hours. Never reopen a closed
  // weekday or guess the priority of overlapping exceptions.
  const weekly: string[] = [];
  let special: [number, number] | null = null;
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  for (const clause of value.split(/; */)) {
    const override =
      /^(?:(\d{4}) )?([A-Z][a-z]{2}) (\d{2})(?:-(\d{2}))? (off|\d{2}:\d{2}-\d{2}:\d{2})$/.exec(
        clause,
      );
    if (!override) {
      weekly.push(clause);
      continue;
    }
    if (!day || !weekly.length) return null;
    const date = Temporal.PlainDate.from(day);
    const month = months.indexOf(override[2]!) + 1;
    const first = Number(override[3]),
      last = Number(override[4] ?? override[3]);
    if (
      !month ||
      first < 1 ||
      last < first ||
      last >
        Temporal.PlainYearMonth.from({
          year: Number(override[1] ?? 2000),
          month,
        }).daysInMonth
    )
      return null;
    if (
      (override[1] && Number(override[1]) !== date.year) ||
      month !== date.month ||
      date.day < first ||
      date.day > last
    )
      continue;
    if (special || override[5] === "off") return null;
    special = regularHours(override[5]!);
    if (!special) return null;
  }
  if (weekly.length === 1 && weekly[0] === "24/7") return special ?? [0, 1440];
  const weekdays = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
  const target = day ? Temporal.PlainDate.from(day).dayOfWeek - 1 : 0;
  let result: [number, number] | null = null;
  let matched = false;
  for (const rule of weekly) {
    const match =
      /^(?:([A-Z][a-z])(?:-([A-Z][a-z]))? )?(off|([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d))$/.exec(
        rule,
      );
    if (!match) return null;
    const first = weekdays.indexOf(match[1] ?? "Mo"),
      last = weekdays.indexOf(match[2] ?? match[1] ?? "Su");
    if (first < 0 || last < 0 || (!day && (first !== 0 || last !== 6)))
      return null;
    if ((target - first + 7) % 7 > (last - first + 7) % 7) continue;
    if (matched) return null;
    matched = true;
    if (match[3] === "off") continue;
    const open = Number(match[4]) * 60 + Number(match[5]),
      close = Number(match[6]) * 60 + Number(match[7]);
    if (close <= open) return null;
    result = [open, close];
  }
  if (result && special) {
    const open = Math.max(result[0], special[0]),
      close = Math.min(result[1], special[1]);
    return open < close ? [open, close] : null;
  }
  return result;
}
