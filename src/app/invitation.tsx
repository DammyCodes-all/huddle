import { SolPose } from "./sol-pose";
import { useEffect, useRef } from "react";
import { celebrate } from "./confetti";
import s from "./invitation.module.css";

import { message, ShareActions } from "./share-actions";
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
              <ShareActions
                link={link}
                linkOnly
                rowClassName={s.subActions}
                rowAction={
                  <button onClick={enter}>
                    Go to room
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3 12h17m-7-7 7 7-7 7" />
                    </svg>
                  </button>
                }
                primary={s.primary}
                fallback={s.manual}
              />
            </>
          ) : (
            <p role="status">{notice}</p>
          )}
          {!link && (
            <button className={s.plain} onClick={enter}>
              Go to room
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 12h17m-7-7 7 7-7 7" />
              </svg>
            </button>
          )}
        </section>
      </main>
    </div>
  );
}
