"use client";
import { Opening } from "../../progress";
import { useState, useRef, useEffect } from "react";
import { ConfirmedPlan } from "../../confirmed-plan";
import type { Id } from "../../../../convex/_generated/dataModel";
import { Explore } from "../../explore";
import { GroupMatch } from "../../group-match";
import "../../waiting-room.css";

const destination = {
  city: "Lagos",
  country: "NG",
  zone: "Africa/Lagos",
  digits: 2,
  currency: "NGN",
  lat: 6.45,
  lon: 3.4,
  day: "2027-01-02",
};
const gallery = (name: string, lat: number, lon: number) => ({
  name,
  point: { lat, lon },
  activity: "gallery" as const,
  url: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`,
});
const places = [
  gallery("Nike Art Gallery", 6.4315, 3.4819),
  gallery("Red Door Gallery", 6.424313, 3.423566),
  gallery("TCA Gallery", 6.440188, 3.434826),
];
export default function MapSample({ view }: { view?: string }) {
  const [screen, setScreen] = useState(view);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
  }, []);
  const saved = useRef(new Set<string>()),
    shared = useRef(new Set<string>());
  const back = () => setScreen(undefined);
  if (!now) return <Opening label="Opening preview…" />;
  const expires = now + 900000;
  if (screen === "screenings" || screen === "concert") {
    const concert = screen === "concert";
    const sessions = concert
      ? [
          { title: "Noon set", start: 720, duration: 125, ticketMinor: 500000 },
          {
            title: "Sunset set",
            start: 1020,
            duration: 90,
            ticketMinor: 750000,
            doors: 990,
            minimumAge: 16,
          },
        ]
      : [
          { title: "Morning Light", start: 720, duration: 125 },
          { title: "Morning Light", start: 930, duration: 125 },
        ];
    return (
      <GroupMatch
        title={concert ? "Live music" : "Film day · Sample"}
        dest={destination}
        back={back}
        result={{
          expires,
          options: [
            {
              name: concert ? "Harbour Hotel" : "Shoreline Cinema",
              url: "https://example.org",
              activity: concert ? "concert" : "cinema",
              start: 720,
              duration: 125,
              costIncomplete: true,
              facts: {
                sessions,
                ...(concert
                  ? {
                      evidence: [
                        {
                          key: "sessions",
                          source: "example.org",
                          day: destination.day,
                          checked: now,
                        },
                      ],
                    }
                  : {}),
              },
            },
          ],
        }}
        readCosts={async () => null}
        blocked={false}
        error=""
        controls={{ host: true, bell: null, act: () => {}, adjust: () => {} }}
      />
    );
  }
  if (screen === "evidence") {
    const options = [
      {
        activity: "restaurant" as const,
        facts: { setMealMinor: 750000, mealTotal: true },
        name: "Citrus Kitchen",
      },
      {
        activity: "restaurant" as const,
        facts: { menuMinor: 400000, menuHighMinor: 750000 },
        name: "Palm Table",
      },
      {
        activity: "beach" as const,
        hoursUnverified: true as const,
        name: "Coastline",
      },
      {
        activity: "museum" as const,
        facts: { admissionMinor: 0, lastEntry: 900 },
        name: "Harbour Museum",
      },
    ].map((v, i) => ({
      ...v,
      url: "https://www.openstreetmap.org/way/" + (i + 1),
      venueOnly: "review" as const,
      costIncomplete: true,
      start: 720,
      duration: 60,
    }));
    return (
      <GroupMatch
        title="A day out · Sample"
        dest={destination}
        back={back}
        result={{
          expires,
          options: options.slice(0, 3),
          more: options.slice(3),
        }}
        readCosts={async () => null}
        blocked={false}
        error=""
        controls={{ host: false, bell: null, act: () => {}, adjust: () => {} }}
      />
    );
  }
  if (screen === "confirmed")
    return (
      <ConfirmedPlan
        me={{
          role: "host",
          roomId: "sample000000000000" as Id<"rooms">,
          round: 1,
        }}
        title="Gallery day"
        late={false}
        connected
        bell={null}
        panel={null}
        dest={destination}
        winner={{
          ...places[0]!,
          start: 720,
          duration: 60,
          costIncomplete: false,
          facts: { admissionMinor: 0 },
        }}
        requests={[]}
        send={samplePlan}
      />
    );
  if (screen === "explore")
    return (
      <Explore
        back={back}
        destination={destination}
        date="Sat, 2 Jan · Sample room"
        request={async (op, data) => {
          if (
            op === "placeChange" &&
            data &&
            "url" in data &&
            typeof data.url === "string" &&
            "action" in data
          ) {
            if (data.action === "share") shared.current.add(data.url);
            if (data.action === "save") saved.current.add(data.url);
            if (data.action === "remove") saved.current.delete(data.url);
          }
          return {
            proposal: "Gallery day",
            expires,
            pending: false,
            saved: places.filter((p) => saved.current.has(p.url)),
            shared: places.filter((p) => shared.current.has(p.url)),
            items: places.map((v, i) => ({
              ...v,
              checked: now,
              meal: false,
              siteHours: false,
              opens: 600,
              closes: 1020,
              price: i === 0 ? 0 : undefined,
            })),
          };
        }}
      />
    );
  if (screen === "matches" || screen === "stops" || screen === "none") {
    const multi = screen === "stops";
    const visits = places.map(({ name, url, point, activity }, i) => ({
      // Sample Sol wording only. The playground never calls the model.
      about:
        i === 0
          ? "Here you can explore several floors of Nigerian paintings, textiles and sculptures."
          : undefined,
      activity,
      name,
      url,
      point,
      start: 720 + i * 90,
      duration: 60,
      facts: { admissionMinor: 0 },
    }));
    const options =
      screen === "none"
        ? []
        : multi
          ? [
              { ...visits[0]!, costIncomplete: false, onward: visits.slice(1) },
              { ...visits[1]!, costIncomplete: true },
            ]
          : visits.map((v, i) => ({ ...v, costIncomplete: i !== 0 }));
    return (
      <GroupMatch
        title="Gallery day · Sample"
        dest={{ ...destination, stops: multi ? 3 : 1 }}
        back={back}
        result={{ expires, options }}
        readCosts={async () =>
          options.map((_, i) => ({
            travelMinor: 100000 * (i + 1),
            admissionMinor: 0,
            estimated: true,
          }))
        }
        blocked={false}
        error=""
      />
    );
  }
  return (
    <div className="waiting">
      <main>
        <aside>
          <h1>Gallery day</h1>
          <p>Development sample · Lagos</p>
        </aside>
        <section>
          <h2>Preview the room</h2>
          <p>
            Prices, timings, matches and saves are examples. No invitations or
            suggestions are sent. Reload to reset.
          </p>
          {Object.entries({
            explore: "Explore places",
            matches: "Sol’s matches",
            stops: "Three stops",
            none: "No match yet",
          }).map(([id, label]) => (
            <button
              key={id}
              className="secondary"
              onClick={() => setScreen(id)}
            >
              {label}
            </button>
          ))}
          <a href="/">Back to Huddle</a>
        </section>
      </main>
    </div>
  );
}

async function samplePlan<T>() {
  return {
    cost: { travelMinor: 100000, admissionMinor: 0, estimated: true },
  } as T;
}
