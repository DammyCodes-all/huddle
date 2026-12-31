// Server-only diagnosis for a plan search. Keep this coarse: no private
// answers, origins, routes, prices, names or provider payloads belong here.
export type DiagnosticReason =
  | "found"
  | "configuration"
  | "invalid_input"
  | "consent"
  | "firm_need"
  | "provider"
  | "no_candidates"
  | "no_feasible_plan"
  | "cancelled"
  | "timeout"
  | "error";

export type DiagnosticDetail =
  | "missing_geoapify_key"
  | "destination_invalid"
  | "currency_mismatch"
  | "past_date"
  | "clock_change"
  | "participant_count"
  | "missing_travel_consent"
  | "firm_need_unverified"
  | "quota"
  | "unavailable"
  | "configuration"
  | "invalid_response"
  | "empty"
  | "no_venues"
  | "no_eligible_venues"
  | "proposal_mismatch"
  | "access_requirements"
  | "stale_evidence"
  | "budget"
  | "schedule"
  | "routing_failed"
  | "final_checks"
  | "stale_revision"
  | "deadline"
  | "worker_exception"
  | "unclassified";

export type DiagnosticStage =
  | "preflight"
  | "places"
  | "details"
  | "filter"
  | "routing"
  | "ranking"
  | "research"
  | "worker";

export type DiagnosticProvider =
  "geoapify" | "openrouteservice" | "firecrawl" | "cloudflare" | "wikipedia";

export type DiagnosticResearch =
  | "off"
  | "unconfigured"
  | "covered"
  | "cancelled"
  | "exhausted"
  | "fallback"
  | "submitted"
  | "limit";

export type PlanDiagnostic = {
  reason?: DiagnosticReason;
  detail?: DiagnosticDetail;
  stage?: DiagnosticStage;
  provider?: DiagnosticProvider;
  searches?: number;
  details?: number;
  leads?: number;
  rejected?: number;
  candidates?: number;
  routes?: number;
  elapsedMs?: number;
  eligible?: number;
  tentative?: number;
  providerCalls?: number;
  options?: number;
  research?: DiagnosticResearch;
};

export function providerDetail(
  status: "quota" | "unavailable" | "configuration" | "invalid" | "empty",
): DiagnosticDetail {
  return status === "invalid" ? "invalid_response" : status;
}

export function recordFailure(
  diagnostic: PlanDiagnostic | undefined,
  reason: Exclude<DiagnosticReason, "found">,
  detail: DiagnosticDetail,
  stage?: DiagnosticStage,
  provider?: DiagnosticProvider,
  onlyIfEmpty = false,
) {
  if (!diagnostic || (onlyIfEmpty && diagnostic.reason)) return;
  diagnostic.reason = reason;
  diagnostic.detail = detail;
  diagnostic.options = 0;
  if (stage) diagnostic.stage = stage;
  else delete diagnostic.stage;
  if (provider) diagnostic.provider = provider;
  else delete diagnostic.provider;
}

export function recordFound(
  diagnostic: PlanDiagnostic | undefined,
  options: number,
) {
  if (!diagnostic) return;
  diagnostic.reason = "found";
  delete diagnostic.detail;
  delete diagnostic.stage;
  delete diagnostic.provider;
  diagnostic.options = options;
}

export function finishDiagnostic(
  diagnostic: PlanDiagnostic,
  options: number,
): PlanDiagnostic & { reason: DiagnosticReason } {
  if (options > 0) recordFound(diagnostic, options);
  if (!diagnostic.reason) {
    diagnostic.reason = "no_feasible_plan";
    diagnostic.detail = "unclassified";
    diagnostic.stage = "ranking";
  }
  diagnostic.options = options;
  return diagnostic as PlanDiagnostic & { reason: DiagnosticReason };
}
