// Full-body Sol uses the looser rays on page 3 rather than the compact logo.
const navy = "#101344",
  sun = "#FFD514",
  cream = "#FFF6E5",
  red = "#F23824",
  blue = "#092BD5",
  white = "#fff";
const p = (d, fill = "none", width = 8, stroke = navy) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;
const ellipse = (x, y, rx, ry, fill, width = 0) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${navy}" stroke-width="${width}"/>`;
const at = (x, y, art, angle = 0, sx = 1, sy = sx) =>
  `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${sx} ${sy})">${art}</g>`;
const tube = (d) => p(d, "none", 25) + p(d, "none", 6, cream);
const marks = (d, color) => p(d, "none", 9, color);
const rays = p(
  "M58 166C30 145 25 155 12 154C-14 152 8 111 48 112C69 113 52 88 30 82C-2 73 34 39 72 51C104 62 100 35 87 22C66 -1 102 -12 127 13C145 33 164 42 174 11C182 -14 210 6 202 37C196 60 214 54 228 48C249 41 250 59 238 78C219 106 254 101 258 125C264 149 222 133 245 172C264 205 245 216 219 192C198 172 229 228 207 226Q195 225 184 205C160 259 142 270 141 212C128 231 87 260 100 221C110 188 104 192 78 205C31 229 24 194 58 166Z",
  sun,
);
const front = p(
  "M39 158C7 152 -15 149 9 119Q26 101 56 101C78 100 55 71 34 66C2 55 42 26 79 45C110 61 112 30 99 17C85 -4 120 -7 141 17Q166 46 183 10C194 -13 222 4 215 38C208 70 236 50 249 50C282 49 269 74 256 89C232 117 298 99 302 135C305 168 235 145 260 174C290 207 271 237 240 209Q219 190 227 222C235 246 215 248 194 222C180 255 154 271 151 226Q150 211 137 223C110 248 86 241 98 215Q106 193 69 209C23 230 8 198 57 161Z",
  sun,
);
const smile =
  p("M-29 4Q-1 7 29 -5C23 42 -11 45 -29 4Z", navy, 5) +
  p("M-20 13Q1 7 16 25Q-4 41 -20 13", red, 0);
const eyebrows = p("M-46 -22Q-31 -34 -16 -26M12 -26Q25 -34 41 -22", "none", 5);
function eyes(direction) {
  if (direction === "closed")
    return p("M-48 2Q-30 -26 -9 -2M9 -2Q27 -26 45 2", "none", 10);
  const down = direction === "down";
  return (
    eyebrows +
    [-28, 28]
      .map((x) =>
        at(
          x,
          0,
          p("M-28 0Q0 -6 28 0C28 52 -31 52 -28 0Z", white, 6) +
            ellipse(
              down ? 6 : 14,
              down ? 26 : 12,
              down ? 12 : 13,
              down ? 10 : 16,
              navy,
            ),
        ),
      )
      .join("")
  );
}
function face(direction = "side", tilt = -12) {
  const blink =
    direction === "blink"
      ? "<style>@media(prefers-reduced-motion:no-preference){#eyes{animation:blink 4s infinite;transform-origin:0 12px}@keyframes blink{0%,45%,51%,100%{transform:scaleY(1)}48%{transform:scaleY(.05)}}}</style>"
      : "";
  return (
    blink +
    `<g id="eyes">${at(0, 0, eyes(direction), tilt)}</g>` +
    at(8, direction === "closed" ? 25 : 50, smile, 0, 1.03)
  );
}
const shoe =
  p(
    "M-31 -29Q-35 -41 -20 -42L5 -42Q16 -40 11 -26C41 -33 67 -5 64 13Q63 27 -49 21C-61 19 -56 -15 -31 -29Z",
    red,
  ) +
  p("M-30 -31Q-10 -25 10 -30L12 -39Q-11 -34 -26 -40Z", cream, 3) +
  p("M-54 1Q0 13 64 4L64 13Q62 28 -49 21Q-56 21 -54 1Z", cream, 5) +
  p("M1 -17Q10 -28 26 -20L14 -16L7 -9Z", white, 3);
const sole =
  p(
    "M-46 2C-49 -20 -31 -38 -8 -32C-2 -51 18 -44 20 -31C64 -36 73 -8 63 16Q60 34 2 34Q-42 36 -46 2Z",
    red,
  ) +
  p("M-44 4C-33 -15 42 -17 63 2C73 32 39 33 1 33Q-39 35 -44 4Z", cream, 4) +
  ellipse(10, 14, 51, 19, navy) +
  p("M-9 -30Q1 -23 20 -30", "none", 6, white);
// The rolled cuff sits behind the palm. Rotate both together at the wrist.
const cuff = p(
  "M-20 15C-33 17 -29 33 -19 35Q0 41 19 35C30 32 31 18 20 15Z",
  white,
  6,
);
const fist =
  cuff +
  p(
    "M-17 20C-34 15 -41 -6 -30 -18Q-29 -32 -16 -33Q-7 -46 6 -38Q22 -42 26 -28C41 -19 35 4 23 14Q8 27 -17 20Z",
    white,
    7,
  ) +
  p(
    "M-30 -18Q-25 -9 -16 -8M-16 -32Q-14 -24 -8 -21M6 -37L9 -30M26 -27C14 -32 -9 -22 -8 -13C-7 -5 2 -4 12 -9Q9 4 -7 4Q-14 4 -18 0",
    "none",
    5,
  );
// Fingers hanging over the picnic handle or curled into a relaxed hand.
const relaxed =
  at(0, -5, cuff, 180) +
  p(
    "M-23 -20C-8 -31 20 -28 28 -11C39 11 30 24 21 22C17 32 6 34 0 28Q-15 34 -21 16C-40 12 -38 -8 -23 -20Z",
    white,
    7,
  ) +
  p("M-21 16Q-26 8 -21 1M0 28Q-7 21 -6 11M21 22Q20 11 14 5", "none", 4.5);
const handleGrip =
  at(0, -6, cuff, 180) +
  p(
    "M-26 -12Q-18 -33 9 -25Q26 -23 31 -2Q36 10 26 13Q24 27 11 24Q3 31 -6 24Q-19 27 -23 13C-39 12 -40 -4 -26 -12Z",
    white,
    7,
  ) +
  p(
    "M-26 -12Q-9 -24 0 -13Q4 -5 -10 -2M-6 24L-9 12M11 24L8 11M26 13L23 4",
    "none",
    4.5,
  );

const basket =
  p("M-58 -26L-50 27Q-49 37 -38 37H42L57 -24Z", red, 7) +
  p("M-61 -35H61Q70 -35 63 -14H-61Z", "#ff8c19", 6) +
  p("M-38 -34Q-30 -120 10 -101Q34 -90 30 -35", "none", 15) +
  p("M-38 -34Q-30 -120 10 -101Q34 -90 30 -35", "none", 6, "#ff8117") +
  p("M-42 1H-31M-14 1H-3M14 1H25M-26 20H-15M2 20H13M29 20H36", "none", 5) +
  `<defs><pattern id="checks" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="white"/><path d="M0 5H22M5 0V22" stroke="${red}" stroke-opacity=".63" stroke-width="11"/></pattern></defs>` +
  p("M-67 -18Q-62 -63 30 -41Q-9 -39 -33 10Z", "url(#checks)", 5);
const peace =
  cuff +
  p(
    "M-22 -12C-26 -36 -37 -66 -18 -67C-5 -68 -6 -45 -2 -29C6 -50 18 -70 30 -61C42 -52 24 -28 17 -16C33 -9 33 6 21 15Q5 27 -15 19C-32 14 -35 -4 -22 -12Z",
    white,
    7,
  ) +
  p(
    "M-22 -12C-11 -22 10 -16 10 -6Q9 5 -5 0M17 -16L10 -7M-2 -29L1 -16M22 13Q16 16 11 14",
    "none",
    5,
  );
const palm =
  cuff +
  p(
    "M-18 18Q-22 9 -37 2C-54 -7 -42 -23 -24 -13C-31 -33 -38 -56 -21 -54Q-13 -68 1 -59Q16 -65 21 -52C36 -52 33 -22 30 -7Q27 17 12 20Q-3 24 -18 18Z",
    white,
    7,
  ) +
  p(
    "M-21 -54L-14 -27M1 -59L4 -30M21 -52L20 -27M-24 -13Q-11 -8 -8 4Q-7 -9 3 -14",
    "none",
    4.5,
  );

// Keep transforms on an outer joint so each original drawing retains its
// local coordinates. The unanimated drawing is always the settled pose.
function gesture(name, pivot, duration, frames, art) {
  return `<style>@media(prefers-reduced-motion:no-preference){.${name}{transform-origin:${pivot};animation:${name} ${duration}ms ease-in-out}@keyframes ${name}{${frames}}}</style><g class="${name}">${art}</g>`;
}
function accent(art) {
  return gesture(
    "accent",
    "0 0",
    930,
    "0%,50%{opacity:0}65%{opacity:1}79%{opacity:.35}",
    art,
  );
}
const ideaFrames =
  "0%,34%{transform:scale(.1);opacity:0}55%{transform:scale(1.06);opacity:1}70%{transform:scale(.93)}";
const welcome =
  tube("M158 216Q210 258 148 300M155 218Q207 233 250 306") +
  at(138, 330, shoe, 24, 0.63, 1) +
  at(273, 329, sole, -46) +
  tube("M221 139Q269 192 283 116") +
  rays +
  at(161, 88, face("blink")) +
  tube("M101 146Q47 162 52 207") +
  gesture(
    "swing",
    "51px 199px",
    950,
    "0%{transform:rotate(-12deg)}44%{transform:rotate(7deg)}72%{transform:rotate(-4deg)}",
    at(33, 289, basket, 10, 0.92) + at(51, 199, handleGrip, 8, 0.84),
  ) +
  gesture(
    "wave",
    "283px 116px",
    1050,
    "0%{transform:rotate(-42deg)}32%,66%{transform:rotate(10deg)}49%,82%{transform:rotate(-15deg)}",
    at(285, 95, peace),
  ) +
  accent(marks("M235 12L243 -13M261 15L285 -2", sun));
const listening =
  tube("M89 207L50 316M148 211Q195 243 163 309M219 153Q270 231 292 145") +
  at(57, 350, shoe, 1, 0.86, 1) +
  at(177, 343, shoe) +
  gesture(
    "lean",
    "140px 196px",
    940,
    "0%{transform:rotate(-14deg)}56%{transform:rotate(4deg)}",
    rays + at(174, 102, face()),
  ) +
  tube("M100 165Q54 188 59 238") +
  at(67, 263, relaxed, -16, 0.94) +
  gesture(
    "cup",
    "292px 145px",
    800,
    "0%{transform:rotate(51deg)}58%{transform:rotate(-6deg)}",
    at(297, 118, palm, 3),
  ) +
  accent(marks("M317 36Q357 43 349 84M335 13Q380 25 374 83", blue));
const book =
  p(
    "M70 201Q111 191 151 225Q185 194 231 201L241 228L153 256L60 216Z",
    white,
    6,
  ) +
  p(
    "M60 208Q118 221 151 236Q193 216 241 209L234 286L158 317H139L64 287Z",
    blue,
  ) +
  p("M137 233L133 309M164 233L158 312", "none", 5);
const grip =
  p(
    "M22 -22Q44 -15 32 0Q37 12 27 17Q26 34 0 31Q-43 27 -30 -7Q-22 -36 -13 -16Z",
    white,
    7,
  ) + p("M32 0Q19 4 6 0M27 17Q17 20 6 16", "none", 5);
const slipper =
  p("M-39 -8Q-24 -45 23 -29Q52 -24 41 20Q34 39 -7 35Q-50 38 -39 -8Z", cream) +
  p("M-13 -24Q-4 -33 22 -25Q41 -21 35 17Q29 31 2 30Q-23 21 -13 -24", red, 0) +
  p("M13 -8V12M25 -10V9", "none", 6, white);
const waiting =
  p(
    "M86 302C-65 268 65 260 129 312M202 310C320 285 312 242 171 302",
    "none",
    22,
  ) +
  front +
  gesture(
    "nod",
    "160px 160px",
    1000,
    "0%,22%{transform:translateY(-12px) rotate(-8deg)}60%{transform:translateY(8px)}",
    at(159, 107, face("down", 0)),
  ) +
  gesture(
    "read",
    "150px 265px",
    900,
    "0%{transform:translateY(33px) rotate(-10deg)}54%{transform:translateY(-6px) rotate(3deg)}",
    book + at(77, 254, grip) + at(224, 254, grip, 0, -1, 1),
  ) +
  at(109, 332, slipper, -14) +
  at(192, 332, slipper, 12, -1, 1) +
  accent(marks("M241 18L251 -9M260 27L278 6M275 44L300 40", sun));
function lens(x) {
  return at(
    x,
    0,
    p("M-45 -23L0 -30V30L-45 23Q-73 0 -45 -23Z", blue, 7) +
      ellipse(0, 0, 23, 30, blue, 6) +
      ellipse(3, 0, 15, 23, "#5ad5ff", 5) +
      ellipse(8, -7, 5, 10, white),
  );
}
// The far palm cradles the barrel from below. The near fingers overlap it.
const cradle =
  cuff + p("M-20 12Q-37 0 -28 -23L29 -21Q37 0 19 14Q-2 26 -20 12Z", white, 7);
const focusGrip =
  cuff +
  p(
    "M-20 15C-34 1 -30 -25 -16 -41Q-10 -49 -3 -45Q10 -57 18 -46C30 -49 38 -39 30 -28Q23 -18 24 -6C26 15 6 26 -20 15Z",
    white,
    7,
  ) +
  p("M-3 -45Q-14 -33 -13 -19M18 -46Q5 -34 4 -20", "none", 4.5);
const exploring =
  tube("M139 214C124 270 105 298 62 287M170 216Q187 265 151 315") +
  at(28, 281, shoe, 112, 0.81, 1) +
  at(163, 349, shoe, 3, 0.92, 1) +
  rays +
  at(167, 88, face("side", 0), 0, 0.94) +
  gesture(
    "scan",
    "144px 175px",
    1250,
    "0%{transform:rotate(37deg)}48%{transform:rotate(-10deg)}78%{transform:rotate(4deg)}",
    tube("M211 155Q271 221 279 127M121 183Q181 224 204 137") +
      at(275, 123, cradle, -8, 0.84) +
      at(0, 101, lens(302) + lens(249), -2) +
      at(207, 114, focusGrip, 6, 0.86),
  ) +
  accent(marks("M-26 271Q-25 251 -10 240M-45 264Q-42 244 -32 236", blue));
const bulb =
  ellipse(0, 0, 28, 27, sun, 0) +
  p(
    "M-12 30C-12 20 -30 16 -28 -3C-26 -36 26 -37 28 -3Q29 12 12 30Z",
    sun,
    6,
    "#ff8117",
  ) +
  p("M-5 30C-4 27 -21 -10 -1 4Q19 -10 6 30", "none", 4, red) +
  p("M-15 30H15L12 47Q0 58 -12 47Z", white, 5) +
  p("M-12 40H13", "none", 4) +
  marks(
    "M-41 -6L-56 -8M-30 -31L-37 -42M2 -44V-54M32 -31L42 -41M44 -6H56M42 17L52 23M-42 16L-50 21",
    sun,
  );
const point =
  cuff +
  p(
    "M-23 -15C-19 -28 -10 -65 6 -59Q20 -56 5 -26Q18 -28 22 -17C43 -13 32 14 15 19Q-8 26 -21 13Q-37 4 -23 -15Z",
    white,
    7,
  ) +
  p(
    "M-23 -15C-13 -23 7 -16 6 -6Q4 3 -8 -1M5 -26L0 -15M22 -17Q21 -6 12 -3M22 0Q15 10 3 7",
    "none",
    4.5,
  );

const thinking =
  tube("M130 211L106 315M167 215L193 312M218 161Q264 201 293 115") +
  at(89, 345, shoe, -4, -0.9, 1) +
  at(207, 344, shoe, 3, 0.9, 1) +
  rays +
  at(162, 101, face("side", -16)) +
  tube("M101 158Q10 186 69 217") +
  at(87, 220, relaxed, -65, 0.85) +
  gesture(
    "point",
    "293px 115px",
    730,
    "0%{transform:rotate(65deg)}58%{transform:rotate(-6deg)}",
    at(291, 110, point, 4, 0.87),
  ) +
  gesture("idea", "297px 36px", 950, ideaFrames, at(297, -4, bulb, 0));
const celebrating =
  gesture(
    "spring",
    "125px 305px",
    1350,
    "0%{transform:translateY(42px)}12%{transform:translateY(54px) scale(1.03,.87);animation-timing-function:ease-out}36%{transform:translateY(-32px);animation-timing-function:ease-in}56%{transform:translateY(46px) scale(1.04,.89);animation-timing-function:ease-out}77%{transform:translateY(-19px)}",
    gesture(
      "kickLeft",
      "100px 183px",
      1040,
      "0%,16%,72%{transform:rotate(-24deg)}45%{transform:rotate(8deg)}",
      tube("M100 183Q64 210 40 254") + at(14, 265, sole, 50),
    ) +
      gesture(
        "kickRight",
        "162px 175px",
        1040,
        "0%,16%,72%{transform:rotate(24deg)}45%{transform:rotate(-8deg)}",
        tube("M162 175Q185 192 221 244") + at(245, 267, sole, -45),
      ) +
      gesture(
        "cheerLeft",
        "51px 131px",
        1100,
        "0%,12%{transform:rotate(-111deg)}42%{transform:rotate(9deg)}70%{transform:rotate(-30deg)}",
        tube("M51 131Q8 96 -2 62") + at(-9, 44, fist, -31),
      ) +
      gesture(
        "cheerRight",
        "229px 108px",
        1100,
        "0%,12%{transform:rotate(114deg)}42%{transform:rotate(-8deg)}70%{transform:rotate(30deg)}",
        tube("M229 108L263 58") + at(275, 43, fist, 32, -1, 1),
      ) +
      at(0, 0, front, 0, 0.85, 0.95) +
      at(125, 92, face("closed", 0)),
  ) +
  accent(
    marks("M123 302V359M90 317L100 357M155 317L147 357", blue) +
      p("M-50 129L-28 145", "none", 18, blue) +
      p("M-79 208Q-65 203 -57 191M292 124L310 104", "none", 18, red) +
      p("M320 161L339 179", "none", 18, sun),
  );
const poses = {
  welcome: at(70, 30, welcome),
  listening: at(31, 30, listening),
  waiting: at(59, 29, waiting),
  exploring: at(66, 30, exploring),
  thinking: at(53, 65, thinking, 0, 0.93),
  celebrating: at(98, 46, celebrating, 0, 0.88, 0.94),
};
export async function generatePoses(exportMark) {
  for (const [name, pose] of Object.entries(poses)) {
    const base = `<g opacity=".17">${ellipse(210, 393, 142, 10, "#ab5719")}</g>`;
    const shadow =
      name === "celebrating"
        ? gesture(
            "shadow",
            "210px 393px",
            1350,
            "0%,12%,56%{transform:scaleX(1.13)}36%,77%{transform:scaleX(.62);opacity:.58}",
            base,
          )
        : base;
    const art = `<g transform="scale(.76190476)" stroke-linejoin="round" stroke-linecap="round">${shadow}${pose}</g>`;
    await exportMark("sol-" + name, 320, 320, art, "Sol · " + name);
  }
}
