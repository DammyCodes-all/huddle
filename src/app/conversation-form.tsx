"use client";

import { useState, type FormEvent } from "react";
import type { Category, Details } from "../details";
import type { ConversationDraft } from "../server/solConversation";
import { inputClock, clockRange } from "../time";
import { minorUnits } from "../money";
import type { Destination } from "./conversation";

type Draft = ConversationDraft;
const mutable = [
  "needs",
  "dietary",
  "accessibility",
  "dealBreakers",
  "interests",
] as const;
const labels: Record<Category, string> = {
  origin: "Starting neighbourhood",
  transport: "Transport",
  interests: "Interests",
  dietary: "Dietary needs",
  accessibility: "Accessibility",
  dealBreakers: "Deal-breakers",
  needs: "Other needs",
};
function minutes(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const h = Number(match[1]),
    m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}
function major(value: number, digits: number) {
  const text = (value / 10 ** digits).toFixed(digits);
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

export function ConversationForm({
  dest,
  draft,
  details,
  disabled,
  skipNeeds,
  setTime,
  setBudget,
  setInterest,
  setDetail,
}: {
  dest: Destination;
  draft: Draft;
  details: Details;
  disabled: boolean;
  skipNeeds: () => void;
  setTime: (value: Draft["time"]) => void;
  setBudget: (value: Draft["budget"]) => void;
  setInterest: (value: Draft["interest"]) => void;
  setDetail: (
    key: Category,
    value: { text: string; firm: boolean } | null,
  ) => void;
}) {
  const [from, setFrom] = useState(
    draft.time ? inputClock(draft.time.from) : "",
  );
  const [until, setUntil] = useState(
    draft.time && draft.time.until < 1440 ? inputClock(draft.time.until) : "",
  );
  const [kind, setKind] = useState<NonNullable<Draft["budget"]>["kind"]>(
    draft.budget?.kind ?? "firm",
  );
  const [amount, setAmount] = useState(
    draft.budget?.amountMinor === null ||
      draft.budget?.amountMinor === undefined
      ? ""
      : major(draft.budget.amountMinor, dest.digits),
  );
  const [interest, setActivity] = useState(draft.interest ?? "none");
  const [other, setOther] = useState(details.interests?.text ?? "");
  const [category, setCategory] = useState<
    "needs" | "dietary" | "accessibility" | "dealBreakers"
  >("needs");
  const [need, setNeed] = useState("");
  const [firm, setFirm] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  function applyTime(e: FormEvent) {
    e.preventDefault();
    const start = minutes(from),
      end = minutes(until);
    if (start === null || end === null || start >= end)
      return setError("Choose a start and a later end time, or use all day.");
    setTime({ from: start, until: end });
    setError("");
    setSaved("Times updated.");
  }
  function applyBudget(e: FormEvent) {
    e.preventDefault();
    if (kind === "flexible") {
      setBudget({ kind: "flexible", amountMinor: null });
      setError("");
      setSaved("Budget updated.");
      return;
    }
    const value = minorUnits(amount.trim(), dest);
    if (value === null)
      return setError(
        "Enter an amount in " +
          dest.currency +
          " with at most " +
          dest.digits +
          " decimal places.",
      );
    setBudget({ kind, amountMinor: value });
    setError("");
    setSaved("Budget updated.");
  }
  function applyInterest(e: FormEvent) {
    e.preventDefault();
    setInterest(interest === "none" ? null : (interest as Draft["interest"]));
    setDetail(
      "interests",
      other.trim()
        ? { text: other.trim(), firm: details.interests?.firm ?? false }
        : null,
    );
    setError("");
    setSaved("Interests updated.");
  }
  function applyNeed(e: FormEvent) {
    e.preventDefault();
    const text = need.trim();
    if (!text) {
      setError("Write a need first, or use Remove below.");
      return;
    }
    setDetail(category, {
      text,
      firm: category === "dealBreakers" ? true : firm,
    });
    setNeed("");
    setError("");
    setSaved("Need saved.");
  }
  return (
    <div className="fallback-form" aria-label="Simple reply form">
      <form data-field="time" onSubmit={applyTime} className="field-group">
        <h3>When are you free?</h3>
        <div className="times">
          <label>
            Free from
            <input
              type="time"
              value={from}
              disabled={disabled}
              onChange={(e) => setFrom(e.target.value)}
              required
            />
          </label>
          <label>
            Back by
            <input
              type="time"
              value={until}
              disabled={disabled}
              onChange={(e) => setUntil(e.target.value)}
            />
          </label>
          <button disabled={disabled}>Use times</button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setTime({ from: 0, until: 1440 });
              setFrom("00:00");
              setUntil("");
              setError("");
              setSaved("All day selected.");
            }}
          >
            All day
          </button>
        </div>
        {draft.time && (
          <p className="saved">
            Current: {clockRange(draft.time.from, draft.time.until)}
          </p>
        )}
      </form>
      <form data-field="budget" onSubmit={applyBudget} className="field-group">
        <h3>Budget including your ride home</h3>
        <div className="budget-fields">
          <label>
            Amount ({dest.currency})
            <input
              inputMode="decimal"
              value={amount}
              disabled={disabled || kind === "flexible"}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Limit
            <select
              value={kind}
              disabled={disabled}
              onChange={(e) => setKind(e.target.value as typeof kind)}
            >
              <option value="firm">Firm maximum</option>
              <option value="rough">Rough target</option>
              <option value="flexible">I’m flexible</option>
            </select>
          </label>
          <button disabled={disabled}>Use budget</button>
        </div>
      </form>
      <form
        data-field="activity"
        onSubmit={applyInterest}
        className="field-group"
      >
        <h3>What sounds fun?</h3>
        <div className="budget-fields">
          <label>
            Activity
            <select
              value={interest}
              disabled={disabled}
              onChange={(e) => setActivity(e.target.value)}
            >
              <option value="none">Not answered</option>
              <option value="any">No preference</option>
              <option value="restaurant">Food</option>
              <option value="cafe">Café</option>
              <option value="park">Park</option>
              <option value="museum">Museum</option>
              <option value="cinema">Cinema</option>
            </select>
          </label>
          <label>
            Other idea (optional)
            <input
              value={other}
              maxLength={120}
              disabled={disabled}
              onChange={(e) => setOther(e.target.value)}
              placeholder="e.g. Live music"
            />
          </label>
          <button disabled={disabled}>Use activity</button>
        </div>
      </form>
      <form data-field="needs" onSubmit={applyNeed} className="field-group">
        <h3>Anything to plan around?</h3>
        <div className="budget-fields">
          <label>
            Type
            <select
              value={category}
              disabled={disabled}
              onChange={(e) => {
                setCategory(e.target.value as typeof category);
                setFirm(true);
              }}
            >
              <option value="needs">Other needs</option>
              <option value="dietary">Dietary needs</option>
              <option value="accessibility">Accessibility</option>
              <option value="dealBreakers">Deal-breakers</option>
            </select>
          </label>
          <label>
            Need
            <input
              value={need}
              maxLength={120}
              disabled={disabled}
              onChange={(e) => setNeed(e.target.value)}
              placeholder="e.g. Step-free access, no clubs"
            />
          </label>
          {category !== "dealBreakers" && (
            <label className="firm">
              <input
                type="checkbox"
                checked={firm}
                disabled={disabled}
                onChange={(e) => setFirm(e.target.checked)}
              />
              Firm requirement
            </label>
          )}
          <button disabled={disabled}>Save need</button>
          {!mutable.some((key) => key !== "interests" && details[key]) && (
            <button
              type="button"
              disabled={disabled || !!need.trim() || draft.needsSkipped}
              onClick={() => {
                skipNeeds();
                setError("");
                setSaved("Needs skipped.");
              }}
            >
              {draft.needsSkipped ? "Needs skipped" : "Skip needs"}
            </button>
          )}
        </div>
        {mutable
          .filter((key) => key !== "interests" && details[key])
          .map((key) => (
            <p key={key} className="saved-row">
              <span>
                {labels[key]}: {details[key]!.text} ·{" "}
                {details[key]!.firm ? "Firm" : "Flexible"}
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => setDetail(key, null)}
              >
                Remove
              </button>
            </p>
          ))}
      </form>
      {error && (
        <p role="alert" className="note">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="note">
          {saved}
        </p>
      )}
      <p className="note">
        This simple form skips AI. Nothing is saved until you confirm your
        reply.
      </p>
    </div>
  );
}
