import { useEffect, useRef, useState } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Destination } from "./conversation";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { clock } from "./outing";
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
  const [busy, setBusy] = useState(false);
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
    op: string,
    action?: "save" | "remove" | "share",
    place?: Place,
  ) {
    const ticket = ++sequence.current;
    if (op !== "places") {
      setBusy(true);
      setNote("");
    }
    setError("");
    try {
      const result = await request(
        op,
        place ? { action, url: place.url } : undefined,
      );
      if (ticket !== sequence.current) return;
      setNow(Date.now());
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
      if (ticket === sequence.current) setBusy(false);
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
    if (!feed || busy || error) return;
    const timer = setTimeout(
      () => void load("places"),
      feed.pending ? 2000 : 15000,
    );
    return () => clearTimeout(timer);
  }, [feed, busy, error]);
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
  const price = (item: Listing) =>
    item.price === undefined
      ? "Price unknown"
      : item.price === 0
        ? "Free entry"
        : new Intl.NumberFormat("en-NG", {
            style: "currency",
            currency: destination.currency,
            minimumFractionDigits: 0,
          }).format(item.price / 10 ** destination.digits) +
          (item.meal ? " set meal" : " entry");
  const hours = (item: Listing) =>
    item.opens === undefined || item.closes === undefined
      ? "Hours unconfirmed"
      : clock(item.opens) + "–" + clock(item.closes);
  return (
    <main className={s.page}>
      <div className={s.wrap}>
        <header>
          <img src="/brand/peekaboo.png" alt="Huddle" width="106" />
          <button onClick={back}>
            <Icon name="back" />
            Back to room
          </button>
        </header>
        <section className={s.hero}>
          <div>
            <b>{date}</b>
            <h1>
              {feed?.proposal ? (
                <>
                  Places for <bdi>{feed.proposal}</bdi>
                </>
              ) : (
                "Explore " + destination.city
              )}
            </h1>
            <p>
              Save a place privately or suggest it to everyone without your
              name.
            </p>
          </div>
          <img src="/brand/sol-exploring.png" alt="" />
        </section>
        <nav aria-label="Explore places">
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                setNote("");
              }}
            >
              {t}
              {t === "Saved" && feed ? " (" + feed.saved.length + ")" : ""}
            </button>
          ))}
        </nav>
        {error && (
          <div role="alert" className={s.box}>
            {error}
            <button
              disabled={busy}
              onClick={() => void load(feed ? "places" : "browse")}
            >
              Refresh places
            </button>
          </div>
        )}
        <div role="status" className={s.status}>
          {note ||
            (!error && (!feed || feed.pending || (busy && !current.length))
              ? "Checking local listings…"
              : "")}
        </div>
        {tab === "Room" && (
          <p>Anonymous suggestions appear in batches. These aren’t votes.</p>
        )}
        {feed &&
          !list?.length &&
          !(tab === "All places" && (feed.pending || busy || error)) && (
            <div className={s.box}>
              <h2>
                {tab === "Saved"
                  ? "No private saves yet"
                  : tab === "Room"
                    ? "No suggestions yet"
                    : feed.proposal
                      ? "No verified places for this idea yet"
                      : "No verified places yet"}
              </h2>
              {tab === "All places" ? (
                <>
                  <p>
                    Listings may be missing or temporarily unavailable. Your
                    plans haven’t changed.
                  </p>
                  <button
                    className={s.primary}
                    onClick={() => void load("browse")}
                  >
                    Try again
                  </button>
                </>
              ) : (
                <button onClick={() => setTab("All places")}>
                  Browse places
                </button>
              )}
            </div>
          )}
        <section className={s.grid}>
          {list?.map((place) => {
            const item = lookup(place);
            const saved = feed?.saved.some((x) => x.url === place.url);
            const shared = feed?.shared.some((x) => x.url === place.url);
            const art =
              place.activity === "beach"
                ? "beach"
                : place.activity === "cinema"
                  ? "cinema"
                  : ["restaurant", "cafe"].includes(place.activity)
                    ? "dinner"
                    : ["park", "zoo"].includes(place.activity)
                      ? "picnic"
                      : "games";
            return (
              <article key={place.url}>
                <div className={s.top} data-art={art}>
                  <img
                    src={
                      "/brand/activity-" +
                      art +
                      (art === "beach" ? ".svg" : ".png")
                    }
                    alt=""
                  />
                  <b>{labels[place.activity]}</b>
                  <h2>
                    <bdi>{place.name}</bdi>
                  </h2>
                </div>
                <strong
                  className={item?.price === undefined ? s.gap : undefined}
                >
                  {item ? price(item) : "Needs a fresh check"}
                </strong>
                <div>{item ? hours(item) : "Current details unavailable"}</div>
                <button
                  className={s.link}
                  onClick={() => select({ place, share: false })}
                >
                  <Icon name="info" />
                  Check sources
                </button>
                <div className={s.row}>
                  {(item || saved) && (
                    <button
                      aria-pressed={!!saved}
                      disabled={busy}
                      onClick={() =>
                        void load(
                          "placeChange",
                          saved ? "remove" : "save",
                          place,
                        )
                      }
                    >
                      <svg
                        aria-hidden="true"
                        width="18"
                        height="20"
                        viewBox="0 0 24 24"
                      >
                        <path
                          stroke="currentColor"
                          strokeWidth="2"
                          fill={saved ? "currentColor" : "none"}
                          d="M5 3h14v18l-7-5-7 5Z"
                        />
                      </svg>
                      {saved ? "Saved" : "Save"}
                    </button>
                  )}
                  {shared ? (
                    <button
                      disabled={tab === "Room"}
                      onClick={() => setTab("Room")}
                    >
                      In room
                    </button>
                  ) : (
                    item && (
                      <button
                        className={s.primary}
                        disabled={busy}
                        onClick={() => select({ place, share: true })}
                      >
                        <Icon name="idea" />
                        Suggest
                      </button>
                    )
                  )}
                </div>
              </article>
            );
          })}
        </section>
        {!!list?.length && (
          <footer>
            Local time · {destination.zone}. Travel there and back still needs
            checking. Unknown prices can’t confirm a firm budget.
            <p>
              Places by{" "}
              <a
                href="https://www.geoapify.com/"
                rel="noreferrer"
                target="_blank"
              >
                Geoapify
              </a>{" "}
              · ©{" "}
              <a
                href="https://www.openstreetmap.org/copyright"
                rel="noreferrer"
                target="_blank"
              >
                OpenStreetMap contributors
              </a>
            </p>
          </footer>
        )}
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
                      onClick={() => {
                        dialog.current?.close();
                        void load("placeChange", "share", selected.place);
                      }}
                    >
                      Suggest anonymously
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
                        Checked{" "}
                        {new Date(details.checked).toLocaleString("en-GB", {
                          timeZone: destination.zone,
                        })}{" "}
                        · {destination.zone}
                      </p>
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
                  <p>
                    <a
                      target="_blank"
                      rel="noreferrer"
                      href={selected.place.url}
                    >
                      View OpenStreetMap listing
                    </a>
                  </p>
                  Travel costs are still unknown.
                </>
              )}
              <button onClick={() => dialog.current?.close()}>Close</button>
            </>
          )}
        </dialog>
      </div>
    </main>
  );
}
