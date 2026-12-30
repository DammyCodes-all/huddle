import type { ConversationDraft } from "./solConversation.ts";

const firm =
  /\b(?:firm|hard (?:limit|cap|maximum)|cap|maximum|max|no more than|at most|up to|no pass|cannot exceed|can['’]t go (?:above|over)|limit)\b/i;
const rough =
  /\b(?:rough(?:ly)?|around|about|approx(?:imately)?|target|estimate|give or take|can stretch|ballpark|not (?:a )?hard (?:limit|cap))\b/i;
const excludesRide =
  /\b(?:excluding|excludes?|without|before|apart from|plus|not (?:including|counting)) (?:the |my )?(?:ride|travel|transport(?:ation)?|fare|cab|uber)|\b(?:transport(?:ation)?|ride|fare|travel) (?:is )?(?:separate|excluded|extra|not included)\b/i;

// An amount is useful before we know whether it is a ceiling. Keep it in
// the private draft but don't let it silently become a flexible trip.
export function clarifyBudget(
  before: ConversationDraft,
  next: ConversationDraft,
  message: string,
) {
  const text = message.trim();
  const explicitAmount =
    /[₦$€£]|\d\s*(?:k|thousand|naira|ngn)\b|\d{3,}|\d,\d{3}/i.test(text);
  const moneyContext = text.replace(
    /\b(?:around|about|roughly)\s+\d{1,2}(?::\d{2})?\s*[ap]m\b/gi,
    "",
  );
  const kind = rough.test(moneyContext)
    ? "rough"
    : firm.test(text)
      ? "firm"
      : undefined;
  const prior = before.budget;
  if (excludesRide.test(text)) {
    next.budget = prior;
    next.budgetPending = "total";
    return;
  }
  if (
    before.budgetPending === "kind" &&
    prior &&
    prior.amountMinor !== null &&
    !explicitAmount &&
    kind
  ) {
    next.budget = { ...prior, kind };
    delete next.budgetPending;
    return;
  }
  if (
    prior &&
    !explicitAmount &&
    !/\b(?:budget|cost|spend|money|flexible|maximum|target|limit|cap|cheaper|price|clear|forget|reset)\b/i.test(
      text,
    ) &&
    !/^\d+(?:\.\d+)?$/.test(text)
  ) {
    next.budget = prior;
    return;
  }
  if (!next.budget) {
    if (before.budgetPending === "kind") delete next.budgetPending;
    return;
  }
  if (next.budget.kind === "flexible") {
    if (/\b(?:flexible|no (?:budget|limit|cap)|any amount)\b/i.test(text))
      delete next.budgetPending;
    else next.budget = prior;
    return;
  }
  if (
    next.budget.amountMinor === prior?.amountMinor &&
    !explicitAmount &&
    !kind
  )
    return;
  if (kind) next.budget = { ...next.budget, kind };
  if (
    !kind &&
    (next.budget.amountMinor !== prior?.amountMinor || before.budgetPending)
  ) {
    next.budgetPending = "kind";
  } else if (kind) delete next.budgetPending;
}
