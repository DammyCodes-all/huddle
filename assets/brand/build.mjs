// From the repository root run node assets/brand/build.mjs
import { generate } from "./art.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

function master(name) {
  return readFileSync("assets/brand/" + name + ".svg", "utf8")
    .split(">\n")
    .slice(1)
    .join(">\n")
    .split("</svg>")[0]
    .trim();
}
const face = master("sol");
const letters = master("wordmark");
const palette = ["#092BD5", "#FFF6E5"];
async function exportMark(name, width, height, body, label = "Huddle") {
  const file = "public/brand/" + name;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${label}">${body}</svg>`.replace(
      />\s+</g,
      "><",
    );
  writeFileSync(file + ".svg", svg + "\n");
  for (const scale of [1, 2]) {
    await sharp(Buffer.from(svg), { density: 72 * scale })
      .png()
      .toFile(file + (scale === 1 ? "" : "@2x") + ".png");
  }
}
await exportMark("sol", 200, 200, face, "Sol");
for (const [i, color] of palette.entries()) {
  const suffix = i ? "-light" : "";
  const word = letters.replace(palette[0], color);
  await exportMark("wordmark" + suffix, 400, 112, word);
  await exportMark(
    "sidekick" + suffix,
    600,
    200,
    face + `<g transform="translate(200 44)">${word}</g>`,
  );
  const gap = word
    .replace(
      "fill-rule=",
      'stroke="black" stroke-linejoin="round" stroke-width="13" fill-rule=',
    )
    .replace('id="d"', 'id="cut"')
    .replace('#d"', '#cut"')
    .replace(color, "black");
  const peek = `<defs><mask id="space"><rect width="400" height="210" fill="white"/><g transform="translate(0 98)">${gap}<rect x="174" y="54" width="25" height="33" fill="black"/></g></mask></defs>
    <g mask="url(#space)"><g transform="translate(89 0) scale(.95)">${face}</g></g>
    <g transform="translate(0 98)">${word}</g>`;
  await exportMark("peekaboo" + suffix, 400, 210, peek);
}
for (const size of [16, 32, 192, 512]) {
  const icon = size < 100;
  const width = icon ? size : size * 0.75;
  const input = await sharp("public/brand/sol.svg", { density: 288 })
    .resize(width)
    .png()
    .toBuffer();
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: icon ? "#00000000" : "#092BD5",
    },
  })
    .composite([{ input }])
    .png()
    .toFile("public/brand/" + (icon ? "favicon" : "app") + "-" + size + ".png");
}
await generate(face, exportMark);
