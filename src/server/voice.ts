import { messageLimit } from "../solLimits.ts";
import { setTimeout as pause } from "node:timers/promises";

// Configuring the server key enables dictation. Explicit opt-outs and invalid
// values stay off. The action separately requires consent and a verified turn.
export function voiceEnabled(flag: string | undefined) {
  return flag === undefined || flag === "true";
}

export function validClip(audio: ArrayBuffer) {
  const bytes = Buffer.from(audio);
  return (
    bytes.length >= 16 &&
    bytes.length <= 512000 &&
    (bytes.readUInt32BE() === 0x1a45dfa3 ||
      bytes.toString("ascii", 4, 8) === "ftyp" ||
      bytes.toString("ascii", 0, 4) === "OggS")
  );
}

// Only use provider-created uploads. Never accept a URL from the browser.
export async function transcribe(
  audio: ArrayBuffer,
  key: string,
  request = fetch,
  wait = async () => {
    await pause(1000);
  },
): Promise<string | null> {
  if (!key || !validClip(audio)) return null;
  const base = "https://api.assemblyai.com/v2/";
  const signal = AbortSignal.timeout(25000);
  const headers = { authorization: key };
  async function call(path: string, init: RequestInit = {}) {
    const response = await request(base + path, {
      signal,
      redirect: "error",
      ...init,
      headers: { ...headers, ...init.headers },
    });
    if (!response.ok) throw new Error("Voice unavailable");
    return response.json();
  }
  let job = "";
  try {
    const { upload_url } = await call("upload", {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: audio,
    });
    if (typeof upload_url !== "string" || !upload_url.startsWith("https://"))
      return null;
    const { id } = await call("transcript", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        audio_url: upload_url,
        speech_models: ["universal-2"],
        language_code: "en",
      }),
    });
    if (typeof id !== "string" || !/^[a-zA-Z0-9-]{1,128}$/.test(id))
      return null;
    job = "transcript/" + id;
    for (let i = 0; i < 20; i++) {
      await wait();
      const result = await call(job);
      if (result.status === "completed") {
        const text = typeof result.text === "string" ? result.text.trim() : "";
        return text && text.length <= messageLimit ? text : null;
      }
      if (!["queued", "processing"].includes(result.status)) return null;
    }
  } catch {
    /* Never expose provider errors or audio. */
  } finally {
    if (job)
      await request(base + job, {
        headers,
        method: "DELETE",
        redirect: "error",
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
  }
  return null;
}
