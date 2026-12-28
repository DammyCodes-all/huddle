import { Temporal } from "@js-temporal/polyfill";

function stamp(ms: number) {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(".000Z", "Z")
    .replace(/\.\d{3}Z$/, "Z");
}
function escapeText(text: string) {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
}
// RFC 5545 lines are folded by UTF-8 octets, never inside a code point.
function fold(line: string) {
  const encoder = new TextEncoder();
  let result = "",
    length = 0;
  for (const c of line) {
    const n = encoder.encode(c).length;
    if (length + n > 75) {
      result += "\r\n ";
      length = 1;
    }
    result += c;
    length += n;
  }
  return result;
}
export function calendarEvent({
  day,
  zone,
  start,
  end,
  title,
  place,
  uid,
  round,
}: {
  day: string;
  zone: string;
  start: number;
  end: number;
  title: string;
  place: string;
  uid: string;
  round: number;
}) {
  function utc(minutes: number) {
    return stamp(
      Temporal.PlainDate.from(day)
        .toPlainDateTime()
        .add({ minutes })
        .toZonedDateTime(zone, { disambiguation: "reject" }).epochMilliseconds,
    );
  }
  let begins, ends;
  try {
    begins = utc(start);
    ends = utc(end);
  } catch {
    return null;
  }
  const details = "Meet at the main entrance.";
  const google =
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: title,
      dates: begins + "/" + ends,
      ctz: zone,
      location: place,
      details,
    });
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Huddle//Outing//EN",
    "BEGIN:VEVENT",
    "UID:" + uid + "@huddle.invalid",
    "SEQUENCE:" + round,
    "DTSTAMP:" + stamp(Date.now()),
    "DTSTART:" + begins,
    "DTEND:" + ends,
    "SUMMARY:" + escapeText(title),
    "LOCATION:" + escapeText(place),
    "DESCRIPTION:" + details,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
  return { google, ics };
}
