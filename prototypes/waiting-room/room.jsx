import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Avatar } from "../../src/app/avatars";
import { SolPose } from "../../src/app/sol-pose";
import { WelcomeIcon as Icon } from "../../src/app/welcome-icon";

const states = [
  [
    "First in",
    "welcome",
    "Who’s ",
    "coming?",
    "Share the invite so your friends can join and reply in their own time.",
  ],
  [
    "Gathering",
    "waiting",
    "The crew’s ",
    "gathering.",
    "Tell Sol what works for you. Your friends can reply whenever they’re ready.",
  ],
  [
    "Reply saved",
    "waiting",
    "You’re ",
    "all set.",
    "Come back anytime to see how the group’s doing.",
  ],
  [
    "Ready",
    "celebrating",
    "Everyone’s ",
    "ready!",
    "All the replies are in. Close entry when everyone you’re expecting has joined.",
  ],
  [
    "Searching",
    "thinking",
    "Sol’s ",
    "on it.",
    "Sol is looking for a plan that works for the group, including the trip home.",
  ],
];
const people = [
  ["Ada", 5],
  ["Dami", 0],
  ["Femi", 8],
  ["Jo", 6],
  ["Kemi", 9],
  ["Tola", 3],
  ["Amara", 4],
  ["Chi", 1],
  ["Ire", 7],
  ["Nneka", 10],
  ["Sade", 2],
  ["Timi", 11],
];
function Lock() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="4" y="10" width="16" height="11" rx="4" />
      <path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3" />
    </svg>
  );
}
function Room() {
  const [stage, setStage] = useState(1);
  const [host, setHost] = useState(true);
  const [full, setFull] = useState(false);
  const [closed, setClosed] = useState(false);
  const [early, setEarly] = useState(false);
  const [mode, open] = useState("");
  const dialog = useRef();
  useEffect(() => {
    if (mode) dialog.current.showModal();
    else dialog.current.close();
  }, [mode]);
  const total = stage === 0 ? 1 : full ? 12 : 6;
  const ready =
    stage === 0
      ? Number(early)
      : stage === 3 || stage === 4
        ? total
        : full
          ? 8
          : 4;
  const saved = stage >= 2 || early;
  const searching = stage === 4;
  const canInvite = !closed && !searching && total < 12;
  const [, pose, lead, end, description] = states[stage];
  const roster = stage === 0 ? [people[5]] : people.slice(0, total);
  function go(index) {
    setStage(index);
    setClosed(index === 4);
    setEarly(false);
    open("");
  }
  function primary() {
    if (stage === 0) open("Invite friends");
    else if (stage === 3 && host) {
      if (closed) go(4);
      else open("Close entry?");
    } else open(saved ? "Edit my reply" : "Reply privately");
  }
  const action =
    stage === 0
      ? "Invite friends"
      : stage === 3 && host
        ? closed
          ? "Find a plan"
          : "Close entry"
        : saved
          ? "Edit my reply"
          : "Reply privately";
  return (
    <>
      <header>
        <img src="/brand/peekaboo.svg" alt="Huddle" />
        <button className="account" onClick={() => open("Your profile")}>
          <Avatar id={host || stage === 0 ? 3 : 5} />
          {host || stage === 0 ? "Tola" : "Ada"} <Icon name="edit" />
        </button>
      </header>
      <main>
        <aside key={stage}>
          <SolPose pose={pose} width="254" height="254" />
          <h1>
            {lead}
            <em>{end}</em>
          </h1>
          <p>
            {stage === 3
              ? !host
                ? "The host can ask Sol to find a plan for the group."
                : closed
                  ? "Entry is closed. Ask Sol to find a plan for everyone."
                  : description
              : description}
          </p>
        </aside>
        <section>
          <div className="line">
            <span className="tag">
              {searching
                ? "Planning"
                : closed
                  ? "Entry closed"
                  : total === 12
                    ? "Room full"
                    : "Room open"}
            </span>
            {(host || stage === 0) && (
              <button className="text" onClick={() => open("Room controls")}>
                Room controls <Icon name="next" />
              </button>
            )}
          </div>
          <h2>Saturday in Lagos</h2>
          <p className="date">
            <Icon name="calendar" />
            Saturday 16 January · Lagos
          </p>
          <div className="crew">
            <div className="faces" aria-hidden="true">
              {roster.slice(0, 6).map(([name, id]) => (
                <Avatar key={name} id={id} />
              ))}
              {total > 6 && <span>+{total - 6}</span>}
            </div>
            {total > 1 ? (
              <button className="text" onClick={() => open("Who’s here?")}>
                {total} joined <Icon name="next" />
              </button>
            ) : (
              <b>Just you for now</b>
            )}
          </div>
          <div className="summary" aria-live="polite">
            <div className="line">
              <strong>
                {searching
                  ? "Looking for options"
                  : stage === 0
                    ? "Waiting for friends"
                    : ready + " of " + total + " ready"}
              </strong>
              {searching && (
                <div className="dots">
                  <i />
                  <i />
                  <i />
                </div>
              )}
            </div>
            {total > 1 && !searching && (
              <progress
                aria-label="Confirmed replies"
                value={ready}
                max={total}
              />
            )}
            <p>
              {searching
                ? "Results will appear here when the search finishes."
                : stage === 0
                  ? "You can reply before anyone else joins."
                  : stage === 3
                    ? "Everyone has replied. Attendance comes later."
                    : "The count updates every 15 seconds. Your answers stay private."}
            </p>
          </div>
          {saved && (
            <p className="receipt">
              <Lock />
              Your private reply is saved.
            </p>
          )}
          {!searching && (
            <button className="primary" onClick={primary}>
              {action === "Reply privately" ? (
                <Lock />
              ) : (
                <Icon
                  name={
                    stage === 0
                      ? "join"
                      : action === "Edit my reply"
                        ? "edit"
                        : "plan"
                  }
                />
              )}
              {action}
            </button>
          )}
          {stage === 0 && (
            <button
              className="secondary"
              onClick={() => open(saved ? "Edit my reply" : "Reply privately")}
            >
              {saved ? "Edit my reply" : "Reply privately"}
            </button>
          )}
          {stage !== 0 && canInvite && (
            <button
              className="secondary"
              onClick={() => open("Invite friends")}
            >
              <Icon name="join" />
              Invite friends
            </button>
          )}
        </section>
      </main>
      <footer>
        <b>Design preview · Sample data</b>
        <select
          aria-label="Room state"
          value={stage}
          onChange={(e) => go(Number(e.target.value))}
        >
          {states.map(([label], i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label="View as"
          disabled={stage === 0}
          value={host || stage === 0 ? "Host" : "Guest"}
          onChange={(e) => setHost(e.target.value === "Host")}
        >
          <option>Host</option>
          <option>Guest</option>
        </select>
        <label>
          <input
            type="checkbox"
            disabled={stage === 0}
            checked={stage !== 0 && full}
            onChange={(e) => setFull(e.target.checked)}
          />{" "}
          Full room
        </label>
      </footer>
      <dialog ref={dialog} onCancel={() => open("")} aria-labelledby="sheet">
        <h2 id="sheet">{mode}</h2>
        {mode === "Who’s here?" ? (
          <div className="roster">
            {roster.map(([name, id]) => (
              <div key={name}>
                <Avatar id={id} />
                {name}
              </div>
            ))}
          </div>
        ) : mode === "Room controls" ? (
          <>
            <p>
              {total} {total === 1 ? "person" : "people"} joined · {ready} ready
            </p>
            <p>{closed ? "Entry is closed." : "Entry is open."}</p>
            {total > 1 && !closed && (
              <button className="primary" onClick={() => open("Close entry?")}>
                Close entry
              </button>
            )}
          </>
        ) : mode === "Close entry?" ? (
          <>
            <p>
              New friends won’t be able to join. People already here can still
              reply. You can’t undo this.
            </p>
            <button
              className="primary"
              onClick={() => {
                setClosed(true);
                open("");
              }}
            >
              Confirm closing entry
            </button>
          </>
        ) : mode === "Invite friends" ? (
          <>
            <p>
              This sample won’t send an invitation. Try what happens when your
              crew joins.
            </p>
            <button className="primary" onClick={() => go(early ? 2 : 1)}>
              Simulate friends joining
            </button>
          </>
        ) : mode === "Your profile" ? (
          <p>
            You’re viewing a sample room as{" "}
            {host || stage === 0 ? "Tola, the host" : "Ada, a guest"}. Use the
            real app to change your name and avatar.
          </p>
        ) : (
          <>
            <p>
              Try confirming a sample reply. The group count will stay the same
              until the next batch.
            </p>
            <button
              className="primary"
              onClick={() => {
                if (stage === 0) setEarly(true);
                else if (stage === 1) setStage(2);
                open("");
              }}
            >
              Confirm sample reply
            </button>
          </>
        )}
        <button className="secondary" onClick={() => open("")}>
          Back to room
        </button>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Room />);
