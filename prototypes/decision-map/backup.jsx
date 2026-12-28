import { useState, useLayoutEffect, useRef } from "react";
import { VenueMap } from "../../src/app/venue-map";
import geo from "./geo.json";
const icons = ["/brand/pin-1.svg", "/brand/pin-2.svg", "/brand/pin-3.svg"];
const point = ({ lon, lat }) => [
  (((lon + 180) / 360) * 4096 - 2086) * 1000,
  (((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 4096 -
    1973) *
    1000,
];
export function MapWithBackup(props) {
  const [offline, set] = useState(
    !navigator.onLine || location.hash === "#offline",
  );
  return offline ? (
    <Backup {...props} />
  ) : (
    <VenueMap {...props} unavailable={() => set(true)} />
  );
}
const layers = geo.map.map(([x, y, obj]) => [
  x,
  y,
  Object.fromEntries(Object.entries(obj).map(([k, d]) => [k, new Path2D(d)])),
]);
function Backup({ pins, choose, active, level, reset }) {
  const frame = useRef(null),
    canvas = useRef(null),
    camera = useRef({ x: 0, y: 0, z: 1 }),
    drag = useRef(),
    paint = useRef();
  const points = pins.map((p) => point(p.point));
  function move(x, y, z = 1) {
    const cam = camera.current;
    cam.z = Math.max(1, Math.min(9, cam.z * z));
    cam.x += x;
    cam.y += y;
    paint.current();
  }
  useLayoutEffect(() => {
    const root = frame.current.closest("main"),
      sheet = root.querySelector("#sheet"),
      el = canvas.current;
    function draw() {
      const w = root.clientWidth,
        h = root.clientHeight,
        d = Math.min(2, devicePixelRatio),
        desk = w > 1000;
      const left = desk ? sheet.getBoundingClientRect().right : 0;
      const bottom = desk ? h : sheet.getBoundingClientRect().top;
      const scale = Math.max(
        w / 2550,
        h / 2550,
        Math.min((w - left - 160) / 710, (bottom - 130) / 290, 1.45),
      );
      const ctx = el.getContext("2d");
      el.width = w * d;
      el.height = h * d;
      ctx.scale(d, d);
      const c = camera.current,
        s = scale * c.z;
      const anchor = level === "high" ? points[active] : [1284, 1662];
      const a = level === "high" ? Math.max(s, 2.4) : s;
      const x = Math.min(
        0,
        Math.max(w - 3000 * a, (w + left) / 2 - anchor[0] * a + c.x),
      );
      const y = Math.min(
        0,
        Math.max(h - 3000 * a, (bottom + 150) / 2 - anchor[1] * a + c.y),
      );
      ctx.fillStyle = "#f2ede6";
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(a, a);
      ctx.lineJoin = ctx.lineCap = "round";
      for (const [tx, ty, paths] of layers) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(tx, ty, 1000.5, 1000.5);
        ctx.clip();
        for (const key of [
          "green",
          "water",
          "service",
          "minor",
          "tertiary",
          "secondary",
          "primary",
          "trunk",
          "motorway",
        ]) {
          if (!paths[key]) continue;
          if (key === "green" || key === "water") {
            ctx.fillStyle = key === "green" ? "#cce5bf" : "#94caff";
            ctx.fill(paths[key]);
            continue;
          }
          const major = !["minor", "service", "tertiary"].includes(key);
          ctx.lineWidth =
            ((major ? 3 : key === "tertiary" ? 1.9 : 1) * Math.sqrt(a)) / a;
          ctx.strokeStyle = major ? "#ffbd75" : "white";
          ctx.stroke(paths[key]);
          if (major) {
            ctx.lineWidth *= 0.63;
            ctx.strokeStyle = "#fff2b3";
            ctx.stroke(paths[key]);
          }
        }
        ctx.restore();
      }
      ctx.restore();
      ctx.textAlign = "center";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffffffcc";
      ctx.fillStyle = "#585862";
      const occupied = [];
      function label(name, px, py, size) {
        const u = px * a + x,
          v = py * a + y;
        if (
          u < 0 ||
          u > w ||
          v < 0 ||
          v > h ||
          occupied.some(
            ([i, j]) => Math.abs(i - u) < 125 && Math.abs(j - v) < 33,
          )
        )
          return;
        ctx.font = "bold " + size + "px sans-serif";
        ctx.strokeText(name, u, v);
        ctx.fillText(name, u, v);
        occupied.push([u, v]);
      }
      for (const [name, px, py] of [
        ["Victoria Island", 992, 1700],
        ["Ikoyi", 1000, 1430],
        ["Lekki Phase 1", 1420, 1550],
        ["Lagos", 718, 1340],
        ["Eko Atlantic", 900, 1880],
        ["Ikate", 1790, 1640],
      ])
        label(name, px, py, 13);
      if (a > 1)
        for (const [name, g] of geo.labels) {
          const [px, py] = g[Math.floor(g.length / 2)];
          label(name, px, py, 11);
        }
      frame.current.querySelectorAll(".pin").forEach((p, i) => {
        p.style.left = points[i][0] * a + x + "px";
        p.style.top = points[i][1] * a + y + "px";
      });
    }
    camera.current = { x: 0, y: 0, z: 1 };
    paint.current = draw;
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(sheet);
    observer.observe(root);
    return () => observer.disconnect();
  }, [active, level, reset]);
  return (
    <section id="frame" ref={frame} aria-label="Venue map">
      <canvas
        ref={canvas}
        style={{
          width: "100%",
          height: "100%",
          touchAction: "none",
          cursor: "grab",
        }}
        onPointerDown={(e) => {
          drag.current = [e.clientX, e.clientY];
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          move(e.clientX - drag.current[0], e.clientY - drag.current[1]);
          drag.current = [e.clientX, e.clientY];
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onWheel={(e) => move(0, 0, e.deltaY > 0 ? 0.85 : 1.15)}
      />
      {pins.map((p, i) => (
        <button
          key={i}
          className="pin offline"
          aria-label={"Show " + p.name}
          aria-pressed={active === i}
          onClick={() => choose(i)}
        >
          <span>{p.name}</span>
          <img src={icons[i]} alt="" />
        </button>
      ))}
      <div className="zoom">
        <button aria-label="Zoom in" onClick={() => move(0, 0, 1.4)}>
          +
        </button>
        <button aria-label="Zoom out" onClick={() => move(0, 0, 1 / 1.4)}>
          −
        </button>
      </div>
      <div className="map-credit">
        Offline · <a href="https://openfreemap.org/">OpenFreeMap</a> ·{" "}
        <a href="https://openmaptiles.org/">OpenMapTiles</a> ·{" "}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
      </div>
    </section>
  );
}
