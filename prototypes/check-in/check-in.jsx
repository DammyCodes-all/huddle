import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { WelcomeIcon as Icon } from "../../src/app/welcome-icon";
import { SolPose } from "../../src/app/sol-pose";
import { Avatar, Choices } from "./avatars";

const intro = {
  room: [
    "waiting",
    "The crew’s ",
    "here.",
    "Everyone can see the group count. Your answers stay private.",
  ],
  guest: [
    "welcome",
    "You’re ",
    "invited!",
    "Join your friends now and reply when you’re ready.",
  ],
  avatars: [
    "exploring",
    "Find your ",
    "little twin.",
    "Pick a face for the room. You can change it later.",
  ],
  joined: ["celebrating", "You’re ", "in!", "Welcome to the crew."],
  returning: [
    "welcome",
    "Welcome ",
    "back!",
    "Your spot and your saved answers are still here.",
  ],
  profile: [
    "listening",
    "Make it ",
    "yours.",
    "Choose how your friends see you in this room.",
  ],
  recovery: [
    "thinking",
    "Switching ",
    "devices?",
    "Take your place in the room and your saved replies with you.",
  ],
  link: [
    "waiting",
    "Keep it ",
    "private.",
    "Only open this link on a device you trust.",
  ],
  transfer: [
    "listening",
    "One last ",
    "check.",
    "Make sure this is the device you want to use.",
  ],
  moved: [
    "welcome",
    "You’re ",
    "back!",
    "Your old device has been signed out.",
  ],
  expired: [
    "thinking",
    "Let’s ",
    "try again.",
    "Your place in the room is still saved.",
  ],
  host: [
    "waiting",
    "Your room, ",
    "your call.",
    "Choose when to close entry and when you’d like replies.",
  ],
  deadline: [
    "thinking",
    "When’s ",
    "good?",
    "Set a reply deadline for everyone in Lagos time.",
  ],
  close: [
    "listening",
    "All ",
    "here?",
    "Friends who’ve already joined can still reply.",
  ],
  freeze: [
    "listening",
    "Ready to ",
    "plan?",
    "Sol will only use confirmed replies.",
  ],
  closed: [
    "waiting",
    "Entry is ",
    "closed.",
    "Friends who already joined can still come back.",
  ],
  full: [
    "waiting",
    "Full ",
    "house!",
    "This room has reached its limit of 12 friends.",
  ],
  invalid: [
    "thinking",
    "Lost the ",
    "link?",
    "This invitation is invalid or has expired.",
  ],
};
const tabs = ["guest", "avatars", "recovery", "host"];
const initial = tabs.includes(location.hash.slice(1))
  ? location.hash.slice(1)
  : "guest";
function Action({
  children,
  icon,
  onClick,
  kind = "primary",
  submit = false,
  ...props
}) {
  return (
    <button
      type={submit ? "submit" : "button"}
      className={kind}
      onClick={onClick}
      {...props}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
function Lock() {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <rect x="4" y="10" width="16" height="11" rx="4" />
      <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" />
    </svg>
  );
}
function App() {
  const [page, show] = useState(initial);
  const [name, setName] = useState("");
  const [avatar, pick] = useState(1);
  const [member, join] = useState(null);
  const [origin, setOrigin] = useState("guest");
  const [draft, setDraft] = useState(1);
  const [closed, setClosed] = useState(false);
  const [deadline, setDeadline] = useState("");
  const [time, setTime] = useState("2027-01-15T18:00");
  const [late, setLate] = useState(false);
  const [frozen, freeze] = useState(false);
  const [expires, setExpiry] = useState(0);
  const [now, tick] = useState(Date.now());
  const [notice, setNotice] = useState("");
  const [pose, lead, end, copy] = intro[page];
  const heading = useRef(null);
  const count = member ? 6 : 5;

  const active = ["close", "freeze", "deadline"].includes(page)
    ? "host"
    : ["link", "expired", "transfer", "moved"].includes(page)
      ? "recovery"
      : tabs.includes(page)
        ? page
        : "guest";
  const left = Math.max(0, Math.ceil((expires - now) / 1000));
  const format = (value) =>
    new Date(value + "Z").toLocaleString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
    });
  function go(next) {
    setNotice("");
    show(next);
  }
  useEffect(() => {
    heading.current.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    if (!["link", "transfer"].includes(page)) return;
    const id = setInterval(() => tick(Date.now()), 500);
    if (!left) go("expired");
    return () => clearInterval(id);
  }, [page, left === 0]);
  function issue() {
    const time = Date.now();
    tick(time);
    setExpiry(time + 900000);
    go("link");
  }
  function profile() {
    setName(member.name);
    pick(member.avatar);
    go("profile");
  }
  function gallery() {
    if (page === "avatars") return;
    const editing = page === "profile" || (member && page !== "guest");
    if (editing && page !== "profile") setName(member.name);
    setOrigin(editing ? "profile" : "guest");
    setDraft(editing && page !== "profile" ? member.avatar : avatar);
    go("avatars");
  }
  function selectTab(tab) {
    if (tab === "avatars") {
      gallery();
      return;
    }
    if (tab === "guest") {
      go(member ? "returning" : closed ? "closed" : "guest");
      return;
    }
    go(tab);
  }
  function scenario(next) {
    if (next === "reset") {
      history.replaceState(null, "", location.pathname);
      location.reload();
      return;
    }
    if (next === "returning" && !member) join({ name: "Ada", avatar: 1 });
    if (next === "late") {
      setDeadline(deadline || "2027-01-15T18:00");
      setLate(true);
      go("host");
      return;
    }
    if (next === "guest") {
      if (closed) return go("closed");
      setName("");
      pick(1);
    }
    go(next);
  }
  const roster = [
    ["Chidi", 0],
    ["Femi", 4],
    ["Kemi", 2],
    ["Tola", 6],
    ["Zainab", 7],
    ...(member ? [[member.name, member.avatar]] : []),
  ].sort(([a], [b]) => a.localeCompare(b));
  const guestForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) {
          setNotice("Enter a name your friends will recognise.");
          return;
        }
        if (page === "guest" && closed) return go("closed");
        join({ name: name.trim(), avatar });
        go(page === "profile" ? "returning" : "joined");
      }}
    >
      <h2>{page === "profile" ? "Your profile" : "Join the room"}</h2>
      <label htmlFor="name">Your name</label>
      <input
        id="name"
        required
        maxLength={40}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setNotice("");
        }}
        placeholder="e.g. Ada"
        autoComplete="off"
      />
      {notice && <p role="alert">{notice}</p>}
      <div className="line">
        <strong>Pick your avatar</strong>
        <Action kind="text" onClick={gallery}>
          See all <Icon name="next" />
        </Action>
      </div>
      <Choices pick={pick} selected={avatar} />
      <p className="privacy">
        <Lock />
        Friends see your name and avatar. Your answers stay private.
      </p>
      <Action submit icon={page === "profile" ? "edit" : "join"}>
        {page === "profile" ? "Save changes" : "Join room"}
      </Action>
      {page === "profile" ? (
        <Action kind="text" onClick={() => go("returning")}>
          Cancel
        </Action>
      ) : (
        <Action kind="text" onClick={() => go("recovery")}>
          Already joined?
        </Action>
      )}
    </form>
  );
  const recover = (
    <Action kind="text" onClick={() => go("recovery")}>
      Already joined?
    </Action>
  );
  let card;
  switch (page) {
    case "guest":
    case "profile":
      card = guestForm;
      break;
    case "avatars":
      card = (
        <>
          <h2>Choose your avatar</h2>
          <Choices all selected={draft} pick={setDraft} />
          <Action
            onClick={() => {
              pick(draft);
              go(origin);
            }}
          >
            Use this avatar
          </Action>
          <Action kind="text" onClick={() => go(origin)}>
            Cancel
          </Action>
        </>
      );
      break;
    case "returning":
    case "joined":
    case "moved":
      card = (
        <>
          <h2>Saturday in Lagos</h2>
          <p className="date">
            <Icon name="calendar" />
            Saturday 16 January · Lagos
          </p>
          <div className="profile">
            <Avatar id={member.avatar} />
            <bdi>{member.name}</bdi>
            <Action icon="edit" kind="text" onClick={profile}>
              Edit
            </Action>
          </div>
          <p>
            {frozen
              ? "Planning has started. You can still RSVP once the plan is confirmed."
              : deadline
                ? late
                  ? "The reply deadline has passed."
                  : "Reply by " + format(deadline) + " WAT."
                : "You can come back to this room from the invite link on this device."}
          </p>
          <Action icon="next" onClick={() => go("room")}>
            Go to room
          </Action>

          <Action kind="text" onClick={() => go("recovery")}>
            Switch devices
          </Action>
        </>
      );
      break;
    case "room":
      card = (
        <>
          <h2>Saturday in Lagos</h2>
          <p className="date">
            <Icon name="calendar" />
            Saturday 16 January · Lagos
          </p>
          <div className="roster">
            {roster.map(([person, id], i) => (
              <div key={i}>
                <Avatar id={id} />
                <bdi>{person}</bdi>
              </div>
            ))}
          </div>
          <p className="info">
            {frozen ? "Planning with 4 replies." : "4 of " + count + " ready"}{" "}
            {closed ? "Entry is closed." : ""}
          </p>
          <Action icon="edit" onClick={profile}>
            Edit my profile
          </Action>
          <Action kind="text" onClick={() => go("recovery")}>
            Switch devices
          </Action>
        </>
      );
      break;
    case "recovery":
      card = (
        <>
          <h2>Recover your place</h2>
          <ol>
            <li>Open the room on your signed-in device.</li>
            <li>Choose “Switch devices” and get a private link.</li>
            <li>Open it on your new device and confirm the move.</li>
          </ol>
          <p className="privacy">
            <Lock />
            Your name or the group invite alone can’t restore your answers.
          </p>
          <Action onClick={issue}>
            {member ? "Get private link" : "Try on signed-in device"}
          </Action>
          <Action kind="text" onClick={() => selectTab("guest")}>
            Back
          </Action>
        </>
      );
      break;
    case "link":
      card = (
        <>
          <h2>Your private link</h2>
          <div className="info">
            <strong className="date">
              <Lock />
              One use · {Math.floor(left / 60)}m{" "}
              {String(left % 60).padStart(2, "0")}s left
            </strong>
            <p>huddle.example/recover/••••</p>
          </div>
          <p>
            Keep this out of the group chat. Anyone with it can take over your
            place.
          </p>
          <Action onClick={() => go("transfer")}>Open on new device</Action>
          <Action
            kind="text"
            onClick={() => {
              setExpiry(0);
              go("expired");
            }}
          >
            Simulate expiry
          </Action>
        </>
      );
      break;
    case "transfer":
      card = (
        <>
          <h2>Move to this device?</h2>
          <p>
            We’ll bring your saved replies with you and sign you out on the
            other device. This link will stop working.
          </p>
          <Action
            onClick={() => {
              if (Date.now() >= expires) return go("expired");
              if (!member) join({ name: "Ada", avatar: 1 });
              setExpiry(0);
              go("moved");
            }}
          >
            Move my place here
          </Action>
          <Action kind="text" onClick={() => go("link")}>
            Cancel
          </Action>
        </>
      );
      break;
    case "expired":
      card = (
        <>
          <h2>That link has expired</h2>
          <p>
            Get a new link from the device where you’re still signed in. Each
            link works once for up to 15 minutes.
          </p>
          <Action onClick={issue}>Get a fresh sample link</Action>
          <Action kind="text" onClick={() => go("recovery")}>
            Back to recovery
          </Action>
        </>
      );
      break;
    case "host":
      card = (
        <>
          <h2>Room controls</h2>
          <div className="info">
            <div className="row">
              <strong>{roster.length} people joined</strong>
              <span>{frozen ? "Planning" : "4 ready"}</span>
            </div>
            <div className="crew">
              {roster.map(([, id], i) => (
                <Avatar id={id} key={i} />
              ))}
            </div>
          </div>
          <div className="setting">
            <div>
              <strong>Room entry</strong>
              <p>
                {closed
                  ? "Closed to new guests"
                  : "Open to anyone with the link"}
              </p>
            </div>
            {!closed && (
              <Action kind="outline" onClick={() => go("close")}>
                Close entry
              </Action>
            )}
          </div>
          <div className="setting">
            <div>
              <strong>Reply deadline</strong>
              <p>{deadline ? format(deadline) + " WAT" : "No deadline"}</p>
            </div>
            {!frozen && (
              <Action
                kind="outline"
                onClick={() => {
                  setTime(deadline || "2027-01-15T18:00");
                  go("deadline");
                }}
              >
                {deadline ? "Edit" : "Set time"}
              </Action>
            )}
          </div>
          {frozen ? (
            <p role="status">
              Planning with 4 replies. Late replies won’t change this round.
            </p>
          ) : late ? (
            <>
              <p>The deadline has passed. Only confirmed replies count.</p>
              <Action onClick={() => go("freeze")}>
                Continue with 4 replies
              </Action>
            </>
          ) : null}
          <Action
            kind={late && !frozen ? "text" : "primary"}
            onClick={() => scenario("guest")}
          >
            Preview new guest entry
          </Action>
          {deadline && !late && !frozen && (
            <Action kind="text" onClick={() => scenario("late")}>
              Preview deadline passing
            </Action>
          )}
        </>
      );
      break;
    case "deadline":
      card = (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDeadline(time);
            setLate(false);
            go("host");
          }}
        >
          <h2>Reply deadline</h2>
          <p>
            Give your friends time to reply before the outing on Saturday 16
            January.
          </p>
          <label htmlFor="time">Lagos time (WAT)</label>
          <input
            type="datetime-local"
            id="time"
            value={time}
            min="2027-01-14T12:01"
            max="2027-01-15T23:59"
            required
            onChange={(e) => setTime(e.target.value)}
          />
          <p className="privacy">
            <Icon name="info" />
            The deadline won’t start planning automatically.
          </p>
          <Action submit>Save deadline</Action>
          {deadline && (
            <Action
              kind="text"
              onClick={() => {
                setDeadline("");
                setLate(false);
                go("host");
              }}
            >
              Remove deadline
            </Action>
          )}
          <Action kind="text" onClick={() => go("host")}>
            Cancel
          </Action>
        </form>
      );
      break;
    case "close":
    case "freeze":
      card = (
        <>
          <h2>{page === "close" ? "Close room entry?" : "Start planning?"}</h2>
          <p>
            {page === "close"
              ? "New friends won’t be able to join using the invitation link. You can’t undo this for this room."
              : "Entry will close. Only the 4 friends who confirmed replies will be included in this round. Others can still RSVP later."}
          </p>
          <Action
            onClick={() => {
              setClosed(true);
              if (page === "freeze") freeze(true);
              go("host");
            }}
          >
            {page === "close" ? "Close entry" : "Plan with 4 replies"}
          </Action>
          <Action kind="text" onClick={() => go("host")}>
            Cancel
          </Action>
        </>
      );
      break;
    default:
      card = (
        <>
          <h2>
            {page === "closed"
              ? "No new guests"
              : page === "full"
                ? "All 12 spots are taken"
                : "Ask for a fresh invite"}
          </h2>
          <p>
            {page === "invalid"
              ? "Ask your friend to copy the latest invitation from the room."
              : "If you’ve already joined, open the invite on your original device or recover your place."}
          </p>
          {recover}
          <Action
            kind="text"
            onClick={() => (closed ? go("host") : selectTab("guest"))}
          >
            {closed ? "Back to host preview" : "Back to sample invite"}
          </Action>
        </>
      );
  }
  return (
    <>
      <header>
        <img src="/brand/peekaboo.svg" alt="Huddle" />
        <nav aria-label="Design preview">
          {tabs.map((t) => (
            <button
              key={t}
              aria-pressed={active === t}
              onClick={() => selectTab(t)}
            >
              {t === "avatars"
                ? "Avatars"
                : t === "recovery"
                  ? "Recovery"
                  : t === "host"
                    ? "Host"
                    : "Guest"}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <aside>
          <SolPose pose={pose} key={pose} width="240" height="240" />
          <h1 tabIndex={-1} ref={heading}>
            {lead}
            <em>{end}</em>
          </h1>
          <p>{copy}</p>
        </aside>
        <section key={page}>{card}</section>
      </main>
      <footer>
        <span>Design preview · Sample data only</span>
        <select
          aria-label="Preview a scenario"
          value=""
          onChange={(e) => scenario(e.target.value)}
        >
          <option disabled value="">
            Try a scenario
          </option>
          {Object.entries({
            guest: "New guest",
            returning: "Returning guest",
            full: "Room full",
            closed: "Entry closed",
            invalid: "Invalid invitation",
            expired: "Expired recovery link",
            late: "Deadline passed",
            reset: "Reset preview",
          }).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
