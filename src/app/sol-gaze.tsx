import { useEffect, useId, useRef } from "react";
import w from "./welcome.module.css";

// Each pose uses the eye coordinates and face tilt of its original brand SVG.
export function SolGaze({ thinking }: { thinking: boolean }) {
  const clip = useId();
  const mascot = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const sol = mascot.current;
    const setup = sol?.closest("main");
    if (!sol || !setup) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const look = () => {
      const field = document.activeElement;
      const matrix = sol.getScreenCTM();
      if (
        motion.matches ||
        !matrix ||
        !(field instanceof HTMLInputElement) ||
        !setup.contains(field)
      ) {
        delete sol.dataset.focused;
        delete sol.dataset.typing;
        sol.style.removeProperty("--look");
        sol.style.removeProperty("--turn");
        sol.style.removeProperty("--shift");
        return;
      }
      const box = field.getBoundingClientRect();
      // Approximate the caret from its index. No form values are read or stored.
      const offset = Math.max(
        0,
        (field.selectionStart ?? 0) * 8 - field.scrollLeft,
      );
      const x = box.left + Math.min(box.width - 12, 12 + offset);
      const y = box.top + box.height / 2;
      // Measure from the stationary SVG so the head never chases its own motion.
      const point = new DOMPoint(x, y).matrixTransform(matrix.inverse());
      const dx = point.x - (thinking ? 204 : 100);
      const dy = point.y - (thinking ? 175 : 91);
      const distance = Math.hypot(dx, dy) || 1;
      const right = dx / distance;
      const down = dy / distance;
      const turn = 11 * down + 6 * right;
      const angle =
        Math.atan2(dy, dx) - ((turn - (thinking ? 16 : 20)) * Math.PI) / 180;
      sol.style.setProperty(
        "--look",
        `translate(${10 * Math.cos(angle)}px,${6 * Math.sin(angle)}px)`,
      );
      sol.style.setProperty("--turn", `rotate(${turn}deg)`);
      sol.style.setProperty(
        "--shift",
        `translate(${right * 6}px,${down * 7}px)`,
      );
      sol.dataset.focused = "";
    };
    let pause: number | undefined;
    const typing = () => {
      if (motion.matches) return;
      sol.dataset.typing = "";
      window.clearTimeout(pause);
      pause = window.setTimeout(() => {
        delete sol.dataset.typing;
      }, 520);
    };
    let frame = 0;
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(look);
    }
    const events = ["focusin", "focusout", "input", "select", "keyup"];
    for (const event of events) setup.addEventListener(event, schedule);
    setup.addEventListener("input", typing);
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(setup);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      setup.removeEventListener("input", typing);
      window.clearTimeout(pause);
      for (const event of events) setup.removeEventListener(event, schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, [thinking]);
  const socket = thinking
    ? "M-20 -12Q0 -16 20 -12C20 25 -22 25 -20 -12Z"
    : "M-20 -11Q0 -13 20 -11C20 20 -20 20 -20 -11Z";
  return (
    <svg
      ref={mascot}
      className={w.mascot}
      strokeLinejoin="round"
      strokeLinecap="round"
      width="88"
      height="88"
      viewBox={thinking ? "0 0 420 420" : "0 0 200 200"}
      role="img"
      aria-label="Sol"
    >
      <defs>
        <clipPath id={clip}>
          <path d={socket} />
        </clipPath>
      </defs>
      {thinking && <ThinkingBody />}
      <g className={w.head}>
        {thinking ? (
          <g transform="translate(53 65) scale(.93)">
            <path
              d="M58 166C30 145 25 155 12 154C-14 152 8 111 48 112C69 113 52 88 30 82C-2 73 34 39 72 51C104 62 100 35 87 22C66 -1 102 -12 127 13C145 33 164 42 174 11C182 -14 210 6 202 37C196 60 214 54 228 48C249 41 250 59 238 78C219 106 254 101 258 125C264 149 222 133 245 172C264 205 245 216 219 192C198 172 229 228 207 226Q195 225 184 205C160 259 142 270 141 212C128 231 87 260 100 221C110 188 104 192 78 205C31 229 24 194 58 166Z"
              fill="#FFD514"
              stroke="#101344"
              strokeWidth="8"
            />
          </g>
        ) : (
          <path
            stroke="#101344"
            fill="#FFD514"
            strokeWidth="7"
            d="M89 17Q100 33 111 17C124 -2 138 5 137 25Q136 41 152 36C176 28 183 42 170 58Q159 72 177 75C200 78 200 94 182 102Q166 110 180 122C197 138 188 150 168 148Q151 146 157 164C163 185 148 191 132 178Q119 167 112 184C103 203 88 199 84 180Q80 162 66 173C48 187 35 178 40 157Q44 141 26 142C3 143 0 128 17 115Q30 104 13 96C-5 87 2 71 22 71Q41 71 31 55C18 35 30 23 50 33Q66 41 65 23C63 3 78 0 89 17Z"
          />
        )}
        <g className={w.face}>
          <g
            transform={
              thinking
                ? "translate(53 65) scale(.93) translate(162 101) rotate(-16) scale(1.4) translate(0 12)"
                : "rotate(-20 100 100) translate(100 91)"
            }
          >
            {thinking && (
              <path
                d="M-33 -28Q-22 -36 -11 -31M9 -31Q18 -36 29 -28"
                fill="none"
                stroke="#101344"
                strokeWidth="3.5"
              />
            )}
            <g className={w.lids}>
              {[-20, 20].map((x) => (
                <g key={x} transform={"translate(" + x + " 0)"}>
                  <g clipPath={"url(#" + clip + ")"}>
                    <path fill="white" d={socket} />
                    <ellipse
                      className={w.pupil}
                      rx="9.5"
                      ry="10.5"
                      fill="#101344"
                    />
                  </g>
                  <path
                    d={socket}
                    fill="none"
                    stroke="#101344"
                    strokeWidth="4.5"
                    strokeLinejoin="round"
                  />
                </g>
              ))}
            </g>
          </g>
          <g
            transform={
              thinking
                ? "translate(53 65) scale(.93) translate(170 151) scale(1.12)"
                : "rotate(-20 100 100) translate(93 110)"
            }
          >
            <g className={w.smile}>
              <path
                d="M-23 0Q0 6 23 0C17 33 -17 33 -23 0Z"
                stroke="#101344"
                strokeWidth="4.7"
                fill="#101344"
              />
              <path d="M-17 7Q-3 4 9 19Q-6 28 -17 7Z" fill="#f23824" />
            </g>
          </g>
        </g>
      </g>
      {thinking && <ThinkingHands />}
    </svg>
  );
}

// Static layers from public/brand/sol-thinking.svg keep the feet and bulb
// planted while the head turns between them.
function ThinkingBody() {
  return (
    <>
      <g opacity=".17">
        <ellipse
          cx="210"
          cy="393"
          rx="142"
          ry="10"
          fill="#ab5719"
          stroke="#101344"
          strokeWidth="0"
        />
      </g>
      <g transform="translate(53 65) rotate(0) scale(0.93 0.93)">
        <path
          d="M130 211L106 315M167 215L193 312M218 161Q264 201 293 115"
          fill="none"
          stroke="#101344"
          strokeWidth="25"
        />
        <path
          d="M130 211L106 315M167 215L193 312M218 161Q264 201 293 115"
          fill="none"
          stroke="#FFF6E5"
          strokeWidth="6"
        />
        <g transform="translate(89 345) rotate(-4) scale(-0.9 1)">
          <path
            d="M-31 -29Q-35 -41 -20 -42L5 -42Q16 -40 11 -26C41 -33 67 -5 64 13Q63 27 -49 21C-61 19 -56 -15 -31 -29Z"
            fill="#F23824"
            stroke="#101344"
            strokeWidth="8"
          />
          <path
            d="M-30 -31Q-10 -25 10 -30L12 -39Q-11 -34 -26 -40Z"
            fill="#FFF6E5"
            stroke="#101344"
            strokeWidth="3"
          />
          <path
            d="M-54 1Q0 13 64 4L64 13Q62 28 -49 21Q-56 21 -54 1Z"
            fill="#FFF6E5"
            stroke="#101344"
            strokeWidth="5"
          />
          <path
            d="M1 -17Q10 -28 26 -20L14 -16L7 -9Z"
            fill="#fff"
            stroke="#101344"
            strokeWidth="3"
          />
        </g>
        <g transform="translate(207 344) rotate(3) scale(0.9 1)">
          <path
            d="M-31 -29Q-35 -41 -20 -42L5 -42Q16 -40 11 -26C41 -33 67 -5 64 13Q63 27 -49 21C-61 19 -56 -15 -31 -29Z"
            fill="#F23824"
            stroke="#101344"
            strokeWidth="8"
          />
          <path
            d="M-30 -31Q-10 -25 10 -30L12 -39Q-11 -34 -26 -40Z"
            fill="#FFF6E5"
            stroke="#101344"
            strokeWidth="3"
          />
          <path
            d="M-54 1Q0 13 64 4L64 13Q62 28 -49 21Q-56 21 -54 1Z"
            fill="#FFF6E5"
            stroke="#101344"
            strokeWidth="5"
          />
          <path
            d="M1 -17Q10 -28 26 -20L14 -16L7 -9Z"
            fill="#fff"
            stroke="#101344"
            strokeWidth="3"
          />
        </g>
      </g>
    </>
  );
}
function ThinkingHands() {
  return (
    <g transform="translate(53 65) scale(.93)">
      <path
        d="M101 158Q10 186 69 217"
        fill="none"
        stroke="#101344"
        strokeWidth="25"
      />
      <path
        d="M101 158Q10 186 69 217"
        fill="none"
        stroke="#FFF6E5"
        strokeWidth="6"
      />
      <g transform="translate(87 220) rotate(-65) scale(0.85 0.85)">
        <g transform="translate(0 -5) rotate(180) scale(1 1)">
          <path
            d="M-20 15C-33 17 -29 33 -19 35Q0 41 19 35C30 32 31 18 20 15Z"
            fill="#fff"
            stroke="#101344"
            strokeWidth="6"
          />
        </g>
        <path
          d="M-23 -20C-8 -31 20 -28 28 -11C39 11 30 24 21 22C17 32 6 34 0 28Q-15 34 -21 16C-40 12 -38 -8 -23 -20Z"
          fill="#fff"
          stroke="#101344"
          strokeWidth="7"
        />
        <path
          d="M-21 16Q-26 8 -21 1M0 28Q-7 21 -6 11M21 22Q20 11 14 5"
          fill="none"
          stroke="#101344"
          strokeWidth="4.5"
        />
      </g>
      <g transform="translate(291 110) rotate(4) scale(0.87 0.87)">
        <path
          d="M-20 15C-33 17 -29 33 -19 35Q0 41 19 35C30 32 31 18 20 15Z"
          fill="#fff"
          stroke="#101344"
          strokeWidth="6"
        />
        <path
          d="M-23 -15C-19 -28 -10 -65 6 -59Q20 -56 5 -26Q18 -28 22 -17C43 -13 32 14 15 19Q-8 26 -21 13Q-37 4 -23 -15Z"
          fill="#fff"
          stroke="#101344"
          strokeWidth="7"
        />
        <path
          d="M-23 -15C-13 -23 7 -16 6 -6Q4 3 -8 -1M5 -26L0 -15M22 -17Q21 -6 12 -3M22 0Q15 10 3 7"
          fill="none"
          stroke="#101344"
          strokeWidth="4.5"
        />
      </g>
      <g className={w.bulb}>
        <g transform="translate(297 -4) rotate(0) scale(1 1)">
          <ellipse
            cx="0"
            cy="0"
            rx="28"
            ry="27"
            fill="#FFD514"
            stroke="#101344"
            strokeWidth="0"
          />
          <path
            d="M-12 30C-12 20 -30 16 -28 -3C-26 -36 26 -37 28 -3Q29 12 12 30Z"
            fill="#FFD514"
            stroke="#ff8117"
            strokeWidth="6"
          />
          <path
            d="M-5 30C-4 27 -21 -10 -1 4Q19 -10 6 30"
            fill="none"
            stroke="#F23824"
            strokeWidth="4"
          />
          <path
            d="M-15 30H15L12 47Q0 58 -12 47Z"
            fill="#fff"
            stroke="#101344"
            strokeWidth="5"
          />
          <path d="M-12 40H13" fill="none" stroke="#101344" strokeWidth="4" />
          <path
            d="M-41 -6L-56 -8M-30 -31L-37 -42M2 -44V-54M32 -31L42 -41M44 -6H56M42 17L52 23M-42 16L-50 21"
            fill="none"
            stroke="#FFD514"
            strokeWidth="9"
          />
        </g>
      </g>
    </g>
  );
}
