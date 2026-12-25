import { Temporal } from "@js-temporal/polyfill";
import currencies, { type Countries } from "country-to-currency";
import { z } from "zod";

export const point = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type Point = z.infer<typeof point>;
export const location = point
  .extend({
    city: z.string().trim().min(1).max(120),
    country: z.string().regex(/^[A-Z]{2}$/),
    zone: z
      .string()
      .max(96)
      .refine((value) => {
        try {
          return (
            /^[A-Za-z]/.test(value) &&
            !!new Intl.DateTimeFormat("en", { timeZone: value })
          );
        } catch {
          return false;
        }
      }),
  })
  .transform((value) => {
    const currency = currencies[value.country as Countries];
    if (!currency || !Intl.supportedValuesOf("currency").includes(currency))
      return null;
    const digits = new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits!;
    return { ...value, currency, digits };
  });
export type Location = NonNullable<z.output<typeof location>>;

// Fail closed on unsupported currencies, extra decimals or unsafe totals.
export function minorUnits(text: string, place: Location) {
  const match = /^(\d{1,15})(?:\.(\d+))?$/.exec(text);
  if (!match || (match[2]?.length ?? 0) > place.digits) return null;
  const amount = Number(match[1] + (match[2] ?? "").padEnd(place.digits, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

export function localDay(zone: string, now: number) {
  return Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(zone)
    .toPlainDate()
    .toString();
}

// Reject ambiguous/skipped wall times rather than silently moving an outing.
export function elapsed(day: string, zone: string, minute: number) {
  const date = Temporal.PlainDate.from(day);
  const start = date.toZonedDateTime(zone);
  const wall = date.toPlainDateTime().add({ minutes: minute });
  return (
    (wall.toZonedDateTime(zone, { disambiguation: "reject" })
      .epochMilliseconds -
      start.epochMilliseconds) /
    60000
  );
}
