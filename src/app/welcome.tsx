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

export function Welcome({
  step,
  choose,
  pending,
  children,
}: {
  step: Entry;
  choose: (step: Entry) => void;
  pending: boolean;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const guide = useRef<HTMLHeadingElement>(null);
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
          <img src="/brand/peekaboo.svg" alt="Huddle" width="120" height="63" />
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
        <div className={home ? w.scene : w.setup} key={step}>
          {home ? (
            <>
              <div className={w.art} aria-hidden="true">
                <img
                  className={w.games}
                  src="/brand/activity-games.svg"
                  alt=""
                />
                <img className={w.sol} src="/brand/sol-welcome.svg" alt="" />
                <img
                  className={w.dinner}
                  src="/brand/activity-dinner.svg"
                  alt=""
                />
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
                  width="88"
                  height="88"
                  src={
                    step === "idea"
                      ? "/brand/sol-thinking.svg"
                      : "/brand/sol.svg"
                  }
                  alt="Sol"
                />
                <h1 tabIndex={-1} ref={heading}>
                  {headings[step]}
                </h1>
                <p>
                  {step === "join"
                    ? "Your friends will see your name. You can answer now or come back later."
                    : step === "idea"
                      ? "Share a short idea as the room title. Leave out names and personal details."
                      : "Pick a city and a day. Share the link, then I’ll ask everyone what works for them."}
                </p>
                <p>
                  Only you can see your answers to Sol, including your budget.
                  Friends in small groups may still guess who said what.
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
