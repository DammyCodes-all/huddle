import { clockRange, datedTime } from "../time";
import type { Suggestion } from "../server/itineraries";
import "./venue-evidence.css";

type Facts = Suggestion["facts"];
const labels: Record<string, string> = {
  sessions: "Event times and ticket details",
  siteHours: "Opening hours",
  dayPassMinor: "Pool day pass",
  menuMinor: "Sample menu",
  rate: "Group price",
  hireMinor: "Equipment hire",
  admissionMinor: "Admission",
  listedAdmissionMinor: "Listed admission",
  setMealMinor: "Set meal",
  chargeMinor: "Additional fee",
  extraCharge: "Extra charges",
  lastEntry: "Last entry",
  wheelchair: "Wheelchair access",
  stepFree: "Step-free access",
  accessibleToilet: "Accessible toilet",
};

export function FactSources({ facts, zone }: { facts: Facts; zone: string }) {
  const groups = new Map<string, Set<string>>();
  for (const row of facts?.evidence ?? []) {
    if (!labels[row.key]) continue;
    const source = row.source + " · " + datedTime(row.checked, zone);
    const names = groups.get(source) ?? new Set();
    names.add(labels[row.key]!);
    groups.set(source, names);
  }
  if (!groups.size) return null;
  return (
    <details className="fact-sources">
      <summary>Sources by detail</summary>
      {[...groups].map(([source, names]) => (
        <p key={source}>
          <strong>{[...names].join(" · ")}</strong>
          <br />
          {source}
        </p>
      ))}
    </details>
  );
}

export function SessionList({
  facts,
  format,
}: {
  facts: Facts;
  format: (n: number) => string;
}) {
  if (!facts?.sessions?.length) return null;
  return (
    <div className="event-times">
      {facts.sessions.map((s, i) => (
        <div key={i}>
          <strong>{s.title}</strong>
          <span>{clockRange(s.start, s.start + s.duration)}</span>
          {s.ticketMinor !== undefined && !facts.priceConflict && (
            <span>{s.ticketMinor ? format(s.ticketMinor) : "Free"}</span>
          )}
        </div>
      ))}
    </div>
  );
}
