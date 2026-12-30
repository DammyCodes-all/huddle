# Huddle discovery handoff

**30 December 2026 · Decisions approved for implementation.** Start from current main. [PR #32](https://github.com/DammyCodes-all/huddle/pull/32) merged at `3b0eb0f`. The work below follows that merge. This handoff records product decisions. It does not ship the next features.

People should be able to describe a day out once, see genuinely different options and understand what each one would involve. Keep Sol conversational. Do not add a form, a manual preview trigger, mandatory travel setup or extra questions to compensate for missing venue data.

## Read in order

1. [Contextual information](context.md) is the primary requirement. Decide which questions matter for this experience before choosing any visual treatment.
2. [Dynamic experience](dynamic-ui.md) defines how the interface adapts to the actual outing. Treat this as a design requirement across every workstream.
3. [Search, prices and photography](discovery.md) defines data and ranking decisions, implementation order and code entry points. Read [the matching worked cases](discovery-details.md) before implementation.
4. [Evidence and release checks](verification.md) explains what happened in two live rooms and what still needs testing.

Read [the repository instructions](../../AGENTS.md), [decisions](../decisions.md), [design](../design.md) and [current discovery implementation](../discovery.md) alongside these notes. The new targets below supersede old presentation and result-count guidance where they conflict. Keep the existing privacy, consent and firm-limit protections.

## What is settled and what is open

| Settled product direction | Engineering decisions still open |
| --- | --- |
| Context follows the specific outing, even for unseen activities. Keep navigation familiar. | Fact schema, component boundaries and how research questions are selected. |
| Search beyond the initial display, offer distinct alternatives and preserve existing replies. | Provider budgets, paging strategy and performance targets. |
| Show meaningful cost units and evidence, trustworthy imagery and honest gaps. | Source selection, confidence rules, freshness windows and permitted media retention. |
| Protect consent and firm limits through confirmation. | How to present additional verified evidence without disrupting an active review. |

The worked examples and proposed implementation details are guidance. Preserve the product outcomes and document engineering trade-offs. Do not assume a provider, a fee or new access to personal data has been approved.

## Where to start coding

Trace one place from discovery to the confirmation ticket. Write failing tests for a known free museum, an unpriced restaurant and a pool with ten distinct eligible places. Define a shared public venue model that preserves the source, confidence and unit of each fact. Use it for both the first card and final plan. Then implement the work in [this sequence](discovery.md#implementation-order). Show mobile and desktop screenshots with real and sparse data early. Keep commits small and logical.

**Done means** a group can find useful alternatives, compare them without restarting, tell what costs and times are reliable, and recognise the same venue throughout the flow. The interface should remain useful when the provider, map, photo or price is unavailable. New paid providers, their cost and their usage terms remain open decisions. Never assume access or report live coverage from fixtures.
