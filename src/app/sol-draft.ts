import { clock } from "../time.ts";
import type { Checkpoint } from "../solCheckpoint.ts";
import {
  readyForReview,
  type ConversationTurn,
  type ConversationDraft,
} from "../server/solConversation.ts";

// The model's prose is never evidence that a field was captured.
export function missingField(draft: ConversationDraft) {
  if (!draft.time) return "time";
  if (!draft.budget || draft.budgetPending) return "budget";
  if (!draft.interest && !draft.details.interests) return "activity";
  if (!readyForReview(draft)) return "needs";
  return null;
}

const prompts = {
  time: {
    reply: "What time are you free?",
    chips: ["All day", "12–5 PM", "5–9 PM"],
  },
  budget: {
    reply: "What’s your total budget including the ride home?",
    chips: ["Flexible"],
  },
  activity: {
    reply: "What activity sounds fun, or are you open to anything?",
    chips: ["No preference", "Restaurant", "Cinema"],
  },
  needs: {
    reply: "Any needs or deal-breakers for this outing?",
    chips: ["Skip needs"],
  },
};

const topics = {
  time: /\b(time|when|free|available|availability|hours?)\b/i,
  budget: /\b(budget|spend|limit|maximum|how much|cap)\b/i,
  activity: /\b(activities|activity|interests?|what.*(?:do|fun)|where.*go)\b/i,
  needs:
    /\b(needs?|requirements?|deal[ -]?breakers?|dietary|allergies|accessibility|avoid)\b/i,
};

function nextStep(draft: ConversationDraft) {
  const missing = missingField(draft);
  const partial = draft.partialTime;
  if (missing === "budget" && draft.budgetPending === "kind")
    return {
      reply: "Is that your absolute maximum, or more of a rough target?",
      chips: ["Firm maximum", "Rough target"],
    };
  if (missing === "budget" && draft.budgetPending === "total")
    return {
      reply:
        "What’s your total budget once you include getting there and back?",
      chips: ["Flexible"],
    };
  if (missing === "time" && partial) {
    if (partial.from !== undefined) {
      const start = partial.from;
      return {
        reply: `You can head out at ${clock(start)}. What time do you need to be back home?`,
        chips: [960, 1080, 1200, 1320]
          .filter((t) => t > start)
          .slice(0, 3)
          .map(clock),
      };
    }
    const end = partial.until!;
    return {
      reply: `Home by ${clock(end)}. What’s the earliest you can head out?`,
      chips: [480, 600, 720].filter((t) => t < end).map(clock),
    };
  }
  return missing
    ? prompts[missing]
    : {
        reply: "Check your answers below. Tap Confirm reply to save them.",
        chips: [],
      };
}

// Only standalone statements are unambiguous. Leave exceptions, multiple
// answers and corrections to Sol.
function explicitTime(message: string) {
  if (
    /^(?:(?:i[’']?ll be|i am|i[’']?m) )?(?:(?:free|available) )?all day[.!]*$/i.test(
      message,
    )
  )
    return { from: 0, until: 1440 };
  if (message === "12–5 PM") return { from: 720, until: 1020 };
  if (message === "5–9 PM") return { from: 1020, until: 1260 };
}

export function guideReview(
  turn: ConversationTurn,
  message: string | null,
  lastQuestion: string,
  before: ConversationDraft = turn.draft,
) {
  const answer = message?.trim() ?? "";
  const time = explicitTime(answer);
  let draft = turn.draft;
  const decline =
    !Object.keys(before.details).some((key) => key !== "interests") &&
    /^(none|no needs|skip needs)[.!]*$/i.test(answer) &&
    /\b(needs|deal[ -]?breakers)\b[^.!?]*\?$/i.test(lastQuestion.trim());
  // A budget or activity patch sometimes contains a spurious time:null.
  const addedBudget = !before.budget && draft.budget;
  const addedActivity =
    !before.interest &&
    !before.details.interests &&
    (draft.interest || draft.details.interests);
  if (
    before.time &&
    !draft.time &&
    !draft.partialTime &&
    (addedBudget || addedActivity) &&
    !/\b(time|hours?|availability|free|available|day|change|clear|forget|remove|reset|start over|scratch|cancel|instead|unsure)\b|\d\s*(?:am|pm)\b/i.test(
      answer,
    )
  ) {
    draft = { ...draft, time: before.time };
  }
  if (time || decline) {
    // Preserve captured fields while accepting missing answers Sol recovered.
    draft = {
      ...draft,
      time: time ?? before.time ?? draft.time,
      budget: before.budget ?? draft.budget,
      interest: before.interest ?? draft.interest,
      details: { ...draft.details, ...before.details },
      needsSkipped: decline || before.needsSkipped || draft.needsSkipped,
    };
    if (draft.time) delete draft.partialTime;
  }
  const missing = missingField(draft);
  // Sol extracts the answers. The app owns the transition, even when
  // Sol asks to confirm too early or repeats a question already answered.
  const question = turn.reply.split(/[.!]/).at(-1) ?? "";
  const advanced = missingField(before) !== missing;
  const offTopic =
    missing && (!question.includes("?") || !topics[missing].test(question));
  if (
    (missing === "budget" && draft.budgetPending) ||
    draft.partialTime ||
    (offTopic && (advanced || question.includes("?"))) ||
    decline ||
    (time &&
      /\b(time|free|available|availability)\b[^.!?]*\?/i.test(turn.reply)) ||
    (!readyForReview(before) && readyForReview(draft)) ||
    /\b(all set|enjoy your outing|locked in|let[’']s confirm|please review|here[’']s (?:a|your) summary|confirm your reply)\b/i.test(
      turn.reply,
    )
  ) {
    const step = nextStep(draft);
    if (step.reply === lastQuestion && missing === "activity")
      return {
        ...turn,
        draft,
        ...step,
        reply: "Any preference for what to do? I can keep it open.",
      };
    if (step.reply === lastQuestion && draft.partialTime) {
      return {
        ...turn,
        draft,
        ...step,
        reply:
          draft.partialTime.from !== undefined
            ? "I’ve got your start time. How late can you get home?"
            : "Got your return time. When can you head out?",
      };
    }
    return { ...turn, draft, ...step };
  }
  return { ...turn, draft };
}

// Repair only the stalled last exchange from older builds. Never replay
// earlier messages over subsequent edits or an interrupted send.
export function resumeReview(saved?: Checkpoint): Checkpoint | undefined {
  const last = saved?.previous?.at(-1);
  if (
    !saved ||
    saved.draft.time ||
    !last?.message ||
    last.reply !== prompts.time.reply ||
    saved.messages.at(-1)?.text !== last.reply ||
    saved.messages.at(-1)?.mine ||
    !saved.messages.at(-2)?.mine ||
    saved.messages.at(-2)?.text !== last.message
  )
    return saved;
  const time = explicitTime(last.message.trim());
  if (!time) return saved;
  const draft = { ...saved.draft, time };
  delete draft.partialTime;
  const step = nextStep(draft);
  return {
    ...saved,
    draft,
    previous: [...saved.previous!.slice(0, -1), { ...last, ...step }],
    messages: [...saved.messages.slice(0, -1), { text: step.reply }],
  };
}
