"use client";
import { countries, countryName, countryCode } from "../countries";
import { useState, useId } from "react";
import type { Location } from "../server/location";
import s from "./room.module.css";

export function FindArea({
  country,
  onPick,
}: {
  country?: string;
  onPick: (place: Location) => void;
}) {
  const list = useId();
  const [region, setRegion] = useState("");
  const code = country ?? countryCode(region);
  const [touched, setTouched] = useState(false);
  const [query, setQuery] = useState("");
  const [choices, setChoices] = useState<Location[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function clearResults() {
    setError("");
    setChoices([]);
  }
  async function search() {
    if (!code || busy || query.trim().length < 2) return;
    setBusy(true);
    setChoices([]);
    setError("");
    try {
      const response = await fetch("/api/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "cities", query, country: code }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        setError(
          response.status === 403
            ? "Please refresh the page and try again."
            : "City search is temporarily unavailable. Try again shortly.",
        );
        return;
      }
      const data = await response.json();
      if (data.status === "ok") {
        const [only] = data.value;
        if (
          !country &&
          data.value.length === 1 &&
          only.city.toLowerCase() === query.trim().toLowerCase()
        ) {
          onPick(only);
          return;
        }
        setChoices(data.value);
      } else
        setError(
          data.status === "empty"
            ? `No matches in ${countryName(code)}. Try a nearby town.`
            : data.status === "quota"
              ? "Too many searches. Wait a moment and retry."
              : data.status === "invalid"
                ? "Enter a city or town name."
                : "City search is temporarily unavailable. Try again shortly.",
        );
    } catch {
      setError("Couldn’t reach city search. Check your connection and retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {!country && (
        <>
          <label>
            Country
            <input
              list={list}
              placeholder="e.g. Nigeria"
              autoComplete="country-name"
              value={region}
              disabled={busy}
              maxLength={100}
              onBlur={() => setTouched(true)}
              onChange={(e) => {
                clearResults();
                setTouched(false);
                setRegion(e.target.value);
              }}
            />
          </label>
          <datalist id={list}>
            {countries.map((c) => (
              <option key={c.code} value={c.name} />
            ))}
          </datalist>
          {touched && region.trim() && !code && (
            <p role="alert">Choose a country from the list.</p>
          )}
        </>
      )}
      <label>
        {country ? "Public starting area" : "Outing city"}
        <input
          placeholder={country ? undefined : "e.g. Lagos"}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void search();
            }
          }}
          value={query}
          disabled={busy}
          maxLength={80}
          onChange={(e) => {
            clearResults();
            setQuery(e.target.value);
          }}
        />
      </label>
      {country && (
        <p>
          Search sends this place name to{" "}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>{" "}
          (GeoNames). Use a public area, never your address.
        </p>
      )}
      <button
        type="button"
        className={country ? s.text : s.primary}
        data-search={country ? undefined : ""}
        disabled={busy || query.trim().length < 2 || !code}
        onClick={search}
      >
        {busy ? "Searching…" : "Search locations"}
      </button>
      {error && <p role="alert">{error}</p>}
      {choices.map((p, i) => (
        <button
          key={i}
          type="button"
          className={s.detail}
          onClick={() => onPick(p)}
        >
          {p.city}, {countryName(p.country)} · {p.zone}
          {country && ` · ${p.lat.toFixed(3)}, ${p.lon.toFixed(3)}`}
        </button>
      ))}
      {!country && choices.length > 0 && (
        <small>
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>{" "}
          · GeoNames
        </small>
      )}
    </>
  );
}

export function toMinutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h! * 60 + m!;
}
export function clock(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
