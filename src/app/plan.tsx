import type { Visit, Cost } from "./group-match";
import { useRef } from "react";
import { VenueImage } from "./venue-image";
import { galleryProfile } from "../venue-copy";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { clockRange } from "../time";
import { lockIcon } from "./conversation-art";
import "./plan.css";

export function Plan({
  visit,
  hoursUnverified,
  date,
  city,
  context,
  notice,
  step,
  children,
}: {
  visit: Visit;
  hoursUnverified?: boolean;
  date: string;
  city: string;
  context: ReturnType<typeof import("../venue-context").venueContext>;
  notice: React.ReactNode;
  step: (d: number) => void;
  children: React.ReactNode;
}) {
  const area = galleryProfile(visit)?.area;
  const start = useRef<[number, number] | null>(null);
  return (
    <div className="review-body">
      <article
        className="day-ticket"
        aria-label="Plan overview"
        onPointerDown={(e) => {
          if ((e.target as Element).closest(".private-row")) return;
          start.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          const pos = start.current;
          start.current = null;
          if (
            pos &&
            Math.abs(e.clientY - pos[1]) < 42 &&
            Math.abs(e.clientX - pos[0]) > 48
          )
            step(e.clientX < pos[0] ? 1 : -1);
        }}
      >
        <div className="ticket-top">
          <div>
            <span className="area">
              <Icon name="pin" />
              {[area, city].filter(Boolean).join(", ")}
            </span>
            <h2 aria-live="polite">{visit.name}</h2>
            {context.session && (
              <strong>
                {context.session.title} · {visit.duration} min
              </strong>
            )}
          </div>
          <div className="print">
            <VenueImage venue={visit} />
          </div>
        </div>
        <dl>
          <div>
            <dt>Date</dt>
            <dd>{date}</dd>
          </div>
          <div>
            <dt>{hoursUnverified ? "Proposed time" : "Time"}</dt>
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
        {context.alerts.length > 0 && (
          <p className="venue-check">{context.alerts.join(" ")}</p>
        )}
        <div className="private-row" onPointerUp={(e) => e.stopPropagation()}>
          {children}
        </div>
      </article>
      <div className="guide">{notice}</div>
      {context.tips.length > 0 && (
        <details className="prepare" key={visit.url}>
          <summary>Before you go</summary>
          {context.tips.map((tip) => (
            <p key={tip}>{tip}</p>
          ))}
        </details>
      )}
    </div>
  );
}
export function Wallet() {
  return (
    <svg
      className="wallet"
      viewBox="0 0 56 52"
      aria-hidden="true"
      fill="none"
      stroke="#101344"
      strokeWidth="2.6"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <g transform="rotate(-8 28 26)">
        <rect x="5" y="11" width="42" height="33" rx="6" fill="#ff674e" />
        <path d="M9 18 38 3l6 16" fill="#65e1ba" />
        <path d="m20 18 15-8" stroke="#167862" />
        <path
          d="M5 14q0 5 6 5h34q5 0 5 5v17q0 5-5 5H11q-6 0-6-6Z"
          fill="#ffd514"
        />
        <rect x="34" y="26" width="19" height="13" rx="5" fill="#fffdf6" />
        <circle cx="41" cy="32.5" r="2" stroke="none" fill="#101344" />
        <path d="M12 25v14" strokeDasharray="2 5" strokeWidth="2" />
      </g>
    </svg>
  );
}
export function CostLabel() {
  return (
    <>
      <Wallet />
      <span>See my costs</span>
      <small>{lockIcon}Only you</small>
      <Icon name="next" />
    </>
  );
}
export function Receipt({
  cost,
  sum,
  amount,
}: {
  cost: Cost;
  sum: number | null;
  amount: (n: number | null) => string;
}) {
  return (
    <div className="receipt-body">
      <div className="total">
        <Wallet />
        <div>
          <span>
            {cost.ceiling
              ? "Maximum total"
              : cost.estimated
                ? "Estimated total"
                : "Total"}
          </span>
          <strong>
            {amount(sum !== null && Number.isSafeInteger(sum) ? sum : null)}
          </strong>
        </div>
      </div>
      <dl>
        <div>
          <dt>Meals, entry and activities</dt>
          <dd>
            {cost.admissionMinor === 0 ? "Free" : amount(cost.admissionMinor)}
          </dd>
        </div>
        <div>
          <dt>Travel, including home</dt>
          <dd>{amount(cost.travelMinor)}</dd>
        </div>
      </dl>
      {cost.estimated && (
        <p>Based on your rate. Traffic and tolls may change the fare.</p>
      )}
    </div>
  );
}
