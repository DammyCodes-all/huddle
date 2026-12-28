import { build } from "esbuild";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const read = (p) => fs.readFileSync(p, "utf8");
const files = await build({
  absWorkingDir: process.cwd(),
  entryPoints: ["preview.jsx"],
  outfile: "preview.js",
  write: false,
  bundle: true,
  minify: true,
  jsx: "automatic",
  plugins: [
    {
      name: "preview-assets",
      setup(b) {
        // Reuse the room preview's date illustration without importing the full form.
        b.onLoad({ filter: /room-preview\.tsx$/ }, ({ path }) => {
          const src = read(path);
          const sticker = src.slice(
            src.indexOf("function CalendarSticker"),
            src.indexOf("export function RoomPreview"),
          );
          if (!sticker.includes("w.sticker"))
            throw Error("Check CalendarSticker in room-preview.tsx");
          return {
            contents:
              "export " + sticker.replace("{w.sticker}", '"date-sticker"'),
            loader: "tsx",
          };
        });
        b.onLoad({ filter: /venue-map\.tsx$/ }, ({ path }) => ({
          contents: read(path).replace(
            '"/brand/pin-" + (i + 1) + ".svg"',
            '"/brand/pin-1.svg"',
          ),
          loader: "tsx",
        }));
      },
    },
  ],
  define: { "process.env.NODE_ENV": '"production"' },
  external: ["/fonts/*", "/brand/*", "/illustrations/*"],
});
function get(ext) {
  return files.outputFiles
    .find((f) => f.path.endsWith(ext))
    .text.replace(
      /\/(?:brand|fonts)\/[\w-]+\.(svg|woff2|png|jpg)/g,
      (p) =>
        "data:" +
        {
          svg: "image/svg+xml",
          woff2: "font/woff2",
          png: "image/png",
          jpg: "image/jpeg",
        }[p.split(".").pop()] +
        ";base64," +
        fs.readFileSync("../../public" + p).toString("base64"),
    );
}
const notices = ["fredoka", "nunito-sans", "noto"]
  .map((n) => read("../../public/fonts/" + n + "-LICENSE.txt"))
  .concat(
    read("../../src/app/Hugeicons-LICENSE.md"),
    read("../../node_modules/maplibre-gl/LICENSE.txt"),
  )
  .join("\n");
fs.writeFileSync(
  "../../../shared/Huddle-invitation.html",
  '<!doctype html><html lang="en"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>Huddle · Invitation · Prototype</title><style>' +
    get("css") +
    '</style><body style="margin:0"><div id="root"></div><script>' +
    get("js").replace(/<\/script/gi, "<\\/script") +
    "</script><!--" +
    notices.replaceAll("--", "—") +
    "--></body></html>",
);
