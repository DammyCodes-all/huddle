import { useState, type FormEvent } from "react";
import type { Location } from "../server/location";
import { minorUnits } from "../money";
import { FindArea } from "./outing";
import type { Destination, Trip } from "./conversation";
import s from "./room.module.css";
export function TravelSettings({
  dest,
  travel,
  apply,
  cancel,
}: {
  dest: Destination;
  travel: Trip["travel"];
  apply: (value: Trip["travel"]) => void;
  cancel: () => void;
}) {
  const [error, setError] = useState("");
  const [area, setArea] = useState<
    (Pick<Location, "lat" | "lon" | "city"> & { region?: string }) | undefined
  >(
    travel
      ? { city: travel.area, lat: travel.lat, lon: travel.lon }
      : undefined,
  );
  const [mode, setMode] = useState<"" | "walk" | "drive" | "wheelchair">(
    travel?.mode ?? "",
  );
  const [base, setBase] = useState(units(travel?.rate?.baseMinor));
  const [km, setKm] = useState(units(travel?.rate?.kmMinor));
  const [minute, setMinute] = useState(units(travel?.rate?.minuteMinor));
  const [maximum, setMaximum] = useState(units(travel?.maxFareMinor));
  const [fare, setFare] = useState(units(travel?.fixedFareMinor));
  const [consent, setConsent] = useState(!!travel);

  function units(n?: number) {
    return n === undefined ? "" : (n / 10 ** dest.digits).toFixed(dest.digits);
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!area || !mode || !consent) return;
    const fixedFareMinor =
      consent && area && mode === "drive" && fare !== ""
        ? minorUnits(fare, dest)
        : undefined;
    if (fixedFareMinor === null)
      return setError(
        "Enter the confirmed fare in " + dest.currency + " or leave it blank.",
      );
    let rate;
    const maxFareMinor =
      consent && area && mode === "drive" && !fare && maximum
        ? minorUnits(maximum, dest)
        : undefined;
    if (maxFareMinor === null || maxFareMinor === 0)
      return setError(
        "Enter a positive guaranteed maximum per ride or leave it blank.",
      );
    if (
      consent &&
      area &&
      mode === "drive" &&
      !fare &&
      !maximum &&
      (km || base || minute)
    ) {
      const kmMinor = minorUnits(km || "0", dest),
        minuteMinor = minorUnits(minute || "0", dest),
        baseMinor = minorUnits(base || "0", dest);
      if (
        kmMinor === null ||
        minuteMinor === null ||
        (!kmMinor && !minuteMinor) ||
        baseMinor === null
      )
        return setError(
          "Enter a positive distance or time rate and a valid starting charge.",
        );
      rate = { kmMinor, baseMinor, ...(minuteMinor ? { minuteMinor } : {}) };
    }

    apply(
      area && consent
        ? {
            consent: true,
            ...(rate ? { rate } : {}),
            ...(maxFareMinor !== undefined ? { maxFareMinor } : {}),
            ...(fixedFareMinor !== undefined ? { fixedFareMinor } : {}),
            mode,
            lat: area.lat,
            lon: area.lon,
            area: area.city,
          }
        : null,
    );
  }
  return (
    <form className="travel-settings" onSubmit={submit} autoComplete="off">
      <h3>{area ? "How will you get there?" : "Where will you start from?"}</h3>
      {!area && (
        <p>
          Pick a public area you can start and return to. Only you see it in
          Huddle. You don’t need to enter your home address.
        </p>
      )}
      {area ? (
        <>
          <p>
            {area.city}
            {area.region && ", " + area.region} · {area.lat.toFixed(3)},{" "}
            {area.lon.toFixed(3)}
          </p>
          <button
            type="button"
            className={s.text}
            onClick={() => {
              setArea(undefined);
              setFare("");
              setMaximum("");
              setMinute("");
              setKm("");
              setBase("");
              setConsent(false);
            }}
          >
            Remove starting area
          </button>
          <label>
            Travel by
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as typeof mode);
                setConsent(false);
              }}
            >
              <option value="" disabled>
                Choose a travel mode
              </option>
              <option value="walk">Walking only, no paid legs</option>
              <option value="wheelchair">Wheelchair route, no paid legs</option>
              <option value="drive">Driving or ride-hailing</option>
            </select>
          </label>
          {mode === "wheelchair" && (
            <p>
              Coverage is limited. If route restrictions or a step-free entrance
              cannot be checked, Huddle may return no plan. OpenRouteService
              checks each direction for wheelchair routing. Geoapify estimates
              walking time. Check lifts, kerbs and temporary obstructions before
              leaving.
            </p>
          )}
          {mode === "drive" && (
            <details>
              <summary>Add fare details (optional)</summary>
              <label>
                Confirmed flat fare per ride ({dest.currency})
                <input
                  value={fare}
                  inputMode="decimal"
                  onChange={(e) => setFare(e.target.value)}
                />
                Only enter a guaranteed all-inclusive rate that applies to every
                leg, including home. Leave blank for variable fares.
              </label>

              {!fare && (
                <label>
                  Guaranteed maximum per ride ({dest.currency})
                  <input
                    inputMode="decimal"
                    value={maximum}
                    onChange={(e) => setMaximum(e.target.value)}
                  />
                  Only use a provider-guaranteed ceiling covering all charges on
                  every ride, including the trip home. Leave blank for
                  estimates.
                </label>
              )}
              {mode === "drive" && !fare && !maximum && (
                <>
                  <label>
                    Estimated rate per km ({dest.currency})
                    <input
                      inputMode="decimal"
                      value={km}
                      onChange={(e) => setKm(e.target.value)}
                    />
                  </label>
                  <label>
                    Estimated rate per minute ({dest.currency})
                    <input
                      inputMode="decimal"
                      value={minute}
                      onChange={(e) => setMinute(e.target.value)}
                    />
                  </label>
                  <label>
                    Starting charge per ride ({dest.currency})
                    <input
                      inputMode="decimal"
                      value={base}
                      onChange={(e) => setBase(e.target.value)}
                    />
                  </label>
                  <p>
                    These rates give you a private estimate. An estimate alone
                    cannot qualify for a firm budget.
                  </p>
                </>
              )}
            </details>
          )}
          <label className={s.check}>
            <input
              disabled={!mode}
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            Allow Huddle to send this area’s coordinates and travel mode to
            Geoapify and OpenRouteService for this outing.
          </label>
        </>
      ) : (
        <>
          <button
            type="button"
            className={s.text}
            onClick={() => setArea(dest)}
          >
            Start at {dest.city} centre
          </button>
          <FindArea country={dest.country} onPick={setArea} />
        </>
      )}
      {area && (
        <p>
          Optional. If everyone adds travel, Huddle can check the trip home. You
          can remove permission later.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {area && (
        <button className="cta" disabled={!mode || !consent}>
          Use travel settings
        </button>
      )}
      {travel && (
        <button type="button" onClick={() => apply(null)}>
          Remove travel permission
        </button>
      )}
      <button type="button" onClick={cancel}>
        Cancel
      </button>
    </form>
  );
}
