import type { CSSProperties } from "react";

// Each row traces a valley (Q) and the rounded tip that follows it (C).
// Move each valley with its two neighbours so the curves stay connected.
const rays = [
  [100, 33, 111, 17, 124, -2, 138, 5, 137, 25],
  [136, 41, 152, 36, 176, 28, 183, 42, 170, 58],
  [159, 72, 177, 75, 200, 78, 200, 94, 182, 102],
  [166, 110, 180, 122, 197, 138, 188, 150, 168, 148],
  [151, 146, 157, 164, 163, 185, 148, 191, 132, 178],
  [119, 167, 112, 184, 103, 203, 88, 199, 84, 180],
  [80, 162, 66, 173, 48, 187, 35, 178, 40, 157],
  [44, 141, 26, 142, 3, 143, 0, 128, 17, 115],
  [30, 104, 13, 96, -5, 87, 2, 71, 22, 71],
  [41, 71, 31, 55, 18, 35, 30, 23, 50, 33],
  [66, 41, 65, 23, 63, 3, 78, 0, 89, 17],
] as const;

function outline(phase: number, motion = 1) {
  // Each curl springs outward, settles back and leans into its next bounce.
  // Moving the shoulders with the tip keeps the ends rounded at full reach.
  const poses = rays.map((_, i) => {
    const t = phase - (i * 6 * Math.PI) / rays.length;
    return {
      lift: motion * (11 * Math.cos(t) + 3 * Math.cos(2 * t)),
      sway: motion * 0.088 * Math.sin(t),
    };
  });
  function point(x: number, y: number, i: number, weight: number) {
    const { lift, sway } = poses[i]!;
    const angle = sway * weight;
    const dx = x - 100,
      dy = y - 100;
    const scale = 1 + (weight * lift) / Math.hypot(dx, dy);
    const c = scale * Math.cos(angle),
      s = scale * Math.sin(angle);
    const round = (v: number) => Math.round(v * 10) / 10;
    return `${round(100 + dx * c - dy * s)} ${round(100 + dx * s + dy * c)}`;
  }
  let path = "M" + point(89, 17, rays.length - 1, 0.5);
  for (const [i, [qx, qy, ax, ay, bx, by, cx, cy, dx, dy]] of rays.entries()) {
    path += `Q${point(qx, qy, i, 0.2)} ${point(ax, ay, i, 0.5)}`;
    path += `C${point(bx, by, i, 1)} ${point(cx, cy, i, 1)} ${point(dx, dy, i, 0.5)}`;
  }
  return path + "Z";
}

// Compute the shapes once. The browser interpolates them without React renders.
const rayShapes = Object.fromEntries(
  Array.from({ length: 8 }, (_, i) => [
    `--ray-${i}`,
    `path("${outline((i * Math.PI) / 4)}")`,
  ]),
) as CSSProperties;

// Keep the face still while the outer rays travel around it.
export function SolHead({ wink = false }: { wink?: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      aria-hidden="true"
    >
      <g stroke="#101344" strokeLinejoin="round" fill="#101344">
        <path
          className="sol-rays"
          fill="#FFD514"
          strokeWidth="7"
          d={outline(0, 0)}
          style={rayShapes}
        />
        {wink ? (
          <g data-wink="" transform="rotate(-11 100 100)" strokeLinecap="round">
            <path
              fill="white"
              strokeWidth="6"
              d="M99 75 Q122 69 145 75 C145 112 101 114 99 75Z"
            />
            <ellipse cx="131" cy="84" rx="10" ry="12" stroke="none" />
            <path
              d="M56 76 Q71 79 86 90 Q70 89 54 97"
              fill="none"
              strokeWidth="9"
            />
            <path
              strokeWidth="6"
              d="M74 115 Q101 123 128 112 C122 148 86 155 74 115Z"
            />
            <path
              fill="#F23824"
              stroke="none"
              d="M81 121 Q99 118 111 136 Q94 146 81 121Z"
            />
          </g>
        ) : (
          <g id="face" transform="rotate(-20 100 100)">
            <defs>
              <clipPath id="sockets">
                <path d="M60 80Q80 78 100 80C100 111 60 111 60 80ZM100 80Q120 78 140 80C140 111 100 111 100 80Z" />
              </clipPath>
            </defs>
            <g id="eyes" strokeWidth="4.5">
              <path
                fill="white"
                d="M60 80Q80 78 100 80C100 111 60 111 60 80ZM100 80Q120 78 140 80C140 111 100 111 100 80Z"
              />
              <g clipPath="url(#sockets)">
                <path
                  id="pupils"
                  stroke="none"
                  d="M80 80H99Q99 94 92 99Q80 98 80 80M120 80H139Q139 94 132 99Q120 98 120 80"
                />
              </g>
            </g>
            <g id="smile" transform="translate(-1 2) scale(.94)">
              <path
                strokeWidth="5"
                d="M76 114Q99 120 124 114C118 149 83 149 76 114Z"
              />
              <path
                fill="#F23824"
                stroke="none"
                d="M82 121Q98 118 110 134Q94 144 82 121Z"
              />
            </g>
          </g>
        )}
      </g>
    </svg>
  );
}
