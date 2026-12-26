"use client";
import { useRef, useEffect, type ReactNode } from "react";
import { WelcomeIcon } from "./welcome-icon";
import w from "./welcome.module.css";

export type Entry = "welcome" | "discover" | "idea" | "join";
const headings = {
  discover: "Let’s plan a day out.",
  idea: "What’s your idea?",
  join: "Join your friends.",
};

export type WelcomeArt = Record<
  "logo" | "games" | "welcome" | "dinner" | "thinking" | "sol",
  string
>;
export function Welcome({
  art,
  step,
  choose,
  pending,
  children,
}: {
  art: WelcomeArt;
  step: Entry;
  choose: (step: Entry) => void;
  pending: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const guide = useRef<HTMLHeadingElement>(null);
  const mascot = useRef<HTMLImageElement>(null);
  const pause = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pause.current), [step]);

  function reactToTyping() {
    const sol = mascot.current;
    if (!sol) return;
    sol.dataset.typing = "";
    window.clearTimeout(pause.current);
    pause.current = window.setTimeout(() => {
      delete sol.dataset.typing;
    }, 420);
  }

  function jump(target: HTMLHeadingElement | null) {
    target?.focus({ preventScroll: true });
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches
      ? "instant"
      : "smooth";
    if (target === heading.current) window.scrollTo({ top: 0, behavior });
    else target?.scrollIntoView({ behavior, block: "start" });
  }
  const home = step === "welcome";
  useEffect(() => {
    if (!home || !guide.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            entry.target.classList.add(w.arrived!);
            observer.unobserve(entry.target);
          }
      },
      { threshold: 0.25 },
    );
    guide.current.parentElement
      ?.querySelectorAll("li")
      .forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, [home]);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current !== step) {
      previous.current = step;
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [step]);

  return (
    <main className={w.welcome}>
      <div className={w.first}>
        <header className={w.header}>
          <img src={art.logo} alt="Huddle" width="120" height="63" />
          {home ? (
            <button onClick={() => choose("join")}>
              <WelcomeIcon name="join" />
              Join a room
            </button>
          ) : (
            <button disabled={pending} onClick={() => choose("welcome")}>
              <WelcomeIcon name="back" />
              Back to home
            </button>
          )}
        </header>
        <div
          className={home ? w.scene : w.setup}
          key={step}
          onInput={home ? undefined : reactToTyping}
        >
          {home ? (
            <>
              <div className={w.art} aria-hidden="true">
                <img className={w.games} src={art.games} alt="" />
                <img className={w.sol} src={art.welcome} alt="" />
                <img className={w.dinner} src={art.dinner} alt="" />
              </div>
              <div className={w.copy}>
                <h1 tabIndex={-1} ref={heading}>
                  Outside,
                  <br />
                  <em>together.</em>
                </h1>
                <p>
                  Bring your favourite people together and let Sol find
                  something everyone can enjoy, whatever the budget or schedule.
                </p>
                <div className={w.actions}>
                  <button
                    className={w.primary}
                    onClick={() => choose("discover")}
                  >
                    <WelcomeIcon name="plan" />
                    Plan something for us
                  </button>
                  <button
                    className={w.secondary}
                    onClick={() => choose("idea")}
                  >
                    <WelcomeIcon name="idea" />I have something in mind
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className={w.guide}>
                <img
                  ref={mascot}
                  width="88"
                  height="88"
                  src={step === "idea" ? art.thinking : art.sol}
                  alt="Sol"
                />
                <h1 tabIndex={-1} ref={heading}>
                  {headings[step]}
                </h1>
                <p>
                  {step === "join"
                    ? "Use a name your friends know."
                    : step === "idea"
                      ? "Your idea becomes the room title."
                      : "Pick a city and a day for your outing."}
                </p>
              </div>
              {children}
            </>
          )}
        </div>
        {home && (
          <button className={w.how} onClick={() => jump(guide.current)}>
            <WelcomeIcon name="info" />
            How it works
          </button>
        )}
      </div>
      {home && (
        <>
          <section className={w.steps} aria-labelledby="how-title">
            <h2 id="how-title" tabIndex={-1} ref={guide}>
              How it works
            </h2>
            <ol>
              {[
                [
                  "waiting",
                  "Gather your people.",
                  "Pick a day and city, then share your room link with friends.",
                ],
                [
                  "listening",
                  "Tell Sol what works.",
                  "Everyone shares their availability and budget privately, including the ride home.",
                ],
                [
                  "celebrating",
                  "Get outside.",
                  "Sol suggests outings that fit. Choose together, then decide for yourself if you’re going.",
                ],
              ].map(([pose, title, body], i) => (
                <li key={pose}>
                  <div className={w.picture}>
                    <img
                      loading="lazy"
                      src={"/brand/sol-" + pose + ".svg"}
                      alt=""
                      width="154"
                      height="154"
                    />
                    <span aria-hidden="true">{i + 1}</span>
                  </div>
                  <div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <footer>
            <img src="/brand/wordmark.svg" width="94" alt="Huddle" />
            <button onClick={() => jump(heading.current)}>
              Back to top
              <WelcomeIcon name="up" />
            </button>
          </footer>
        </>
      )}
    </main>
  );
}
