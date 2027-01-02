import { Progress } from "./progress";
import { SolPose } from "./sol-pose";
import { useEffect, useRef, type FormEvent } from "react";
import { countryName } from "../countries";
import type { Location } from "../server/location";
import { WelcomeIcon } from "./welcome-icon";
import w from "./welcome.module.css";

export function CalendarSticker({ day }: { day: string }) {
  return (
    <svg
      className={w.sticker}
      aria-hidden="true"
      viewBox="0 0 80 82"
      xmlns="http://www.w3.org/2000/svg"
    >
      <g
        stroke="#101344"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="9" y="17" width="65" height="60" rx="11" fill="#101344" />
        <rect x="6" y="13" width="65" height="60" rx="10" fill="#ffd514" />
        <path d="M6 31V23Q6 13 16 13H61Q71 13 71 23V31Z" fill="#f23824" />
        <path d="M21 7v12M55 7v12" strokeWidth="10" />
        <path d="M21 7v12M55 7v12" stroke="#fff6e5" strokeWidth="3.5" />
        <path
          d="M49 73q14-4 22-21l-1 10Q69 73 59 73Z"
          fill="#fff6e5"
          strokeWidth="3.5"
        />
      </g>
      <text
        x="38"
        y="63"
        fontFamily="Fredoka"
        fontWeight="700"
        fontSize="34"
        textAnchor="middle"
        fill="#101344"
      >
        {Number(day.slice(-2))}
      </text>
    </svg>
  );
}

export function RoomPreview({
  title,
  day,
  city,
  art,
  pending,
  error,
  edit,
  create,
}: {
  title: string;
  day: string;
  city: Location & { region?: string };
  art: { logo: string; welcome: string };
  pending: boolean;
  error: string;
  edit: () => void;
  create: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);
  const place = [
    city.city,
    city.region !== city.city ? city.region : undefined,
    countryName(city.country),
  ]
    .filter(Boolean)
    .join(", ");
  // The outing day is already a local calendar date. Keep it stable across browser zones.
  const date = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(day));
  return (
    <main className={w.welcome}>
      <div className={w.first}>
        <header className={w.header}>
          <img src={art.logo} alt="Huddle" width="120" height="34" />
        </header>
        <div className={w.setup + " " + w.preview}>
          <div className={w.intro}>
            <SolPose
              pose="welcome"
              src={art.welcome}
              width="240"
              height="240"
            />
            <h1 ref={heading} tabIndex={-1}>
              Ready to{" "}
              <em>
                invite
                <br /> your friends?
              </em>
            </h1>
            <p>Here’s what everyone will see in the room.</p>
          </div>
          <form
            onSubmit={create}
            className={w.card}
            aria-labelledby="preview-title"
          >
            <div className={w.previewHeader}>
              <h2 id="preview-title">Room preview</h2>
              <button type="button" disabled={pending} onClick={edit}>
                <WelcomeIcon name="edit" />
                Edit
              </button>
            </div>
            <div className={w.ticket}>
              <div>
                <CalendarSticker day={day} />
                <bdi>{title}</bdi>
              </div>
              <time dateTime={day}>
                <WelcomeIcon name="calendar" />
                {date}
              </time>
              <span>
                <WelcomeIcon name="pin" />
                {place}
              </span>
            </div>
            {error && <p role="alert">{error}</p>}
            <button
              type="submit"
              disabled={pending}
              aria-busy={pending || undefined}
            >
              {pending ? (
                <Progress>Creating room…</Progress>
              ) : (
                <>
                  <WelcomeIcon name="plan" />
                  Create room
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
