import { useState, useEffect, useRef, type ReactNode } from "react";
import { Spinner } from "./progress";
export const message =
  "Let’s plan a day out! Join my Huddle and tell Sol what works for you.";
export function inviteText(link: string) {
  return message + "\n\n" + link;
}
export function ShareActions({
  link,
  preview,
  primary = "primary",
  fallback = "fallback",
  linkOnly = false,
  rowAction,
  rowClassName,
}: {
  link: string;
  preview?: () => void;
  primary?: string;
  fallback?: string;
  linkOnly?: boolean;
  rowAction?: ReactNode;
  rowClassName?: string;
}) {
  const invite = inviteText(link);
  const copiedText = linkOnly ? link : invite;
  const label = (
    <>
      <Whatsapp /> Share on WhatsApp
    </>
  );

  const [status, set] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (status === "manual") {
      field.current?.focus();
      field.current?.select();
    }
    if (status === "copied") {
      const timer = setTimeout(() => set(""), 2400);
      return () => clearTimeout(timer);
    }
  }, [status]);
  async function copy() {
    set("copying");
    try {
      await navigator.clipboard.writeText(copiedText);
      set("copied");
    } catch {
      set("manual");
    }
  }
  const copyButton = (
    <button
      className="copyInvite"
      disabled={status === "copying"}
      aria-busy={status === "copying" || undefined}
      onClick={copy}
      title={linkOnly ? "Copy the room link" : "Copy the message and room link"}
    >
      {status === "copying" ? (
        <Spinner />
      ) : (
        <svg
          width="21"
          height="21"
          viewBox="0 0 24 24"
          aria-hidden="true"
          stroke="currentColor"
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <rect x="8" y="8" width="13" height="13" rx="4" />
          <path d="M16 5V4a2 2 0 0 0-2-2H7a5 5 0 0 0-5 5v7a2 2 0 0 0 2 2h1" />
        </svg>
      )}
      <span aria-live="polite" data-copied={status === "copied"}>
        {status === "copying"
          ? "Copying…"
          : status === "copied"
            ? linkOnly
              ? "Link copied"
              : "Invite copied"
            : linkOnly
              ? "Copy link"
              : "Copy invite"}
      </span>
    </button>
  );
  return (
    <>
      {preview ? (
        <button className={primary} onClick={preview}>
          {label}
        </button>
      ) : (
        <a
          className={primary}
          href={"https://wa.me/?text=" + encodeURIComponent(invite)}
          target="_blank"
          rel="noreferrer"
        >
          {label}
        </a>
      )}
      {rowAction ? (
        <div className={rowClassName}>
          {copyButton}
          {rowAction}
        </div>
      ) : (
        copyButton
      )}
      {status === "manual" && (
        <label className={fallback}>
          {linkOnly ? "Copy the link" : "Copy the message and link"}
          <textarea
            ref={field}
            readOnly
            rows={5}
            value={copiedText}
            onFocus={(e) => e.target.select()}
          />
        </label>
      )}
    </>
  );
}
export function Whatsapp() {
  return (
    <svg
      width="23"
      height="23"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M3.8 17A10 10 0 1 1 7 20.7L2 22Z" />
      <path
        fill="currentColor"
        stroke="none"
        d="M7.1 7.1Q8 5.9 9.1 6.4l1.4 3.2-1.2 1.5q1.1 2.6 4 3.7l1.3-1.6 3.2 1.5Q18 18 14.8 17.8 8.7 16.4 6.6 10q-.6-1.5.5-2.9Z"
      />
    </svg>
  );
}
