"use client";
import { useState } from "react";
import type { Location } from "../server/location";
import s from "./room.module.css";

export function FindArea({
  country,
  onPick,
}: {
  country?: string;
  onPick: (place: Location) => void;
}) {
  const [code, setCode] = useState(country ?? "");
  const [query, setQuery] = useState("");
  const [choices, setChoices] = useState<Location[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search() {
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
      const data = await response.json();
      if (data.status === "ok") setChoices(data.value);
      else
        setError(
          data.status === "empty"
            ? "No matches. Try a nearby town."
            : "Search unavailable. Check the name and country.",
        );
    } catch {
      setError("Location search unavailable.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <label>
        {country ? "Public starting area" : "Outing city"}
        <input
          placeholder={country ? undefined : "e.g. Lagos"}
          value={query}
          disabled={busy}
          maxLength={80}
          onChange={(e) => {
            setChoices([]);
            setQuery(e.target.value);
          }}
        />
      </label>
      {!country && (
        <label>
          Country code (e.g. NG or GB)
          <input
            value={code}
            disabled={busy}
            maxLength={2}
            onChange={(e) => {
              setChoices([]);
              setCode(e.target.value.toUpperCase());
            }}
          />
        </label>
      )}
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
        disabled={busy || query.trim().length < 2 || code.length !== 2}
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
          {p.city}, {p.country} · {p.zone}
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
