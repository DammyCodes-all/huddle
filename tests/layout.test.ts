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
    assert.match(read(file), new RegExp(escaped + "[\\s\\S]*?margin:\\s*-8px"));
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

test("action buttons own their pending state instead of showing detached progress", () => {
  const progress = read("../src/app/progress.tsx");
  assert.match(progress, /export function Spinner\(\)[\s\S]*?s\.spinner/);
  const motion = read("../src/app/motion.css");
  assert.match(motion, /button\[aria-busy="true"\]/);

  for (const file of [
    "../src/app/room.tsx",
    "../src/app/room-updates.tsx",
    "../src/app/waiting-room.tsx",
    "../src/app/decision.tsx",
    "../src/app/group-match.tsx",
    "../src/app/confirmed-plan.tsx",
    "../src/app/conversation.tsx",
    "../src/app/check-in.tsx",
    "../src/app/explore.tsx",
    "../src/app/outing.tsx",
    "../src/app/room-preview.tsx",
    "../src/app/share-actions.tsx",
    "../src/app/recover/page.tsx",
  ]) {
    assert.match(read(file), /aria-busy=/, file);
  }

  assert.doesNotMatch(read("../src/app/room.tsx"), /\{pending && <Progress>/);
  assert.doesNotMatch(
    read("../src/app/confirmed-plan.tsx"),
    /\{(?:busy|saving) && <Progress>/,
  );
  assert.doesNotMatch(
    read("../src/app/group-match.tsx"),
    /\{progress && <Progress>/,
  );
});
