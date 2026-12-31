import type { ConversationDraft, ModelTurn } from "./solConversation.ts";

type Window = { from?: number; until?: number };
type Patch = ModelTurn["changes"]["time"];

function minutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h! * 60 + m!;
}

const clearCue =
  /\b(?:forget|remove|clear|reset|cancel|scratch)\b.*\b(?:time|availability|hours?|schedule)\b/i;

// Trust the model's extraction: apply only the boundaries it supplied,
// keeping the other known boundary. The previous cue-word classifier
// overrode the model ("ready by"/"headout by" filed as home-by
// deadlines) and discarded corrections when both boundaries met,
// which looped Sol on the same question.
export function applyAvailability(
  next: ConversationDraft,
  message: string,
  patch: Patch,
) {
  if (patch === null) {
    if (!clearCue.test(message)) return true;
    next.time = null;
    delete next.partialTime;
    return true;
  }
  if (!patch || (patch.from === undefined && patch.until === undefined))
    return true;
  const old: Window = next.time ?? next.partialTime ?? {};
  const window: Window = { ...old };
  if (patch.from !== undefined) window.from = minutes(patch.from);
  if (patch.until !== undefined) window.until = minutes(patch.until);
  if (window.from !== undefined && window.until !== undefined) {
    if (window.from < window.until) {
      next.time = { from: window.from, until: window.until };
      delete next.partialTime;
      return true;
    }
    // Clash with the boundary supplied this turn alone: keep the newly
    // stated boundary, drop the other, and ask for the missing one. A
    // reversed range supplied in full this turn is contradictory.
    if (patch.from !== undefined && patch.until !== undefined) {
      if (window.from > window.until) return false;
      next.time = null;
      next.partialTime = { from: window.from };
      return true;
    }
    next.time = null;
    next.partialTime =
      patch.from !== undefined
        ? { from: window.from }
        : { until: window.until };
    return true;
  }
  next.time = null;
  next.partialTime = window;
  return true;
}
