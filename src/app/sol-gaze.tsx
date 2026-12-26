import { useEffect, useId, useRef } from "react";
import w from "./welcome.module.css";

// Each pose uses the eye coordinates and face tilt of its original brand SVG.
export function SolGaze({ src, thinking }: { src: string; thinking: boolean }) {
  const clip = useId();
  const eyes = useRef<SVGGElement>(null);
  useEffect(() => {
    const sockets = eyes.current;
    const setup = sockets?.closest("main");
    if (!sockets || !setup) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const look = () => {
      const field = document.activeElement;
      const matrix = sockets.getScreenCTM();
      if (
        motion.matches ||
        !matrix ||
        !(field instanceof HTMLInputElement) ||
        !setup.contains(field)
      ) {
        sockets.style.removeProperty("--look");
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
      // Map the screen target back into the rotated face's coordinate system.
      const target = new DOMPoint(x, y).matrixTransform(matrix.inverse());
      const distance = Math.hypot(target.x, target.y) || 1;
      sockets.style.setProperty(
        "--look",
        "translate(" +
          (11 * target.x) / distance +
          "px," +
          (8 * target.y) / distance +
          "px)",
      );
    };
    let frame = 0;
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(look);
    }
    const events = ["focusin", "focusout", "input", "select", "keyup"];
    for (const event of events) setup.addEventListener(event, schedule);
    window.addEventListener("resize", schedule);
    motion.addEventListener("change", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(setup);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const event of events) setup.removeEventListener(event, schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, []);
  const socket = thinking
    ? "M-20 -12Q0 -16 20 -12C20 25 -22 25 -20 -12Z"
    : "M-20 -11Q0 -13 20 -11C20 20 -20 20 -20 -11Z";
  return (
    <svg
      className={w.mascot}
      width="88"
      height="88"
      viewBox={thinking ? "0 0 420 420" : "0 0 200 200"}
      role="img"
      aria-label="Sol"
    >
      <image href={src} width="100%" height="100%" />
      <defs>
        <clipPath id={clip}>
          <path d={socket} />
        </clipPath>
      </defs>
      <g
        ref={eyes}
        transform={
          thinking
            ? "translate(53 65) scale(.93) translate(162 101) rotate(-16) scale(1.4) translate(0 12)"
            : "rotate(-20 100 100) translate(100 91)"
        }
      >
        {[-20, 20].map((x) => (
          <g key={x} transform={"translate(" + x + " 0)"}>
            <g clipPath={"url(#" + clip + ")"}>
              <path fill="white" d={socket} />
              <ellipse className={w.pupil} rx="9.5" ry="10.5" fill="#101344" />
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
    </svg>
  );
}
