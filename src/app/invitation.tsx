import { SolPose } from "./sol-pose";
import { useEffect, useRef, useState } from "react";
import { celebrate } from "./confetti";
import s from "./invitation.module.css";

const message =
  "Let’s plan a day out! Join my Huddle and tell Sol what works for you.";
export function whatsapp(link: string) {
  return "https://wa.me/?text=" + encodeURIComponent(message + "\n\n" + link);
}

export function Invitation({
  link,
  notice,
  enter,
}: {
  link?: string;
  notice: string;
  enter: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const sol = useRef<HTMLImageElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
    const image = sol.current!;
    const overlay = layer.current!;
    let cleanup: (() => void) | undefined;
    const start = () => {
      cleanup = celebrate(overlay, image);
    };
    if (image.complete && image.naturalWidth) start();
    else image.addEventListener("load", start, { once: true });
    return () => {
      image.removeEventListener("load", start);
      cleanup?.();
    };
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    if (manual) field.current?.focus();
  }, [manual]);
  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setManual(false);
      setCopied(true);
    } catch {
      setCopied(false);
      setManual(true);
      field.current?.select();
    }
  }
  return (
    <div className={s.screen}>
      <div aria-hidden="true" className={s.confetti} ref={layer} />

      <header>
        <img src="/brand/peekaboo.svg" alt="Huddle" width="128" height="67" />
      </header>
      <main>
        <div className={s.intro}>
          <SolPose
            pose="celebrating"
            className={s.sol}
            ref={sol}
            src="/brand/sol-celebrating.svg?created"
            width="248"
            height="248"
          />
          <h1 tabIndex={-1} ref={heading}>
            Your room’s <em>ready!</em>
          </h1>
          <p>Friends can join now and reply later.</p>
        </div>
        <section data-arrive="" aria-labelledby="invite-title">
          <h2 id="invite-title">Invite your friends</h2>
          {link ? (
            <>
              <div className={s.postcard}>
                <div className={s.postmark}>
                  <span>Message preview</span>
                  <svg viewBox="0 0 112 72" aria-hidden="true">
                    <g transform="rotate(10 78 35)">
                      <path
                        d="M54 6H102V63H54Z"
                        fill="#fffdf7"
                        stroke="#101344"
                        strokeWidth="4"
                        strokeDasharray="3 3"
                      />
                      <rect
                        x="58"
                        y="10"
                        width="40"
                        height="49"
                        rx="2"
                        fill="#092bd5"
                      />
                      <image
                        href="/brand/sol.svg"
                        x="60"
                        y="13"
                        width="36"
                        height="36"
                      />
                      <path
                        d="M67 53H89"
                        stroke="#fff6e5"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                    </g>
                    <g
                      fill="none"
                      stroke="#101344"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    >
                      <path id="wave" d="M5 27q10-6 20 0t20 0t20 0" />
                      <use href="#wave" y="7" />
                      <use href="#wave" y="14" />
                    </g>
                  </svg>
                </div>
                <p>{message}</p>
                <div className={s.address}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M10 13a5 5 0 0 0 7 .2l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.2l-3 3a5 5 0 0 0 7 7l2-2" />
                  </svg>
                  <span dir="ltr">{new URL(link).host}/…</span>
                </div>
              </div>
              <a
                className={s.primary}
                href={whatsapp(link)}
                target="_blank"
                rel="noreferrer"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3.8 17A10 10 0 1 1 7 20.7L2 22Z" />
                  <path
                    fill="currentColor"
                    stroke="none"
                    d="M7.1 7.1Q8 5.9 9.1 6.4l1.4 3.2-1.2 1.5q1.1 2.6 4 3.7l1.3-1.6 3.2 1.5Q18 18 14.8 17.8 8.7 16.4 6.6 10q-.6-1.5.5-2.9Z"
                  />
                </svg>
                Share on WhatsApp
              </a>
              <button onClick={copy}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="8" y="8" width="13" height="13" rx="4" />
                  <path d="M16 5V4a2 2 0 0 0-2-2H7a5 5 0 0 0-5 5v7a2 2 0 0 0 2 2h1" />
                </svg>
                <span aria-live="polite" data-copied={copied}>
                  {copied ? "Link copied" : "Copy link"}
                </span>
              </button>
              {manual && (
                <label className={s.manual}>
                  Copy this link manually
                  <input
                    ref={field}
                    value={link}
                    readOnly
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </label>
              )}
            </>
          ) : (
            <p role="status">{notice}</p>
          )}
          <button className={s.plain} onClick={enter}>
            Go to room
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 12h17m-7-7 7 7-7 7" />
            </svg>
          </button>
        </section>
      </main>
    </div>
  );
}
