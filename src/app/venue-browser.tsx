import { galleryProfile } from "../venue-copy";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { VenueMap, type Pin } from "./venue-map";
import "./venue-browser.css";

export type Venue = Pin & { url: string; meta: string };
type Props = {
  title: string;
  bell?: ReactNode;
  date: string;
  back: () => void;
  tabs?: ReactNode;
  loading?: boolean;
  venues: Venue[];
  index: number;
  select: (index: number) => void;
  label: string;
  match?: boolean;
  venueOnly?: boolean;
  best?: boolean;
  info: () => void;
  description: ReactNode;
  extra: ReactNode;
  actions: ReactNode;
  status?: ReactNode;
  empty?: ReactNode;
};

function hasPhoto(venue: Pin) {
  return galleryProfile(venue)?.name === "Nike Art Gallery";
}
export function Thumbnail({ venue }: { venue: Pin }) {
  const [failed, setFailed] = useState(false);
  const photo = hasPhoto(venue) && !failed;
  return (
    <img
      draggable={false}
      className={photo ? "thumbnail" : "thumbnail illustration"}
      alt=""
      src={photo ? "/brand/nike-gallery.jpg" : "/brand/sol-exploring.svg"}
      onError={() => setFailed(true)}
    />
  );
}
export function PhotoCredit({ venue }: { venue: Pin }) {
  return hasPhoto(venue) ? (
    <p>
      Photo by{" "}
      <a
        href="https://commons.wikimedia.org/wiki/File:Lagos_Lekki_Nike_Art_Gallery_Aug_2026_IMG_6951b.jpg"
        target="_blank"
        rel="noreferrer"
      >
        FrankvEck · Wikimedia Commons
      </a>{" "}
      ·{" "}
      <a
        href="https://creativecommons.org/licenses/by-sa/4.0/"
        target="_blank"
        rel="noreferrer"
      >
        CC BY-SA 4.0
      </a>{" "}
      · Cropped to fit.
    </p>
  ) : null;
}
export function Directions({ venue }: { venue: Pin }) {
  const point = venue.point;
  if (!point) return null;
  return (
    <a
      className="action"
      href={`https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lon}`}
      target="_blank"
      rel="noreferrer"
    >
      Directions
    </a>
  );
}
const heights = ["low", "middle", "high"] as const;
export function VenueBrowser({
  title,
  bell,
  date,
  back,
  tabs,
  venues,
  loading,
  index,
  select,
  label,
  info,
  match,
  venueOnly,
  best,
  description,
  extra,
  actions,
  status,
  empty,
}: Props) {
  const [level, setLevel] = useState<(typeof heights)[number]>("middle");
  const [list, setList] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reset, setReset] = useState(0);
  const sheet = useRef<HTMLElement>(null);
  const venue = venues[index];
  const mapped = venues.length > 0 && venues.every((v) => v.point);
  const showList = list || !mapped;
  const expanded = level === "high";
  const start = useRef(0),
    dragged = useRef(false);
  const swipe = useRef<[number, number] | null>(null);
  function choose(i: number) {
    select(i);
    if (level === "low" || showList) setLevel("middle");
  }
  function step(d: number) {
    choose((index + d + venues.length) % venues.length);
  }
  useEffect(() => {
    const el = sheet.current!;
    const measure = () => {
      el.parentElement!.style.setProperty(
        "--occupied",
        (matchMedia("(min-width:1001px)").matches ? 0 : el.offsetHeight) + "px",
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.parentElement!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    sheet.current!.scrollTop = 0;
  }, [venue?.url, level]);
  useEffect(() => {
    if (!venue) setLevel("middle");
  }, [venue]);
  useEffect(() => {
    const desktop = matchMedia("(min-width:1001px)");
    function restore() {
      if (desktop.matches) setLevel((h) => (h === "low" ? "middle" : h));
    }
    desktop.addEventListener("change", restore);
    return () => desktop.removeEventListener("change", restore);
  }, []);
  const toggle = (
    <button
      id={match ? "reviewPlan" : "more"}
      aria-expanded={expanded}
      aria-controls="extra"
      onClick={() => setLevel(expanded ? "middle" : "high")}
    >
      {match && !venueOnly
        ? expanded
          ? "Close plan"
          : "Review plan"
        : expanded
          ? "Less detail"
          : "More details"}
    </button>
  );
  return (
    <main className="venue-browser" data-level={level}>
      {!showList && (
        <VenueMap
          pins={venues}
          active={index}
          choose={choose}
          reset={reset}
          level={level}
          unavailable={() => {
            setList(true);
            setFailed(true);
          }}
        />
      )}
      <header>
        <div className="lead">
          <button
            className="return"
            aria-label="Back to room"
            title="Back to room"
            onClick={back}
          >
            <Icon name="back" />
          </button>
          <div className="trip">
            <h1 title={title}>{title}</h1>
            <span>{date}</span>
          </div>
          {mapped && (
            <div className="views">
              <button
                onClick={() => {
                  setFailed(false);
                  setList(!showList);
                  setLevel("middle");
                }}
              >
                {showList ? "Map" : "List"}
              </button>
            </div>
          )}
        </div>
        <div className="top-tools">
          {tabs}
          {bell}
        </div>
      </header>
      {!showList && (
        <div id="maptools">
          <button
            id="reset"
            onClick={() => {
              setLevel("middle");
              setReset((n) => n + 1);
            }}
          >
            Show all
          </button>
        </div>
      )}
      {showList && (
        <section id="list" aria-label="Venue list">
          <div id="status" role="status">
            {failed
              ? "The map is unavailable. All places are listed here."
              : venues.length && !mapped
                ? "Some places have no map position. Showing all places in the list."
                : null}
          </div>
          <div id="choices" aria-busy={!!loading}>
            {loading &&
              [0, 1, 2].map((row) => (
                <div className="place-placeholder" key={row} aria-hidden="true">
                  <i />
                  <span />
                </div>
              ))}
            {venues.map((v, i) => (
              <button
                className="choice"
                key={v.url + i}
                aria-pressed={i === index}
                onClick={() => choose(i)}
              >
                <Thumbnail venue={v} />
                <div>
                  {v.name}
                  <span>{v.meta}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
      <section
        id="sheet"
        ref={sheet}
        className={!venue ? "empty" : match ? "matched" : ""}
        aria-label="Venue"
      >
        <button
          id="handle"
          disabled={!venue}
          aria-label={
            expanded
              ? "Collapse venue details"
              : level === "middle"
                ? "Tuck away venue"
                : "Show venue"
          }
          aria-expanded={level !== "low"}
          onPointerDown={(e) => {
            start.current = e.clientY;
            dragged.current = false;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={(e) => {
            const dy = e.clientY - start.current;
            if (Math.abs(dy) < 20) return;
            dragged.current = true;
            setLevel(
              heights[
                Math.min(
                  2,
                  Math.max(0, heights.indexOf(level) + (dy < 0 ? 1 : -1)),
                )
              ]!,
            );
          }}
          onClick={(e) => {
            if (!dragged.current || !e.detail)
              setLevel(level === "middle" ? "low" : "middle");
            dragged.current = false;
          }}
        >
          <span />
        </button>
        <div className="inner">
          {venue ? (
            <>
              <div
                id="summary"
                onPointerDown={(e) => {
                  swipe.current = [e.clientX, e.clientY];
                }}
                onPointerUp={(e) => {
                  const pos = swipe.current;
                  swipe.current = null;
                  if (
                    pos &&
                    Math.abs(e.clientY - pos[1]) < 45 &&
                    Math.abs(e.clientX - pos[0]) > 45
                  )
                    step(e.clientX < pos[0] ? 1 : -1);
                }}
              >
                <div className="eyebrow">
                  {match ? (
                    <img
                      id="number"
                      alt=""
                      src={best ? "/brand/sol-wink.svg" : "/brand/sol.png"}
                    />
                  ) : (
                    <b className="ordinal">{index + 1}</b>
                  )}
                  <b id="kind">{label}</b>
                  <button
                    className="info"
                    aria-label="Sources and details"
                    title="Sources and details"
                    aria-haspopup="dialog"
                    onClick={info}
                  >
                    <Icon name="info" />
                  </button>
                </div>
                {venues.length > 1 && (
                  <div id="pager">
                    <button
                      aria-label="Previous venue"
                      onClick={() => step(-1)}
                    >
                      <Icon name="back" />
                    </button>
                    <span id="counter">
                      {index + 1} / {venues.length}
                    </span>
                    <button aria-label="Next venue" onClick={() => step(1)}>
                      <Icon name="next" />
                    </button>
                  </div>
                )}
                <div id="visual">
                  <Thumbnail venue={venue} key={venue.url} />
                </div>
                <div className="title" aria-live="polite">
                  <h2>{venue.name}</h2>
                  <div id="meta">{venue.meta}</div>
                </div>
                <div id="subtitle">{description}</div>
              </div>
              <div id="extra" hidden={!expanded}>
                {extra}
              </div>
              <div id="actions">
                {actions}
                {match && toggle}
              </div>
              {!match && (
                <div className="foot">
                  {toggle}
                  <a
                    href="https://www.geoapify.com/"
                    rel="noreferrer"
                    target="_blank"
                  >
                    Places by Geoapify
                  </a>
                </div>
              )}
            </>
          ) : (
            empty
          )}
        </div>
      </section>
      <div id="notice" role="status">
        {status}
      </div>
    </main>
  );
}
