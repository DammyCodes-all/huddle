import { Progress } from "./progress";
import { useEffect, useRef, useState } from "react";
import type { Map as MapInstance } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

export type Point = { lat: number; lon: number };
export type Pin = { name: string; point?: Point };
type Props = {
  pins: Pin[];
  active: number;
  level: string;
  reset: number;
  choose: (index: number) => void;
  unavailable: () => void;
};

function frame(map: MapInstance, pins: Pin[], active: number, focus: boolean) {
  const root = map.getContainer().closest("main");
  // A queued resize may arrive after the room replaces the map.
  if (!root) return;
  const top = root.querySelector("header")!.getBoundingClientRect().bottom;
  const sheet = root.querySelector("#sheet")!.getBoundingClientRect();
  const desktop = matchMedia("(min-width:1001px)").matches;
  const left = desktop ? sheet.right + 20 : 0;
  const bottom = desktop ? innerHeight - 30 : sheet.top - 24;
  const duration = matchMedia("(prefers-reduced-motion: reduce)").matches
    ? 0
    : 380;
  const points = pins.flatMap((p) => (p.point ? [p.point] : []));
  const first = points[0];
  if (!first) return;
  const { lat, lon } = pins[active]?.point ?? first;
  const width = innerWidth - left;
  const x = Math.min(145, width * 0.29);
  const y = Math.max(top + 40, (bottom + top) / 2 + 42);
  if (
    focus ||
    points.every((p) => p.lat === lat && p.lon === lon) ||
    bottom - top < 200
  ) {
    map.easeTo({
      center: [lon, lat],
      zoom: 15.5,
      offset: [left / 2, y - innerHeight / 2],
      duration,
    });
    return;
  }
  const xs = points.map((p) => p.lon),
    ys = points.map((p) => p.lat);
  map.fitBounds(
    [
      [Math.min(...xs), Math.min(...ys)],
      [Math.max(...xs), Math.max(...ys)],
    ],
    {
      padding: {
        left: left + x,
        right: x,
        top: top + 114,
        bottom: innerHeight - bottom + 18,
      },
      maxZoom: 16,
      duration,
    },
  );
}

// Only public venue points reach this component. No guest positions or routes.
export function VenueMap({
  pins,
  active,
  level,
  reset,
  choose,
  unavailable,
}: Props) {
  const [ready, setReady] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<{
    map: MapInstance;
    lib: typeof import("maplibre-gl");
  }>();
  const latest = useRef({ pins, active, choose, unavailable });
  useEffect(() => {
    latest.current = { pins, active, choose, unavailable };
  });
  useEffect(() => {
    let disposed = false,
      map: MapInstance | undefined;
    const fail = () => {
      if (!disposed) latest.current.unavailable();
    };
    const timer = setTimeout(fail, 15000);
    import("maplibre-gl")
      .then((lib) => {
        if (disposed) return;
        const origin = latest.current.pins.find((p) => p.point)?.point;
        if (!origin) return fail();
        const instance = new lib.Map({
          container: container.current!,
          center: [origin.lon, origin.lat],
          zoom: 13,
          style: "https://tiles.openfreemap.org/styles/liberty",
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
        });
        map = instance;
        instance.addControl(new lib.NavigationControl({ showCompass: false }));
        instance.on("error", (e) => {
          if (!("tile" in e) && !("sourceId" in e) && !instance.isStyleLoaded())
            fail();
        });
        const verify = () => {
          if (disposed) return;
          if (
            instance
              .queryRenderedFeatures()
              .some((f) => f.source === "openmaptiles")
          ) {
            clearTimeout(timer);
            setReady(true);
            instance.off("idle", verify);
          }
        };
        instance.on("load", verify);
        instance.on("idle", verify);
        instance.on("style.load", () => {
          const layers = instance.getStyle().layers;
          for (const layer of layers) {
            if (layer.id.includes("shield"))
              instance.setLayoutProperty(layer.id, "visibility", "none");
            if (layer.type === "fill" && layer.id === "water")
              instance.setPaintProperty(layer.id, "fill-color", "#94caff");
          }
        });
        setEngine({ map: instance, lib });
      })
      .catch(fail);
    return () => {
      disposed = true;
      clearTimeout(timer);
      map?.remove();
    };
  }, []);
  // Polling and the match expiry clock can rerender without changing the points.
  const signature = JSON.stringify(
    pins.map(({ name, point }) => [name, point]),
  );
  useEffect(() => {
    if (!engine) return;
    const { map, lib } = engine;
    const markers = latest.current.pins.map(({ name, point }, i) => {
      if (!point) return;
      const el = document.createElement("button");
      el.className = "pin";
      el.setAttribute("aria-label", "Show " + name);
      el.setAttribute("aria-pressed", String(i === active));
      const label = document.createElement("span");
      label.textContent = name;
      const number = document.createElement("b");
      number.textContent = String(i + 1);
      if (i < 3) {
        const icon = document.createElement("img");
        icon.src = "/brand/pin-" + (i + 1) + ".svg";
        icon.alt = "";
        el.append(label, icon);
      } else el.append(label, number);
      el.onclick = () => latest.current.choose(i);
      return new lib.Marker({ element: el, anchor: "bottom" })
        .setLngLat([point.lon, point.lat])
        .addTo(map);
    });
    return () => markers.forEach((m) => m?.remove());
  }, [engine, signature, active]);
  useEffect(() => {
    if (!engine) return;
    const { map } = engine;
    const update = () =>
      frame(map, latest.current.pins, active, level === "high");
    update();
    const observer = new ResizeObserver(update);
    const root = container.current!.closest("main")!;
    observer.observe(root);
    observer.observe(root.querySelector("#sheet")!);
    return () => observer.disconnect();
  }, [engine, signature, active, reset, level]);
  return (
    <section id="frame" aria-label="Venue map">
      <div id="map" ref={container} />
      {!ready && (
        <div className="map-progress">
          <Progress>Loading map…</Progress>
        </div>
      )}
      <div className="map-credit">
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{" "}
        ·{" "}
        <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
          OpenMapTiles
        </a>{" "}
        ·{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </div>
    </section>
  );
}
