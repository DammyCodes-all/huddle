import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { localTime } from "../../src/time";
import { Voice } from "../../src/app/voice";
import { Avatar } from "../../src/app/avatars";
import { WelcomeIcon as Icon } from "../../src/app/welcome-icon";
import {
  ConversationSol,
  lockIcon,
  sendIcon,
} from "../../src/app/conversation-art";
import "../../src/app/conversation.css";

import { Stamp, titles } from "../../src/app/stamps";
function Bell() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      fill="none"
    >
      <path d="M5 10a7 7 0 0 1 14 0c0 5 3 5 2 7-1 1-17 1-18 0-1-2 2-2 2-7ZM9 21q3 3 6 0M12 2V1" />
    </svg>
  );
}
export function useUpdates(open) {
  const [items, setItems] = useState([
    { kind: "plan", title: titles.plan, at: Date.now(), read: false },
  ]);
  const [toast, pop] = useState(null);
  const sheet = useRef(null);
  const [examples, sample] = useState(false);
  function showcase() {
    pop(null);
    sample(true);
    sheet.current.showModal();
  }
  useEffect(() => {
    if (new URLSearchParams(location.search).get("updates") === "sample")
      showcase();
  }, []);
  const rows = examples
    ? Object.entries(titles)
        .reverse()
        .map(([kind, title]) => ({ kind, title }))
    : items;

  function push(kind, title = titles[kind]) {
    const item = { kind, title, at: Date.now(), read: false };
    setItems((old) => [item, ...old].slice(0, 20));
    pop(item);
  }
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => pop(null), 6000);
    return () => clearTimeout(id);
  }, [toast]);
  function openLatest() {
    sheet.current.close();
    pop(null);
    setItems((old) => old.map((x) => ({ ...x, read: true })));
    open();
  }
  function show() {
    sample(false);
    pop(null);

    sheet.current.showModal();
    setItems((old) => old.map((x) => ({ ...x, read: true })));
  }
  const bell = (
    <button className="bell" aria-label="Room updates" onClick={show}>
      <Bell />
      {items.some((x) => !x.read) && <i />}
    </button>
  );
  const panel = (
    <>
      <dialog
        ref={sheet}
        className={examples ? "updates artwork" : "updates"}
        aria-labelledby="update-title"
      >
        <div className="bar">
          <h2 id="update-title">Room updates</h2>
          <button
            aria-label="Close updates"
            onClick={() => sheet.current.close()}
          >
            <Icon name="close" />
          </button>
        </div>

        {rows.map(({ kind, title, at }, i) => (
          <div className="event" key={i}>
            <Stamp kind={kind} />
            <div>
              <b>{title}</b>
              {!examples && <small>{localTime(at)}</small>}
            </div>
          </div>
        ))}
        {examples ? (
          <button className="latest" onClick={() => sheet.current.close()}>
            Close preview
          </button>
        ) : (
          <button className="latest" onClick={openLatest}>
            Open current plan <Icon name="next" />
          </button>
        )}
      </dialog>
      {toast && (
        <div className="alertbar" role="status">
          <button onClick={openLatest}>
            <Stamp kind={toast.kind} />
            <span>
              <b>{toast.title}</b>
              <small>Open map</small>
            </span>
          </button>
          <button aria-label="Dismiss alert" onClick={() => pop(null)}>
            <Icon name="close" />
          </button>
        </div>
      )}
    </>
  );
  return { push, bell, panel, showcase, clear: () => pop(null) };
}

export function Room({
  bell,
  demo,
  voting,
  waiting,
  stage,
  time,
  open,
  round,
}) {
  const done = stage === "chosen",
    voted = stage === "voted",
    closed = stage === "empty",
    pending = stage === "sent" || stage === "consent";
  const prompt = waiting
    ? "Waiting for the group"
    : done
      ? "Group choice"
      : voted
        ? "Response saved"
        : voting
          ? "Voting is open"
          : closed
            ? "Suggestions open"
            : pending
              ? "Waiting for replies"
              : stage === "wheel"
                ? "Another tie"
                : round
                  ? "Updated plan"
                  : "Plan ready";
  return (
    <div className="waiting room-sample">
      <header>
        <img width="110" src="/brand/peekaboo.svg" alt="Huddle" />
        <div className="buttons">
          {bell}
          <button className="text" onClick={demo}>
            Demo
          </button>
        </div>
      </header>
      <main>
        <aside>
          <img
            src={
              done
                ? "/brand/sol-celebrating.png"
                : waiting || pending || voted
                  ? "/brand/sol-waiting.png"
                  : "/brand/sol-exploring.png"
            }
            width="254"
            height="254"
            alt=""
          />
          <h1 aria-live="polite">
            {waiting || pending
              ? "Hang "
              : done
                ? "Plan "
                : voted
                  ? "You’re "
                  : voting
                    ? "Time to "
                    : closed
                      ? "Try "
                      : "Take a "}
            <em>
              {waiting || pending
                ? "tight."
                : done
                  ? "chosen!"
                  : voted
                    ? "all set."
                    : voting
                      ? "vote!"
                      : closed
                        ? "again."
                        : "look."}
            </em>
          </h1>
          <p>
            {waiting
              ? "Sol is checking the last round of replies."
              : done
                ? "See the group’s choice. Attendance is still up to you."
                : voted
                  ? "Your response is private. We’ll show the result here."
                  : voting
                    ? "The group hasn’t agreed yet. Pick your favourite on the map or abstain."
                    : closed
                      ? "Start again with fresh suggestions."
                      : pending
                        ? "This room will update when the group is ready."
                        : "See what Sol found for your group."}
          </p>
        </aside>
        <section>
          <div className="line">
            <span className="tag">{prompt}</span>
          </div>
          <h2>Gallery day</h2>
          <p className="date">
            <Icon name="calendar" />
            Saturday 2 January · Lagos
          </p>
          <div className="crew">
            <div className="faces">
              {[0, 3, 8, 7, 1, 5].map((i) => (
                <Avatar key={i} id={i} />
              ))}
            </div>
            <b>6 friends</b>
          </div>
          <div className="summary" role="status">
            <strong>
              {waiting
                ? "Last adjustment round"
                : voting
                  ? "Voting closes in " + time
                  : prompt}
            </strong>
            <p>
              {waiting
                ? "Demo · Voting opens here in a few seconds."
                : voting
                  ? "One private vote each. No live totals."
                  : done
                    ? "The chosen plan is on the map."
                    : "Individual replies stay private."}
            </p>
          </div>
          {!waiting && (
            <button className="primary" onClick={open}>
              <Icon name="pin" />
              {voting
                ? "Vote on the map"
                : done
                  ? "See group choice"
                  : "Back to map"}
            </button>
          )}
        </section>
      </main>
    </div>
  );
}

// One fictional participant in the Gallery day review, scoped to this tab.
const historyKey = "huddle:gallery-demo:jo:sol:v1";
const sample = [
  { text: "When are you free on Saturday, 2 Jan in Lagos?" },
  { mine: true, text: "12:00–6:00 PM." },
  { text: "How much would you like to spend, including your ride home?" },
  { mine: true, text: "Up to ₦8,000 altogether." },
  { text: "What sounds fun?" },
  { mine: true, text: "I’d love to see some local art." },
  { text: "Anything I should plan around?" },
  { mine: true, text: "Somewhere indoors, please." },
];
let memory;
function readHistory() {
  try {
    return memory ?? JSON.parse(sessionStorage.getItem(historyKey)) ?? sample;
  } catch {
    return memory ?? sample;
  }
}
function saveHistory(messages) {
  memory = messages;
  try {
    sessionStorage.setItem(historyKey, JSON.stringify(messages));
  } catch {
    /* Keep this run in memory. */
  }
}
export function Chat({ name, suggestion, cancel, confirm }) {
  const prompt = "What would you like to change about " + name + "?";
  const [messages, update] = useState(() => {
    const old = readHistory();
    return old.at(-1)?.text === prompt
      ? old
      : [...old, { text: prompt, prompt: true }];
  });
  const [draft, set] = useState(suggestion),
    [review, check] = useState(false),
    [voice, speaking] = useState(false),
    [clip, preview] = useState(null);
  const input = useRef(null),
    thread = useRef(null);
  useEffect(() => {
    saveHistory(messages);
  }, [messages]);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip);
    },
    [clip],
  );
  useLayoutEffect(() => {
    const el = thread.current;
    const bottom = () => {
      el.scrollTop = el.scrollHeight;
    };
    bottom();
    const observer = new ResizeObserver(bottom);
    observer.observe(el);
    return () => observer.disconnect();
  }, [messages, voice, review, clip]);
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    const resize = () => {
      field.style.height = "auto";
      field.style.height = field.scrollHeight + "px";
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [draft, voice, review]);
  function send(e) {
    e.preventDefault();
    if (voice || review || !draft.trim() || draft.length > 180) return;
    const text = draft.trim();
    const answer = /cheap|cost|fare|budget|price/i.test(text)
      ? "I’ll check for a lower total, including your ride home."
      : /later|earlier|time|noon|pm|am\b/i.test(text)
        ? "I’ll check which times work for everyone."
        : "I’ll check other places against the group’s plans.";
    update((prev) => [
      ...prev,
      { mine: true, text },
      { text: answer + " Shall I use this request?" },
    ]);
    preview(null);
    check(true);
  }
  function edit() {
    check(false);
    update((prev) => prev.slice(0, -2));
    requestAnimationFrame(() => input.current?.focus());
  }
  return (
    <main className="sol-reply private-sample">
      <div className="chat">
        <div className="context">
          <button className="back" onClick={cancel}>
            Back to map
          </button>
          <span>{lockIcon} Only you</span>
        </div>
        <ConversationSol
          state={review ? "reply" : voice || draft ? "typing" : "rest"}
        />
        <section
          className="thread"
          role="log"
          aria-label="Private chat with Sol"
          tabIndex={0}
          ref={thread}
        >
          {messages.map((m, i) => (
            <div className="turn" key={i}>
              {i === 0 && (
                <div className="day-label">Gallery day · Earlier</div>
              )}
              {m.prompt && (
                <div className="day-label">
                  {i === sample.length ? "Plan review" : "Plan update"}
                </div>
              )}
              <p className={m.mine ? "mine" : m.prompt ? "question" : ""}>
                {m.text}
              </p>
            </div>
          ))}
        </section>
        <div className="controls">
          {review ? (
            <div className="choices">
              <button
                className="cta"
                onClick={() => {
                  saveHistory([
                    ...messages,
                    { mine: true, text: "Confirm request" },
                  ]);
                  confirm(draft);
                }}
              >
                Confirm request
              </button>
              <button onClick={edit}>Edit reply</button>
            </div>
          ) : (
            <>
              {!voice && !clip && (
                <div className="choices">
                  {["A later time", "A cheaper trip", "Another place"].map(
                    (x) => (
                      <button
                        key={x}
                        onClick={() => {
                          set(x);
                          input.current.focus();
                        }}
                      >
                        {x}
                      </button>
                    ),
                  )}
                </div>
              )}
              {clip && !voice && (
                <div className="listen">
                  <audio aria-label="Your recording" controls src={clip} />
                  <button
                    onClick={() => {
                      preview(null);
                      set("");
                    }}
                  >
                    Discard
                  </button>
                </div>
              )}
              <form
                className={voice ? "dictating" : "composer"}
                onSubmit={send}
              >
                {!voice && (
                  <textarea
                    ref={input}
                    aria-label="Reply to Sol"
                    rows={1}
                    placeholder="Tell Sol what would work…"
                    value={draft}
                    maxLength={180}
                    onChange={(e) => set(e.target.value)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      )
                        send(e);
                    }}
                  />
                )}
                <Voice
                  compact
                  onActive={speaking}
                  prompt={prompt}
                  disabled={false}
                  limit={180}
                  transcribe={async (blob) => {
                    preview(URL.createObjectURL(blob));
                    return "Could we try a gallery closer to Lekki?";
                  }}
                  apply={(text) => {
                    set((old) => old.trim() || text);
                    requestAnimationFrame(() => input.current?.focus());
                  }}
                />
                {!voice && (
                  <button
                    type="submit"
                    className="send"
                    aria-label="Send reply"
                    disabled={!draft.trim()}
                  >
                    {sendIcon}
                  </button>
                )}
              </form>
            </>
          )}
          {!voice && (
            <small>
              {clip
                ? "Sample text, not a transcription. Edit before sending."
                : "Demo · Chat history stays in this tab."}
            </small>
          )}
        </div>
      </div>
    </main>
  );
}
