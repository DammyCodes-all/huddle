"use client";
import { countryName, countryCode } from "../countries";
import { useEffect, useRef, useState } from "react";
import type { Location } from "../server/location";
import { CountryPicker } from "./country-picker";
import s from "./room.module.css";

export function FindArea({
  country,
  onPick,
}: {
  country?: string;
  onPick: (place: Location & { region?: string }) => void;
}) {
  const [region, setRegion] = useState("");
  const code = country ?? countryCode(region);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lookup = useRef<AbortController | null>(null);
  useEffect(() => () => lookup.current?.abort(), []);

  async function search() {
    if (!code || busy || query.trim().length < 2) return;
    const controller = new AbortController();
    lookup.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "cities", query, country: code }),
        signal: controller.signal,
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
      if (controller.signal.aborted) return;
      if (data.status === "ok" && data.value.length) {
        onPick(data.value[0]);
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
      window.clearTimeout(timeout);
      lookup.current = null;
      setBusy(false);
    }
  }
  return (
    <>
      {!country && (
        <CountryPicker
          value={region}
          disabled={busy}
          onChange={(value) => {
            setError("");
            setRegion(value);
          }}
        />
      )}
      <label>
        {country ? "Public starting area" : "Outing city"}
        <input
          placeholder={country ? undefined : "e.g. Ojo, Lagos"}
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
            setError("");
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
      {!country && (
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
