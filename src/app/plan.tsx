import type { Visit, Cost } from "./group-match";
import { useRef, useState } from "react";
import { galleryProfile, venuePhoto } from "../venue-copy";
import { WelcomeIcon as Icon } from "./welcome-icon";
import { clockRange } from "../time";
import { lockIcon } from "./conversation-art";
import "./plan.css";

function Artwork({ visit }: { visit: Visit }) {
  const profile = galleryProfile(visit);
  const [color, accent] =
    profile?.name === "Red Door Gallery"
      ? ["#ff5d45", "#ffcc1a"]
      : ["#68d9ba", "#ff8676"];
  return (
    <svg viewBox="0 0 92 76" aria-hidden="true" className="gallery-art">
      <rect width="92" height="76" fill="#fff4d9" />
      <circle cx="63" cy="23" r="15" fill={accent} />
      <path d="M-4 80V48Q23 7 45 44T95 34V80Z" fill={color} />
      <path d="M-3 68Q21 48 43 59T96 48V80H-3Z" fill="#14246e" />
      <path
        d="M31 64V27Q31 13 21 13T11 27V50M42 67V25Q42 5 21 5T0 25"
        stroke="#171a49"
        fill="none"
        strokeWidth="4"
      />
    </svg>
  );
}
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
  const [failed, setFailed] = useState(false);
  const photo = !failed && venuePhoto(visit);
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
          </div>
          <div className="print">
            {photo ? (
              <img
                src={photo.src}
                alt={photo.alt}
                onError={() => setFailed(true)}
              />
            ) : (
              <Artwork visit={visit} />
            )}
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
        <p className="venue-check">{context.check}</p>
        <div className="private-row" onPointerUp={(e) => e.stopPropagation()}>
          {children}
        </div>
      </article>
      <div className="guide">
        <div>
          {notice ??
            "You’ll have an hour to explore the gallery together, with time for everyone to get home."}
        </div>
      </div>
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
