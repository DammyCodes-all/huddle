import { FactSources, SessionList } from "./venue-evidence";
import { venueContext } from "../venue-context";
import { money } from "./group-match";
import { Progress } from "./progress";
import { describeVenue, galleryProfile } from "../venue-copy";
import { useEffect, useRef, useState } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Destination } from "./conversation";
import { VenueBrowser, Directions } from "./venue-browser";
import { clockRange, datedTime } from "../time";
import s from "./explore.module.css";

type Feed = FunctionReturnType<typeof api.explore.read>;
type Place = Feed["saved"][number];
type Listing = Feed["items"][number];
const labels = {
  restaurant: "Restaurant",
  cafe: "Café",
  museum: "Museum",
  park: "Park",
  cinema: "Cinema",
  beach: "Beach",
  gallery: "Gallery",
  bowling: "Bowling",
  zoo: "Zoo",
  themepark: "Theme park",
  waterpark: "Water park",
  arcade: "Arcade",
  mall: "Mall",
  escape: "Escape room",
  golf: "Mini golf",
  aquarium: "Aquarium",
  swim: "Swimming",
  concert: "Concert",
  event: "Event",
};
const tabs = ["All places", "Saved", "Room"] as const;

export function Explore({
  destination,
  date,
  back,
  request,
}: {
  destination: Destination;
  date: string;
  back: () => void;
  request: (op: string, data?: object) => Promise<Feed>;
}) {
  const [feed, setFeed] = useState<Feed>();
  const [tab, setTab] = useState<(typeof tabs)[number]>("All places");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [operation, setOperation] = useState("");
  const busy = !!operation && operation !== "poll";
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    if (operation !== "poll") return;
    // Routine background polls should be quiet unless the network is slow.
    const timer = setTimeout(() => setRefreshing(true), 800);
    return () => clearTimeout(timer);
  }, [operation]);
  const [selected, select] = useState<{ place: Place; share: boolean }>();
  const dialog = useRef<HTMLDialogElement>(null);
  const sequence = useRef(0);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(""), 5000);
    return () => clearTimeout(timer);
  }, [note]);
  const [now, setNow] = useState(Date.now);
  async function load(
    op: "places" | "browse" | "placeChange" | "poll",
    action?: "save" | "remove" | "share",
    place?: Place,
  ) {
    const ticket = ++sequence.current;
    setOperation(action ?? op);
    setRefreshing(false);
    if (op !== "poll") setNote("");
    try {
      const result = await request(
        op === "poll" ? "places" : op,
        place ? { action, url: place.url } : undefined,
      );
      if (ticket !== sequence.current) return;
      setNow(Date.now());
      setError("");
      setFeed(result);
      if (action)
        setNote(
          action === "share"
            ? "Suggestion received. It’ll appear in Room with the next update."
            : action === "save"
              ? "Saved · Only you can see your saves."
              : "Removed from your saves.",
        );
    } catch (e) {
      if (ticket !== sequence.current) return;
      if (
        op === "browse" &&
        e instanceof Error &&
        "status" in e &&
        e.status === 429
      ) {
        const existing = await request("places").catch(() => undefined);
        if (ticket !== sequence.current) return;
        if (existing) setFeed(existing);
      }
      setError(
        action
          ? "Couldn’t confirm the change. Refresh to check your places."
          : e instanceof Error && "status" in e && e.status === 429
            ? "Search limit reached. Try again later."
            : "Couldn’t refresh places. Check your connection and try again.",
      );
    } finally {
      if (ticket === sequence.current) {
        setOperation("");
        setRefreshing(false);
      }
    }
  }
  useEffect(() => {
    window.scrollTo(0, 0);
    void load("browse");
    return () => {
      sequence.current++;
    };
  }, []);
  useEffect(() => {
    if (!feed || operation || error) return;
    const timer = setTimeout(
      () => void load("poll"),
      feed.pending ? 2000 : 15000,
    );
    return () => clearTimeout(timer);
  }, [feed, operation, error]);
  useEffect(() => {
    if (!feed || feed.expires <= Date.now()) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      feed.expires - Date.now() + 5,
    );
    return () => clearTimeout(timer);
  }, [feed]);
  useEffect(() => {
    if (selected) dialog.current?.showModal();
  }, [selected]);
  const current = feed && feed.expires > now ? feed.items : [];
  const list =
    tab === "Saved" ? feed?.saved : tab === "Room" ? feed?.shared : current;
  const lookup = (place: Place) => current.find((x) => x.url === place.url);
  const details = selected && lookup(selected.place);
  const context = (item: Listing) =>
    venueContext(
      {
        ...item,
        hoursUnverified: item.opens === undefined,
        facts:
          item.facts ??
          (item.meal
            ? { mealTotal: true, setMealMinor: item.price }
            : { admissionMinor: item.price }),
      },
      (n) => money(destination, n),
    );
  const price = (item: Listing) =>
    context(item).summary.join(" · ") || context(item).check;
  const hours = (item: Listing) =>
    item.opens === undefined || item.closes === undefined
      ? "Hours unconfirmed"
      : clockRange(item.opens, item.closes);
  const [active, setActive] = useState("");
  const places = list ?? [];
  const index = Math.max(
    0,
    places.findIndex((v) => v.url === active),
  );
  const place = places[index];
  const item = place && lookup(place);
  const saved = feed?.saved.some((v) => v.url === place?.url);
  const shared = feed?.shared.some((v) => v.url === place?.url);
  const checking =
    !error &&
    (!feed ||
      (tab === "All places" &&
        (feed.pending || operation === "browse" || operation === "places")));
  const loadingList = checking && !place && !feed;
  const progress = refreshing ? "Refreshing places…" : "";
  const refreshingNow =
    operation === "browse" || operation === "places" ? operation : "";
  const venues = places.map((v) => {
    const listing = lookup(v);
    const point = listing?.point ?? v.point;
    return {
      ...v,
      point,
      meta: [
        galleryProfile({ ...v, point })?.area ?? destination.city,
        labels[v.activity],
      ].join(" · "),
      price: listing ? context(listing).summary[0] : undefined,
    };
  });
  function changeTab(t: typeof tab) {
    setTab(t);
    setActive("");
    setNote("");
  }
  return (
    <>
      <VenueBrowser
        title={feed?.proposal || "Explore " + destination.city}
        date={date}
        back={back}
        tabs={
          <nav aria-label="Explore places">
            {tabs.map((t) => (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => changeTab(t)}
              >
                {t === "All places" ? "Explore" : t}
                {t === "Saved" && feed?.saved.length
                  ? " (" + feed.saved.length + ")"
                  : ""}
              </button>
            ))}
          </nav>
        }
        loading={loadingList}
        venues={venues}
        index={index}
        select={(i) => setActive(places[i]!.url)}
        label={
          tab === "Saved"
            ? "Only you"
            : tab === "Room"
              ? "In the room"
              : "While friends reply"
        }
        info={() => place && select({ place, share: false })}
        status={
          error ? (
            <div role="alert">
              {error}
              <button
                disabled={busy}
                aria-busy={refreshingNow ? true : undefined}
                onClick={() => void load(feed ? "places" : "browse")}
              >
                {refreshingNow ? (
                  <Progress>
                    {feed ? "Refreshing places…" : "Checking local listings…"}
                  </Progress>
                ) : (
                  "Refresh places"
                )}
              </button>
            </div>
          ) : progress ? (
            <Progress>{progress}</Progress>
          ) : (
            note
          )
        }
        empty={
          loadingList ? (
            <h2 role="status">
              {tab === "Saved"
                ? "Loading saved places…"
                : tab === "Room"
                  ? "Loading suggestions…"
                  : "Checking local listings…"}
            </h2>
          ) : error && !feed ? (
            <h2>Places unavailable</h2>
          ) : (
            <>
              <h2>
                {tab === "Saved"
                  ? "No private saves yet"
                  : tab === "Room"
                    ? "No suggestions yet"
                    : error
                      ? "Places unavailable"
                      : feed?.proposal
                        ? "No verified places for this idea yet"
                        : "No verified places yet"}
              </h2>
              {tab === "All places" ? (
                !error && (
                  <>
                    <p>
                      Listings may be missing or temporarily unavailable. Your
                      plans haven’t changed.
                    </p>
                    <button
                      disabled={busy}
                      aria-busy={operation === "browse" || undefined}
                      onClick={() => void load("browse")}
                    >
                      {operation === "browse" ? (
                        <Progress>Checking local listings…</Progress>
                      ) : (
                        "Try again"
                      )}
                    </button>
                  </>
                )
              ) : (
                <>
                  <p>
                    {tab === "Saved"
                      ? "Your private saves will appear here."
                      : "Anonymous suggestions appear in batches. These aren’t votes."}
                  </p>
                  <button onClick={() => changeTab("All places")}>
                    Browse places
                  </button>
                </>
              )}
            </>
          )
        }
        description={
          place && (
            <>
              {(item?.about || galleryProfile(item ?? place)) &&
                describeVenue(item ?? place)}
              {!item ? (
                <small className="cost-note">Details need a fresh check</small>
              ) : (
                context(item).alerts.length > 0 && (
                  <small className="cost-note">
                    {context(item).alerts.join(" ")}
                  </small>
                )
              )}
            </>
          )
        }
        extra={
          <>
            {item && (
              <div className="visit-facts">
                <strong>{hours(item)}</strong>
                {context(item).summary.map((line) => (
                  <span key={line}>{line}</span>
                ))}
                <SessionList
                  facts={item.facts}
                  format={(n) => money(destination, n)}
                />
                {context(item).tips.map((tip) => (
                  <span key={tip}>{tip}</span>
                ))}
              </div>
            )}
            {tab === "Room" && (
              <p>Suggestions are anonymous and aren’t votes.</p>
            )}
            <p>Check round-trip costs before choosing.</p>
            {place && <Directions venue={venues[index]!} />}
          </>
        }
        actions={
          place && (
            <>
              {(item || saved) && (
                <button
                  aria-pressed={!!saved}
                  disabled={busy}
                  aria-busy={
                    operation === "save" || operation === "remove"
                      ? true
                      : undefined
                  }
                  onClick={() =>
                    void load("placeChange", saved ? "remove" : "save", place)
                  }
                >
                  {operation === "save" ? (
                    <Progress>Saving privately…</Progress>
                  ) : operation === "remove" ? (
                    <Progress>Removing from saves…</Progress>
                  ) : saved ? (
                    "Unsave"
                  ) : (
                    "Save privately"
                  )}
                </button>
              )}
              {shared
                ? tab !== "Room" && (
                    <button
                      onClick={() => {
                        setTab("Room");
                        setActive(place.url);
                      }}
                    >
                      In room
                    </button>
                  )
                : item && (
                    <button
                      className="primary"
                      disabled={busy}
                      aria-busy={operation === "share" || undefined}
                      onClick={() => select({ place, share: true })}
                    >
                      {operation === "share" ? (
                        <Progress>Sending suggestion…</Progress>
                      ) : (
                        "Suggest to room"
                      )}
                    </button>
                  )}
            </>
          )
        }
      />
      <div className={s.page}>
        <dialog
          ref={dialog}
          aria-labelledby="place-title"
          onClose={() => select(undefined)}
        >
          {selected && (
            <>
              <h2 id="place-title">
                {selected.share ? "Suggest to the room?" : selected.place.name}
              </h2>
              {selected.share ? (
                <>
                  <p>Everyone will see this place in Room.</p>
                  <div className={s.preview}>
                    <b>{selected.place.name}</b>
                    <br />
                    {labels[selected.place.activity]} · {destination.city}
                  </div>
                  <p>
                    Your name and saves stay private. In a small group, friends
                    might guess who suggested it.
                  </p>
                  {details ? (
                    <button
                      className={s.primary}
                      disabled={busy}
                      aria-busy={operation === "share" || undefined}
                      onClick={() => {
                        dialog.current?.close();
                        void load("placeChange", "share", selected.place);
                      }}
                    >
                      {operation === "share" ? (
                        <Progress>Sending suggestion…</Progress>
                      ) : (
                        "Suggest anonymously"
                      )}
                    </button>
                  ) : (
                    <p>Refresh this listing first.</p>
                  )}
                </>
              ) : (
                <>
                  {details ? (
                    <>
                      <p>
                        Checked {datedTime(details.checked, destination.zone)}
                      </p>
                      <FactSources
                        facts={details.facts}
                        zone={destination.zone}
                      />
                      <div className={s.preview}>
                        <b>{hours(details)}</b>
                        <p>
                          {details.siteHours
                            ? "Venue website hours checked."
                            : "Special hours unconfirmed."}{" "}
                          {details.opens !== undefined &&
                            "Times reflect the planned activity window."}
                        </p>
                        <b>{price(details)}</b>
                        <p>
                          {details.price === undefined
                            ? "No confirmed total."
                            : details.meal
                              ? "Set meal from the venue website."
                              : details.price
                                ? "Admission cross-checked with the venue website."
                                : "Listed as free admission."}
                        </p>
                      </div>
                    </>
                  ) : (
                    <p>
                      Details have expired. Check the listing before planning.
                    </p>
                  )}
                  Travel costs are still unknown.
                </>
              )}
              <button onClick={() => dialog.current?.close()}>Close</button>
            </>
          )}
        </dialog>
      </div>
    </>
  );
}
