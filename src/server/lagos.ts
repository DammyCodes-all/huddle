import type { Venue } from "./discovery.ts";

export const lagos: ReadonlyMap<string, Venue> = new Map<string, Venue>([
  [
    "freedom-park",
    {
      name: "Freedom Park Lagos",
      source: "https://freedomparklagos.com/visit.php",
      checked: "2026-12-25",
      admission: 100000,
      hours: Object.fromEntries(
        [0, 1, 2, 3, 4, 5, 6].map((day) => [day, [660, 1320]]),
      ),
    },
  ],
  [
    "upbeat",
    {
      name: "Upbeat Centre, Lekki",
      source: "https://www.upbeatcentre.com/",
      checked: "2026-12-25",
      admission: null,
      hours: Object.fromEntries(
        [1, 2, 3, 4, 5].map((day) => [day, [720, 1260]]),
      ),
    },
  ],
]);
