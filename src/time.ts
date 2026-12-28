// Wall-clock minutes are already local to the outing. Only timestamps need conversion.
export function clock(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  return (
    (h % 12 || 12) +
    ":" +
    String(minutes % 60).padStart(2, "0") +
    (h < 12 ? " AM" : " PM")
  );
}
export function clockRange(from: number, until: number) {
  if (from === 0 && until === 1440) return "All day";
  const a = clock(from),
    b = clock(until);
  return (a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a) + "–" + b;
}
export function inputClock(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function localTime(value: number, zone?: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hour12: true,
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}
export function datedTime(value: number, zone: string) {
  const date = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: zone,
  }).format(value);
  return date + " · " + localTime(value, zone);
}
