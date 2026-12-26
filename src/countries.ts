import currencies from "country-to-currency";

const names = new Intl.DisplayNames(["en"], { type: "region" });
const supported = new Set(Intl.supportedValuesOf("currency"));
export const countries = Object.entries(currencies)
  .filter(([, currency]) => supported.has(currency))
  .map(([code]) => ({ code, name: names.of(code) ?? code }))
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

function key(value: string) {
  return value
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("’", "'")
    .toLowerCase();
}
const lookup = new Map<string, string>([
  ["uk", "GB"],
  ["usa", "US"],
]);
for (const { code, name } of countries) {
  lookup.set(key(code), code);
  lookup.set(key(name), code);
}
export function countryCode(value: string) {
  return lookup.get(key(value));
}
export function countryName(code: string) {
  return names.of(code) ?? code;
}
