import { readFileSync } from "node:fs";
import { join } from "node:path";
import Huddle from "./room";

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
    logo: artwork("peekaboo"),
    games: artwork("activity-games"),
    welcome: artwork("sol-welcome"),
    dinner: artwork("activity-dinner"),
    thinking: artwork("sol-thinking"),
    sol: artwork("sol"),
  };
  return <Huddle art={art} />;
}
