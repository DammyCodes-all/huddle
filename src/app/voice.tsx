"use client";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import s from "./room.module.css";

export function Voice({
  onActive,
  prompt,
  transcribe,
  apply,
  limit,
  disabled,
}: {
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
        const blob = new Blob(chunks);
        if (!blob.size || blob.size > 512000) {
          reset("Try a shorter recording or type instead.");
          return;
        }
        clip.current = blob;
        setPhase("ready");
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
