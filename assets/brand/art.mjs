import { generatePoses } from "./poses.mjs";
const ink = "#101344",
  red = "#F23824",
  yellow = "#FFD514",
  blue = "#092BD5",
  white = "#fff",
  sky = "#83defc";
const path = (d, fill = "none", w = 6) =>
  `<path d="${d}" fill="${fill}" stroke-width="${w}"/>`;
const dot = (x, y, r, fill, w = 6) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke-width="${w}"/>`;
const group = (transform, art) => `<g transform="${transform}">${art}</g>`;
const lines = (d, color = ink) =>
  `<path d="${d}" stroke="${color}" fill="none" stroke-width="7"/>`;
export async function generate(face, exportMark) {
  await generatePoses(exportMark);
  for (const [name, shape] of Object.entries({
    cinema:
      path("M28 44H100L92 112H36Z", red) +
      path("M49 53L52 106M77 53L74 106", "none", 10).replace(
        "stroke-width",
        'stroke="white" stroke-width',
      ) +
      path("M26 48Q7 22 36 26Q46 2 63 22Q84 4 93 28Q120 29 103 48Z", yellow),
    games:
      path(
        "M15 90Q24 27 44 33Q64 38 84 33Q106 28 114 91Q109 118 84 82H44Q18 117 15 90Z",
        sky,
      ) +
      lines("M32 58H54M43 47V69") +
      dot(77, 63, 6, red, 3) +
      dot(93, 51, 6, yellow, 3),
    picnic:
      path("M33 63Q64 -18 95 63", "none", 10) +
      path("M15 58H113L97 106H31Z", yellow) +
      path("M11 55L54 43L81 57L46 87Z", red) +
      lines("M72 77H97M66 91H91"),
    dinner:
      dot(64, 65, 41, white) +
      dot(64, 65, 27, yellow) +
      lines("M11 28V102M4 29V49H18V29M118 102V28Q103 43 111 65H118"),
  }))
    await exportMark(
      "activity-" + name,
      128,
      128,
      `<g stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${shape}</g>`,
      name,
    );
  const numbers = [
    "",
    "M50 49L64 38V89M52 89H76",
    "M46 49C48 28 88 32 80 55Q76 66 45 89H83",
    "M46 43Q76 25 80 47Q81 61 62 61Q83 60 81 78Q77 99 46 85",
  ];
  for (const [i, d] of numbers.entries())
    await exportMark(
      "pin-" + (i || "sol"),
      128,
      160,
      `<g stroke="${ink}" stroke-linecap="round">${path("M64 155Q7 96 7 62A57 57 0 1 1 121 62Q121 96 64 155Z", red) + dot(64, 62, 43, white, 4) + (i ? lines(d) : group("translate(26 24) scale(.38)", face))}</g>`,
      i ? "Stop " + i : "Destination",
    );
}
