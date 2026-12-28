"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Preferences } from "../server/preferences";
import type { Identity } from "./room";
import { parseBudget, timeRange } from "../conversation";
import { categories, questions, type Details, type Category } from "../details";
import { inputClock, clockRange } from "../time";
import {
  ConversationSol,
  stickers,
  lockIcon,
  sendIcon,
} from "./conversation-art";
import { TravelSettings } from "./travel-settings";
import { Voice } from "./voice";
import "./conversation.css";

export type Destination = NonNullable<Identity["destination"]>;
type Answer = NonNullable<Identity["answer"]>;
export type Trip = NonNullable<Answer["trip"]>;
type Step =
  "time" | "budget" | "limit" | "activity" | "travel" | "review" | "detail";
type Message = { text: string; mine?: boolean };
type Props = {
  dest: Destination;
  saved: Identity["answer"];
  pending: boolean;
  editable: boolean;
  error: string;
  onBack: () => void;
  onSave: (answer: Answer, messages: Message[]) => void;
  suggest: (message: string) => Promise<Preferences | null>;
  transcribe: (audio: string) => Promise<string | null>;
};
const activities = {
  restaurant: "Food",
  cafe: "Café",
  park: "Park",
  museum: "Museum",
  cinema: "Cinema",
  any: "Skip",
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
  dest,
  saved,
  pending,
  editable,
  error,
  onBack,
  onSave,
  suggest,
  transcribe,
}: Props) {
  const previous = saved?.trip;
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(new Date(dest.day));
  const when = "When are you free on " + day + " in " + dest.city + "?";
  const howMuch = "How much would you like to spend, including your ride home?";
  const what = "What sounds fun?";
  const need = "Anything I should plan around?";
  const [messages, setMessages] = useState<Message[]>([
    {
      text: previous
        ? "Here’s your reply for " + day + ". What would you like to change?"
        : when,
    },
  ]);
  const [step, setStep] = useState<Step>(previous ? "review" : "time");
  const [text, setText] = useState("");
  const [problem, setProblem] = useState("");
  const [editing, setEditing] = useState(false);
  const [details, setDetails] = useState<Details>(saved?.details ?? {});
  const [category, setCategory] = useState<Category>("needs");
  const [firm, setFirm] = useState(true);
  const [range, setRange] = useState(
    previous ? { from: previous.from, until: previous.until } : null,
  );
  const [budget, setBudget] = useState<Pick<
    Trip,
    "budgetMinor" | "targetMinor"
  > | null>(
    previous
      ? { budgetMinor: previous.budgetMinor, targetMinor: previous.targetMinor }
      : null,
  );
  const [amount, setAmount] = useState(0);
  const [interest, setInterest] = useState<Trip["interest"]>(
    previous?.interest ?? "any",
  );
  const [travel, setTravel] = useState<Trip["travel"]>(
    previous?.travel ?? null,
  );
  const [proposal, setProposal] = useState<Preferences | null>(null);
  const [thinking, setThinking] = useState(false);
  const [voice, setVoice] = useState(false);
  const [card, setCard] = useState(!!previous);
  const timer = useRef<number | undefined>(undefined);
  const thread = useRef<HTMLElement>(null);
  const recap = useRef<HTMLElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const disabled = pending || !editable;
  const price = (n: number) =>
    new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: dest.currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: dest.digits,
    }).format(n / 10 ** dest.digits);
  const period = range ? clockRange(range.from, range.until) : "";
  const budgetLabel =
    budget?.targetMinor !== undefined
      ? price(budget.targetMinor) + " · Rough target"
      : budget && budget.budgetMinor !== "flexible"
        ? price(budget.budgetMinor) + " · Firm maximum"
        : "I’m flexible";

  useEffect(() => () => clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    const el = thread.current;
    if (!el) return;
    const top = recap.current
      ? el.scrollTop +
        recap.current.getBoundingClientRect().top -
        el.getBoundingClientRect().top -
        12
      : el.scrollHeight;
    el.scrollTo({ top, behavior: reduced() ? "instant" : "smooth" });
  }, [messages, card, step, voice, problem]);
  useLayoutEffect(() => {
    if (input.current) {
      input.current.style.height = "auto";
      input.current.style.height = input.current.scrollHeight + "px";
    }
  }, [text, step, voice]);

  function ask(next: Step, prompt: string, value = "") {
    setStep(next);
    setText(value);
    setCard(false);
    setProblem("");
    setMessages((history) => [...history, { text: prompt }]);
  }
  function review(
    prompt = "Okay, I think we’ve got everything. Take a look before you confirm.",
  ) {
    setEditing(false);
    ask("review", prompt);
    if (reduced()) setCard(true);
    else timer.current = window.setTimeout(() => setCard(true), 850);
  }
  function respond(value: string, next: () => void) {
    if (thinking || disabled || voice) return;
    setProblem("");
    setText("");
    setMessages((history) => [...history, { text: value, mine: true }]);
    setThinking(true);
    function finish() {
      setThinking(false);
      next();
      thread.current?.focus({ preventScroll: true });
    }
    if (reduced()) finish();
    else timer.current = window.setTimeout(finish, 900);
  }
  function change(next: Step, prompt: string, value = "") {
    setEditing(true);
    ask(next, prompt, value);
    thread.current?.focus({ preventScroll: true });
  }
  function editDetail(key: Category) {
    setCategory(key);
    setFirm(details[key]?.firm ?? key !== "interests");
    change("detail", questions[key][1], details[key]?.text ?? "");
  }
  // The existing extractor understands naira only. Offer it for a first
  // multi-part answer, with explicit consent, never while editing a saved limit.
  const canDraft =
    step === "time" &&
    !editing &&
    !proposal &&
    dest.currency === "NGN" &&
    text.trim().length > 0 &&
    text.length <= 160 &&
    !timeRange(text);
  async function draftReply() {
    if (!canDraft || thinking || disabled) return;
    const message = text.trim();
    setThinking(true);
    setProblem("");
    const result = await suggest(message).catch(() => null);
    setThinking(false);
    if (!result) {
      setProblem(
        "Sol couldn’t draft that. Your text is still here. Choose a time range to continue.",
      );
      return;
    }
    setProposal(result);
    setMessages((history) => [...history, { text: message, mine: true }]);
    const proposed: Details = { ...result.details };
    // Only the explicit travel form can set a route or grant permission.
    if (proposed.origin || proposed.transport) {
      setMessages((history) => [
        ...history,
        {
          text: "You can choose your starting area and travel mode under travel estimates. I haven’t shared a route.",
        },
      ]);
      delete proposed.origin;
      delete proposed.transport;
    }
    setDetails(proposed);
    const times = result.availability && timeRange(result.availability);
    if (!times) {
      ask(
        "time",
        "What time can you leave and when do you need to be back, in " +
          dest.city +
          "?",
      );
      return;
    }
    setRange(times);
    askBudget(result);
  }
  function askBudget(draft: Preferences | null) {
    if (draft?.limit === "flexible") {
      setBudget({ budgetMinor: "flexible" });
      nextPreference(draft.details ?? {});
    } else if (
      draft &&
      draft.amount !== null &&
      draft.transportIncluded !== false
    ) {
      const n = draft.amount * 10 ** dest.digits;
      setAmount(n);
      ask(
        "limit",
        "Including your ride home, is " +
          price(n) +
          " a firm maximum or a rough target?",
      );
    } else ask("budget", howMuch);
  }
  function nextPreference(answers: Details) {
    if (!answers.interests) ask("activity", what);
    else if (answers.needs) review();
    else {
      setCategory("needs");
      setFirm(true);
      ask("detail", need);
    }
  }
  function answerTime(value: string) {
    const interval = timeRange(value);
    if (!interval)
      return setProblem("Use a range like 5–9 PM or pick both times below.");
    respond(clockRange(interval.from, interval.until), () => {
      setRange(interval);
      if (editing) review("I’ve updated your times.");
      else askBudget(proposal);
    });
  }
  function answerBudget(value: string) {
    if (/^(?:i(?:['’]m| am) )?flexible[.!]?$/i.test(value)) {
      respond(value, () => finishBudget({ budgetMinor: "flexible" }));
      return;
    }
    const n = parseBudget(value, dest);
    if (n === null) {
      respond(value, () =>
        ask(
          "budget",
          "What single amount should I use in " +
            dest.currency +
            "? You can also choose flexible.",
          value,
        ),
      );
      return;
    }
    respond(value, () => {
      setAmount(n);
      ask("limit", "Is " + price(n) + " a firm maximum or a rough target?");
    });
  }
  function finishBudget(value: NonNullable<typeof budget>) {
    setBudget(value);
    if (editing) review("I’ve updated your budget.");
    else nextPreference(details);
  }
  function activity(value: string, chosen?: Trip["interest"]) {
    const kind =
      chosen ??
      (Object.keys(activities) as Trip["interest"][]).find((k) =>
        [k, activities[k].toLowerCase()].includes(value.toLowerCase()),
      ) ??
      "any";
    respond(value, () => {
      setInterest(kind);
      const changed = { ...details };
      if (kind === "any" && !chosen)
        changed.interests = { text: value, firm: false };
      else delete changed.interests;
      setDetails(changed);
      if (editing) review("I’ve updated your interests.");
      else if (changed.needs) review();
      else {
        setCategory("needs");
        setFirm(true);
        ask("detail", need);
      }
    });
  }
  function detail(value: string, remove = false) {
    respond(value, () => {
      const changed = { ...details };
      if (remove) delete changed[category];
      else
        changed[category] = {
          text: value,
          firm: category === "dealBreakers" || firm,
        };
      setDetails(changed);
      review(editing ? "Got it. Here’s your updated summary." : undefined);
    });
  }
  function submit() {
    const value = text.trim();
    if (!value || value.length > 160 || disabled || thinking || voice) return;
    if (step === "time") answerTime(value);
    if (step === "budget") answerBudget(value);
    if (step === "activity") activity(value);
    if (step === "detail") detail(value);
  }
  function confirm() {
    if (!range || !budget || !editable || pending) return;
    onSave(
      {
        availability: dest.day + " · " + period + " " + dest.zone,
        details,
        trip: {
          ...range,
          ...budget,
          currency: dest.currency,
          interest,
          travel,
        },
      },
      messages,
    );
  }
  function choice(label: string, click: () => void) {
    return (
      <button type="button" key={label} onClick={click}>
        {label}
      </button>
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
        key={label}
        className="answer"
        aria-label={"Change " + label + ", " + value}
        onClick={click}
      >
        {stickers[icon]}
        <span>
          <small>{label}</small>
          <strong>{value}</strong>
        </span>
      </button>
    );
  }
  const times = ["All day", "12–5 PM", "5–9 PM"];
  const hint =
    step === "time"
      ? "Or type a time range"
      : step === "budget"
        ? "Amount in " + dest.currency
        : step === "activity"
          ? "Or add an idea"
          : "Tell Sol…";
  const quick: ReactNode =
    step === "time" ? (
      <>
        {times.map((label) => choice(label, () => answerTime(label)))}
        <details>
          <summary>Pick times</summary>
          <form
            className="times"
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              answerTime(fields.get("from") + "–" + fields.get("until"));
            }}
          >
            <label>
              Free from
              <input
                name="from"
                type="time"
                required
                defaultValue={range ? inputClock(range.from) : ""}
              />
            </label>
            <label>
              Back by
              <input
                name="until"
                type="time"
                required
                defaultValue={
                  range && range.until < 1440 ? inputClock(range.until) : ""
                }
              />
            </label>
            <button>Use times</button>
          </form>
        </details>
      </>
    ) : step === "budget" ? (
      <>
        {dest.currency === "NGN" &&
          [5000, 10000].map((n) =>
            choice(price(n * 100), () => answerBudget(String(n))),
          )}
        {choice("I’m flexible", () => answerBudget("I’m flexible"))}
      </>
    ) : step === "limit" ? (
      <>
        {choice("Firm maximum", () =>
          respond("Firm maximum", () => finishBudget({ budgetMinor: amount })),
        )}
        {choice("Rough target", () =>
          respond("Rough target", () =>
            finishBudget({ budgetMinor: "flexible", targetMinor: amount }),
          ),
        )}
        {choice("Change amount", () => ask("budget", howMuch))}
      </>
    ) : step === "activity" ? (
      (Object.keys(activities) as Trip["interest"][]).map((key) =>
        choice(activities[key], () => activity(activities[key], key)),
      )
    ) : step === "detail" ? (
      <>
        {!editing &&
          ["Step-free access", "No clubs"].map((v) =>
            choice(v, () => detail(v)),
          )}
        {!editing && choice("Skip", () => detail("Skip", true))}
        {editing &&
          details[category] &&
          choice("Remove", () => detail("Remove", true))}
        {category !== "dealBreakers" && (
          <label className="firm">
            <input
              type="checkbox"
              checked={firm}
              onChange={(e) => setFirm(e.target.checked)}
            />
            Firm requirement
          </label>
        )}
      </>
    ) : null;

  return (
    <main className="sol-reply">
      <div className="chat">
        <div className="context">
          <button className="back" onClick={onBack} disabled={pending}>
            Back to room
          </button>
          <span>{lockIcon}Only you</span>
        </div>
        <ConversationSol
          state={
            thinking
              ? "thinking"
              : voice || text
                ? "typing"
                : pending
                  ? "confirmed"
                  : messages.length > 1
                    ? "reply"
                    : "rest"
          }
        />
        {!editable ? (
          <p role="status">
            Replies are locked. Return to the room for the latest update.
          </p>
        ) : step === "travel" ? (
          <TravelSettings
            dest={dest}
            travel={travel}
            cancel={() => review("Your travel settings haven’t changed.")}
            apply={(value) => {
              setTravel(value);
              review(
                value
                  ? "I’ve updated your travel settings."
                  : "I’ll leave your starting area out.",
              );
            }}
          />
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
              {card && (
                <section
                  className="summary"
                  inert={pending}
                  ref={recap}
                  aria-label="Your reply"
                >
                  <h1>Your {day.split(" ")[0]}</h1>
                  {row(day + " · " + dest.city, period, "availability", () =>
                    change("time", when, period),
                  )}
                  {row(
                    "Budget including your ride home",
                    budgetLabel,
                    "budget",
                    () => change("budget", howMuch),
                  )}
                  {interest !== "any" || details.interests ? (
                    row(
                      "Interests",
                      details.interests
                        ? details.interests.text +
                            (details.interests.firm ? " · Firm" : "")
                        : activities[interest],
                      "interest",
                      () =>
                        details.interests?.firm
                          ? editDetail("interests")
                          : change("activity", what, details.interests?.text),
                    )
                  ) : (
                    <button
                      className="answer add"
                      onClick={() => change("activity", what)}
                    >
                      + Add an interest
                    </button>
                  )}
                  {categories
                    .filter((k) => k !== "interests" && details[k])
                    .map((key) =>
                      row(
                        questions[key][0],
                        details[key]!.text +
                          " · " +
                          (details[key]!.firm ? "Firm" : "Flexible"),
                        "needs",
                        () => editDetail(key),
                      ),
                    )}
                  {!details.needs && (
                    <button
                      className="answer add"
                      onClick={() => editDetail("needs")}
                    >
                      + Add a need
                    </button>
                  )}
                  {travel ? (
                    row(
                      "Travel estimates",
                      travelLabel(travel, price),
                      "availability",
                      () => setStep("travel"),
                    )
                  ) : (
                    <button
                      className="answer add"
                      onClick={() => setStep("travel")}
                    >
                      + Add travel estimates
                    </button>
                  )}
                </section>
              )}
            </section>
            <div className="controls">
              {card && (
                <>
                  <button disabled={pending} className="cta" onClick={confirm}>
                    {pending ? "Saving…" : "Confirm reply"}
                  </button>
                  <div className="note">
                    {!travel
                      ? "A group plan needs travel permission from everyone. You can add it later."
                      : "Tap an answer to change it before you confirm."}
                  </div>
                </>
              )}
              {!thinking && step !== "review" && (
                <>
                  {!voice && (
                    <div className="choices">
                      {quick}
                      {editing &&
                        choice("Never mind", () =>
                          review("I’ve left that as it was."),
                        )}
                    </div>
                  )}
                  {canDraft && !voice && (
                    <div className="draft-consent">
                      <span>
                        For a draft, share this message with Cloudflare AI.
                        Leave out names and addresses.
                      </span>
                      {choice("Draft with Sol", () => void draftReply())}
                    </div>
                  )}
                  {step !== "limit" && (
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
                          maxLength={160}
                          aria-label="Reply to Sol"
                          placeholder={hint}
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
                        key={step}
                        compact
                        onActive={setVoice}
                        transcribe={transcribe}
                        disabled={disabled}
                        prompt={messages.at(-1)?.text ?? ""}
                        limit={160}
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
                          disabled={!text.trim() || text.trim().length > 160}
                        >
                          {sendIcon}
                        </button>
                      )}
                    </form>
                  )}
                </>
              )}
              {(problem || error || text.length > 160) && (
                <div role="alert" className="note">
                  {text.length > 160
                    ? "Shorten your reply to 160 characters."
                    : problem || error}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
