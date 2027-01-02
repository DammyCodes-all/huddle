"use client";

import { useEffect, useState, type ReactNode } from "react";
import s from "./progress.module.css";

export type PendingAction = { key: string; label: string };

export function Spinner() {
  return <span aria-hidden="true" className={s.spinner} />;
}

export function Progress({ children }: { children: ReactNode }) {
  return (
    <span className={s.progress} role="status">
      <Spinner />
      {children}
    </span>
  );
}

export function Opening({
  label = "Opening your room…",
  error,
}: {
  label?: string;
  error?: string;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (error) return;
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, [error]);
  return (
    <main className={s.opening}>
      <div>
        <div className={s.sol} aria-hidden="true" />
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <div role="status">
            {label}
            <span className={s.dots} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        )}
        {(slow || error) && (
          <div className={s.help}>
            {!error && (
              <p>
                This is taking longer than usual. Check your connection or try
                again.
              </p>
            )}
            <button onClick={() => location.reload()}>Try again</button>
            <a href="/">Back home</a>
          </div>
        )}
      </div>
    </main>
  );
}

export function RoomNotice({
  title,
  children,
  retry,
  updates,
}: {
  title: string;
  children: ReactNode;
  retry?: string;
  updates?: ReactNode;
}) {
  return (
    <main className={s.opening}>
      <div>
        <div className={s.sol} aria-hidden="true" />
        {updates && (
          <div className={"decision-room " + s.updates}>{updates}</div>
        )}
        <div role="status">{title}</div>
        <div className={s.help}>
          <p>{children}</p>
          {retry && <button onClick={() => location.reload()}>{retry}</button>}
          <a href="/">Back home</a>
        </div>
      </div>
    </main>
  );
}

// The server cannot see URL fragments. Set only a boolean before first paint,
// so a room link never flashes the welcome controls while JS downloads.
export function FirstPaint({
  children,
  pending,
  error,
}: {
  children?: ReactNode;
  pending?: boolean;
  error?: string;
}) {
  const [initial, setInitial] = useState(true);
  useEffect(() => setInitial(false), []);
  return (
    <>
      {(initial || pending) && (
        <>
          <script
            suppressHydrationWarning
            dangerouslySetInnerHTML={{
              __html:
                'if(location.hash.startsWith("#room=")) document.currentScript.dataset.room=""',
            }}
          />
          <div className={pending ? undefined : s.boot}>
            <Opening error={error} />
          </div>
        </>
      )}
      <div className={s.home}>{children}</div>
    </>
  );
}
