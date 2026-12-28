import { useState } from "react";
import { createRoot } from "react-dom/client";
import { GroupMatch } from "../../src/app/group-match";
import "../../src/app/group-match.css";
import "../../src/tokens.css";
import "../../src/app/waiting-room.css";
import "../../src/app/motion.css";

const dest = {
  city: "Lagos",
  day: "2027-01-02",
  zone: "Africa/Lagos",
  currency: "NGN",
  digits: 2,
};
const expires = Date.now() + 12 * 60000;
function Preview() {
  const [mode, setMode] = useState("balanced");
  const [message, setMessage] = useState("");
  const options = OUTCOMES[mode].map((name, i) => ({
    name,
    beach: true,
    url: "https://example.org/" + i,
    start: 720,
    duration: 60,
    costIncomplete: false,
    facts: { admissionMinor: 800000 },
    ...(mode === "balanced" && !i ? { comparison: OUTCOMES.comparison } : {}),
  }));
  return (
    <>
      <GroupMatch
        key={mode}
        dest={dest}
        result={{ options, expires }}
        error={message}
        back={() => setMessage("Back to waiting room")}
        review={() => setMessage("Reviewing privately")}
        retry={
          mode === "guest" ? undefined : () => setMessage("Retry requested")
        }
        readCosts={async () =>
          options.map((_, i) => ({
            admissionMinor: 800000,
            travelMinor: i ? 190000 : 200000,
            estimated: false,
          }))
        }
      />
      <label
        style={{
          position: "fixed",
          bottom: 0,
          right: 0,
          background: "white",
          padding: 6,
          fontFamily: "system-ui",
        }}
      >
        Sample outcome{" "}
        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setMessage("");
          }}
        >
          {["balanced", "single", "empty", "guest"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
    </>
  );
}
createRoot(document.querySelector("#root")).render(<Preview />);
