// Each character has its own silhouette, expression and palette.
const faces: [string, string, string, string, React.ReactNode?][] = [
  [
    "Bloom",
    "#ff96c5",
    "#ffe3ef",
    "M32 13C32 0 48 3 47 17C60 11 66 28 53 33C67 41 55 56 45 49C44 63 26 65 24 51C11 60 1 43 13 36C-1 32 6 14 19 19C15 5 30 2 32 13Z",
  ],
  [
    "Pip",
    "#ff6654",
    "#ffe5d9",
    "M32 19C15 6 2 22 10 41Q18 61 32 54Q46 61 54 40C62 20 48 7 32 19Z",
    <path d="M32 18Q27 7 24 6M32 17Q32 3 48 6Q46 19 32 17Z" fill="#85dc69" />,
  ],
  [
    "Dew",
    "#7bcaff",
    "#dff2ff",
    "M30 7Q32 4 35 8C50 24 56 31 54 41C50 64 13 64 10 41Q8 29 30 7Z",
    <path d="M17 34l4-7" stroke="white" strokeWidth="4" />,
  ],
  [
    "Sunny",
    "#ffd514",
    "#fff0bb",
    "M28 9Q32 0 36 9L43 21L56 23Q64 24 57 31L47 41L49 53Q51 62 42 56L32 50L20 56Q11 61 14 51L16 40L6 30Q0 23 9 22L22 20Z",
  ],
  [
    "Clover",
    "#80dd93",
    "#dcf5db",
    "M32 13C45-6 71 18 51 32C71 46 46 70 32 51C18 70-7 46 13 32C-7 18 18-6 32 13Z",
  ],
  [
    "Bun",
    "#ffd1a0",
    "#ffe8ca",
    "M17 26C-4-2 23-5 27 20L37 20C43-6 68 0 48 26C67 45 49 59 32 57C9 59-1 41 17 26Z",
    <path d="M16 12l4 7M49 12l-4 7" stroke="#ff8175" strokeWidth="4" />,
  ],
  [
    "Mochi",
    "#c1a3ff",
    "#ece3ff",
    "M7 47C4 25 14 10 32 10S60 27 57 48Q56 60 45 53Q39 62 32 54Q22 63 17 53Q7 61 7 47Z",
    <path d="M25 13q-2-12 8-8q5 4-1 6" fill="#c1a3ff" />,
  ],
  [
    "Mango",
    "#ffac3d",
    "#ffebce",
    "M36 11C58 10 64 47 41 55C17 64 0 47 12 35C22 25 17 14 36 11Z",
    <path d="M35 12Q27 1 15 8Q19 18 35 12Z" fill="#87d974" />,
  ],
  [
    "Cloud",
    "#fafcff",
    "#dfe9ff",
    "M16 50C-1 49 0 28 13 27C16 7 38 6 43 22C55 17 65 36 56 45Q52 51 43 50Z",
  ],
  [
    "Berry",
    "#ff7d9e",
    "#ffe6ef",
    "M9 29Q8 11 32 15Q59 11 55 33Q48 56 32 59Q13 54 9 29Z",
    <path
      d="M29 13Q21 4 15 9L21 16L17 21L31 18L43 22L41 16L50 10Q45 5 36 12Q36 4 31 4Z"
      fill="#80dd93"
    />,
  ],
  [
    "Pebble",
    "#59dfcf",
    "#d9f5f1",
    "M9 21Q13 8 28 11L46 14Q60 16 57 37L54 47Q52 59 31 56L18 54Q3 51 9 21Z",
    <path d="M15 19l7-3" stroke="#fff" />,
  ],
  [
    "Toast",
    "#ffc483",
    "#ffe8ca",
    "M13 31C-4 14 17 8 32 8S67 16 51 31V49Q51 56 43 56H21Q13 56 13 49Z",
    <path d="M18 29Q4 14 32 14T46 29V49H18Z" stroke="none" fill="#fff0bc" />,
  ],
];
export function Avatar({ id }: { id: number }) {
  const [, fill, , shape, extra] = faces[id]!;
  const wink = [0, 3, 7].includes(id),
    happy = [2, 4, 9].includes(id);
  return (
    <svg
      className="avatar"
      viewBox="0 0 64 64"
      aria-hidden="true"
      stroke="#101344"
      strokeWidth="3.1"
      strokeLinejoin="round"
      strokeLinecap="round"
      fill="none"
    >
      <path d={shape} fill={fill} />
      {extra}
      <g
        transform={`translate(32 ${[5, 8, 9].includes(id) ? 37 : 34}) rotate(${[-8, 5, -3, 7, -6, 0, 5, -6, 0, 1, 7, -4][id]})`}
      >
        {happy ? (
          <path d="M-12 0q3-6 6 0M6 0q3-6 6 0" />
        ) : (
          <>
            <path d="M-9-3v4" strokeWidth="4" />
            {wink ? (
              <path d="M6 0q3-4 6 0" />
            ) : (
              <path d="M9-3v4" strokeWidth="4" />
            )}
          </>
        )}
        <path d="M-16 4h3M13 4h3" stroke="#ef475b" opacity=".65" />
        {id === 5 ? (
          <path d="M-5 6q3 4 5 0q3 4 5 0" />
        ) : id % 3 === 0 ? (
          <path d="M-5 5h10Q2 16-5 5Z" fill="#f23824" strokeWidth="2.3" />
        ) : id === 6 ? (
          <circle cy="7" r="2.2" fill="#101344" />
        ) : (
          <path d="M-4 5q4 5 8 0" />
        )}
      </g>
    </svg>
  );
}
export function Choices({
  pick,
  selected,
  all = false,
}: {
  pick: (id: number) => void;
  selected: number;
  all?: boolean;
}) {
  const list = all
    ? faces.map((_, i) => i)
    : [0, 1, 2, 3, selected > 4 ? selected : 4];
  return (
    <div className={all ? "choices grid" : "choices"}>
      {list.map((id) => (
        <button
          type="button"
          className="choice"
          key={id}
          style={{ backgroundColor: faces[id]![2] }}
          aria-label={faces[id]![0]}
          aria-pressed={id === selected}
          onClick={() => pick(id)}
        >
          <Avatar id={id} />
          {all && <span>{faces[id]![0]}</span>}
        </button>
      ))}
    </div>
  );
}
