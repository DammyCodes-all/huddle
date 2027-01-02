"use client";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { sendIcon } from "./conversation-art";
import { Spinner } from "./progress";
import s from "./room.module.css";

export function Voice({
  onClip,
  compact = false,
  onActive,
  prompt,
  transcribe,
  apply,
  limit,
  disabled,
}: {
  onClip?: (clip: Blob) => void;
  compact?: boolean;
  onActive: (active: boolean) => void;
  prompt: string;
  transcribe: (audio: string) => Promise<string | null>;
  apply: (text: string) => void;
  limit: number;
  disabled: boolean;
}) {
  const [phase, setPhase] = useState<
    "idle" | "asking" | "recording" | "ready" | "sending" | "review"
  >("idle");
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const sendOnStop = useRef(false);
  const [seconds, setSeconds] = useState(0);
  const meter = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!compact || phase !== "recording") return;
    const stream = recorder.current?.stream;
    const start = Date.now();
    const ticker = setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    let context: AudioContext | undefined;
    let frame = 0;
    try {
      if (stream && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        context = new AudioContext();
        const analyser = context.createAnalyser();
        context.createMediaStreamSource(stream).connect(analyser);
        const values = new Uint8Array(analyser.frequencyBinCount);
        const draw = () => {
          analyser.getByteFrequencyData(values);
          meter.current
            ?.querySelectorAll("i")
            .forEach(
              (bar, i) =>
                (bar.style.transform =
                  "scaleY(" + (0.1 + values[i * 3]! / 280) + ")"),
            );
          frame = requestAnimationFrame(draw);
        };
        draw();
      }
    } catch {
      /* The recorder can run without a visual meter. */
    }
    return () => {
      clearInterval(ticker);
      cancelAnimationFrame(frame);
      void context?.close().catch(() => {});
    };
  }, [compact, phase]);
  const generation = useRef(0);
  const clip = useRef<Blob | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);
  function stopSpeech() {
    if (speech.current) {
      speech.current = null;
      window.speechSynthesis.cancel();
    }
  }
  function release() {
    generation.current++;
    sendOnStop.current = false;
    clearTimeout(timer.current);
    const r = recorder.current;
    recorder.current = null;
    if (r && r.state !== "inactive") r.stop();
    r?.stream.getTracks().forEach((track) => track.stop());
    clip.current = null;
    stopSpeech();
  }
  function reset(message = "") {
    release();
    setSpeaking(false);
    setError(message);
    setText("");
    setPhase("idle");
  }
  const active = phase !== "idle";
  useLayoutEffect(() => {
    if (!active) return;
    onActive(true);
    return () => onActive(false);
  }, [active, onActive]);
  useEffect(() => {
    if (disabled) reset();
  }, [disabled]);
  useEffect(() => {
    function hide() {
      if (document.hidden && (active || speech.current))
        reset("Voice closed for privacy. You can type or use the form.");
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
    };
  }, [active]);
  useEffect(() => release, []);
  async function record() {
    reset();
    const id = generation.current;
    setSeconds(0);
    setPhase("asking");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      recorder.current = r;
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => {
        if (id === generation.current) chunks.push(e.data);
      };
      r.onerror = () => {
        if (id === generation.current)
          reset("Recording failed. You can type instead.");
      };
      r.onstop = () => {
        if (id !== generation.current) return;
        clearTimeout(timer.current);
        r.stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: r.mimeType });
        if (!blob.size || blob.size > 512000) {
          reset("Try a shorter recording or type instead.");
          return;
        }
        clip.current = blob;
        if (sendOnStop.current) void upload();
        else setPhase("ready");
      };
      r.start();
      timer.current = window.setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 20000);
      setPhase("recording");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (id === generation.current)
        reset("Microphone unavailable. You can type or use the form.");
    }
  }
  async function upload() {
    const id = generation.current;
    const audio = clip.current;
    if (!audio) return;
    clip.current = null;
    setPhase("sending");
    try {
      const encoded = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]!);
        reader.onerror = reject;
        reader.readAsDataURL(audio);
      });
      if (id !== generation.current) return;
      const result = await transcribe(encoded);
      if (id !== generation.current) return;
      if (!result) throw new Error();
      if (compact) {
        onClip?.(audio);
        apply(result);
        reset();
        return;
      }
      setText(result);
      setPhase("review");
    } catch {
      if (id === generation.current)
        reset(
          "No transcript available. Type, use the form or try again later.",
        );
    }
  }
  function play() {
    if (speaking) {
      stopSpeech();
      setSpeaking(false);
      return;
    }
    const engine = window.speechSynthesis;
    const voice = engine
      ?.getVoices()
      .find((v) => v.localService && /^en/i.test(v.lang));
    if (!voice) {
      setError(
        "No local English voice available. You can read the question above.",
      );
      return;
    }
    const line = new SpeechSynthesisUtterance(prompt);
    line.voice = voice;
    line.rate = 0.94;
    speech.current = line;
    line.onend = line.onerror = () => {
      if (speech.current === line) {
        speech.current = null;
        setSpeaking(false);
      }
    };
    setSpeaking(true);
    engine.speak(line);
  }
  if (compact)
    return (
      <>
        {!active ? (
          <button
            type="button"
            className="voice"
            aria-label="Dictate reply"
            disabled={disabled}
            onClick={record}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <rect x="8" y="2" width="8" height="13" rx="4" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
            </svg>
          </button>
        ) : (
          <>
            <div className="recording">
              <button
                type="button"
                className="cancel"
                aria-label="Cancel dictation"
                onClick={() => reset()}
              >
                ×
              </button>
              <div className="meter" ref={meter} aria-hidden="true">
                {Array.from({ length: 24 }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
              <time>0:{String(seconds).padStart(2, "0")}</time>
              <button
                type="button"
                className="send finish"
                aria-label={
                  phase === "sending"
                    ? "Transcribing…"
                    : "Send audio to AssemblyAI"
                }
                aria-busy={phase === "sending" || undefined}
                disabled={disabled || !["ready", "recording"].includes(phase)}
                onClick={() => {
                  if (phase === "ready") void upload();
                  else if (recorder.current?.state === "recording") {
                    sendOnStop.current = true;
                    recorder.current.stop();
                  }
                }}
              >
                {phase === "sending" ? <Spinner /> : sendIcon}
              </button>
            </div>
            <div className="note" role="status">
              {phase === "asking"
                ? "Waiting for microphone permission…"
                : phase === "sending"
                  ? "Transcribing…"
                  : (phase === "ready"
                      ? "Recording stopped. "
                      : "Listening · 20s max. ") +
                    "Send shares audio with AssemblyAI, which may retain it. Use synthetic examples only."}
            </div>
          </>
        )}
        {error && (
          <div className="voice-error" role="alert">
            {error}
          </div>
        )}
      </>
    );
  return (
    <div>
      {phase === "idle" && (
        <>
          <button
            type="button"
            className={s.text}
            disabled={disabled}
            onClick={record}
          >
            Record privately · 20s max
          </button>
          <button
            type="button"
            className={s.text}
            disabled={disabled}
            onClick={play}
          >
            {speaking ? "Stop playback" : "Hear question aloud"}
          </button>
        </>
      )}
      <div role="status">
        {error ||
          (phase === "asking"
            ? "Waiting for microphone permission…"
            : phase === "recording"
              ? "Recording on this device…"
              : phase === "sending"
                ? "Transcribing…"
                : "")}
      </div>
      {phase === "recording" && (
        <button
          type="button"
          className={s.text}
          onClick={() => {
            if (recorder.current?.state === "recording")
              recorder.current.stop();
          }}
        >
          Stop recording
        </button>
      )}
      {phase === "ready" && (
        <>
          <p>
            Only send a synthetic example. AssemblyAI will process your audio
            and may retain it. Leave out names and addresses. You can edit the
            transcript before using it.
          </p>
          <button
            type="button"
            className={s.text}
            disabled={disabled}
            onClick={upload}
          >
            Send audio to AssemblyAI
          </button>
        </>
      )}
      {phase === "review" && (
        <>
          <label>
            Check names and amounts
            <textarea value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {text.trim().length > limit && <p>Shorten to {limit} characters.</p>}
          <button
            type="button"
            className={s.text}
            disabled={disabled || !text.trim() || text.trim().length > limit}
            onClick={() => {
              apply(text.trim());
              reset();
            }}
          >
            Replace answer with this text
          </button>
        </>
      )}
      {phase !== "idle" && (
        <button type="button" className={s.text} onClick={() => reset()}>
          {phase === "sending" ? "Dismiss pending result" : "Discard"}
        </button>
      )}
    </div>
  );
}
