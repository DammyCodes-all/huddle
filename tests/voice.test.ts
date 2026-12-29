import { test } from "node:test";
import assert from "node:assert/strict";
import { transcribe, voiceEnabled } from "../src/server/voice.ts";
const audio = new Uint8Array([26, 69, 223, 163, ...Array(20).fill(0)]).buffer;
async function scenario(result: object) {
  const methods: string[] = [];
  const request: typeof fetch = async (url, options) => {
    methods.push(options?.method ?? "GET");
    assert.equal(new URL(String(url)).hostname, "api.assemblyai.com");
    assert.equal(options?.redirect, "error");
    return Response.json(
      methods.length === 1
        ? { upload_url: "https://example.org/clip" }
        : methods.length === 2
          ? { id: "synthetic" }
          : result,
    );
  };
  const text = await transcribe(audio, "test", request, async () => {});
  assert.equal(methods.at(-1), "DELETE");
  return { text, methods };
}
test("a completed voice draft preserves corrections for review and requests deletion", async () => {
  assert.deepEqual(
    await scenario({ status: "completed", text: "  Ikeja, 15k max " }),
    { text: "Ikeja, 15k max", methods: ["POST", "POST", "GET", "DELETE"] },
  );
});
test("timeout, provider error and overlong replies never release partial answers", async () => {
  assert.equal(
    (await scenario({ status: "completed", text: "x".repeat(1000) })).text
      ?.length,
    1000,
  );
  const timeout = await scenario({ status: "processing", text: "partial" });
  assert.equal(timeout.methods.length, 23);
  assert.equal(timeout.text, null);
  assert.equal(
    (await scenario({ status: "error", text: "partial" })).text,
    null,
  );
  assert.equal(
    (await scenario({ status: "completed", text: "x".repeat(1001) })).text,
    null,
  );
});
test("missing key or invalid audio makes no request", async () => {
  let calls = 0;
  const request = async () => {
    calls++;
    throw new Error();
  };
  for (const input of [
    new ArrayBuffer(0),
    new ArrayBuffer(512001),
    new ArrayBuffer(20),
  ])
    assert.equal(await transcribe(input, "test", request), null);
  assert.equal(await transcribe(audio, "", request), null);
  assert.equal(calls, 0);
});

test("configured voice defaults on and respects explicit opt-out or invalid switches", () => {
  assert.equal(voiceEnabled(undefined), true);
  assert.equal(voiceEnabled("true"), true);
  for (const value of ["false", "0", "", "tru"])
    assert.equal(voiceEnabled(value), false);
});
