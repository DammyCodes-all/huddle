import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cards,
  sharePath,
  isShareKind,
  isRoomPath,
  type Card,
} from "../src/social.ts";
test("Every share type has a wide PNG and separate compact artwork", () => {
  for (const kind of Object.keys(cards) as Card[]) {
    for (const [suffix, width] of [
      ["", 1200],
      ["-square", 630],
    ] as const) {
      const bytes = readFileSync(
        kind === "home" && suffix
          ? "public/og/v2/home-square.png"
          : "public/og/v1/" + kind + suffix + ".png",
      );
      assert.equal(bytes.subarray(1, 4).toString(), "PNG");
      assert.equal(bytes.readUInt32BE(16), width);
      assert.equal(bytes.readUInt32BE(20), 630);
      assert.ok(bytes.length < 500000);
    }
    assert.equal(isShareKind(kind), kind !== "home");
    assert.equal(isRoomPath(sharePath(kind)), kind !== "album");
    assert.doesNotMatch(
      cards[kind].join(" "),
      /Nike Art Gallery|#room=|\bLagos\b/i,
    );
  }
});
test("Old and new room invitations are accepted only on known paths", () => {
  for (const path of ["/", "/share/room", "/share/invite", "/share/plan"])
    assert.ok(isRoomPath(path));
  for (const path of [
    "/recover",
    "/share",
    "/share/home",
    "/share/constructor",
    "/share/room/more",
    "/share/__proto__",
  ])
    assert.equal(isRoomPath(path), false);
});
