import { readFileSync } from "node:fs";
import { join } from "node:path";
import Huddle from "./room";

import { socialMetadata } from "./social-metadata";
export function generateMetadata() {
  return socialMetadata("home");
}

// Embed the small, above-the-fold illustrations at static render time. No
// client fetch or hydration is required to start Sol's greeting.
function artwork(name: string) {
  const bytes = readFileSync(
    join(process.cwd(), "public", "brand", name + ".svg"),
  );
  return "data:image/svg+xml;base64," + bytes.toString("base64");
}
export default function Home() {
  const art = {
    logo: artwork("wordmark"),
    games: artwork("activity-games"),
    welcome: artwork("sol-welcome"),
    dinner: artwork("activity-dinner"),
  };
  return <Huddle art={art} />;
}
