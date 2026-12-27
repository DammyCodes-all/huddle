const panel = get(".recording"),
  finish = get(".finish"),
  mic = get(".voice");
let session;

function release(s) {
  clearInterval(s.timer);
  cancelAnimationFrame(s.frame);
  s.stream?.getTracks().forEach((t) => t.stop());
  s.audio?.close().catch(() => {});
  s.audio = null;
}
function endVoice(s, message) {
  if (session !== s) return;
  session = null;
  s.controller.abort();
  release(s);
  panel.hidden = true;
  form.hidden = false;
  choices.hidden = false;
  note.textContent = message;
  input.oninput();
  // Leave the mobile keyboard closed until the speaker taps the transcript.
  (input.value ? form.querySelector(".send") : mic).focus({
    preventScroll: true,
  });
}
async function transcribe(s) {
  if (session !== s) return;
  try {
    const encoded = await new Blob(s.parts).arrayBuffer();
    const context = new OfflineAudioContext(1, 1, 16000);
    const buffer = await context.decodeAudioData(encoded);
    const samples = buffer.getChannelData(0).subarray(0, 320000);
    const pcm = Int16Array.from(
      samples,
      (x) => Math.max(-1, Math.min(x, 1)) * 32767,
    );
    if (session !== s) return;
    const response = await fetch("/transcribe", {
      method: "POST",
      body: pcm,
      headers: { "Content-Type": "audio/pcm", "X-Question": current },
      signal: AbortSignal.any([
        s.controller.signal,
        AbortSignal.timeout(35000),
      ]),
    });
    if (response.status === 422)
      return endVoice(s, "I couldn’t hear that. Try again or type your reply.");
    if (!response.ok) throw Error();
    const { text } = await response.json();
    if (session !== s) return;
    input.value = [input.value.trim(), text].filter(Boolean).join(" ");
    endVoice(s, "Check the transcript and edit anything before sending.");
    signal.dataset.state = "reply";
  } catch {
    endVoice(s, "Couldn’t transcribe. Try the mic again or type your reply.");
  }
}
finish.onclick = () => {
  const s = session;
  if (!s || finish.disabled) return;
  finish.disabled = true;
  if (s.recorder.state === "recording") s.recorder.stop();
  release(s);
  signal.dataset.state = "thinking";
  note.textContent = "Transcribing on your preview server…";
  finish.setAttribute("aria-busy", "true");
  transcribeAfterStop(s);
};
async function transcribeAfterStop(s) {
  await s.stopped;
  await transcribe(s);
}
function cancelVoice() {
  if (session) endVoice(session, disclaimer);
}
get(".cancel").onclick = cancelVoice;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) cancelVoice();
});
window.addEventListener("pagehide", cancelVoice);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") cancelVoice();
});

mic.onclick = async () => {
  if (session) return;
  if (
    !navigator.mediaDevices?.getUserMedia ||
    !window.MediaRecorder ||
    location.protocol === "file:"
  ) {
    note.textContent =
      "Open the HTTPS preview in a browser with microphone access, or type here.";
    return;
  }
  const s = (session = { controller: new AbortController(), parts: [] });
  choices.hidden = form.hidden = true;
  panel.hidden = false;
  finish.disabled = true;
  finish.removeAttribute("aria-busy");
  get("time").textContent = "0:00";
  note.textContent =
    "Allow microphone access to dictate. Tap send to share audio with this preview server.";
  get(".cancel").focus();
  try {
    s.audio = new AudioContext();
    await s.audio.resume();
    if (session !== s) return;
    s.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (session !== s) {
      release(s);
      return;
    }
    const analyser = s.audio.createAnalyser();
    s.audio.createMediaStreamSource(s.stream).connect(analyser);
    s.recorder = new MediaRecorder(s.stream);
    s.recorder.ondataavailable = (e) => s.parts.push(e.data);
    s.recorder.onerror = () =>
      endVoice(s, "Recording interrupted. Try again or type here.");
    s.stopped = new Promise((resolve) => (s.recorder.onstop = resolve));
    s.recorder.start();
    signal.dataset.state = "typing";
    note.textContent =
      "Listening · Tap send to turn your audio into text on this preview server.";
    const start = performance.now();
    const bars = panel.querySelectorAll("i"),
      data = new Uint8Array(analyser.frequencyBinCount);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    function draw() {
      if (session !== s || !s.audio) return;
      if (!motion.matches) {
        analyser.getByteFrequencyData(data);
        bars.forEach(
          (bar, i) =>
            (bar.style.transform = "scaleY(" + (0.1 + data[i * 3] / 280) + ")"),
        );
      }
      s.frame = requestAnimationFrame(draw);
    }
    draw();
    s.timer = setInterval(() => {
      const seconds = Math.floor((performance.now() - start) / 1000);
      get("time").textContent =
        "0:" + String(Math.min(seconds, 20)).padStart(2, "0");
      finish.disabled = false;
      if (seconds >= 20) {
        s.recorder.stop();
        release(s);
        note.textContent =
          "Recording stopped. Tap send to turn your audio into text on this preview server.";
      }
    }, 300);
  } catch {
    endVoice(
      s,
      "Microphone unavailable. Check browser permissions or type your reply.",
    );
  }
};
