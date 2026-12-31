import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

test("room screens cancel the body margin instead of overflowing the viewport", () => {
  for (const [file, selector] of [
    ["../src/app/waiting-room.css", ".waiting"],
    ["../src/app/conversation.css", ".sol-reply"],
  ] as const) {
    const escaped = selector.replace(".", "\\.");
    assert.match(
      read(file),
      new RegExp(escaped + "[\\s\\S]*?margin:\\s*-8px"),
    );
  }
  const decision = read("../src/app/decision.css");
  assert.doesNotMatch(
    decision,
    /\.waiting\.decision-room[\s\S]{0,120}?margin:\s*0/,
  );
  assert.doesNotMatch(
    decision,
    /\.sol-reply\.adjustment-chat[\s\S]{0,120}?margin:\s*0/,
  );
});
