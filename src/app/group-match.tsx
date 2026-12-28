import { useState, useEffect, useRef } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Destination } from "./conversation";
import { clock } from "./outing";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { SolPose } from "./sol-pose";
import "./group-match.css";

type Costs = FunctionReturnType<typeof api.planning.mine>;
type Result = NonNullable<
  NonNullable<FunctionReturnType<typeof api.guests.watch>>["reveal"]
>;
type Props = {
  result: Result;
  dest: Destination;
  back: () => void;
  retry?: () => void;
  review?: () => void;
  blocked: boolean;
  error: string;
  readCosts: () => Promise<Costs>;
};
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
    n === null
      ? "Unknown"
      : dest.currency + " " + (n / 10 ** dest.digits).toFixed(dest.digits);
  async function read() {
    dialog.current?.showModal();
    setCost(undefined);
    setBusy(true);
    try {
      const prices = await readCosts();
      setCost(prices?.[index] ?? null);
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
      <button className="primary" disabled={busy || blocked} onClick={read}>
        <Icon name="info" />
        See my costs
      </button>
      <dialog
        ref={dialog}
        aria-label="My private costs"
        onClose={() => setCost(undefined)}
      >
        <span className="tag">Only you</span>
        <h2>{option.name}</h2>
        {busy && <p role="status">Checking your costs…</p>}
        {cost === null && (
          <p>Cost details unavailable. Check for a newer plan.</p>
        )}
        {cost && (
          <p>
            Only you can see this.
            <br />
            {cost.ceiling ? "Maximum travel" : "Travel"} including home ·{" "}
            {amount(cost.travelMinor)}
            <br />
            Meals, entry and activities · {amount(cost.admissionMinor)}
            <br />
            {sum !== null && Number.isSafeInteger(sum) ? (
              <>
                {cost.ceiling
                  ? "Maximum total"
                  : cost.estimated
                    ? "Estimated total"
                    : "Total"}{" "}
                · {amount(sum)}
              </>
            ) : (
              "Total unknown"
            )}
            {cost.estimated && (
              <>
                <br />
                Estimate using your rate. Traffic, tolls and other charges can
                change it.
              </>
            )}
          </p>
        )}
        <button className="primary" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </dialog>
    </>
  );
}

export function GroupMatch({
  dest,
  result,
  back,
  review,
  retry,
  readCosts,
  blocked,
  error,
}: Props) {
  const [index, setIndex] = useState(0);
  const option = result.options[index];
  const visits = option ? [option, ...(option.onward ?? [])] : [];
  const sources = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [now, setNow] = useState(Date.now);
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
  const facts = option?.facts;
  const price = facts?.mealTotal ? facts.setMealMinor : facts?.admissionMinor;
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
  return (
    <div className="waiting match">
      <header>
        <img src="/brand/peekaboo.svg" alt="Huddle" />
        <button onClick={back}>
          <Icon name="back" />
          Back to room
        </button>
      </header>
      <main>
        <aside>
          <SolPose
            pose={option ? "celebrating" : "listening"}
            width="230"
            height="230"
          />
          <h1 ref={heading} tabIndex={-1}>
            {option ? (
              <>
                We found <em>a fit!</em>
              </>
            ) : (
              <>
                No match <em>yet.</em>
              </>
            )}
          </h1>
          <p>
            {option
              ? "This plan fits the group’s schedule, including time to get home."
              : "Sol couldn’t verify a plan that works for the group. Everyone’s limits stay in place."}
          </p>
        </aside>
        <section aria-live="polite" data-arrive="">
          <div className="line">
            <span className="tag">
              {!option
                ? "Search complete"
                : index
                  ? "Alternative"
                  : "Best Match"}
            </span>
            <b className="date">
              <Icon name="calendar" />
              {date} · {dest.city}
            </b>
          </div>
          {option ? (
            <div key={index}>
              <div className="place">
                <img
                  src={
                    option.beach
                      ? "/brand/activity-beach.svg"
                      : "/brand/pin-sol.png"
                  }
                  alt=""
                />
                {visits.map((v) => (
                  <div key={v.url}>
                    <div className="venue-title">
                      <h2>{v.name}</h2>
                      {v === option && (
                        <button
                          type="button"
                          className="info"
                          aria-label="Sources and details"
                          title="Sources and details"
                          aria-haspopup="dialog"
                          onClick={() => sources.current?.showModal()}
                        >
                          <Icon name="info" />
                        </button>
                      )}
                    </div>
                    <p>
                      {clock(v.start)}–{clock(v.start + v.duration)} · Local
                      time
                    </p>
                  </div>
                ))}
              </div>
              {price !== undefined && visits.length === 1 && (
                <div className="line price">
                  <span>{facts?.mealTotal ? "Set meal" : "Entry"}</span>
                  <b>
                    {new Intl.NumberFormat("en-NG", {
                      style: "currency",
                      currency: dest.currency,
                      minimumFractionDigits: 0,
                    }).format(price / 10 ** dest.digits)}{" "}
                    per person
                  </b>
                </div>
              )}
              <div className="why">
                <b>{index ? "Another option" : "Why this works"}</b>
                <p>
                  {option.comparison === "tradeoff"
                    ? "This option shortens the longest round trip, even though the average trip is longer."
                    : option.comparison === "shorter"
                      ? "This option shortens the longest round trip without increasing average travel time."
                      : option.costIncomplete
                        ? "The visit fits the available time, including travel both ways."
                        : "The visit fits the listed hours, and the cost check includes travel both ways."}
                </p>
                {option.costIncomplete && <b>Some costs are unknown.</b>}
              </div>
              <PrivateCost
                option={option}
                index={index}
                dest={dest}
                readCosts={readCosts}
                blocked={blocked}
              />
              {result.options.map((item, i) =>
                i === index ? null : (
                  <button
                    key={i}
                    className="secondary"
                    onClick={() => setIndex(i)}
                  >
                    {!i
                      ? "Back to Best Match"
                      : result.options.length === 2
                        ? "See the other option"
                        : item.name}
                    <Icon name={i ? "next" : "back"} />
                  </button>
                ),
              )}
              <dialog ref={sources} aria-labelledby="sources-title">
                <h2 id="sources-title">Sources and details</h2>
                {visits.length < (dest.stops ?? 1) && (
                  <p>
                    Shorter option · {visits.length} of {dest.stops} stops
                  </p>
                )}
                {visits.map((visit, index) => (
                  <p key={visit.url}>
                    {visits.length > 1 && String(index + 1) + ". "}
                    <a href={visit.url} target="_blank" rel="noreferrer">
                      {visit.name}
                    </a>
                    <br />
                    {clock(visit.start)}–{clock(visit.start + visit.duration)} ·{" "}
                    {dest.zone}
                    <br />
                    <small>
                      {visit.facts?.siteHours
                        ? "Site hours checked. "
                        : "Special hours unconfirmed. "}
                      {visit.facts?.admissionMinor !== undefined && (
                        <>
                          General admission · {dest.currency}{" "}
                          {(
                            visit.facts.admissionMinor /
                            10 ** dest.digits
                          ).toFixed(dest.digits)}
                          .{" "}
                        </>
                      )}
                      {visit.facts?.menuMinor !== undefined &&
                        !visit.facts.mealTotal && (
                          <>
                            Example menu item · {dest.currency}{" "}
                            {(
                              visit.facts.menuMinor /
                              10 ** dest.digits
                            ).toFixed(dest.digits)}
                            . Meal total unknown.{" "}
                          </>
                        )}
                      {visit.facts?.lastEntry !== undefined && (
                        <>Last entry · {clock(visit.facts.lastEntry)}. </>
                      )}
                      {visit.facts?.setMealMinor !== undefined && (
                        <>
                          {visit.facts.mealTotal
                            ? "Plan includes all-in set meal"
                            : "Listed set meal"}{" "}
                          · {dest.currency}{" "}
                          {(
                            visit.facts.setMealMinor /
                            10 ** dest.digits
                          ).toFixed(dest.digits)}
                          .{" "}
                        </>
                      )}
                      {visit.facts?.extraCharge && (
                        <>
                          Check additional charges
                          {visit.facts.chargeMinor !== undefined && (
                            <>
                              {" "}
                              including {dest.currency}{" "}
                              {(
                                visit.facts.chargeMinor /
                                10 ** dest.digits
                              ).toFixed(dest.digits)}
                            </>
                          )}
                          .{" "}
                        </>
                      )}
                      {visit.facts?.stepFree !== undefined &&
                        (visit.facts.stepFree
                          ? "Step-free entrance listed. "
                          : "Step-free access restricted. ")}
                      {visit.facts?.accessibleToilet !== undefined &&
                        (visit.facts.accessibleToilet
                          ? "Accessible toilet listed. "
                          : "No accessible toilet listed. ")}
                      {visit.facts?.wheelchair === true
                        ? "Wheelchair access listed. Verify the route."
                        : visit.facts?.wheelchair === false
                          ? "Wheelchair access may be restricted."
                          : "Wheelchair access unconfirmed."}
                    </small>
                  </p>
                ))}
                <p>
                  {option.costIncomplete ? "Some costs are unknown. " : ""}
                  Check special opening hours before leaving.
                </p>
                <small>
                  Powered by <a href="https://www.geoapify.com/">Geoapify</a> ·{" "}
                  <a href="https://www.openstreetmap.org/copyright">
                    © OpenStreetMap contributors
                  </a>{" "}
                  · <a href="https://openrouteservice.org/">OpenRouteService</a>
                </small>
                <button
                  className="primary"
                  onClick={() => sources.current?.close()}
                >
                  Close
                </button>
              </dialog>
            </div>
          ) : (
            <>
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
                    You can review your own details. You don’t need to change
                    them.
                  </p>
                </div>
              )}
              {retry && (
                <button
                  className="primary"
                  disabled={blocked || now < retryAt}
                  onClick={retry}
                >
                  {now < retryAt
                    ? "Try again in " + Math.ceil((retryAt - now) / 1000) + "s"
                    : "Try again"}
                </button>
              )}
              {review && (
                <button className="secondary" onClick={review}>
                  <Icon name="edit" />
                  Review my reply
                </button>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
      </main>
    </div>
  );
}
