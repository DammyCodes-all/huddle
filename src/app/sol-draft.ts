import {
  readyForReview,
  type ConversationTurn,
  type ConversationDraft,
} from "../server/solConversation.ts";

// The model's prose is never evidence that a field was captured.
export function missingField(draft: ConversationDraft) {
  if (!draft.time) return "time";
  if (!draft.budget) return "budget";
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
    reply: "I still need an activity for your reply. What sounds fun?",
    chips: ["No preference", "Restaurant", "Cinema"],
  },
  needs: {
    reply: "Any needs or deal-breakers for this outing?",
    chips: ["Skip needs"],
  },
};

export function guideReview(
  turn: ConversationTurn,
  message: string | null,
  lastQuestion: string,
) {
  let draft = turn.draft;
  // Only interpret a short decline when it answers a needs question.
  if (
    !draft.needsSkipped &&
    !Object.keys(draft.details).some((key) => key !== "interests") &&
    /^(none|no needs|skip needs)[.!]?$/i.test(message?.trim() ?? "") &&
    /\b(needs|deal[ -]?breakers)\b[^.!?]*\?$/i.test(lastQuestion.trim())
  ) {
    draft = { ...draft, needsSkipped: true };
  }
  const missing = missingField(draft);
  if (
    draft !== turn.draft ||
    /\b(all set|enjoy your outing|locked in|please review|here[’']s (?:a|your) summary|confirm your reply)\b/i.test(
      turn.reply,
    )
  ) {
    return {
      ...turn,
      draft,
      ...(missing
        ? prompts[missing]
        : {
            reply: "Check your answers below. Tap Confirm reply to save them.",
            chips: [],
          }),
    };
  }
  return { ...turn, draft };
}
