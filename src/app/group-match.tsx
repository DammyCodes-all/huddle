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
function money(dest: Destination, minor: number) {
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
}: {
  visit: NonNullable<Result["options"][number]["onward"]>[number];
  dest: Destination;
  date: string;
  number?: number;
}) {
  const f = visit.facts;
  const price = (minor: number) => money(dest, minor);
  const fees = [
    f?.admissionMinor !== undefined && "Admission · " + price(f.admissionMinor),
    f?.setMealMinor !== undefined &&
      (f.mealTotal ? "Set meal included · " : "Listed set meal · ") +
        price(f.setMealMinor),
    f?.menuMinor !== undefined &&
      !f.mealTotal &&
      "Sample menu item · " + price(f.menuMinor),
  ].filter(Boolean);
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
        <div>
          <h3>
            {number && number + ". "}
            {visit.name}
          </h3>
          <span>
            {date} · {dest.city}
          </span>
        </div>
        <SolPose pose="exploring" width="70" height="70" />
      </div>
      <dl className="facts">
        <div>
          <dt>
            <span>
              <Icon name="calendar" />
            </span>
            Planned visit
          </dt>
          <dd>
            <b>
              {clock(visit.start)}–{clock(visit.start + visit.duration)} · Local
              time
            </b>
            {f?.lastEntry !== undefined && (
              <b>Last entry · {clock(f.lastEntry)}</b>
            )}
            {f?.siteHours ? "Venue hours checked. " : ""}Check special hours
            before leaving.
          </dd>
        </div>
        <div>
          <dt>
            <span>
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 5h16a1 1 0 011 1v4a2 2 0 000 4v4a1 1 0 01-1 1H4a1 1 0 01-1-1v-4a2 2 0 000-4V6a1 1 0 011-1Z" />
                <path d="M14 5v3m0 2v4m0 2v3" />
              </svg>
            </span>
            Venue costs
          </dt>
          <dd>
            {fees.map((fee, i) => (
              <b key={i}>{fee}</b>
            ))}
            {!fees.length
              ? "Price unconfirmed."
              : f?.menuMinor !== undefined && !f.mealTotal
                ? "Meal total unknown."
                : "Per person, excluding travel."}
            {f?.extraCharge &&
              " Check additional charges" +
                (f.chargeMinor !== undefined
                  ? " including " + price(f.chargeMinor)
                  : "") +
                "."}
          </dd>
        </div>
        <div>
          <dt>
            <span>
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="4" r="2" />
                <path d="M4 8q8 3 16 0M12 10v4l-4 7m4-7 4 7" />
              </svg>
            </span>
            Accessibility
          </dt>
          <dd>{access}</dd>
        </div>
      </dl>
      <a className="listing" href={visit.url} target="_blank" rel="noreferrer">
        <Icon name="pin" />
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
          <div data-arrive="" className="receipt-lines">
            <div>
              <span>Meals, entry and activities</span>
              <b>{amount(cost.admissionMinor)}</b>
            </div>
            <div>
              <span>
                {cost.ceiling ? "Maximum travel" : "Travel"} including home
              </span>
              <b>{amount(cost.travelMinor)}</b>
            </div>
            <div>
              <span>
                {cost.ceiling
                  ? "Maximum total"
                  : cost.estimated
                    ? "Estimated total"
                    : "Total"}
              </span>
              <b>
                {amount(sum !== null && Number.isSafeInteger(sum) ? sum : null)}
              </b>
            </div>
            {cost.estimated && (
              <p>
                Estimate using your rate. Traffic, tolls and other charges can
                change it.
              </p>
            )}
          </div>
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
            <div key={index} data-arrive="">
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
                  <b>{money(dest, price)} per person</b>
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
                    key={visit.url}
                    visit={visit}
                    dest={dest}
                    date={date}
                    number={visits.length > 1 ? i + 1 : undefined}
                  />
                ))}
                {option.costIncomplete && <p>Some costs are unknown.</p>}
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
