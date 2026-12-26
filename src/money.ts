// Fail closed on unsupported currencies, extra decimals or unsafe totals.
export function minorUnits(text: string, place: { digits: number }) {
  const match = /^(\d{1,15})(?:\.(\d+))?$/.exec(text);
  if (!match || (match[2]?.length ?? 0) > place.digits) return null;
  const amount = Number(match[1] + (match[2] ?? "").padEnd(place.digits, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}
