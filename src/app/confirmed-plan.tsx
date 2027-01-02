import { FactSources } from "./venue-evidence";
import { venueContext } from "../venue-context";
import { Opening, Progress, type PendingAction } from "./progress";
import { useState, useRef, useLayoutEffect, useEffect } from "react";
import { VenueMap } from "./venue-map";
import type { Identity } from "./room";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { calendarEvent } from "../calendar";
import { sharePath } from "../social";
import { money } from "./group-match";
import { Thumbnail } from "./venue-browser";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { Directions, PhotoCredit } from "./venue-browser";
import { Whatsapp } from "./share-actions";

import { CalendarSticker } from "./room-preview";
import { Wallet } from "./plan";
import { lockIcon } from "./conversation-art";
import { clock, clockRange } from "../time";
import "./confirmed-plan.css";

const invite =
  "You’re invited to a Huddle! Open the invitation to see the latest plan and reply privately.";
const status = ["Going", "Maybe", "Can’t make it"] as const;
function Modal({
  close,
  children,
}: {
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLElement>("#heading[tabindex]")?.focus({
      preventScroll: true,
    });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="heading"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <button className="close" aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
        {children}
      </section>
    </dialog>
  );
}

type Send = <T>(op: string, data: object) => Promise<T>;
type Watch = NonNullable<FunctionReturnType<typeof api.guests.watch>>;
type Mine = FunctionReturnType<typeof api.decisions.myPlan>;

export function Admission({ roomId, send }: { roomId: string; send: Send }) {
  const [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  if (opening) return <Opening />;
  async function submit() {
    if (busy) return;
    setBusy(true);
    fail("");
    try {
      if (!code)
        setCode(
          (await send<{ code: string }>("requestEntry", { roomId, name })).code,
        );
      else if (await send("claimEntry", { roomId })) {
        setOpening(true);
        location.reload();
      } else fail("Waiting for the host. Check again in a moment.");
    } catch {
      fail(
        "Couldn’t open the plan. Check with the host or use your private recovery link.",
      );
      setCode("");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="gate">
      <article>
        <img width="116" src="/brand/wordmark.svg" alt="Huddle" />
        <img width="182" src="/brand/sol-welcome.svg" alt="" />
        <h1>{code ? "Request sent" : "You’re invited!"}</h1>
        {code ? (
          <p>
            Tell the host your code <b>{code}</b> privately. Check back here
            within 10 minutes.
          </p>
        ) : (
          <>
            <p>
              Ask the host to join and see the plan. Room members will see your
              name.
            </p>
            <input
              disabled={busy}
              aria-label="Your name"
              value={name}
              placeholder="Your name"
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
          </>
        )}
        {error && <p role="status">{error}</p>}
        <button
          className="btn yellow"
          disabled={busy || !name.trim()}
          aria-busy={busy || undefined}
          onClick={submit}
        >
          {busy ? (
            <Progress>
              {code ? "Checking access…" : "Sending request…"}
            </Progress>
          ) : code ? (
            "Check access"
          ) : (
            "Request to join"
          )}
        </button>
        <a href="/">Back home</a>
      </article>
    </main>
  );
}
type Props = {
  me: Pick<Identity, "role" | "roomId" | "round">;
  dest: NonNullable<Identity["destination"]>;
  winner: NonNullable<NonNullable<Watch["decision"]>["winner"]>;
  title: string;
  late: boolean;
  requests: Watch["requests"];
  connected: boolean;
  send: Send;
  bell: React.ReactNode;
  panel: React.ReactNode;
};
export function ConfirmedPlan({
  me,
  dest,
  winner: venue,
  title,
  late,
  requests,
  connected,
  send,
  bell,
  panel,
}: Props) {
  const { roomId, round } = me;
  const link = location.origin + sharePath("plan") + "#room=" + roomId;
  const [modal, show] = useState(""),
    [pick, choose] = useState<Mine["reply"] | "">(""),
    [small, fold] = useState(false),
    [reset, center] = useState(0),
    [copy, setCopy] = useState(""),
    [list, setList] = useState(!venue.point);
  const [mine, setMine] = useState<Mine>(),
    [error, fail] = useState(""),
    [saving, setSaving] = useState<PendingAction | null>(null);
  const busy = !!saving;
  const [attempt, retry] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const reply = mine?.reply ?? "";
  const detailsStatus = loadFailed ? (
    <div role="alert">
      Couldn’t load your private details.
      <button
        className="btn"
        onClick={() => {
          setLoadFailed(false);
          retry((n) => n + 1);
        }}
      >
        Try again
      </button>
    </div>
  ) : !mine ? (
    <Progress>Loading your RSVP and costs…</Progress>
  ) : null;
  const sheet = useRef<HTMLElement>(null),
    drag = useRef(0);
  useEffect(() => {
    let active = true;
    send<Mine>("myPlan", { roomId, round })
      .then((value) => {
        if (active) setMine(value);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, [send, roomId, round, attempt]);
  async function save(
    key: string,
    op: "rsvp" | "revise" | "admit",
    extra: object = {},
  ) {
    if (busy) return;
    setSaving({
      key,
      label:
        op === "revise"
          ? "Opening a new round…"
          : op === "admit"
            ? "Updating access…"
            : "Saving your RSVP…",
    });
    fail("");
    try {
      await send(op, { roomId, round, ...extra });
      if (op === "rsvp" && pick) setMine({ ...mine, reply: pick });
      show((current) => (current === modal ? "" : current));
    } catch {
      fail("Couldn’t save. Check your connection and the latest plan.");
    } finally {
      setSaving(null);
    }
  }
  function rsvp() {
    choose(reply);
    show("rsvp");
  }
  const changed = round > 1;
  const date = new Date(dest.day + "T12:00:00Z");
  const format = (year = false) =>
    date.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: year ? "numeric" : undefined,
      timeZone: "UTC",
    });
  const last = venue.onward?.at(-1) ?? venue,
    start = venue.start,
    end = last.start + last.duration,
    time = clockRange(start, end);
  const event = calendarEvent({
    day: dest.day,
    zone: dest.zone,
    start,
    end,
    title,
    place: venue.name + ", " + dest.city,
    uid: roomId,
    round,
  });
  const cost = mine?.cost;
  const activity = cost?.admissionMinor,
    travel = cost?.travelMinor;
  const amount = (n: number | null | undefined) =>
    n == null || !Number.isSafeInteger(n)
      ? "Unknown"
      : n === 0
        ? "Free"
        : money(dest, n);
  const total = activity == null || travel == null ? null : activity + travel;
  const context = venueContext(venue, amount);
  useLayoutEffect(() => {
    const el = sheet.current!;
    const ob = new ResizeObserver(() =>
      el.parentElement!.style.setProperty(
        "--occupied",
        innerWidth > 1000 ? "0px" : el.offsetHeight + "px",
      ),
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, []);
  useEffect(() => {
    sheet.current!.scrollTop = 0;
  }, [small, changed]);
  useEffect(() => {
    setCopy("");
  }, [modal]);
  const sol = <img className="sol" src="/brand/sol-celebrating.svg" alt="" />;
  return (
    <>
      {panel}
      <main
        className="venue-browser reveal"
        data-list={list}
        data-level={small ? "low" : "middle"}
      >
        {!list && (
          <VenueMap
            pins={[venue]}
            active={0}
            choose={() => fold(false)}
            level="high"
            reset={reset}
            unavailable={() => {
              setList(true);
              fold(false);
            }}
          />
        )}
        <header>
          <div className="lead">
            <button aria-label="Back to room" onClick={() => show("room")}>
              <Icon name="back" />
            </button>
            <div className="trip">
              <h1>{title}</h1>
              <span>
                {dest.city} · {format()}
              </span>
            </div>
            {venue.point && (
              <div className="views">
                <button
                  onClick={() => {
                    setList(!list);
                    fold(false);
                  }}
                >
                  {list ? "Map" : "List"}
                </button>
              </div>
            )}
            {bell}
          </div>
        </header>
        {!list && (
          <div id="maptools">
            <button id="reset" onClick={() => center((n) => n + 1)}>
              <Icon name="pin" /> Recenter
            </button>
          </div>
        )}
        <section id="sheet" ref={sheet}>
          <button
            id="handle"
            aria-label={small ? "Show invitation" : "Show more map"}
            onClick={(e) => {
              if (!e.detail || Math.abs(drag.current - e.clientY) < 26)
                fold(!small);
            }}
            onPointerDown={(e) => {
              drag.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={(e) => {
              if (Math.abs(drag.current - e.clientY) > 26)
                fold(e.clientY > drag.current);
            }}
          >
            <span />
          </button>
          {small ? (
            <button className="mini" onClick={() => fold(false)}>
              {venue.name} · {clock(start)} <Icon name="up" />
            </button>
          ) : (
            <div className="content">
              <div className="intro">
                <div>
                  <b>
                    {late
                      ? "WELCOME IN"
                      : changed
                        ? "PLAN UPDATED"
                        : "GROUP CHOICE"}
                  </b>
                  <h2>
                    {late
                      ? "You’re invited!"
                      : changed
                        ? "New plan!"
                        : "It’s a plan!"}
                  </h2>
                </div>
                {sol}
              </div>
              {(changed || late) && (
                <p className="note">
                  {late
                    ? "The group has decided. You can still RSVP."
                    : "The group agreed on a new plan."}
                  {changed && !late && mine && !reply && " Please RSVP again."}
                </p>
              )}
              {!connected && <p role="status">Reconnecting…</p>}
              {!modal && loadFailed && detailsStatus}
              {error && !modal && <p role="alert">{error}</p>}
              {!!requests?.length && (
                <button className="btn mint" onClick={() => show("requests")}>
                  Join requests ({requests.length})
                </button>
              )}
              {venue.venueOnly && (
                <p className="note">
                  Check your journey and total cost before heading out.
                </p>
              )}
              <div className="ticket">
                <div className="cover">
                  <Thumbnail venue={venue} />
                  <span>
                    <strong>{venue.name}</strong>
                    {venue.facts?.sessions?.[0] && (
                      <small>
                        {venue.facts.sessions[0].title} · {venue.duration} min
                      </small>
                    )}
                    <small>
                      <Icon name="pin" /> {dest.city}
                    </small>
                  </span>
                  <button
                    className="credit"
                    aria-label="Data sources"
                    onClick={() => show("sources")}
                  >
                    <Icon name="info" />
                  </button>
                </div>
                <div className="schedule">
                  <span>
                    Date<b>{format()}</b>
                  </span>
                  <span>
                    {venue.hoursUnverified ? "Proposed time" : "Time"}
                    <b>{time}</b>
                  </span>
                  {context.main && (
                    <span>
                      {context.main.label}
                      {context.main.unit && context.main.value !== "Free"
                        ? " / " + context.main.unit
                        : ""}
                      <b>{context.main.value}</b>
                    </span>
                  )}
                </div>
                {context.costs.slice(1).map((cost) => (
                  <div className="extra-cost" key={cost.label}>
                    <span>
                      {cost.label}
                      {cost.unit ? " / " + cost.unit : ""}
                    </span>
                    <b>{cost.value}</b>
                  </div>
                ))}
              </div>
              {context.alerts.length > 0 && (
                <p className="note">{context.alerts.join(" ")}</p>
              )}
              <details className="prepare" key={venue.url}>
                <summary>Before you go</summary>
                <p>Agree on a meeting point.</p>
                {context.tips.map((tip) => (
                  <p key={tip}>{tip}</p>
                ))}
              </details>
              <div className="twins">
                <button
                  className="btn yellow"
                  disabled={!mine || busy}
                  aria-busy={(!mine && !loadFailed) || undefined}
                  aria-label={
                    !mine && !loadFailed
                      ? "Loading your RSVP and costs…"
                      : undefined
                  }
                  onClick={rsvp}
                >
                  {!mine && !loadFailed ? (
                    <Progress>Loading RSVP…</Progress>
                  ) : (
                    <>
                      {lockIcon}
                      {reply || "My RSVP"}
                      {reply && <Icon name="edit" />}
                    </>
                  )}
                </button>
                <button className="btn blue" onClick={() => show("share")}>
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M12 16V3m-6 6 6-6 6 6M4 12v9h16v-9" />
                  </svg>
                  Share invite
                </button>
              </div>
              <div className="tools">
                {venue.point ? (
                  <Directions venue={venue} />
                ) : (
                  <a
                    className="action"
                    href={venue.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Venue
                  </a>
                )}
                <button onClick={() => show("cost")}>My costs</button>
                <button onClick={() => show("calendar")}>
                  Add to calendar
                </button>
              </div>
            </div>
          )}
        </section>
        {modal && (
          <Modal key={modal} close={() => show("")}>
            {error && <p role="alert">{error}</p>}
            {modal === "room" && detailsStatus}
            {modal === "requests" && (
              <>
                <h2 id="heading">Join requests</h2>
                <p>
                  Check each code privately with your friend before sharing the
                  plan.
                </p>
                {requests?.map((r) => (
                  <div key={r.id}>
                    <strong>
                      {r.name} · {r.code}
                    </strong>
                    <div className="twins">
                      {[true, false].map((allow) => {
                        const key = "admit-" + r.id + "-" + allow;
                        const loading = saving?.key === key;
                        return (
                          <button
                            key={String(allow)}
                            className="btn"
                            disabled={busy || !connected}
                            aria-busy={loading || undefined}
                            onClick={() =>
                              save(key, "admit", { id: r.id, allow })
                            }
                          >
                            {loading && saving ? (
                              <Progress>{saving.label}</Progress>
                            ) : allow ? (
                              "Admit"
                            ) : (
                              "Decline"
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </>
            )}
            {modal === "revise" && (
              <>
                <h2 id="heading">Start over?</h2>
                <p>
                  This retires the plan and reopens entry. Everyone will need to
                  reply, decide and RSVP again. The invitation link stays the
                  same.
                </p>
                <button
                  className="btn yellow"
                  disabled={busy || !connected}
                  aria-busy={saving?.key === "revise" || undefined}
                  onClick={() => save("revise", "revise")}
                >
                  {saving?.key === "revise" ? (
                    <Progress>{saving.label}</Progress>
                  ) : (
                    "Start new round"
                  )}
                </button>
              </>
            )}
            {modal === "room" && (
              <>
                <div className="center">
                  {sol}
                  <h2 id="heading">{title}</h2>
                  <p>
                    {format(true)} · {dest.city}
                  </p>
                </div>
                <p>
                  The group chose {venue.name}. Everyone can reply in their own
                  time.
                </p>
                <button className="btn yellow" onClick={() => show("")}>
                  See group choice
                </button>
                <button className="btn" disabled={!mine || busy} onClick={rsvp}>
                  {reply ? "Change my RSVP" : "Reply privately"}
                </button>
                {me.role === "host" && (
                  <button className="btn" onClick={() => show("revise")}>
                    Reopen suggestions
                  </button>
                )}
              </>
            )}
            {modal === "rsvp" && (
              <>
                <span className="private">{lockIcon} Only you</span>
                <h2 id="heading">Can you make it?</h2>
                <p>
                  {format()} · {time}
                </p>
                {status.map((s) => (
                  <button
                    key={s}
                    className="btn option"
                    disabled={busy}
                    aria-pressed={s === pick}
                    onClick={() => choose(s)}
                  >
                    {s}
                    <i />
                  </button>
                ))}
                <p>Your reply stays private. You can change it later.</p>
                <button
                  className="btn yellow"
                  disabled={!mine || !pick || busy || !connected}
                  aria-busy={saving?.key === "rsvp" || undefined}
                  onClick={() => save("rsvp", "rsvp", { reply: pick })}
                >
                  {saving?.key === "rsvp" ? (
                    <Progress>{saving.label}</Progress>
                  ) : (
                    "Save my RSVP"
                  )}
                </button>
              </>
            )}
            {modal === "sources" && (
              <>
                <h2 id="heading">Data sources</h2>
                <PhotoCredit venue={venue} />
                <FactSources facts={venue.facts} zone={dest.zone} />
                {!venue.facts?.evidence?.length &&
                  venue.facts?.checked !== undefined && (
                    <p>
                      OpenStreetMap
                      {venue.facts.site ? " and " + venue.facts.site : ""} ·
                      Checked{" "}
                      {new Date(venue.facts.checked).toLocaleString("en-GB", {
                        timeZone: dest.zone,
                      })}
                    </p>
                  )}
                <a href={venue.url} target="_blank" rel="noreferrer">
                  Venue source
                </a>
                <p>Check venue hours and prices before leaving.</p>
              </>
            )}
            {modal === "cost" && (
              <>
                <div className="cost-heading">
                  <h2 id="heading" tabIndex={-1}>
                    My costs
                  </h2>
                  <span className="private">{lockIcon} Only you</span>
                </div>
                {detailsStatus ?? (
                  <>
                    <div className="cost-slip">
                      <div className="cost-sum">
                        <div>
                          {cost?.ceiling ? "Maximum total" : "Estimated total"}
                          <strong>{amount(total)}</strong>
                        </div>
                        <Wallet />
                      </div>
                      <dl>
                        <div>
                          <dt>
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 48 48"
                              fill="none"
                              stroke="#101344"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <g transform="rotate(-14 24 24)">
                                <path
                                  fill="#ff7059"
                                  d="M8 11h32q3 0 3 3v6a4 4 0 0 0 0 8v6q0 3-3 3H8q-3 0-3-3v-6a4 4 0 0 0 0-8v-6q0-3 3-3Z"
                                />
                                <path strokeDasharray="2 5" d="M31 14v21" />
                                <path
                                  fill="#ffd514"
                                  d="M19 31q-11-8-6-12 3-2 6 2 4-5 7-1 3 4-7 11Z"
                                  strokeWidth="2.2"
                                />
                              </g>
                            </svg>
                            Activities &amp; entry
                          </dt>
                          <dd>{amount(activity)}</dd>
                        </div>
                        <div>
                          <dt>
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 48 48"
                              fill="none"
                              stroke="#101344"
                              strokeWidth="2.8"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path
                                fill="#101344"
                                d="M7 31h7v9H7zm27 0h7v9h-7Z"
                              />
                              <path
                                fill="#95dfff"
                                d="M8 22 12 11q1-3 5-3h14q4 0 5 3l4 11Z"
                              />
                              <path stroke="white" d="m16 17 4-5m2 5 2-2" />
                              <path d="m9 21-5-3m35 3 5-3" />
                              <rect
                                x="4"
                                y="21"
                                width="40"
                                height="15"
                                rx="5"
                                fill="#ffd514"
                              />
                              <circle cx="12" cy="28" r="3" fill="white" />
                              <circle cx="36" cy="28" r="3" fill="white" />
                              <path d="M21 31h6" />
                            </svg>
                            <span>
                              Travel<small>Includes ride home</small>
                            </span>
                          </dt>
                          <dd>{amount(travel)}</dd>
                        </div>
                      </dl>
                    </div>
                    <p className="cost-note">
                      {!cost
                        ? "No personal estimate is available for this plan."
                        : total === null
                          ? "Some prices are unknown. Check before leaving."
                          : "Based on your original reply. Prices can change."}
                    </p>
                  </>
                )}
                <button className="btn yellow" onClick={() => show("")}>
                  Done
                </button>
              </>
            )}
            {modal === "calendar" && (
              <>
                <h2 id="heading" tabIndex={-1}>
                  Add to calendar
                </h2>
                <div className="event-summary">
                  <div className="event-when">
                    <div>
                      <strong>{format(true)}</strong>
                      <time>{time}</time>
                    </div>
                    <CalendarSticker day={dest.day} />
                  </div>
                  <div className="event-place">
                    <Icon name="pin" />
                    <div>
                      <b>{venue.name}</b>
                      <span>Main entrance · {dest.city}</span>
                    </div>
                  </div>
                </div>
                {event ? (
                  <div className="calendar-options">
                    <a
                      className="btn yellow"
                      href={event.google}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <svg
                        aria-hidden="true"
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                      >
                        <path d="M6 3H18V6H6Z" fill="#265cda" />
                        <path d="M3 6Q3 3 6 3V18H3Z" fill="#4285f4" />
                        <path d="M18 3Q21 3 21 6V18H18Z" fill="#e54435" />
                        <path d="M3 18H18V21H6Q3 21 3 18" fill="#18a25b" />
                        <path fill="white" d="M6 6H18V18H6Z" />
                        <path d="M18 18H21L18 21Z" fill="#bb3029" />
                        <path
                          d="M8 9.7q2.4-2.4 3 .2 0 1.6-2 1.8 2.4-.1 2 2-.8 2.4-3 .3M13 10l2-1.4v6"
                          stroke="#265cda"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      Add to Google Calendar
                    </a>
                    <a
                      className="calendar-download"
                      download="Huddle.ics"
                      href={
                        "data:text/calendar;charset=utf-8," +
                        encodeURIComponent(event.ics)
                      }
                    >
                      <svg
                        aria-hidden="true"
                        width="19"
                        height="19"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 3v12m-5-5 5 5 5-5M4 16v2q0 3 3 3h10q3 0 3-3v-2" />
                      </svg>
                      Download calendar
                    </a>
                  </div>
                ) : (
                  <p>This time is unavailable in the destination time zone.</p>
                )}{" "}
                {changed && (
                  <small className="calendar-change">
                    Already saved the earlier plan? Update it in your calendar.
                  </small>
                )}
              </>
            )}
            {modal === "share" && (
              <>
                <h2 id="heading">Share invite</h2>
                <p>
                  Meeting details appear after admission. The same link follows
                  plan changes.
                </p>
                <div className="bubble">
                  <img src="/brand/wordmark.svg" alt="Huddle" width="85" />
                  <p>{invite}</p>
                  <small>{link}</small>
                </div>
                <a
                  className="btn mint"
                  href={
                    "https://wa.me/?text=" +
                    encodeURIComponent(invite + "\n\n" + link)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Whatsapp /> Share on WhatsApp
                </a>
                <button
                  className="btn"
                  disabled={copy === "copying"}
                  onClick={async () => {
                    setCopy("copying");
                    try {
                      await navigator.clipboard.writeText(link);
                      setCopy("Copied");
                    } catch {
                      setCopy("manual");
                    }
                  }}
                >
                  {copy === "copying"
                    ? "Copying…"
                    : copy === "Copied"
                      ? "Copied"
                      : "Copy link"}
                </button>
                {copy === "manual" && (
                  <input
                    readOnly
                    value={link}
                    onFocus={(e) => e.target.select()}
                  />
                )}
              </>
            )}
          </Modal>
        )}
      </main>
    </>
  );
}
