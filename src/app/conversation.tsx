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
import { Progress, Spinner } from "./progress";
import type { Checkpoint } from "../solCheckpoint";
import { guideReview, resumeReview } from "./sol-draft";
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
  restaurant: "Restaurant",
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
  const [resume] = useState(() => resumeReview(unfinished));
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
    resume?.travel === undefined ? (previous?.travel ?? null) : resume.travel,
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
      travel,
      messages: checkpointMessages,
      previous: recent.current,
      summary: summaryRef.current,
    });
  }, [draft, saved, editable, pending, checkpointMessages, travel]);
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
      if (atEnd) el.scrollTop = el.scrollHeight;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(footer);
    return () => observer.disconnect();
  }, [editable]);
  useLayoutEffect(() => {
    if (travelOpen) travelDialog.current?.showModal();
  }, [travelOpen]);
  useLayoutEffect(() => {
    const el = thread.current;
    if (!el) return;
    const latest = el.querySelector(":scope > p:last-of-type");
    const top = latest
      ? el.scrollTop +
        latest.getBoundingClientRect().top -
        el.getBoundingClientRect().top -
        parseFloat(getComputedStyle(el).paddingTop)
      : el.scrollHeight;
    el.scrollTo({ top, behavior: reduced() ? "instant" : "smooth" });
  }, [messages, voice, problem, proposal, complete]);
  useLayoutEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = input.current.scrollHeight + "px";
    }
  }, [text, voice]);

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
    setFailed(null);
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
      setFailed({ message, focus: nextFocus, draft });
      setProblem("Sol couldn’t process that message. Retry or send a new one.");
      return;
    }
    result = guideReview(
      result,
      message,
      recent.current.at(-1)?.reply ?? "",
      draft,
    );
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
  function submit() {
    const value = text.trim();
    if (!value || value.length > messageLimit || disabled || thinking || voice)
      return;
    void runTurn(value, focus, true);
  }
  const withdrawing = !!previous?.travel && !travel;
  const needsFare =
    travel?.mode === "drive" &&
    draft.budget?.kind === "firm" &&
    travel.fixedFareMinor === undefined &&
    travel.maxFareMinor === undefined;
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
      {row(
        day + " · " + dest.city + " · Out and back home",
        period,
        "availability",
        () => edit("time"),
      )}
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
      {withdrawing && (
        <p className="route-note">
          Confirm your changes to stop future route checks.
        </p>
      )}
      {needsFare && (
        <p className="route-note">
          Without a guaranteed fare, I can suggest places but can’t verify your
          full trip cost.
        </p>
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
          aria-busy={pending || undefined}
          onClick={confirm}
        >
          {pending ? <Progress>Saving your reply…</Progress> : "Confirm reply"}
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
          <span aria-live="polite">
            {lockIcon}
            {draftStatus === "Saving draft…" && <Spinner />}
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
                <p>Your draft is here. Continue where you left off.</p>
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
              {!thinking && !proposal && !failed && summary}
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
              {!proposal && (
                <>
                  {failed && !text.trim() && !voice && (
                    <button
                      type="button"
                      disabled={disabled || thinking}
                      onClick={() =>
                        void runTurn(failed.message, failed.focus, false)
                      }
                    >
                      Try Sol again
                    </button>
                  )}
                  {!thinking && !voice && !text.trim() && (
                    <div className="choices">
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
                        aria-label={
                          thinking ? "Sol is replying…" : "Send reply"
                        }
                        aria-busy={thinking || undefined}
                        className="send"
                        disabled={
                          !text.trim() ||
                          text.trim().length > messageLimit ||
                          disabled ||
                          thinking
                        }
                      >
                        {thinking ? <Spinner /> : sendIcon}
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
