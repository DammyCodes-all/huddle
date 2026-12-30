"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { exchangeLimit, messageLimit } from "../solLimits";
import type { Identity } from "./room";
import {
  mutableDetails,
  readyForReview,
  type ConversationDraft,
  type ConversationInput,
  type Focus,
} from "../server/solConversation";
import { categories, questions, type Details, type Category } from "../details";
import { clockRange } from "../time";
import {
  ConversationSol,
  stickers,
  lockIcon,
  sendIcon,
} from "./conversation-art";
import { TravelSettings } from "./travel-settings";
import { Voice } from "./voice";
import { ConversationForm } from "./conversation-form";
import type { Checkpoint } from "../solCheckpoint";
import { guideReview, missingField } from "./sol-draft";
import "./conversation.css";

export type Destination = NonNullable<Identity["destination"]>;
type Answer = NonNullable<Identity["answer"]>;
export type Trip = NonNullable<Answer["trip"]>;
type Message = { text: string; mine?: boolean };
type Turn = {
  message: string | null;
  focus: Focus | null;
  draft: ConversationDraft;
  summary?: string;
  previous?: ConversationInput["previous"];
};
type Props = {
  unfinished?: Checkpoint;
  autosave: (draft: Checkpoint) => void;
  draftStatus: string;
  opening?: { reply: string; chips: string[] };
  dest: Destination;
  saved: Identity["answer"];
  pending: boolean;
  editable: boolean;
  error: string;
  onBack: () => void;
  onSave: (answer: Answer, messages: Message[]) => void;
  converse: (turn: Turn) => Promise<{
    reply: string;
    draft: ConversationDraft;
    chips: string[];
    summary?: string;
  } | null>;
  transcribe: (audio: string) => Promise<string | null>;
};
const activities = {
  restaurant: "Food",
  cafe: "Café",
  park: "Park",
  museum: "Museum",
  cinema: "Cinema",
  any: "No preference",
};
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function travelLabel(travel: Trip["travel"], price: (n: number) => string) {
  if (!travel) return "Add travel estimates";
  const { area, mode, rate, maxFareMinor, fixedFareMinor } = travel;
  const cost =
    fixedFareMinor !== undefined
      ? price(fixedFareMinor) + " per ride"
      : maxFareMinor !== undefined
        ? price(maxFareMinor) + " max per ride"
        : rate
          ? "Estimate " +
            price(rate.baseMinor) +
            " + " +
            price(rate.kmMinor) +
            "/km" +
            (rate.minuteMinor ? " + " + price(rate.minuteMinor) + "/min" : "")
          : "";
  return [area, mode, "Sharing enabled", cost].filter(Boolean).join(" · ");
}

export function Conversation({
  unfinished,
  autosave,
  draftStatus,
  opening,
  dest,
  saved,
  pending,
  editable,
  error,
  onBack,
  onSave,
  converse,
  transcribe,
}: Props) {
  const previous = saved?.trip;
  const [resume] = useState(unfinished);
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(new Date(dest.day));
  const [draft, setDraft] = useState<ConversationDraft>(() => {
    if (resume) return resume.draft;
    const details: ConversationDraft["details"] = {};
    for (const key of mutableDetails) {
      if (saved?.details?.[key]) details[key] = { ...saved.details[key] };
    }
    return {
      time: previous ? { from: previous.from, until: previous.until } : null,
      budget: previous
        ? previous.budgetMinor === "flexible"
          ? previous.targetMinor !== undefined
            ? { kind: "rough", amountMinor: previous.targetMinor }
            : { kind: "flexible", amountMinor: null }
          : { kind: "firm", amountMinor: previous.budgetMinor }
        : null,
      ...(previous &&
      !mutableDetails.some((key) => key !== "interests" && details[key])
        ? { needsSkipped: true }
        : {}),
      interest: previous?.interest ?? null,
      details,
    };
  });
  const [details, setDetails] = useState<Details>(() => {
    if (resume) return { ...resume.draft.details };
    const initial: Details = {};
    for (const key of mutableDetails) {
      if (saved?.details?.[key]) initial[key] = { ...saved.details[key] };
    }
    return initial;
  });
  const [travel, setTravel] = useState<Trip["travel"]>(
    previous?.travel ?? null,
  );
  // Snapshot the first question once. A late room greeting must never change
  // what the participant is answering or what Sol sees as the previous turn.
  const [first] = useState(() =>
    previous
      ? {
          reply: "Here’s your reply. What would you like to change?",
          chips: ["Change time", "Change budget", "Change activity"],
        }
      : (opening ?? {
          reply:
            "When are you free for the outing in " +
            dest.city +
            " on " +
            day +
            "?",
          chips: ["All day", "12–5 PM", "5–9 PM"],
        }),
  );
  // A message interrupted by a reload can be retried but never auto-sent.
  const last = resume?.messages.at(-1);
  const retryText = last?.mine ? last.text : "";
  const [messages, setMessages] = useState<Message[]>(() =>
    resume
      ? retryText
        ? resume.messages.slice(0, -1)
        : resume.messages
      : [{ text: first.reply }],
  );
  const [mode, setMode] = useState<"ai" | "form">("ai");
  const [text, setText] = useState(retryText);
  const [chips, setChips] = useState(
    resume ? (resume.previous?.at(-1)?.chips ?? []) : first.chips,
  );
  const [focus, setFocus] = useState<Focus | null>(null);
  const [problem, setProblem] = useState("");
  const [thinking, setThinking] = useState(false);
  const [voice, setVoice] = useState(false);
  const [travelOpen, setTravelOpen] = useState(false);
  const [failed, setFailed] = useState<Turn | null>(null);
  const controls = useRef<HTMLDivElement>(null);
  const travelDialog = useRef<HTMLDialogElement>(null);
  const thread = useRef<HTMLElement>(null);
  const recent = useRef<NonNullable<Turn["previous"]>>(
    resume?.previous ?? [{ message: null, ...first }],
  );
  const summaryRef = useRef<string | undefined>(resume?.summary);
  function resetContext() {
    recent.current = [];
    summaryRef.current = undefined;
  }
  const [proposal, setProposal] =
    useState<Awaited<ReturnType<Props["converse"]>>>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const alive = useRef(true);
  const request = useRef(0);
  const disabled = pending || !editable;
  const period = draft.time
    ? clockRange(draft.time.from, draft.time.until)
    : "";
  const complete = readyForReview(draft);
  const missing = missingField(draft);
  const checkpointMessages =
    resume &&
    retryText &&
    text === retryText &&
    messages.length === resume.messages.length - 1
      ? resume.messages
      : messages;
  useEffect(() => {
    if (saved || !editable || pending) return;
    if (
      checkpointMessages.length === 1 &&
      !draft.time &&
      !draft.budget &&
      !draft.interest &&
      !draft.needsSkipped &&
      !Object.keys(draft.details).length
    )
      return;
    autosave({
      draft,
      messages: checkpointMessages,
      previous: recent.current,
      summary: summaryRef.current,
    });
  }, [draft, saved, editable, pending, checkpointMessages]);
  const price = (n: number) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: dest.currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: dest.digits,
    }).format(n / 10 ** dest.digits);
  const budgetLabel = !draft.budget
    ? "Not set"
    : draft.budget.kind === "flexible"
      ? "I’m flexible"
      : draft.budget.kind === "rough"
        ? price(draft.budget.amountMinor!) + " · Rough target"
        : price(draft.budget.amountMinor!) + " · Firm maximum";
  const interestValue = [
    draft.interest && draft.interest !== "any"
      ? activities[draft.interest]
      : "",
    details.interests
      ? details.interests.text + (details.interests.firm ? " · Firm" : "")
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const busy = disabled || thinking || voice || !!proposal;
  function firmChanges(next: ConversationDraft) {
    const changes: string[] = [];
    if (
      draft.budget?.kind === "firm" &&
      (next.budget?.kind !== "firm" ||
        next.budget.amountMinor! > draft.budget.amountMinor!)
    ) {
      const budget = next.budget;
      const value = !budget
        ? "Remove maximum"
        : budget.kind === "flexible"
          ? "Flexible"
          : price(budget.amountMinor!) +
            (budget.kind === "firm" ? " maximum" : " rough target");
      changes.push(budgetLabel + " → " + value);
    }
    for (const key of mutableDetails) {
      const before = draft.details[key],
        after = next.details[key];
      if (before?.firm && (!after?.firm || after.text !== before.text))
        changes.push(
          questions[key][0] +
            " · " +
            before.text +
            " → " +
            (after
              ? after.text + (after.firm ? " (firm)" : " (flexible)")
              : "Remove"),
        );
    }
    return changes;
  }

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // Let messages scroll behind the floating controls, with enough clearance
  // to read the last bubble even as the composer grows or chips wrap.
  useLayoutEffect(() => {
    const el = thread.current,
      footer = controls.current;
    if (!el || !footer) return;
    const measure = () => {
      const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 4;
      el.style.setProperty("--bottom-space", footer.offsetHeight + "px");
      if (atEnd && mode === "ai") el.scrollTop = el.scrollHeight;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(footer);
    return () => observer.disconnect();
  }, [mode, editable]);
  useLayoutEffect(() => {
    if (travelOpen) travelDialog.current?.showModal();
  }, [travelOpen]);
  useLayoutEffect(() => {
    const el = thread.current;
    if (!el) return;
    if (mode === "form") {
      const target = missing
        ? el.querySelector('[data-field="' + missing + '"]')
        : el.querySelector(".summary");
      target?.scrollIntoView({ block: "start" });
      return;
    }
    const latest = el.querySelector(":scope > p:last-of-type");
    const top = latest
      ? el.scrollTop +
        latest.getBoundingClientRect().top -
        el.getBoundingClientRect().top -
        parseFloat(getComputedStyle(el).paddingTop)
      : el.scrollHeight;
    el.scrollTo({ top, behavior: reduced() ? "instant" : "smooth" });
  }, [messages, mode, voice, problem, proposal, complete, missing]);
  useLayoutEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = input.current.scrollHeight + "px";
    }
  }, [text, mode, voice]);

  function applyDraft(next: ConversationDraft) {
    setDraft(next);
    setDetails((old) => {
      const merged = { ...old };
      for (const key of mutableDetails) {
        const item = next.details[key];
        if (item) merged[key] = { ...item };
        else delete merged[key];
      }
      return merged;
    });
  }
  async function runTurn(
    message: string | null,
    nextFocus: Focus | null,
    append = true,
  ) {
    if (thinking || disabled || voice) return;
    const id = ++request.current;
    if (message === null) resetContext();
    if (message !== null && append)
      setMessages((history) => [...history, { text: message, mine: true }]);
    if (append) setText("");
    setChips([]);
    setThinking(true);
    setProblem("");
    let result: Awaited<ReturnType<Props["converse"]>> = null;
    try {
      result = await converse({
        message,
        focus: nextFocus,
        draft,
        previous: message === null ? undefined : recent.current,
        summary: summaryRef.current,
      });
    } catch {
      result = null;
    }
    if (!alive.current || id !== request.current) return;
    setThinking(false);
    if (!result) {
      setMode("form");
      setFailed({ message, focus: nextFocus, draft });
      setProblem(
        "Sol’s AI is unavailable right now. Your draft is safe — use the simple form below, or try Sol again.",
      );
      return;
    }
    setMode("ai");
    setFailed(null);
    if (firmChanges(result.draft).length) {
      setProposal(result);
      return;
    }
    acceptTurn(result, message);
  }
  function acceptTurn(
    result: NonNullable<typeof proposal>,
    message: string | null,
  ) {
    result = guideReview(result, message, recent.current.at(-1)?.reply ?? "");
    recent.current = [
      ...recent.current,
      { message, reply: result.reply, chips: result.chips },
    ].slice(-exchangeLimit);
    summaryRef.current = result.summary;
    setProposal(null);
    applyDraft(result.draft);
    setMessages((history) => [...history, { text: result.reply }]);
    setChips(result.chips);
    setFocus(null);
    if (document.activeElement !== input.current)
      thread.current?.focus({ preventScroll: true });
  }
  function startAi() {
    if (thinking || disabled || voice) return;
    setMode("ai");
    setProblem("");
    setFailed(null);
    setFocus(null);
  }
  function retryAi() {
    if (!failed || thinking || disabled || voice) return;
    setMode("ai");
    setProblem("");
    if (draft !== failed.draft) {
      void runTurn(null, "review", false);
    } else void runTurn(failed.message, failed.focus, false);
  }
  function submit() {
    const value = text.trim();
    if (!value || value.length > messageLimit || disabled || thinking || voice)
      return;
    void runTurn(value, focus, true);
  }
  function confirm() {
    if (!complete || !draft.time || !draft.budget || busy || text.trim())
      return;
    const budget =
      draft.budget.kind === "rough"
        ? {
            budgetMinor: "flexible" as const,
            targetMinor: draft.budget.amountMinor!,
          }
        : draft.budget.kind === "firm"
          ? { budgetMinor: draft.budget.amountMinor! }
          : { budgetMinor: "flexible" as const };
    onSave(
      {
        availability: dest.day + " · " + period + " " + dest.zone,
        details,
        trip: {
          from: draft.time.from,
          until: draft.time.until,
          ...budget,
          currency: dest.currency,
          interest: draft.interest ?? "any",
          travel,
        },
      },
      messages,
    );
  }
  function row(
    label: string,
    value: string,
    icon: keyof typeof stickers,
    click: () => void,
  ) {
    return (
      <button
        type="button"
        key={label}
        className="answer"
        aria-label={"Change " + label + ", " + value}
        onClick={click}
        disabled={disabled}
      >
        {stickers[icon]}
        <span>
          <small>{label}</small>
          <strong>{value}</strong>
        </span>
      </button>
    );
  }
  function edit(next: Focus) {
    if (disabled || thinking || voice) return;
    if (mode === "form") {
      document.getElementById("simple-form")?.scrollIntoView({
        behavior: reduced() ? "instant" : "smooth",
        block: "start",
      });
      return;
    }
    setFocus(next);
    setProblem("");
    input.current?.focus();
  }
  function choice(label: string, click: () => void) {
    return (
      <button type="button" key={label} onClick={click}>
        {label}
      </button>
    );
  }
  const summary: ReactNode = complete ? (
    <section className="summary" inert={busy} aria-label="Your reply">
      <h1>Your {day.split(" ")[0]}</h1>
      {row(day + " · " + dest.city, period, "availability", () => edit("time"))}
      {row("Budget including your ride home", budgetLabel, "budget", () =>
        edit("budget"),
      )}
      {interestValue ? (
        row("Interests", interestValue, "interest", () => edit("activity"))
      ) : (
        <button
          type="button"
          className="answer add"
          disabled={disabled}
          onClick={() => edit("activity")}
        >
          + Add an interest
        </button>
      )}
      {categories
        .filter((key) => key !== "interests" && details[key])
        .map((key) =>
          row(
            questions[key][0],
            details[key]!.text +
              " · " +
              (details[key]!.firm ? "Firm" : "Flexible"),
            "needs",
            () => edit("details"),
          ),
        )}
      {!categories.some((key) => key !== "interests" && details[key]) && (
        <button
          type="button"
          className="answer add"
          disabled={disabled}
          onClick={() => edit("details")}
        >
          + Add a need
        </button>
      )}
      {travel ? (
        row(
          "Travel estimates",
          travelLabel(travel, price),
          "availability",
          () => setTravelOpen(true),
        )
      ) : (
        <button
          type="button"
          className="answer add"
          disabled={disabled}
          onClick={() => setTravelOpen(true)}
        >
          + Add travel estimates
        </button>
      )}
      <div className="review-footer">
        {error && (
          <div role="alert" className="note">
            {error}
          </div>
        )}
        {text.trim() && (
          <div className="note">
            Send or clear your unsent message before confirming.
          </div>
        )}
        <button
          type="button"
          disabled={busy || !!text.trim()}
          className="cta"
          onClick={confirm}
        >
          {pending ? "Saving…" : "Confirm reply"}
        </button>
      </div>
    </section>
  ) : null;

  return (
    <main className="sol-reply private-reply">
      <div className="chat" data-active={complete || messages.length > 1}>
        <div className="context">
          <button className="back" onClick={onBack} disabled={pending}>
            Back to room
          </button>
          <span>
            {lockIcon}
            {draftStatus || "Only you"}
          </span>
        </div>
        <ConversationSol
          state={
            thinking || pending
              ? "thinking"
              : voice || text
                ? "typing"
                : messages.length > 0
                  ? "reply"
                  : "rest"
          }
        />
        {!editable ? (
          <p role="status">
            Replies are locked. Return to the room for the latest update.
          </p>
        ) : (
          <>
            <section
              className="thread"
              ref={thread}
              role="log"
              aria-label="Conversation with Sol"
              tabIndex={0}
            >
              {messages.map((m, i) => (
                <p key={i} className={m.mine ? "mine" : undefined}>
                  {m.text}
                </p>
              ))}
              {resume && messages.length === resume.messages.length && (
                <p>
                  Your unfinished reply is here. You can keep chatting or review
                  your answers.
                </p>
              )}
              {mode === "form" && (
                <div id="simple-form">
                  {text.trim() && (
                    <div className="field-group">
                      <strong>Unsent message</strong>
                      <p>{text}</p>
                      <button type="button" onClick={() => setText("")}>
                        Discard unsent message
                      </button>
                    </div>
                  )}
                  <ConversationForm
                    dest={dest}
                    draft={draft}
                    details={details}
                    disabled={disabled}
                    skipNeeds={() =>
                      setDraft((old) => ({ ...old, needsSkipped: true }))
                    }
                    setTime={(time) => setDraft((old) => ({ ...old, time }))}
                    setBudget={(budget) =>
                      setDraft((old) => ({ ...old, budget }))
                    }
                    setInterest={(interest) =>
                      setDraft((old) => ({ ...old, interest }))
                    }
                    setDetail={(key, value) => {
                      setDraft((old) => {
                        const nextDetails = { ...old.details };
                        if (
                          (mutableDetails as readonly string[]).includes(key)
                        ) {
                          const mutable =
                            key as (typeof mutableDetails)[number];
                          if (value) nextDetails[mutable] = value;
                          else delete nextDetails[mutable];
                        }
                        return {
                          ...old,
                          ...(key !== "interests"
                            ? { needsSkipped: false }
                            : {}),
                          details: nextDetails,
                        };
                      });
                      setDetails((old) => {
                        const next = { ...old };
                        if (value) next[key] = value;
                        else delete next[key];
                        return next;
                      });
                    }}
                  />
                </div>
              )}
              {proposal && (
                <section role="group" aria-label="Review firm limits">
                  <h2>Change your firm limits?</h2>
                  {firmChanges(proposal.draft).map((change) => (
                    <p key={change}>{change}</p>
                  ))}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      acceptTurn(proposal, messages.at(-1)?.text ?? null)
                    }
                  >
                    Apply changes
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setProposal(null);
                      setMessages((old) => [
                        ...old,
                        {
                          text: "Your draft is unchanged. What would you like to do next?",
                        },
                      ]);
                    }}
                  >
                    Keep my draft
                  </button>
                </section>
              )}
              {!thinking && !proposal && summary}
            </section>
            {travelOpen && (
              <dialog
                ref={travelDialog}
                className="travel-dialog"
                aria-label="Travel estimates"
                onClose={() => setTravelOpen(false)}
              >
                <TravelSettings
                  dest={dest}
                  travel={travel}
                  cancel={() => setTravelOpen(false)}
                  apply={(value) => {
                    setTravel(value);
                    setTravelOpen(false);
                  }}
                />
              </dialog>
            )}
            <div className="controls" ref={controls}>
              {mode === "form" && (
                <>
                  {failed ? (
                    <button
                      type="button"
                      disabled={disabled || thinking}
                      onClick={retryAi}
                    >
                      Try Sol again
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={disabled || thinking}
                      onClick={startAi}
                    >
                      Back to Sol
                    </button>
                  )}
                </>
              )}
              {mode === "ai" && !proposal && (
                <>
                  {!thinking && !voice && !text.trim() && (
                    <div className="choices">
                      {!complete &&
                        (resume || messages.length > 1) &&
                        choice("Review my reply", () => {
                          setProblem("");
                          setMode("form");
                        })}
                      {chips
                        .filter(
                          (label) =>
                            !/^(?:review|confirm)(?: my| your)?(?: reply| answers)?$/i.test(
                              label,
                            ),
                        )
                        .map((label) =>
                          choice(label, () => void runTurn(label, focus, true)),
                        )}
                    </div>
                  )}
                  <form
                    className={voice ? "dictating" : "composer"}
                    onSubmit={(e) => {
                      e.preventDefault();
                      submit();
                    }}
                  >
                    {!voice && (
                      <textarea
                        rows={1}
                        maxLength={messageLimit}
                        aria-label="Reply to Sol"
                        disabled={disabled}
                        placeholder={
                          focus ? "Tell Sol what to change" : "Tell Sol…"
                        }
                        ref={input}
                        value={text}
                        onChange={(e) => {
                          setText(e.target.value);
                          setProblem("");
                        }}
                        onKeyDown={(e) => {
                          if (
                            e.key === "Enter" &&
                            !e.shiftKey &&
                            !e.nativeEvent.isComposing
                          ) {
                            e.preventDefault();
                            submit();
                          }
                        }}
                      />
                    )}
                    <Voice
                      key={mode}
                      compact
                      onActive={setVoice}
                      transcribe={transcribe}
                      disabled={disabled || thinking}
                      prompt={messages.at(-1)?.text ?? "Reply to Sol"}
                      limit={messageLimit}
                      apply={(value) =>
                        setText((old) =>
                          [old.trim(), value].filter(Boolean).join(" "),
                        )
                      }
                    />
                    {!voice && (
                      <button
                        type="submit"
                        aria-label="Send reply"
                        className="send"
                        disabled={
                          !text.trim() ||
                          text.trim().length > messageLimit ||
                          disabled ||
                          thinking
                        }
                      >
                        {sendIcon}
                      </button>
                    )}
                  </form>
                </>
              )}
              {(problem ||
                (!complete && error) ||
                text.length > messageLimit) && (
                <div role="alert" className="note">
                  {text.length > messageLimit
                    ? `Shorten your reply to ${messageLimit} characters.`
                    : (!complete && error) || problem}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
