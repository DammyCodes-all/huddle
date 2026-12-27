import { journey, type Result } from "./live.ts";
import { point, type Point } from "./location.ts";

type TravelMode = "drive" | "walk" | "wheelchair";
type Estimate = { minutes: number; meters: number; fare: null };
type Measure = (
  a: Point,
  b: Point,
  mode: TravelMode,
) => Promise<Result<Estimate>>;

export function routing(
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
): [Measure, Measure] {
  return [
    // Geoapify supplies a time comparison only. ORS must independently return a wheelchair route.
    (a, b, mode) =>
      journey(
        a,
        b,
        mode === "wheelchair" ? "walk" : mode,
        env.GEOAPIFY_API_KEY,
        request,
      ),
    (a, b, mode) =>
      journey(a, b, mode, env.OPENROUTESERVICE_API_KEY, request, "ors"),
  ];
}

// Compare the same directed leg on both services. Keep disagreement private.
// Require both for this comparison, without retrying or replacing a missing leg.
export async function roundTrip(
  start: Point,
  stops: readonly Point[],
  mode: TravelMode,
  providers: [Measure, Measure],
  current: () => Promise<boolean> = async () => true,
  pacedProviders = false,
) {
  if (
    stops.length < 1 ||
    stops.length > 3 ||
    ![start, ...stops].every((p) => point.safeParse(p).success)
  )
    return { status: "invalid" as const };
  const legs = [];
  let from = start;
  for (const to of [...stops, start]) {
    if (!pacedProviders && legs.length)
      await new Promise((resolve) => setTimeout(resolve, 300));
    if (!(await current())) return { status: "unavailable" as const };
    const [left, right] = await Promise.all(
      providers.map((measure) => measure(from, to, mode)),
    );
    if (!left || !right) return { status: "unavailable" as const };
    if (left.status !== "ok") return left;
    if (right.status !== "ok") return right;
    const minutes = Math.max(left.value.minutes, right.value.minutes);
    legs.push({
      minutes,
      meters: Math.ceil(Math.max(left.value.meters, right.value.meters)),
      minimumMinutes: Math.min(left.value.minutes, right.value.minutes),
      fare: null,
    });
    from = to;
  }
  return { status: "ok" as const, legs };
}

// A private indicative quote, never an input to firm-cap approval.
export function meteredEstimate(
  legs: readonly { meters: number; minutes?: number }[],
  rate: { baseMinor: number; kmMinor: number; minuteMinor?: number },
) {
  let total = 0;
  for (const { meters, minutes } of legs) {
    const product = meters * rate.kmMinor;
    if (!Number.isSafeInteger(product) || product < 0) return null;
    const time = rate.minuteMinor ? (minutes ?? NaN) * rate.minuteMinor : 0;
    if (!Number.isSafeInteger(time) || time < 0) return null;
    total += rate.baseMinor + Math.ceil(product / 1000) + time;
  }
  return Number.isSafeInteger(total) && total >= 0 ? total : null;
}
