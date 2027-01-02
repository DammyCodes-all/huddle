import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { localTime } from "../time";
import { Voice } from "./voice";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { ConversationSol, lockIcon, sendIcon } from "./conversation-art";
import { Progress } from "./progress";
import "./conversation.css";

import { Stamp, titles } from "./stamps";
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

import { countdown, type Controls } from "./decision";
type Kind = keyof typeof titles;
type Item = { kind: Kind; title: string; at: number; read: boolean };
export function useUpdates(
  open: () => void,
  decision: Controls["decision"],
  expires?: number,
  reopened = false,
) {
  const [items, setItems] = useState<Item[]>([]);
  const [toast, pop] = useState<Item | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const rows = items;
  const current = decision?.current,
    stage = current?.stage;
  const [now, tick] = useState(Date.now);
  const voting = stage === "vote" || stage === "runoff";
  const last = useRef(""),
    reminded = useRef("");
  useEffect(() => {
    if (!current) return;
    // The server keeps the confirmed outcome after the temporary offer expires.
    if (stage === "confirmed") {
      if (!expires) return;
      const timeout = setTimeout(
        () => tick(Date.now()),
        Math.max(0, expires - Date.now()),
      );
      return () => clearTimeout(timeout);
    }
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [current?.closes, stage, expires]);
  useEffect(() => {
    if (!expires && !reopened && !decision) return;
    const id = reopened
      ? "empty"
      : stage === "confirmed"
        ? "confirmed"
        : String(expires) + "-" + (current?.version ?? 1);
    if (last.current !== id) {
      const initial = !last.current;
      last.current = id;
      const kind = reopened
        ? "empty"
        : stage === "confirmed"
          ? "result"
          : !stage || stage === "review"
            ? current && current.version > 1
              ? "change"
              : "plan"
            : stage;
      push(kind);
      if (initial || reopened || decision?.submitted) pop(null);
    }
    if (
      voting &&
      current &&
      !decision?.submitted &&
      decision?.eligible &&
      current.closes > now &&
      current.closes - now <= 60000 &&
      reminded.current !== id
    ) {
      reminded.current = id;
      if (
        current.closes - now > 58000 &&
        stage === "vote" &&
        items.some((x) => x.kind === "vote")
      )
        push("reminder");
    }
  }, [
    expires,
    stage,
    current?.version,
    now,
    reopened,
    decision?.submitted,
    decision?.eligible,
  ]);
  const remaining = current ? countdown(current.closes, now) : "";
  function push(kind: Kind, title = titles[kind]) {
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
    sheet.current?.close();
    pop(null);
    setItems((old) => old.map((x) => ({ ...x, read: true })));
    open();
  }
  function show() {
    pop(null);

    sheet.current?.showModal();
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
      <dialog ref={sheet} className="updates" aria-labelledby="update-title">
        <div className="bar">
          <h2 id="update-title">Room updates</h2>
          <button
            aria-label="Close updates"
            onClick={() => sheet.current?.close()}
          >
            <Icon name="close" />
          </button>
        </div>

        {rows.map(({ kind, title, at }, i) => (
          <div className="event" key={i}>
            <Stamp kind={kind} />
            <div>
              <b>{title}</b>
              <small>{localTime(at)}</small>
            </div>
          </div>
        ))}
        {!reopened && (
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

  return {
    bell: rows.length ? bell : null,
    panel,
    remaining,
    voting,
    clear: () => pop(null),
  };
}
type Message = { mine?: boolean; text: string; prompt?: boolean };
function readHistory(key: string): Message[] {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "[]");
  } catch {
    return [];
  }
}
export function saveHistory(key: string, messages: Message[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(messages));
  } catch {
    /* Storage can be disabled. */
  }
}
export function appendHistory(key: string, messages: Message[]) {
  saveHistory(key, [...readHistory(key), ...messages]);
}
export function Chat({
  name,
  suggestion,
  cancel,
  confirm,
  historyKey,
  transcribe,
  blocked,
  pending,
  error,
}: {
  name: string;
  suggestion: string;
  cancel: () => void;
  confirm: (text: string) => void;
  historyKey: string;
  transcribe: (audio: string) => Promise<string | null>;
  blocked: boolean;
  pending: boolean;
  error: string;
}) {
  const prompt = "What would you like to change about " + name + "?";
  const [messages, update] = useState(() => {
    const old = readHistory(historyKey);
    return old.at(-1)?.text === prompt
      ? old
      : [...old, { text: prompt, prompt: true }];
  });
  const [draft, set] = useState(suggestion),
    [review, check] = useState(false),
    [voice, speaking] = useState(false),
    [clip, preview] = useState<string | null>(null);
  const input = useRef<HTMLTextAreaElement>(null),
    thread = useRef<HTMLElement>(null);
  useEffect(() => {
    saveHistory(historyKey, messages);
  }, [messages]);
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip);
    },
    [clip],
  );
  useLayoutEffect(() => {
    const el = thread.current!;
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
  function send(e: { preventDefault: () => void }) {
    e.preventDefault();
    if (voice || review || !draft.trim() || draft.length > 180) return;
    const text = draft.trim();
    const answer =
      "I can check the other verified plans. Your limits will stay the same.";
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
    <main className="sol-reply adjustment-chat">
      <div className="chat">
        <div className="context">
          <button className="back" disabled={pending} onClick={cancel}>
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
              {i === 0 && !m.prompt && (
                <div className="day-label">Earlier with Sol</div>
              )}
              {m.prompt && (
                <div className="day-label">
                  {i === 0 ? "Plan review" : "Plan update"}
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
                disabled={blocked}
                aria-busy={pending || undefined}
                onClick={() => {
                  saveHistory(historyKey, [
                    ...messages,
                    { mine: true, text: "Confirm request" },
                  ]);
                  confirm(draft);
                }}
              >
                {pending ? (
                  <Progress>Sending request…</Progress>
                ) : (
                  "Confirm request"
                )}
              </button>
              <button disabled={pending} onClick={edit}>
                Edit reply
              </button>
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
                          input.current?.focus();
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
                  disabled={blocked}
                  limit={180}
                  transcribe={transcribe}
                  onClip={(blob) => preview(URL.createObjectURL(blob))}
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
          {error && <small role="alert">{error}</small>}
          {!voice && (
            <small>
              {clip
                ? "Edit the transcript before sending."
                : "Chat history stays in this tab."}
            </small>
          )}
        </div>
      </div>
    </main>
  );
}
