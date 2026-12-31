import type { Suggestion } from "./server/itineraries.ts";
import { clock } from "./time.ts";

type Evidence = {
  activity?: string;

  slot?: number;
  facts?: Suggestion["facts"];
  hoursUnverified?: boolean;
};
type CostLine = {
  label: string;
  value: string;
  unit: string;
  confidence: "verified" | "listed" | "sample";
  required: boolean | null;
};

// The visit supplies identity and the room supplies the local day and currency.
// These display facts never feed the private budget evaluator.
export function venueContext(
  visit: Evidence,
  money: (minor: number) => string,
) {
  const { activity, facts: f } = visit;
  const dining = activity === "restaurant" || activity === "cafe";
  const costs: CostLine[] = [];
  function add(
    label: string,
    amount: number,
    unit: string,
    confidence: CostLine["confidence"],
    required: boolean | null,
    high?: number,
  ) {
    const value =
      amount === 0
        ? "Free"
        : money(amount) +
          (high !== undefined && high > amount ? "–" + money(high) : "");
    costs.push({ label, value, unit, confidence, required });
  }
  const session = f?.sessions?.[visit.slot ?? 0];
  const scheduled =
    activity === "concert" || activity === "event" || activity === "cinema";
  if (!f?.priceConflict) {
    if (scheduled && session?.ticketMinor !== undefined)
      add("Listed ticket", session.ticketMinor, "ticket", "listed", null);
    if (activity === "swim" && f?.dayPassMinor !== undefined)
      add("Pool day pass", f.dayPassMinor, "pass", "listed", null);
    if (!dining && f?.rate)
      add("Listed rate", f.rate.minor, f.rate.unit, "listed", null);
    if (!dining && f?.admissionMinor !== undefined)
      add("Admission", f.admissionMinor, "person", "verified", true);
    else if (!dining && f?.listedAdmissionMinor !== undefined)
      add("Listed admission", f.listedAdmissionMinor, "person", "listed", null);
    if (dining && f?.setMealMinor !== undefined)
      add(
        f.mealTotal ? "Set meal" : "Listed set meal",
        f.setMealMinor,
        f.mealTotal ? "person" : "",
        f.mealTotal ? "verified" : "listed",
        f.mealTotal ? true : null,
      );
    if (dining && f?.menuMinor !== undefined)
      add(
        "Sample dishes",
        f.menuMinor,
        "dish",
        "sample",
        false,
        f.menuHighMinor,
      );
    if (!dining && f?.hireMinor !== undefined)
      add("Optional equipment hire", f.hireMinor, "person", "listed", false);
    if (f?.chargeMinor !== undefined)
      add("Extra charge", f.chargeMinor, "", "listed", null);
  }
  const main = costs[0];
  const summary = costs.map(
    (c) =>
      c.label +
      " · " +
      c.value +
      (c.unit && c.value !== "Free" ? " per " + c.unit : ""),
  );
  // Keep decision-critical gaps visible. General preparation belongs in details.
  const alerts: string[] = [];
  const tips: string[] = [];
  if (session?.doors !== undefined)
    alerts.push("Doors open at " + clock(session.doors) + ".");
  if (session?.minimumAge !== undefined)
    alerts.push("Ages " + session.minimumAge + "+.");
  if (visit.hoursUnverified) alerts.push("Confirm opening hours.");
  if (f?.wheelchair === false || f?.stepFree === false)
    alerts.push("Check entrance restrictions.");
  if (f?.lastEntry !== undefined)
    alerts.push("Last admission at " + clock(f.lastEntry) + ".");
  if (f?.priceConflict) alerts.push("Price unverified. Check the latest rate.");
  if (f?.extraCharge) alerts.push("Check extra charges.");
  if (!dining && !f?.priceConflict) {
    if (f?.rate) {
      const { capacity, unit } = f.rate;
      if (capacity) alerts.push("Up to " + capacity + " per " + unit + ".");
      tips.push("Confirm how many " + unit + "s are available.");
    }
    if (f?.hireMinor !== undefined) tips.push("Check equipment availability.");
  }
  if (dining && !f?.mealTotal && !f?.priceConflict)
    alerts.push(
      f?.menuMinor !== undefined
        ? "Sample only. Full meal cost unknown."
        : "Check menu prices and kitchen hours.",
    );
  else if (activity === "swim") {
    if (f?.dayPassMinor === undefined)
      alerts.push("Check day passes for non-members.");
    tips.push("Check pool hours, swimwear rules and locker access.");
  } else if (activity === "concert" || activity === "event") {
    if (!session) alerts.push("Confirm the date and start time.");
    tips.push(
      activity === "concert"
        ? "Check ticket availability, bag rules and the entrance."
        : "Check registration, materials and arrival instructions.",
    );
  } else if (activity === "cinema" && f?.sessions?.length)
    tips.push("Check ticket availability and collection.");
  else if (activity === "cinema")
    alerts.push("Confirm the film, showtime and end time.");
  else if (activity === "beach")
    tips.push("Check public access and swimming restrictions.");
  else if (activity === "museum" || activity === "gallery")
    tips.push("Check timed entry and separate exhibition fees.");
  else if (activity === "park") tips.push("Check for temporary closures.");
  else if (!dining && !f?.rate)
    tips.push("Confirm session length, equipment and group rates.");
  const checks = [...alerts, ...tips];
  return {
    costs,
    session,
    main,
    summary,
    alerts,
    tips,
    checks,
    check: checks.join(" "),
  };
}

// Compare like-for-like public charges only. Never infer a cheaper trip.
export function priceDifference(
  first: Evidence,
  alternative: Evidence,
  money: (minor: number) => string,
) {
  if (
    !first.activity ||
    first.activity !== alternative.activity ||
    first.facts?.priceConflict ||
    alternative.facts?.priceConflict
  )
    return;
  const meal = first.activity === "restaurant" || first.activity === "cafe";
  const amount = (x: Evidence) =>
    meal
      ? x.facts?.mealTotal
        ? x.facts.setMealMinor
        : undefined
      : x.facts?.admissionMinor;
  const a = amount(first),
    b = amount(alternative);
  if (a === undefined || b === undefined || b >= a) return;
  return (
    (meal ? "Set meal" : "Admission") +
    " costs " +
    money(a - b) +
    " less per person than the first option."
  );
}
