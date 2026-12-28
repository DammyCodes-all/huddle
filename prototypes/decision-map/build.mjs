import { build } from "esbuild";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const read = (p) => fs.readFileSync(p, "utf8");
// The prototype supplies its own local state at build time. Do not edit app files.
const slots = {
  name: "review-only",
  setup(b) {
    // Use the app's real compact recorder. The prototype has no transcription service.
    b.onLoad({ filter: /voice\.tsx$/ }, ({ path }) => ({
      contents: read(path)
        .replace("Send audio to AssemblyAI", "Review recording")
        .replaceAll("Transcribing…", "Preparing preview…")
        .replace(
          "Send shares audio with AssemblyAI, which may retain it. Use synthetic examples only.",
          "Review locally with a sample transcript.",
        )
        .replaceAll(
          "You can type or use the form.",
          "Type or choose a quick reply.",
        )
        .replace("new Blob(chunks)", "new Blob(chunks,{type:r.mimeType})")
        .replace(
          /const encoded = await new Promise[\s\S]*?await transcribe\(encoded\);/,
          "const result = await transcribe(audio);",
        ),
      loader: "tsx",
    }));
    b.onLoad({ filter: /venue-browser\.tsx$/ }, ({ path }) => ({
      contents: read(path)
        .replace(
          /onClick=\{\(\) => \{\s*setFailed\(false\);[\s\S]*?\{showList \? "Map" : "List"\}/,
          "onClick={back.demo}>Demo",
        )

        .replace(
          'import { VenueMap, type Pin } from "./venue-map";',
          'import { MapWithBackup as VenueMap } from "../../prototypes/decision-map/backup";',
        ),
      loader: "tsx",
    }));
    b.onLoad({ filter: /venue-map\.tsx$/ }, ({ path }) => ({
      contents: read(path).replace(
        '"/brand/pin-" + (i + 1) + ".svg"',
        '["/brand/pin-1.svg","/brand/pin-2.svg","/brand/pin-3.svg"][i]',
      ),
      loader: "tsx",
    }));
  },
};
const files = await build({
  absWorkingDir: process.cwd(),
  entryPoints: ["preview.jsx"],
  outfile: "preview.js",
  write: false,
  bundle: true,
  minify: true,
  jsx: "automatic",
  plugins: [slots],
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
  "../../../shared/Huddle-map.html",
  '<!doctype html><html lang="en"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>Huddle · Gallery day · Prototype</title><style>' +
    get("css") +
    '</style><body style="margin:0"><div id="root"></div><script>' +
    get("js").replace(/<\/script/gi, "<\\/script") +
    "</script><!--" +
    notices.replaceAll("--", "—") +
    "--></body></html>",
);
