import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { WaitingRoom, states } from "../../src/app/waiting-room";
import { message, ShareActions, inviteText } from "../../src/app/share-actions";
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
const link = "https://huddle.example/room/sample";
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
  const roster = stage === 0 ? [people[5]] : people.slice(0, total);
  function go(index) {
    setStage(index);
    setClosed(index === 4);
    setEarly(false);
    open("");
  }

  return (
    <div className="waiting">
      <WaitingRoom
        name={host || stage === 0 ? "Tola" : "Ada"}
        avatar={host || stage === 0 ? 3 : 5}
        host={host || stage === 0}
        title="Saturday in Lagos"
        date="Saturday 16 January · Lagos"
        roster={roster}
        ready={ready}
        saved={saved}
        searching={searching}
        closed={closed}
        onInvite={() => open("Invite friends")}
        sharing={
          <ShareActions link={link} preview={() => open("WhatsApp preview")} />
        }
        onReply={() => open(saved ? "Edit my reply" : "Reply privately")}
        onPlan={() => go(4)}
        onClose={() => open("Close entry?")}
        onProfile={() => open("Your profile")}
        onControls={() => open("Room controls")}
      />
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
        {mode === "Room controls" ? (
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
            <p>{message}</p>
            <ShareActions
              link={link}
              preview={() => open("WhatsApp preview")}
            />
          </>
        ) : mode === "WhatsApp preview" ? (
          <>
            <p className="invitePreview">{inviteText(link)}</p>
            <p>Sample only. No message was sent.</p>
            {stage === 0 && (
              <button className="primary" onClick={() => go(early ? 2 : 1)}>
                Simulate friends joining
              </button>
            )}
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
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Room />);
