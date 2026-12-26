import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { countryName } from "../countries";
import type { Location } from "../server/location";
import { WelcomeIcon as Icon } from "./welcome-icon";
import s from "./destination.module.css";

const Calendar = dynamic(
  () => import("react-day-picker").then((m) => m.DayPicker),
  {
    loading: () => <p role="status">Loading calendar…</p>,
  },
);

// Keep calendar labels as civil dates, independent of the host's time zone.
export function localDay(timeZone?: string, date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
function civil(day: string) {
  return new Date(day + "T12:00:00");
}

export function Destination({
  city,
  day,
  change,
  select,
}: {
  city: Location;
  day: string;
  change: () => void;
  select: (day: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const today = civil(localDay(city.zone));
  const selected = day ? civil(day) : undefined;
  return (
    <div className={s.details}>
      <div className={s.group}>
        <button
          type="button"
          data-detail
          className={s.row}
          aria-label={`Change location, ${city.city}, ${countryName(city.country)}`}
          onClick={change}
        >
          <span className={s.badge}>
            <Icon name="pin" />
          </span>
          <span>
            <strong>{city.city}</strong>
            <small>{countryName(city.country)}</small>
          </span>
          <Icon name="edit" />
        </button>
        <button
          type="button"
          data-detail
          className={s.row}
          aria-haspopup="dialog"
          onClick={() => {
            dialog.current?.showModal();
            setOpen(true);
          }}
        >
          <span className={s.badge}>
            <Icon name="calendar" />
          </span>
          <span>
            <small>Outing date</small>
            <strong>
              {selected
                ? selected.toLocaleDateString("en-GB", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })
                : "Pick a day"}
            </strong>
          </span>
          <Icon name="next" />
        </button>
      </div>
      <fieldset className={s.stops}>
        <legend>How many places?</legend>
        <div>
          {[1, 2, 3].map((n) => (
            <label key={n}>
              <input
                type="radio"
                name="stops"
                value={n}
                defaultChecked={n === 1}
              />
              {n} {n === 1 ? "place" : "places"}
            </label>
          ))}
        </div>
      </fieldset>
      <div className={s.note}>
        Everyone’s budget is in <b>{city.currency}</b>.
      </div>
      {createPortal(
        <dialog
          className={s.sheet}
          ref={dialog}
          aria-labelledby="date-heading"
          onClose={() => setOpen(false)}
        >
          <header>
            <h2 id="date-heading">Pick a day</h2>
            <button
              type="button"
              aria-label="Close calendar"
              onClick={() => dialog.current?.close()}
            >
              <Icon name="close" />
            </button>
          </header>
          {open && (
            <Calendar
              mode="single"
              required
              autoFocus
              weekStartsOn={1}
              today={today}
              startMonth={today}
              defaultMonth={selected ?? today}
              disabled={{ before: today }}
              selected={selected}
              onSelect={(date) => {
                select(localDay(undefined, date));
                dialog.current?.close();
              }}
            />
          )}
        </dialog>,
        document.body,
      )}
    </div>
  );
}
