"use client";
import { useRef, useEffect, type ReactNode } from "react";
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
  const help = useRef<HTMLDialogElement>(null);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current !== step) {
      previous.current = step;
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [step]);
  const home = step === "welcome";
  return (
    <main className={w.welcome}>
      <header className={w.header}>
        <img src="/brand/peekaboo.svg" alt="Huddle" width="120" height="63" />
        {home ? (
          <button onClick={() => choose("join")}>Join a room</button>
        ) : (
          <button disabled={pending} onClick={() => choose("welcome")}>
            Back to home
          </button>
        )}
      </header>
      <div className={home ? w.scene : w.setup} key={step}>
        {home ? (
          <>
            <div className={w.art} aria-hidden="true">
              <img className={w.games} src="/brand/activity-games.svg" alt="" />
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
                Bring your favourite people together and let Sol find something
                everyone can enjoy, whatever the budget or schedule.
              </p>
              <div className={w.actions}>
                <button
                  className={w.primary}
                  onClick={() => choose("discover")}
                >
                  Plan something for us
                </button>
                <button className={w.secondary} onClick={() => choose("idea")}>
                  I have something in mind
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
                  step === "idea" ? "/brand/sol-thinking.svg" : "/brand/sol.svg"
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
      <footer>
        <button onClick={() => help.current?.showModal()}>How it works</button>
      </footer>
      <dialog className={w.dialog} ref={help} aria-labelledby="help-title">
        <img src="/brand/sol-listening.svg" alt="" width="96" height="96" />
        <h2 id="help-title">Hi, I’m Sol!</h2>
        <p>
          Choose a day and city, then send your friends a room link. You can
          start with an idea or leave the activity open.
        </p>
        <p>
          Everyone answers privately. I’ll look for options that fit your group,
          including the ride home.
        </p>
        <p>
          Your name and the room title are shared. Your budget stays private.
          Replying doesn’t commit you to going.
        </p>
        <button className={w.primary} onClick={() => help.current?.close()}>
          Got it
        </button>
      </dialog>
    </main>
  );
}
