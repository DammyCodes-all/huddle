import fs from "node:fs";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
const map = [],
  labels = [];
for (let x = 2086; x <= 2088; x++)
  for (let y = 1973; y <= 1975; y++) {
    const t = new VectorTile(
      new Pbf(fs.readFileSync("/tmp/lagos12/" + x + "-" + y + ".pbf")),
    );
    const paths = {};
    for (const [layer, l] of Object.entries(t.layers)) {
      for (let i = 0; i < l.length; i++) {
        const f = l.feature(i),
          { name, class: c } = f.properties;
        const geom = f
          .loadGeometry()
          .map((g) =>
            g.map((p) => [
              Math.round((x - 2086 + p.x / l.extent) * 1000),
              Math.round((y - 1973 + p.y / l.extent) * 1000),
            ]),
          );
        if (
          layer === "transportation_name" &&
          name &&
          ["trunk", "primary", "secondary", "tertiary"].includes(c)
        )
          labels.push([name, geom[0]]);
        const key =
          layer === "water"
            ? "water"
            : (layer === "landcover" && ["wood", "grass"].includes(c)) ||
                (layer === "landuse" &&
                  ["park", "grass", "recreation_ground", "cemetery"].includes(
                    c,
                  ))
              ? "green"
              : layer === "transportation" &&
                  [
                    "primary",
                    "secondary",
                    "tertiary",
                    "motorway",
                    "trunk",
                    "minor",
                    "service",
                  ].includes(c)
                ? c
                : null;
        if (key)
          for (const line of geom)
            (paths[key] ??= []).push("M" + line.join(" "));
      }
    }
    map.push([
      1000 * (x - 2086),
      1000 * (y - 1973),
      Object.fromEntries(
        Object.entries(paths).map(([k, p]) => [k, p.join("")]),
      ),
    ]);
  }
fs.writeFileSync(
  new URL("geo.json", import.meta.url),
  JSON.stringify({ map, labels }),
);
