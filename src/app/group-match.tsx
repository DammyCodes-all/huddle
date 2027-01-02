import { FactSources } from "./venue-evidence";
import { venueContext, priceDifference } from "../venue-context";
import { Progress, type PendingAction } from "./progress";
import { Plan, CostLabel, Receipt } from "./plan";
import { useDecision, type Controls } from "./decision";
import { describeVenue, galleryProfile } from "../venue-copy";
import { useState, useEffect, useRef } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Destination } from "./conversation";
import { datedTime, clockRange } from "../time";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { SolPose } from "./sol-pose";
import "./group-match.css";
import { VenueBrowser, PhotoCredit, Directions } from "./venue-browser";

type Costs = FunctionReturnType<typeof api.planning.mine>;
type Result = NonNullable<
  NonNullable<FunctionReturnType<typeof api.guests.watch>>["reveal"]
>;
export type Cost = NonNullable<Costs>[number];
export type Visit = NonNullable<Result["options"][number]["onward"]>[number];
type Props = {
  presentation?: Pick<
    ReturnType<typeof useDecision>,
    "label" | "message" | "actions" | "status"
  > & { index: number; setIndex: (i: number) => void; bell: React.ReactNode };
  controls?: Controls;
  title: string;
  result: Result;
  dest: Destination;
  back: () => void;
  retry?: () => void;
  review?: () => void;
  loading?: PendingAction | null;
  blocked: boolean;
  error: string;
  readCosts: () => Promise<Costs>;
};
export function money(dest: Destination, minor: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: dest.currency,
    minimumFractionDigits: 0,
  }).format(minor / 10 ** dest.digits);
}
function VisitDetails({
  visit,
  dest,
  date,
  number,
  hoursUnverified,
  slot,
}: {
  slot?: number;
  hoursUnverified?: boolean;
  visit: NonNullable<Result["options"][number]["onward"]>[number];
  dest: Destination;
  date: string;
  number?: number;
}) {
  const f = visit.facts;
  const price = (minor: number) => money(dest, minor);
  const context = venueContext({ ...visit, hoursUnverified, slot }, price);
  const access = [
    f?.wheelchair === true
      ? "Wheelchair access listed. Verify the route."
      : f?.wheelchair === false
        ? "Wheelchair access may be restricted."
        : "Wheelchair access unconfirmed.",
    f?.stepFree !== undefined &&
      (f.stepFree
        ? "Step-free entrance listed."
        : "Step-free access restricted."),
    f?.accessibleToilet !== undefined &&
      (f.accessibleToilet
        ? "Accessible toilet listed."
        : "No accessible toilet listed."),
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <article>
      <div className="source-place">
        <h3>
          {number && number + ". "}
          {visit.name}
        </h3>
        <span>
          {date} · {dest.city}
        </span>
      </div>
      <dl className="facts">
        <div>
          <dt>{hoursUnverified ? "Proposed time" : "Visit time"}</dt>
          <dd>{clockRange(visit.start, visit.start + visit.duration)}</dd>
        </div>
        {context.costs.map((cost) => (
          <div key={cost.label}>
            <dt>
              {cost.label}
              {cost.unit && cost.value !== "Free" ? " / " + cost.unit : ""}
            </dt>
            <dd>{cost.value}</dd>
          </div>
        ))}
      </dl>
      <div className="notes">
        {context.checks.length > 0 && <h4>Before you go</h4>}
        {context.checks.length > 0 && (
          <ul>
            {context.checks.map((check) => (
              <li key={check}>{check}</li>
            ))}
          </ul>
        )}
        <p>
          {f?.siteHours
            ? "Venue website hours checked. "
            : hoursUnverified
              ? ""
              : "Listed hours. "}
          Times are local.
        </p>
        <FactSources facts={f} zone={dest.zone} />
        {!f?.evidence?.length && f?.checked !== undefined && (
          <p>
            OpenStreetMap{f.site ? " and " + f.site : ""} · Checked{" "}
            {datedTime(f.checked, dest.zone)}
          </p>
        )}
        <h4>Accessibility</h4>
        <p>{access}</p>
      </div>
      <a className="listing" href={visit.url} target="_blank" rel="noreferrer">
        View venue listing
      </a>
    </article>
  );
}
function PrivateCost({
  option,
  index,
  readCosts,
  dest,
  blocked,
}: Pick<Props, "readCosts" | "dest" | "blocked"> & {
  option: Result["options"][number];
  index: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [cost, setCost] = useState<NonNullable<Costs>[number] | null>();
  const [busy, setBusy] = useState(false);
  const amount = (n: number | null) =>
    n === null ? "Unknown" : money(dest, n);
  async function read() {
    dialog.current?.showModal();
    setCost(undefined);
    setBusy(true);
    try {
      const prices = await readCosts();
      if (dialog.current?.open) setCost(prices?.[index] ?? null);
    } catch {
      setCost(null);
    } finally {
      setBusy(false);
    }
  }
  const sum =
    cost && cost.travelMinor !== null && cost.admissionMinor !== null
      ? cost.travelMinor + cost.admissionMinor
      : null;
  return (
    <>
      <button
        className="primary"
        aria-label={busy ? "Checking your costs…" : "See my costs"}
        disabled={busy || blocked}
        aria-busy={busy || undefined}
        onClick={read}
      >
        {busy ? <Progress>Checking costs…</Progress> : <CostLabel />}
      </button>
      <dialog
        ref={dialog}
        className="my-receipt"
        aria-label="My private costs"
        onClose={() => setCost(undefined)}
      >
        <span className="tag">Only you</span>
        <h2>{option.name}</h2>
        {busy && <Progress>Checking your costs…</Progress>}
        {cost === null && (
          <p>Cost details unavailable. Check for a newer plan.</p>
        )}
        {cost && <Receipt cost={cost} sum={sum} amount={amount} />}
        <button className="primary" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </>
  );
}

export function GroupMatch({
  presentation,
  controls,
  title,
  dest,
  result: initial,
  back,
  review,
  retry,
  readCosts,
  blocked,
  loading,
  error,
}: Props) {
  const [expanded, expand] = useState(false);
  const pool =
    expanded && initial.more
      ? { ...initial, options: [...initial.options, ...initial.more] }
      : initial;
  const [slots, setSlots] = useState<Record<string, number>>({});
  const result = {
    ...pool,
    options: pool.options.map((o) => {
      const session = o.facts?.sessions?.[slots[o.url] ?? 0];
      return session
        ? { ...o, start: session.start, duration: session.duration }
        : o;
    }),
  };
  const [stop, setStop] = useState(0);
  const [localIndex, setLocalIndex] = useState(
    controls?.decision?.current.choices[0] ?? 0,
  );
  const index = presentation?.index ?? localIndex;
  function selectPlan(i: number) {
    // Decision shortcuts can jump to a plan with fewer stops.
    setStop(0);
    (presentation?.setIndex ?? setLocalIndex)(i);
  }
  const option = result.options[index];
  const visits = option ? [option, ...(option.onward ?? [])] : [];
  const sources = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [now, setNow] = useState(Date.now);
  const live = useDecision(
    controls,
    result,
    index,
    selectPlan,
    blocked,
    now,
    back,
    option ? slots[option.url] : undefined,
  );
  const view = presentation ?? live;
  const retryAt = result.expires - 13 * 60_000;
  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const date = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(dest.day));
  if (now >= result.expires)
    return (
      <div className="waiting match">
        <main>
          <section>
            <h2>These results have expired</h2>
            <button className="primary" onClick={back}>
              Back to room
            </button>
          </section>
        </main>
      </div>
    );
  if (option) {
    const itinerary = result.options.some((o) => o.onward?.length);
    const shown = itinerary ? visits : result.options;
    const selected = itinerary ? stop : index;
    const visit = shown[selected]!;
    const time = (v: typeof visit) => clockRange(v.start, v.start + v.duration);
    const choosePlan = (i: number) => {
      live.reset();
      selectPlan(i);
    };
    const experience =
      visit.about || galleryProfile(visit) ? describeVenue(visit) : undefined;
    const context = venueContext(
      {
        ...visit,
        slot: slots[visit.url],
        hoursUnverified: option.hoursUnverified,
      },
      (n) => money(dest, n),
    );
    const warning =
      option.venueOnly === "idea"
        ? "For exploration only. Requirements and travel are unverified."
        : option.venueOnly
          ? "Check travel and total cost before voting."
          : option.costIncomplete
            ? "Total cost unconfirmed."
            : undefined;
    const comparison = controls?.decision
      ? undefined
      : !itinerary && index > 0
        ? priceDifference(shown[0]!, visit, (n) => money(dest, n))
        : option.comparison === "tradeoff"
          ? "The longest trip is shorter, but average travel increases."
          : option.comparison === "shorter"
            ? "The longest trip is shorter without increasing average travel."
            : undefined;
    return (
      <>
        <VenueBrowser
          title={title}
          bell={presentation?.bell ?? controls?.bell}
          date={view.status ?? dest.city + " · " + date}
          back={back}
          tabs={
            itinerary &&
            result.options.length > 1 && (
              <nav aria-label="Plans">
                {result.options.map((o, i) => (
                  <button
                    key={i}
                    aria-pressed={index === i}
                    onClick={() => choosePlan(i)}
                  >
                    {i ? "Option " + (i + 1) : "Best match"}
                  </button>
                ))}
              </nav>
            )
          }
          match
          venueOnly={!!option.venueOnly}
          best={!controls?.decision && index === 0 && !option.venueOnly}
          label={option.venueOnly ? "Place to consider" : view.label}
          venues={shown.map((v, i) => {
            const price = venueContext({ ...v, slot: slots[v.url] }, (n) =>
              money(dest, n),
            ).summary[0];
            const different = shown.some(
              (other) => other.activity !== v.activity,
            );
            const coverage = different
              ? v.activity === "beach"
                ? "Beach"
                : v.activity === "restaurant"
                  ? "Dining"
                  : undefined
              : undefined;
            const proposed = itinerary
              ? option.hoursUnverified
              : result.options[i]?.hoursUnverified;
            const area = itinerary
              ? "Stop " + (i + 1)
              : (galleryProfile(v)?.area ?? dest.city);
            return {
              ...v,
              price,
              meta: [
                coverage,
                area === dest.city && coverage ? undefined : area,
                (proposed ? "Proposed " : "") + time(v),
              ]
                .filter(Boolean)
                .join(" · "),
            };
          })}
          index={selected}
          select={itinerary ? setStop : choosePlan}
          info={() => sources.current?.showModal()}
          status={error || null}
          description={
            <>
              {visit.facts?.sessions && (
                <>
                  <strong>
                    {visit.facts.sessions[slots[visit.url] ?? 0]?.title} ·{" "}
                    {visit.duration} min
                  </strong>{" "}
                  {visit.facts.sessions.length > 1 &&
                    !controls?.decision &&
                    controls?.host &&
                    !itinerary && (
                      <label className="slot-picker">
                        <select
                          aria-label={
                            visit.activity === "cinema"
                              ? "Screening"
                              : "Event time"
                          }
                          value={slots[visit.url] ?? 0}
                          onChange={(e) =>
                            setSlots({
                              ...slots,
                              [visit.url]: Number(e.target.value),
                            })
                          }
                        >
                          {visit.facts.sessions.map((slot, i) => (
                            <option key={i} value={i}>
                              {clockRange(
                                slot.start,
                                slot.start + slot.duration,
                              )}{" "}
                              · {slot.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                </>
              )}
              {view.message ?? comparison ?? experience}
              {context.alerts.length > 0 && (
                <small className="cost-note">{context.alerts.join(" ")}</small>
              )}
              {warning && <small className="plan-limit">{warning}</small>}
              {initial.more?.length && !expanded ? (
                <button className="pool-more" onClick={() => expand(true)}>
                  Show {initial.more.length} more{" "}
                  {initial.more.length === 1 ? "place" : "places"}
                </button>
              ) : null}
            </>
          }
          actions={
            <>
              {option.venueOnly === "idea"
                ? review && (
                    <button className="secondary" onClick={review}>
                      Edit my reply
                    </button>
                  )
                : view.actions}
              {shown.length === 1 &&
                !itinerary &&
                !controls?.decision &&
                retry &&
                now >= retryAt && (
                  <button
                    onClick={retry}
                    disabled={blocked}
                    aria-busy={loading?.key === "plan" || undefined}
                  >
                    {loading?.key === "plan" ? (
                      <Progress>{loading.label}</Progress>
                    ) : (
                      "Search again"
                    )}
                  </button>
                )}
              <Directions venue={visit} />
            </>
          }
          extra={
            <>
              {visits.length < (dest.stops ?? 1) && (
                <p>
                  Shorter option · {visits.length} of {dest.stops} stops
                </p>
              )}
              {visits.length > 1 &&
                visits.map((v, i) => (
                  <button
                    className="stop"
                    key={v.url}
                    aria-pressed={i === stop}
                    onClick={() => setStop(i)}
                  >
                    {i + 1}. {v.name}
                    <small>{time(v)}</small>
                  </button>
                ))}
              <Plan
                hoursUnverified={option.hoursUnverified}
                key={visit.url}
                visit={visit}
                date={date}
                city={dest.city}
                context={context}

                notice={
                  <>
                    {view.message ?? comparison}
                    {warning && <small className="plan-limit">{warning}</small>}
                  </>
                }
                step={(d) => {
                  const i = (selected + d + shown.length) % shown.length;
                  if (itinerary) setStop(i);
                  else choosePlan(i);
                }}
              >
                {" "}
                <div className="waiting match venue-cost">
                  <PrivateCost
                    key={index}
                    option={option}
                    index={index}
                    dest={dest}
                    readCosts={readCosts}
                    blocked={blocked}
                  />
                </div>
              </Plan>
            </>
          }
        />
        <div className="waiting match venue-cost">
          <dialog
            className="source-sheet"
            ref={sources}
            aria-labelledby="sources-title"
          >
            <div className="source-head">
              <h2 id="sources-title">Sources and details</h2>
              <button
                aria-label="Close"
                onClick={() => sources.current?.close()}
              >
                <Icon name="close" />
              </button>
            </div>
            {visits.length < (dest.stops ?? 1) && (
              <p>
                Shorter option · {visits.length} of {dest.stops} stops
              </p>
            )}
            {visits.map((visit, i) => (
              <VisitDetails
                slot={slots[visit.url]}
                key={visit.url}
                visit={visit}
                dest={dest}
                date={date}
                hoursUnverified={option.hoursUnverified}
                number={visits.length > 1 ? i + 1 : undefined}
              />
            ))}
            {option.costIncomplete && <p>Some costs are unknown.</p>}
            <details key={option.url} className="source-links">
              <summary>Data sources</summary>
              <div className="credits">
                <a
                  href="https://www.geoapify.com/"
                  target="_blank"
                  rel="noreferrer"
                >
                  Geoapify
                </a>
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noreferrer"
                >
                  © OpenStreetMap contributors
                </a>
                <a
                  href="https://openrouteservice.org/"
                  target="_blank"
                  rel="noreferrer"
                >
                  OpenRouteService
                </a>
              </div>
              {visits.map((v) => (
                <PhotoCredit key={v.url} venue={v} />
              ))}
            </details>
          </dialog>
        </div>
      </>
    );
  }
  return (
    <div className="waiting match">
      <header>
        <img src="/brand/wordmark.svg" alt="Huddle" />
        <button onClick={back}>
          <Icon name="back" />
          Back to room
        </button>
      </header>
      <main>
        <aside>
          <SolPose pose="listening" width="230" height="230" />
          <h1 tabIndex={-1} ref={heading}>
            No match <em>yet.</em>
          </h1>
          <p>
            Sol couldn’t verify a plan that works for the group. Everyone’s
            limits stay in place.
          </p>
        </aside>
        <section aria-live="polite" data-arrive="">
          <div className="line">
            <span className="tag">Search complete</span>
            <b className="date">
              <Icon name="calendar" />
              {date} · {dest.city}
            </b>
          </div>
          <h2>Keep the plan open</h2>
          <p>
            Prices, opening hours or travel information may be missing.{" "}
            {retry
              ? "Try another search or start a new room with a different date or activity."
              : "The host can try another search."}
          </p>
          {review && (
            <div className="why">
              <b>Your reply stays private</b>
              <p>
                You can review your own details. You don’t need to change them.
              </p>
            </div>
          )}
          {retry && (
            <button
              className="primary"
              disabled={blocked || now < retryAt}
              aria-busy={loading?.key === "plan" || undefined}
              onClick={retry}
            >
              {loading?.key === "plan" ? (
                <Progress>{loading.label}</Progress>
              ) : now < retryAt ? (
                "Try again in " + Math.ceil((retryAt - now) / 1000) + "s"
              ) : (
                "Try again"
              )}
            </button>
          )}
          {review && (
            <button className="secondary" onClick={review}>
              <Icon name="edit" />
              Edit my reply
            </button>
          )}

          {error && <p role="alert">{error}</p>}
        </section>
      </main>
    </div>
  );
}
