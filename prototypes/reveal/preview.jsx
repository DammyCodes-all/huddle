import { useState, useRef, useLayoutEffect, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "../../src/tokens.css";
import { MapWithBackup } from "../decision-map/backup";
import { WelcomeIcon as Icon } from "../../src/app/welcome-icon";
import { Directions, PhotoCredit } from "../../src/app/venue-browser";
import { Whatsapp } from "../../src/app/share-actions";
import { Stamp } from "../../src/app/stamps";
import { CalendarSticker } from "../../src/app/room-preview";
import { Wallet } from "../../src/app/plan";
import { lockIcon } from "../../src/app/conversation-art";
import { clock, clockRange } from "../../src/time";
import "./style.css";

const venue = {
  name: "Nike Art Gallery",
  activity: "gallery",
  point: { lat: 6.4315, lon: 3.4819 },
};
const invite =
  "You’re invited to a Huddle! Open the invitation to see the latest plan and reply privately.";
const link = location.href.split(/[?#]/)[0] + "#invite";
const status = ["Going", "Maybe", "Can’t make it"];
function Modal({ close, children }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector("#heading[tabindex]")?.focus({ preventScroll: true });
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
function App() {
  useEffect(() => {
    function sync() {
      if (location.hash === "#invite") {
        access("invite");
        show("");
        setReply("");
      }
    }
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const [gate, access] = useState(location.hash === "#invite" ? "invite" : "");
  const [modal, show] = useState(() => {
      const view = new URLSearchParams(location.search).get("view");
      if (gate) return "";
      return view === "costs" ? "cost" : view === "calendar" ? "calendar" : "";
    }),
    [reply, setReply] = useState(""),
    [pick, choose] = useState(""),
    [late, join] = useState(false);
  const [changed, change] = useState(() => {
    try {
      return localStorage.getItem("huddle:demo:reveal:changed") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    function syncPlan(e) {
      if (e.key !== "huddle:demo:reveal:changed") return;
      change(e.newValue === "1");
      setReply("");
      show("");
      mark(false);
    }
    window.addEventListener("storage", syncPlan);
    return () => window.removeEventListener("storage", syncPlan);
  }, []);
  const [small, fold] = useState(false),
    [reset, center] = useState(0),
    [copy, setCopy] = useState(""),
    [read, mark] = useState(false);
  const sheet = useRef(),
    drag = useRef();
  const start = changed ? 840 : 720,
    time = clockRange(start, start + 60);
  // This demo is set in Lagos (UTC+1) on 2 January 2027.
  function utc(minutes) {
    return new Date(Date.UTC(2027, 0, 2, 0, minutes - 60))
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(".000", "");
  }
  const begins = utc(start),
    ends = utc(start + 60);
  const google =
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: "Gallery day (Huddle demo)",
      dates: begins + "/" + ends,
      ctz: "Africa/Lagos",
      location: "Nike Art Gallery, Lekki, Lagos",
      details: "Meet at the main entrance.",
    });
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Huddle//Plan preview//EN",
    "BEGIN:VEVENT",
    "UID:gallery-demo-jan2@huddle.invalid",
    "SEQUENCE:" + Number(changed),
    "DTSTAMP:20261228T120000Z",
    "DTSTART:" + begins,
    "DTEND:" + ends,
    "SUMMARY:Gallery day (Huddle demo)",
    "LOCATION:Nike Art Gallery\\, Lekki\\, Lagos",
    "DESCRIPTION:Meet at the main entrance.",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  function rsvp() {
    choose(reply);
    show("rsvp");
  }
  function scenario(type) {
    setReply("");
    mark(false);
    fold(false);
    show("");
    join(false);
    if (type === "guest") {
      access("invite");
      return;
    }
    change(type === "change");
    try {
      localStorage.setItem(
        "huddle:demo:reveal:changed",
        type === "change" ? "1" : "0",
      );
    } catch {}
    center((n) => n + 1);
  }
  useLayoutEffect(() => {
    if (gate) return;
    const el = sheet.current;
    const ob = new ResizeObserver(() =>
      el.parentNode.style.setProperty(
        "--occupied",
        innerWidth > 1000 ? "0px" : el.offsetHeight + "px",
      ),
    );
    ob.observe(el);
    return () => ob.disconnect();
  }, [gate]);
  useEffect(() => {
    if (!gate) sheet.current.scrollTop = 0;
  }, [small, changed, gate]);
  useEffect(() => {
    setCopy("");
  }, [modal]);
  const sol = <img className="sol" src="/brand/sol-celebrating.svg" alt="" />;
  if (gate)
    return (
      <div className="gate">
        <article>
          <img width="116" src="/brand/peekaboo.svg" alt="Huddle" />
          <img width="182" src="/brand/sol-welcome.svg" alt="" />
          <h1>{gate === "invite" ? "You’re invited!" : "Request ready"}</h1>
          <p>
            {gate === "invite"
              ? "Your friends have a plan. Join the room to see where and when."
              : "In Huddle, the host would need to let you in. Try the next step as a late guest."}
          </p>
          <button
            className="btn yellow"
            onClick={() => {
              if (gate === "invite") access("request");
              else {
                access("");
                join(true);
                setReply("");
              }
            }}
          >
            {gate === "invite" ? "Request to join" : "Simulate admission"}
          </button>
          <small>Interactive demo · No request is sent</small>
        </article>
      </div>
    );
  return (
    <main
      className="venue-browser reveal"
      data-level={small ? "low" : "middle"}
    >
      <MapWithBackup
        pins={[venue]}
        active={0}
        choose={() => fold(false)}
        level="high"
        reset={reset}
      />
      <header>
        <div className="lead">
          <button aria-label="Back to room" onClick={() => show("room")}>
            <Icon name="back" />
          </button>
          <div className="trip">
            <h1>Gallery day</h1>
            <span>Lagos · Sat 2 Jan</span>
          </div>
          <button
            aria-label="Room updates"
            className="bell"
            onClick={() => {
              mark(true);
              show("updates");
            }}
          >
            <svg
              width="23"
              height="23"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path d="M5 10a7 7 0 0 1 14 0c0 5 3 5 2 7-1 1-17 1-18 0-1-2 3-2 2-7ZM9 21q3 3 6 0M12 2V1" />
            </svg>
            {!read && <i />}
          </button>
          <div className="views">
            <button onClick={() => show("demo")}>Demo</button>
          </div>
        </div>
      </header>
      <div id="maptools">
        <button id="reset" onClick={() => center((n) => n + 1)}>
          <Icon name="pin" /> Recenter
        </button>
      </div>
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
            Nike Art Gallery · {clock(start)} <Icon name="up" />
          </button>
        ) : (
          <div className="content">
            <div className="intro">
              <div>
                <b>
                  {late
                    ? "WELCOME IN"
                    : changed
                      ? "TIME UPDATED"
                      : "GROUP CHOICE"}
                </b>
                <h2>
                  {late
                    ? "You’re invited!"
                    : changed
                      ? "New time!"
                      : "It’s a plan!"}
                </h2>
              </div>
              {sol}
            </div>
            {(changed || late) && (
              <p className="note">
                {late
                  ? "The group has decided. You can still RSVP."
                  : "Moved from 12:00 PM to 2:00 PM."}
                {changed && !late && !reply && " Please RSVP again."}
              </p>
            )}
            <div className="ticket">
              <div className="cover">
                <img src="/brand/nike-gallery.jpg" alt="" />
                <span>
                  <strong>Nike Art Gallery</strong>
                  <small>
                    <Icon name="pin" /> Lekki, Lagos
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
                  Date<b>Sat, 2 Jan</b>
                </span>
                <span>
                  Time<b>{time}</b>
                </span>
                <span>
                  Entry<b>Free</b>
                </span>
              </div>
              <div className="meet">
                <Icon name="pin" /> Meet at the main entrance
              </div>
            </div>
            <div className="twins">
              <button className="btn yellow" onClick={rsvp}>
                {lockIcon}
                {reply || "My RSVP"}
                {reply && <Icon name="edit" />}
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
              <Directions venue={venue} />
              <button onClick={() => show("cost")}>My costs</button>
              <button onClick={() => show("calendar")}>Add to calendar</button>
            </div>
          </div>
        )}
      </section>
      {modal && (
        <Modal key={modal} close={() => show("")}>
          {modal === "demo" && (
            <>
              <h2 id="heading">Try the flow</h2>
              <p>Sample plans and replies. Nothing is sent to your friends.</p>
              <button className="btn yellow" onClick={() => scenario("reveal")}>
                Replay the reveal
              </button>
              <button className="btn" onClick={() => scenario("change")}>
                Change the agreed time
              </button>
              <button className="btn" onClick={() => scenario("guest")}>
                Open as a late guest
              </button>
            </>
          )}
          {modal === "room" && (
            <>
              <div className="center">
                {sol}
                <h2 id="heading">Gallery day</h2>
                <p>Saturday 2 January · Lagos</p>
              </div>
              <p>
                The group chose Nike Art Gallery. Everyone can reply in their
                own time.
              </p>
              <button className="btn yellow" onClick={() => show("")}>
                See group choice
              </button>
              <button className="btn" onClick={rsvp}>
                {reply ? "Change my RSVP" : "Reply privately"}
              </button>
            </>
          )}
          {modal === "updates" && (
            <>
              <h2 id="heading">Room updates</h2>
              {changed && (
                <p className="row">
                  <Stamp kind="change" />
                  The visit now starts at 2:00 PM.
                </p>
              )}
              <p className="row">
                <Stamp kind="result" />
                The group chose Nike Art Gallery.
              </p>
              <button className="btn blue" onClick={() => show("")}>
                Open current plan
              </button>
            </>
          )}
          {modal === "rsvp" && (
            <>
              <span className="private">{lockIcon} Only you</span>
              <h2 id="heading">Can you make it?</h2>
              <p>Sat, 2 Jan · {time}</p>
              {status.map((s) => (
                <button
                  key={s}
                  className="btn option"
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
                disabled={!pick}
                onClick={() => {
                  setReply(pick);
                  show("");
                }}
              >
                Save my RSVP
              </button>
            </>
          )}
          {modal === "sources" && (
            <>
              <h2 id="heading">Data sources</h2>
              <PhotoCredit venue={venue} />
              <p>Sample time and costs. Check venue hours before leaving.</p>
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
              <div className="cost-slip">
                <div className="cost-sum">
                  <div>
                    Estimated total<strong>₦1,000</strong>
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
                      Gallery entry
                    </dt>
                    <dd>Free</dd>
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
                        <path fill="#101344" d="M7 31h7v9H7zm27 0h7v9h-7Z" />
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
                    <dd>₦1,000</dd>
                  </div>
                </dl>
              </div>
              <p className="cost-note">
                Sample fare. Traffic and tolls may change the total.
              </p>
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
                    <strong>Sat, 2 Jan 2027</strong>
                    <time>{time}</time>
                  </div>
                  <CalendarSticker day="2027-01-02" />
                </div>
                <div className="event-place">
                  <Icon name="pin" />
                  <div>
                    <b>{venue.name}</b>
                    <span>Main entrance · Lekki, Lagos</span>
                  </div>
                </div>
              </div>
              <div className="calendar-options">
                <a
                  className="btn yellow"
                  href={google}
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
                  download="Gallery-day-demo.ics"
                  href={
                    "data:text/calendar;charset=utf-8," +
                    encodeURIComponent(ics)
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
              {changed && (
                <small className="calendar-change">
                  Already saved the earlier time? Update it in your calendar.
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
                <img src="/brand/peekaboo.svg" alt="Huddle" width="85" />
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
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    setCopy("Copied");
                  } catch {
                    setCopy("manual");
                  }
                }}
              >
                {copy === "Copied" ? "Copied" : "Copy demo link"}
              </button>
              {copy === "manual" && (
                <input
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                />
              )}
              <small>
                Demo link · Only you can open this preview. WhatsApp opens a
                draft.
              </small>
            </>
          )}
        </Modal>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
