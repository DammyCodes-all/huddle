// Small sticker illustrations. The adjacent title carries the event meaning.
const ink = "#101344",
  sun = "#ffd514",
  red = "#ff5441",
  blue = "#193ee0",
  mint = "#65e1ba",
  paper = "#fffdf7";
export const titles = {
  plan: "Sol has a match",
  change: "There’s a new option",
  vote: "Voting is open",
  reminder: "One minute left",
  runoff: "Runoff is open",
  wheel: "Tied again · Have your say",
  empty: "Suggestions reopened",
  result: "The group has a plan",
};
function Smile({
  x,
  y,
  wink = false,
}: {
  x: number;
  y: number;
  wink?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`} strokeWidth="2.8">
      <path d="M-6 -3v2" />
      <path d={wink ? "M4 -2q2 -3 5 0" : "M6 -3v2"} />
      <path d="M-3 3q3 4 7 0" />
    </g>
  );
}
const stickers: Record<keyof typeof titles, [string, React.ReactNode]> = {
  plan: [
    "#ffedaa",
    <g transform="rotate(-8 32 32)">
      <path fill={paper} d="M6 27l16-5 18 6 16-6 2 28-17 6-18-6-16 6Z" />
      <path d="M22 23l1 26m17-20 1 25" opacity=".45" />
      <path stroke={blue} strokeDasharray="3 5" d="M11 43q5-9 16-2t24-4" />
      <path
        fill={red}
        d="M33 43C28 37 17 29 17 20a16 16 0 1 1 32 0c0 9-10 17-16 23Z"
      />
      <circle fill={sun} cx="33" cy="20" r="11" />
      <Smile x={33} y={20} wink />
    </g>,
  ],
  change: [
    "#dce7ff",
    <g transform="rotate(7 32 32)">
      <path fill={mint} d="M7 21l17-15v9h16q15 0 16 15-5-5-16-5H24v9Z" />
      <path fill={blue} d="M57 43L40 58v-9H24Q9 49 8 34q5 5 16 5h16v-9Z" />
      <path d="M10 10l3 3m40 39 3 3" />
    </g>,
  ],
  vote: [
    "#cff4e5",
    <g transform="rotate(-6 32 32)">
      <path fill={blue} d="M8 30l7-10h34l7 10v23q0 4-4 4H12q-4 0-4-4Z" />
      <path fill={paper} d="M8 31l7-11h34l7 11Z" />
      <path fill={sun} d="M18 26L22 4l26 5-4 17Z" />
      <path d="M27 15l4 5 10-8" strokeWidth="3.7" />
      <path d="M15 26h34" />
      <g stroke={paper}>
        <Smile x={32} y={44} />
      </g>
    </g>,
  ],
  reminder: [
    "#ffdfd8",
    <g transform="rotate(9 32 32)">
      <path
        d="M18 49l-4 8m32-8 4 8M5 30l-2 3m56-3 2 3M32 12V6m-4 0h8"
        strokeWidth="3.5"
      />
      <path fill={sun} d="M6 23Q0 8 17 6l5 5ZM58 23q6-15-11-17l-5 5Z" />
      <circle cx="32" cy="34" r="22" fill={red} />
      <circle cx="32" cy="34" r="16" fill={paper} />
      <path d="M32 22v12l8 5" strokeWidth="3.5" />
      <circle cx="32" cy="34" r="2" fill={ink} />
    </g>,
  ],
  runoff: [
    "#e7e2ff",
    <g>
      <path d="M14 40l-6 14m40-14 7 14M6 56h8m36 0h8" strokeWidth="3" />
      <g transform="rotate(-13 19 30)">
        <rect x="5" y="12" width="27" height="32" rx="7" fill={sun} />
        <Smile x={18} y={29} />
      </g>
      <g transform="rotate(13 46 30)">
        <rect x="32" y="12" width="27" height="32" rx="7" fill="#ff958c" />
        <Smile x={46} y={29} wink />
      </g>
      <path d="M29 8l-3-4m9 4 3-4m-10 42 4 4 4-4" />
    </g>,
  ],
  wheel: [
    "#ffe2ed",
    <g>
      <path d="M22 57l10-26 10 26m-25 1h30" strokeWidth="4" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          transform={`rotate(${45 * i} 32 29)`}
          d="M32 29V7A22 22 0 0 1 47.56 13.44Z"
          fill={[blue, sun, red, mint][i % 4]}
          strokeWidth="1.8"
        />
      ))}
      <circle cx="32" cy="29" r="22" />
      <circle cx="32" cy="29" r="6" fill={paper} />
      <path fill={sun} d="M25 4h14l-7 12Z" />
    </g>,
  ],
  empty: [
    "#dcf5da",
    <g transform="rotate(-8 32 32)">
      <path d="M5 26h4m0-16 4 4m41-4-4 4m5 12h4M32 2v3" strokeWidth="3.5" />
      <path
        fill={sun}
        d="M24 45c0-7-10-9-10-20a18 18 0 1 1 36 0c0 11-10 13-10 20Z"
      />
      <Smile x={32} y={25} wink />
      <path d="M25 52q7 14 14 0" fill={mint} />
      <rect x="22" y="44" width="20" height="9" rx="4" fill={paper} />
    </g>,
  ],
  result: [
    "#ffebaf",
    <g transform="rotate(6 32 32)">
      <path d="M18 19H6q0 15 15 16m25-16h12q0 15-15 16" fill={sun} />
      <path
        fill={sun}
        d="M16 13h32q0 22-12 26v9l9 3v4H19v-4l9-3v-9Q16 35 16 13Z"
      />
      <rect x="14" y="10" width="36" height="6" rx="3" fill={paper} />
      <Smile x={32} y={26} wink />
      <rect x="17" y="52" width="30" height="7" rx="3" fill={blue} />
      <path stroke={red} strokeWidth="4" d="M7 8l3 3m44 28 3 3" />
      <path stroke={blue} strokeWidth="4" d="M54 9l3-4M7 44l2-3" />
    </g>,
  ],
};
export function Stamp({ kind }: { kind: keyof typeof titles }) {
  const [background, art] = stickers[kind];
  return (
    <span className="stamp" style={{ background }} aria-hidden="true">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        stroke={ink}
        strokeWidth="2.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {art}
      </svg>
    </span>
  );
}
