"use client";
import { Opening, Progress } from "../progress";
import { Frame } from "../check-in";
import { useEffect, useState } from "react";

export default function Recover() {
  const [opening, setOpening] = useState(false);
  const [ready, setReady] = useState(false);
  const [link, setLink] = useState<{ roomId: string; token: string }>();
  const [status, setStatus] = useState(
    "Open the private recovery link from your original device.",
  );
  const [pending, setPending] = useState(false);
  useEffect(() => {
    setReady(true);
    const hash = location.hash;
    if (!hash) return;
    history.replaceState(null, "", location.pathname);
    const [, roomId, token] =
      /^#([a-z0-9]{16,64})\.([a-f0-9]{64})$/.exec(hash) ?? [];
    if (!roomId || !token) {
      setStatus(
        "This link is incomplete. Ask for a new one on your original device.",
      );
      return;
    }
    setLink({ roomId, token });
    setStatus(
      "Only continue if you requested this link. Moving your session signs the other device out of this room.",
    );
  }, []);
  async function move() {
    if (!link || pending) return;
    setPending(true);
    try {
      const result = await fetch("/api/guest", {
        signal: AbortSignal.timeout(12000),
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "recover", ...link }),
      });
      if (result.status === 409) {
        setStatus(
          "This browser already has a session for this room. Open your private link in a different browser.",
        );
        setLink(undefined);
        return;
      }
      if (result.ok) {
        setOpening(true);
        location.replace("/#room=" + link.roomId);
        return;
      }
      if (result.status >= 500) throw new Error();
      setStatus(
        "This link has expired or was already used. Create a new one on your original device.",
      );
      setLink(undefined);
    } catch {
      setStatus(
        "Couldn’t verify the transfer. Check your connection before trying again.",
      );
    } finally {
      setPending(false);
    }
  }
  if (opening) return <Opening />;
  if (!ready) return <Opening label="Checking your link…" />;
  return (
    <Frame page={link ? "transfer" : "expired"}>
      <h2>{link ? "Move to this device?" : "Resume your Huddle"}</h2>
      <p role="status">{status}</p>
      {link && (
        <button
          className="primary"
          disabled={pending}
          aria-busy={pending || undefined}
          onClick={move}
        >
          {pending ? <Progress>Moving…</Progress> : "Move my place here"}
        </button>
      )}
      <button
        className="text"
        disabled={pending}
        onClick={() => location.replace("/")}
      >
        {link ? "Cancel" : "Back home"}
      </button>
    </Frame>
  );
}
