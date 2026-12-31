import type { Suggestion } from "./server/itineraries.ts";
import { clock } from "./time.ts";

type Evidence = {
  activity?: string;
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
  if (!f?.priceConflict) {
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
  const checks: string[] = [];
  if (visit.hoursUnverified)
    checks.push("Confirm opening hours before leaving.");
  if (f?.wheelchair === false || f?.stepFree === false)
    checks.push("Check entrance restrictions with the venue.");
  if (f?.lastEntry !== undefined)
    checks.push("Last admission at " + clock(f.lastEntry) + ".");
  if (f?.priceConflict)
    checks.push(
      "Prices conflict or may be outdated. Confirm the current rate.",
    );
  if (f?.extraCharge) checks.push("Check which extra charges apply.");
  if (!dining && !f?.priceConflict) {
    if (f?.rate) {
      const { capacity, unit } = f.rate;
      checks.push(
        (capacity ? "Up to " + capacity + " per " + unit + ". " : "") +
          "Check availability and how many " +
          unit +
          "s you need.",
      );
    }
    if (f?.hireMinor !== undefined)
      checks.push("Check equipment availability or bring your own if allowed.");
  }
  if (dining && !f?.mealTotal)
    checks.push(
      f?.menuMinor !== undefined
        ? "Sample only. Check the full meal cost."
        : "Check menu prices and kitchen hours.",
    );
  else if (activity === "cinema" && f?.sessions?.length)
    checks.push("Check ticket availability and collection before leaving.");
  else if (activity === "cinema")
    checks.push(
      "Confirm the film, showtime and finish before planning the trip home.",
    );
  else if (activity === "beach")
    checks.push("Check public access and swimming restrictions.");
  else if (activity === "museum" || activity === "gallery")
    checks.push("Check timed entry and separate exhibition fees.");
  else if (activity === "park")
    checks.push("Check access and any temporary closures.");
  else if (!dining && !f?.rate)
    checks.push("Confirm session length, equipment and group rates.");
  return { costs, main, summary, checks, check: checks.join(" ") };
}
