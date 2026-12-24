// Geometry is in a 320 by 320 frame. Keep the face independent of pose props.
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
function shoe(x, y, angle, flip) {
  return group(
    `translate(${x} ${y}) rotate(${angle}) scale(${flip} 1)`,
    path("M-22 9Q-25 -25 -9 -25L10 -25L16 -14Q49 -13 47 12Q10 25 -22 9Z", red) +
      path("M-23 6Q10 15 47 6Q54 19 44 21Q8 28 -21 20Q-27 16 -23 6", white) +
      path("M10 -14L4 -6M22 -12L16 -4", white, 0).replace(
        'stroke-width="0"',
        'stroke="white" stroke-width="5"',
      ),
  );
}
const glove =
  path(
    "M-16 14Q-29 5 -22 -7Q-20 -14 -12 -13Q-7 -22 1 -16Q14 -21 16 -10Q29 -4 17 10Q14 19 3 19Z",
    white,
  ) + path("M-12 -10L-9 -4M0 -12L2 -6M14 -8Q-10 -5 6 6", "none", 4);
const hand = (x, y) => group(`translate(${x} ${y})`, glove);
const lines = (d, color = ink) =>
  `<path d="${d}" stroke="${color}" fill="none" stroke-width="7"/>`;
const limb = (d) => `<path d="${d}" fill="none" stroke-width="15"/>`;
const book =
  path("M90 188Q121 174 160 202Q194 175 230 188V246L160 265L90 246Z", white) +
  path(
    "M92 199Q128 194 160 215Q192 194 228 199V255Q197 252 160 273Q128 253 92 255Z",
    blue,
  ) +
  lines("M160 218V267");
const bulbs =
  path("M261 87Q260 73 251 63A26 26 0 1 1 292 63Q282 72 282 87Z", yellow) +
  path("M261 86H282V99H261Z", white) +
  lines(
    "M272 79V62L262 52M272 62L281 52M235 25L226 16M307 25L314 17M272 11V5",
    red,
  );
const binoculars = [172, 224]
  .map(
    (x) =>
      path(`M${x} 106l26 -9v49l-26 9Z`, blue) +
      dot(x + 25, 122, 25, sky) +
      dot(x + 31, 116, 7, white, 0),
  )
  .join("");
const poses = {
  welcome: [
    limb("M95 147Q43 156 60 206M222 135Q268 164 273 93"),
    hand(60, 210) +
      path(
        "M261 99Q246 95 243 80Q245 68 259 79L249 51Q247 36 260 39L269 59L271 32Q277 20 286 33L284 60Q298 38 305 52L292 80Q290 100 280 101Z",
        white,
      ) +
      path("M258 78Q275 75 274 89", "none", 4) +
      lines("M236 28L226 15M304 30L311 20", red),
  ],
  listening: [
    limb("M94 142Q40 144 70 213M227 154Q274 176 269 119"),
    hand(69, 209) +
      path(
        "M257 137Q250 123 243 120Q230 102 249 106L246 81Q250 69 259 80Q269 63 277 77Q294 69 295 93Q297 129 279 137Z",
        white,
      ) +
      path("M259 80L262 100M277 78L277 99M249 106Q264 107 265 119", "none", 4) +
      lines("M281 53Q303 55 305 79M282 34Q308 36 315 56", blue),
  ],
  waiting: [
    limb("M122 207Q27 227 126 269M201 207Q292 230 196 269"),
    book + hand(94, 227) + hand(226, 227),
  ],
  exploring: [
    limb("M84 152Q108 214 145 140M229 170Q270 162 231 134"),
    binoculars + hand(157, 132) + hand(251, 150),
  ],
  thinking: [
    limb("M101 155Q35 146 70 200M230 156Q267 179 272 121"),
    hand(70, 200) + bulbs + hand(272, 120),
  ],
  celebrating: [
    limb("M91 139L39 71M226 137L276 69") +
      lines("M46 134L23 119M284 135L303 121M158 271V300", blue) +
      lines("M92 37L81 16M230 38L246 16M23 186L10 200", red) +
      lines("M163 26V9M292 176L307 185", yellow),
    hand(36, 65) + hand(278, 64),
  ],
};
export async function generate(face, exportMark) {
  for (const [name, [arms, props]] of Object.entries(poses)) {
    const sitting = name === "waiting",
      jump = name === "celebrating";
    const legs = sitting
      ? shoe(121, 272, 8, -1) + shoe(199, 272, -8, 1)
      : jump
        ? limb("M134 190L79 241M188 190L239 242") +
          shoe(67, 245, 46, -1) +
          shoe(251, 245, -47, 1)
        : limb("M140 197L121 265M177 190L197 265") +
          shoe(116, 275, 0, -1) +
          shoe(202, 275, 0, 1);
    const angle = {
      welcome: -10,
      listening: -17,
      waiting: 0,
      exploring: 0,
      thinking: -20,
      celebrating: 0,
    }[name];
    const brows = path("M64 68Q74 60 85 66M110 66Q121 58 132 65", "none", 5);
    const eyes = jump
      ? lines("M61 94Q78 69 93 94M108 94Q124 69 139 94")
      : sitting
        ? dot(81, 89, 16, white, 4) +
          dot(119, 89, 16, white, 4) +
          dot(85, 97, 7, ink, 0) +
          dot(115, 97, 7, ink, 0)
        : face.match(/<g id="eyes"[\s\S]*?<\/g>/)[0];
    const blink =
      name === "welcome"
        ? "<style>@media(prefers-reduced-motion:no-preference){#blink{transform-origin:100px 90px;animation:blink 4s infinite}@keyframes blink{0%,45%,51%,100%{transform:scaleY(1)}48%{transform:scaleY(.05)}}}</style>"
        : "";
    const head = face
      .replace("-20 100", angle + " 100")
      .replace(
        /<g id="eyes"[\s\S]*?<\/g>/,
        brows + blink + '<g id="blink">' + eyes + "</g>",
      );
    await exportMark(
      "sol-" + name,
      320,
      320,
      `<g stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">${legs + arms + group("translate(60 32)", head) + props}</g>`,
      "Sol · " + name,
    );
  }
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
