import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, models } from "../src/server/benchmark.ts";

const env = {
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  CLOUDFLARE_API_TOKEN: "fake-workers",
  BASETEN_API_KEY: "fake-muse",
};
const reply = (message: object) =>
  Response.json({
    choices: [{ message }],
    usage: { prompt_tokens: 200, completion_tokens: 60 },
  });
test("benchmark uses the same fixed cases with isolated provider credentials", async () => {
  const prompts = new Set<string>();
  for (const model of ["llama", "oss", "muse"] as const) {
    let calls = 0;
    const rows = await compare(model, env, async (url, opts) => {
      const body = JSON.parse(String(opts?.body));
      assert.equal(body.model, models[model]);
      assert.equal(
        new URL(String(url)).host,
        model === "muse" ? "inference.baseten.co" : "api.cloudflare.com",
      );
      assert.equal(
        new Headers(opts?.headers).get("authorization"),
        "Bearer " +
          (model === "muse" ? env.BASETEN_API_KEY : env.CLOUDFLARE_API_TOKEN),
      );
      prompts.add(JSON.stringify(body.messages));
      calls++;
      if (body.tools)
        return reply({
          tool_calls: [
            {
              function: {
                name: "find_venues",
                arguments: '{"area":"Yaba","activity":"cafe"}',
              },
            },
          ],
        });
      return reply({
        content: JSON.stringify({
          day: "Saturday",
          period: "evening",
          amount: 15000,
          limit: "firm",
          transportIncluded: true,
          ask: "none",
        }),
      });
    });
    assert.equal(calls, 5);
    assert.equal(rows[0]?.status, "pass");
    assert.equal(rows[4]?.status, "pass");
    assert.match(rows[2]?.status ?? "", /mismatch_.*amount/);
    assert.equal(rows[0]?.input, 200);
  }
  assert.equal(prompts.size, 5);
});
test("missing credentials skip inference and quota errors halt the run without leaking payloads", async () => {
  let calls = 0;
  const fail = async () => {
    calls++;
    return new Response("private-marker", { status: 429 });
  };
  assert.deepEqual(await compare("llama", {}, fail), []);
  assert.deepEqual(
    await compare("oss", { ...env, CLOUDFLARE_ACCOUNT_ID: "invalid" }, fail),
    [],
  );
  assert.deepEqual(await compare("muse", {}, fail), []);
  const rows = await compare("muse", env, fail);
  assert.equal(calls, 1);
  assert.equal(rows[0]?.status, "http_429");
  assert.doesNotMatch(JSON.stringify(rows), /private-marker|fake-muse/);
});
test("malformed drafts and unexpected private tool fields fail closed", async () => {
  const rows = await compare("oss", env, async () =>
    reply({
      content: "bad-json",
      tool_calls: [
        {
          function: {
            name: "find_venues",
            arguments: { area: "Yaba", activity: "cafe", budget: 15000 },
          },
        },
      ],
    }),
  );
  assert.equal(rows[0]?.status, "invalid_draft");
  assert.equal(rows[4]?.status, "wrong_arguments");
});

test("only a complete fenced object can be recovered and remains distinguishable from raw JSON", async () => {
  const sunday = JSON.stringify({
    day: "Sunday",
    period: null,
    amount: null,
    limit: "unknown",
    transportIncluded: null,
    ask: "budget",
  });
  for (const [content, expected] of [
    ["```json\n" + sunday + "\n```", "pass_fenced"],
    [sunday, "pass"],
    ["Here is " + sunday, "invalid_draft"],
    [sunday + sunday, "invalid_json"],
    [
      JSON.stringify({ ...JSON.parse(sunday), privateMarker: true }),
      "extra_fields",
    ],
  ]) {
    const rows = await compare("llama", env, async () => reply({ content }));
    assert.equal(rows[2]?.status, expected);
  }
});
