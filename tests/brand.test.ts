import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("brand exports include transparent PNGs at both SVG scales", () => {
  const names = [
    "sol",
    "peekaboo",
    "wordmark",
    "sidekick",
    "peekaboo-light",
    "wordmark-light",
    "sidekick-light",
    ...[
      "welcome",
      "listening",
      "waiting",
      "exploring",
      "thinking",
      "celebrating",
    ].map((p) => "sol-" + p),
    ...["1", "2", "3", "sol"].map((p) => "pin-" + p),
    ...["cinema", "games", "dinner", "picnic"].map((p) => "activity-" + p),
  ];
  for (const name of names) {
    const prefix = "public/brand/" + name;
    const svg = readFileSync(prefix + ".svg", "utf8");
    const dimensions = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    assert.ok(dimensions, name);
    assert.doesNotMatch(svg, /<script|href="https?:/i);
    for (const scale of [1, 2]) {
      const png = readFileSync(prefix + (scale === 2 ? "@2x" : "") + ".png");
      assert.equal(png.readUInt32BE(16), Number(dimensions[1]) * scale, name);
      assert.equal(png.readUInt32BE(20), Number(dimensions[2]) * scale, name);
      assert.equal(png[25], 6, name);
    }
  }
});

test("each Sol entrance animates its own joints only when motion is allowed", () => {
  for (const [pose, joint] of Object.entries({
    welcome: "wave",
    listening: "cup",
    waiting: "read",
    thinking: "idea",
    exploring: "scan",
    celebrating: "spring",
  })) {
    const source = readFileSync("public/brand/sol-" + pose + ".svg", "utf8");
    assert.ok(
      source.includes(
        "@media(prefers-reduced-motion:no-preference){." + joint + "{",
      ),
      pose,
    );
    assert.ok(source.includes('class="' + joint + '"'), pose);
    assert.ok(source.includes("@keyframes " + joint + "{"), pose);
  }
});
