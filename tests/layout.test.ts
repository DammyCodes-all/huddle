import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("root layout tolerates browser extension attributes before hydration", () => {
  const source = readFileSync(
    new URL("../src/app/layout.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /<html\b[^>]*\bsuppressHydrationWarning\b/);
});
