import { clockRange } from "../time";
import { useState, type ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { Progress, type PendingAction } from "./progress";
import "./decision.css";

type Watch = NonNullable<FunctionReturnType<typeof api.guests.watch>>;
export type Controls = {
  host: boolean;
  decision?: Watch["decision"];
  act: (op: "startDecision" | "respond" | "reopen", payload: object) => void;
  adjust: (index: number) => void;
  bell: ReactNode;
  busy?: PendingAction | null;
};
export function countdown(closes: number, now: number) {
  const seconds = Math.max(0, Math.ceil((closes - now) / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
export function useDecision(
  controls: Controls | undefined,
  result: NonNullable<Watch["reveal"]>,
  index: number,
  select: (i: number) => void,
  blocked: boolean,
  now: number,
  back: () => void,
  slot?: number,
) {
  const [minutes, setMinutes] = useState(2);
  const [choice, confirm] = useState<number | null>();
  const decision = controls?.decision,
    current = decision?.current,
    stage = current?.stage;
  const first = current?.choices[0] ?? 0;
  const name = (i: number) => {
    const o = result.options[i]!;
    const session = o.facts?.sessions?.[i === index ? (slot ?? 0) : 0];
    if (session)
      return (
        o.name +
        " · " +
        session.title +
        " · " +
        clockRange(session.start, session.start + session.duration)
      );
    return [o, ...(o.onward ?? [])].map((v) => v.name).join(" → ");
  };
  const closes = current?.closes ?? result.expires;
  const disabled = blocked || now >= closes;
  const submit = (value: number | null) =>
    controls?.act("respond", { version: current?.version, choice: value });
  let label = index ? "Sol’s alternative" : "Sol’s best match",
    message: string | undefined,
    actions: ReactNode;
  const pending = controls?.busy;
  const button = (
    title: string,
    click: () => void,
    primary = true,
    key?: string,
  ) => {
    const loading = key && pending?.key === key;
    return (
      <button
        disabled={disabled}
        className={primary ? "primary" : undefined}
        aria-busy={loading || undefined}
        onClick={click}
      >
        {loading ? <Progress>{pending!.label}</Progress> : title}
      </button>
    );
  };
  if (controls && result.options.length) {
    if (!current) {
      const single = !result.options.some((o) => o.onward?.length);
      actions = controls.host ? (
        <>
          <select
            aria-label="Voting time"
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
          >
            {[1, 2, 5].map((m) => (
              <option key={m} value={m}>
                Vote · {m} min
              </option>
            ))}
          </select>
          <button
            className="primary"
            disabled={disabled || closes - now <= 15000}
            aria-busy={pending?.key === "startDecision" || undefined}
            onClick={() => {
              if (
                window.confirm(
                  "Lock replies and start with " +
                    name(single ? index : 0) +
                    (index >= 3
                      ? " alongside " + name(0) + " and " + name(1)
                      : "") +
                    "? If the group can’t agree after reviewing the options, voting opens for up to " +
                    minutes +
                    " min.",
                )
              )
                controls.act("startDecision", {
                  minutes,
                  ...(slot !== undefined ? { slot } : {}),
                  ...(single ? { selected: result.options[index]!.url } : {}),
                  expires: result.expires,
                });
            }}
          >
            {pending?.key === "startDecision" ? (
              <Progress>{pending.label}</Progress>
            ) : (
              "Start review"
            )}
          </button>
        </>
      ) : (
        <span>Waiting for the host to start review.</span>
      );
    } else if (stage === "confirmed") {
      label = "Group choice";
      message =
        "The group chose " +
        name(first) +
        ". Your attendance is still up to you.";
      if (index !== first)
        actions = button("See group choice", () => select(first));
    } else if (!decision?.eligible) {
      message = "This round is already set. Attendance is still up to you.";
    } else if (now >= closes) {
      message = "Time’s up. Checking the room…";
    } else if (decision.submitted) {
      label = "Only you";
      message =
        "Your response is in. Waiting for the group. Individual replies stay private.";
      actions = button("Wait in room", back);
    } else if (stage === "review") {
      if (index === first) {
        label =
          current.version === 1
            ? "Group review"
            : "Adjustment " +
              (current.version - 1) +
              " of " +
              (result.options.length - 1);
        if (current.version > 1)
          message =
            "Would this time and location work better? Your firm limits still apply.";
        actions = (
          <>
            {button("I’m in", () => submit(first), true, "respond")}
            {button("Let’s adjust", () => controls.adjust(index), false)}
          </>
        );
      } else {
        message =
          "You’re comparing plans. The group is still considering " +
          name(first) +
          ".";
        actions = (
          <>
            {button("Back to plan", () => select(first))}
            {button("Suggest this", () => controls.adjust(index), false)}
          </>
        );
      }
    } else if (stage === "wheel") {
      label = "Tied again";
      message =
        "Let the wheel choose between " +
        new Intl.ListFormat("en").format(current.choices.map(name)) +
        "? Everyone has to say yes.";
      actions = (
        <>
          {button("I agree", () => submit(1), true, "respond")}
          {button("No thanks", () => submit(null), false, "respond")}
        </>
      );
    } else if (choice !== undefined) {
      label = "Only you";
      message =
        choice === null
          ? "Abstain from this vote? You won’t be able to vote again."
          : "Vote for " +
            name(choice) +
            "? Once submitted, your vote is final.";
      actions = (
        <>
          {button(
            choice === null ? "Yes, abstain" : "Submit vote",
            () => submit(choice),
            true,
            "respond",
          )}
          {button("Go back", () => confirm(undefined), false)}
        </>
      );
    } else {
      label =
        stage === "vote"
          ? "Voting is open"
          : "Runoff · " + current.choices.length + " tied";
      const included = current.choices.includes(index);
      message = included
        ? "Tap a pin to compare plans. You get one private vote. Totals stay hidden until voting closes."
        : "This plan didn’t reach the runoff.";
      actions = (
        <>
          {included
            ? button("Vote for this", () => confirm(index), true, "respond")
            : button("See tied plans", () => select(first))}
          {button("Abstain", () => confirm(null), false, "respond")}
        </>
      );
    }
  }
  return {
    label,
    message,
    actions: actions ? <div className="response">{actions}</div> : null,
    reset: () => confirm(undefined),
    status:
      current && stage !== "confirmed"
        ? decision?.submitted
          ? "Response saved"
          : (stage === "review" ? "Review" : "Vote") +
            " · " +
            countdown(closes, now) +
            " left"
        : undefined,
  };
}
