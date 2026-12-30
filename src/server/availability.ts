import type { ConversationDraft, ModelTurn } from "./solConversation.ts";

type Window = { from?: number; until?: number };
const returnCue =
  /\b(?:until|till|til|by|back|home|finish|end|return|latest)\b/i;
const startCue = /\b(?:from|start|earliest|begin|leave home|head out)\b/i;
const clockToken =
  /\b(?:(\d{1,2})(?::([0-5]\d))?\s*([ap])\.?m\.?|([01]?\d|2[0-3]):([0-5]\d)|noon|midnight)\b/gi;

function readClock(token: RegExpMatchArray) {
  if (token[1]) {
    const hour = Number(token[1]);
    if (hour < 1 || hour > 12) return;
    return (
      ((hour % 12) + (token[3]!.toLowerCase() === "p" ? 12 : 0)) * 60 +
      Number(token[2] ?? 0)
    );
  }
  if (token[4]) return Number(token[4]) * 60 + Number(token[5]);
  return token[0].toLowerCase() === "noon" ? 720 : 0;
}

function minutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h! * 60 + m!;
}

// Keep the other boundary during edits. A lone clock never authorizes a
// midnight default, even when the model emits a syntactically valid range.
export function applyAvailability(
  next: ConversationDraft,
  message: string,
  lastQuestion: string,
  patch: ModelTurn["changes"]["time"],
) {
  const old: Window = next.time ?? next.partialTime ?? {};
  const answer = message.trim();
  const tokens = [...answer.matchAll(clockToken)];
  // An event time or a venue departure is not a home deadline.
  if (
    tokens.length === 1 &&
    (/\bleav(?:e|ing) (?:the |a )?(?:venue|place|beach|restaurant|park)\b/i.test(
      answer,
    ) ||
      /\b(?:film|movie|show|event|concert) (?:starts|ends)\b/i.test(answer))
  )
    return true;
  if (
    tokens.length &&
    /\b(?:not|never|can[’']t|cannot|unavailable|except)\s+(?:at |by |from )?\d/i.test(
      answer,
    )
  )
    return true;
  const allDay =
    /\ball day\b/i.test(answer) &&
    !/\b(?:not|except|can't|cannot|isn't|wasn't|don't|no longer|unavailable)\b/i.test(
      answer,
    );
  const clear =
    /\b(?:forget|remove|clear|reset|cancel|scratch)\b.*\b(?:time|availability|hours?|schedule)\b/i.test(
      answer,
    );
  let window: Window = { ...old };
  if (clear && !tokens.length) {
    next.time = null;
    delete next.partialTime;
    return true;
  }
  if (
    patch?.from &&
    patch.until &&
    minutes(patch.from) >= minutes(patch.until) &&
    tokens.length !== 1
  )
    return false;
  if (allDay && !tokens.length) {
    window = { from: 0, until: 1440 };
  } else if (tokens.length === 2) {
    const [first, second] = tokens;
    const a = readClock(first!),
      b = readClock(second!);
    if (a === undefined || b === undefined) return false;
    const reversed =
      returnCue.test(answer.slice(0, first!.index)) &&
      startCue.test(
        answer.slice(first!.index! + first![0].length, second!.index),
      );
    window = reversed
      ? { from: b, until: a || 1440 }
      : { from: a, until: b || 1440 };
  } else if (
    tokens.length === 1 &&
    !/\b\d{1,2}\s*(?:to|[-–])\s*\d{1,2}/i.test(answer)
  ) {
    const token = tokens[0]!;
    const value = readClock(token);
    if (value === undefined) return false;
    const prefix =
      answer
        .slice(0, token.index)
        .split(/[,.!?;]/)
        .at(-1) ?? "";
    const end =
      returnCue.test(prefix) &&
      !/\b(?:leave home|head out|start|from)\b/i.test(prefix);
    const start = startCue.test(prefix);
    const askingEnd =
      (old.from !== undefined && old.until === undefined) ||
      /\b(?:back home|home by|return|finish|until|latest)\b/i.test(
        old.until === undefined ? lastQuestion : "",
      );
    if (end || (!start && askingEnd)) window.until = value || 1440;
    else if (
      start ||
      old.from === undefined ||
      !old.until ||
      /\b(?:start|from|earliest)\b/i.test(lastQuestion)
    )
      window.from = value;
    else if (
      patch?.until &&
      minutes(patch.until) === value &&
      patch.from &&
      minutes(patch.from) === old.from
    )
      window.until = value;
    else if (
      patch?.from &&
      minutes(patch.from) === value &&
      patch.until &&
      minutes(patch.until) === old.until
    )
      window.from = value;
    else return true;
  } else if (/^(12–5 PM|5–9 PM)$/i.test(answer)) {
    window = answer.startsWith("12")
      ? { from: 720, until: 1020 }
      : { from: 1020, until: 1260 };
  } else if (
    patch &&
    /\b\d{1,2}\s*(?:to|[-–])\s*\d{1,2}\b/i.test(
      answer.replace(/([0-9])([ap]m)/gi, "$1 $2"),
    )
  ) {
    if (
      patch.from &&
      patch.until &&
      minutes(patch.from) > 0 &&
      minutes(patch.until) < 1440
    )
      window = { from: minutes(patch.from), until: minutes(patch.until) };
  } else if (
    patch &&
    /\b(?:morning|afternoon|evening|night)\b/i.test(answer) &&
    /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d{1,2})\b/i.test(
      answer,
    )
  ) {
    if (
      returnCue.test(answer) ||
      (old.from !== undefined && old.until === undefined)
    ) {
      if (patch.until && minutes(patch.until) < 1440)
        window.until = minutes(patch.until);
    } else if (patch.from && minutes(patch.from) > 0)
      window.from = minutes(patch.from);
  }
  if (window.from !== undefined && window.until !== undefined) {
    if (window.from >= window.until) {
      if (tokens.length !== 1) return false;
      window =
        old.from === window.from
          ? { from: window.from }
          : { until: window.until };
    } else {
      next.time = { from: window.from, until: window.until };
      delete next.partialTime;
      return true;
    }
  }
  if (window.from !== undefined || window.until !== undefined) {
    next.time = null;
    next.partialTime = window;
  }
  return true;
}
