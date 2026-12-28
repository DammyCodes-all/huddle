// All fields are public and independent of the room, guest and URL fragment.
export const cards = {
  home: [
    "Plan a day out with Huddle",
    "Find something your friends can enjoy together.",
    "Outside, together. Sol heads out with a picnic basket.",
  ],
  room: [
    "Join a Huddle",
    "Tell Sol what works for you and plan a day out together.",
    "Let’s make plans. Sol in a pair of chat bubbles.",
  ],
  explore: [
    "Explore with Huddle",
    "Find a place to go with your friends.",
    "Where to next? Sol explores a map.",
  ],
  vote: [
    "Vote in Huddle",
    "Open the room to compare options and vote privately.",
    "Cast your vote. A checked ballot and Sol.",
  ],
  invite: [
    "You’re invited to a Huddle",
    "Open your invitation to see the plan and reply privately.",
    "You’re invited! Sol peeks out of a red envelope.",
  ],
  plan: [
    "Your plan on Huddle",
    "Check the latest itinerary before heading out.",
    "It’s a plan! Sol celebrates on a calendar.",
  ],
  rsvp: [
    "Reply on Huddle",
    "Check the plan and see if you can make it.",
    "Can you make it? Sol waves beside a check mark.",
  ],
  album: [
    "A Huddle album",
    "Open the shared album to revisit the day.",
    "Our day out. Two illustrated snapshots of Sol and the waterfront.",
  ],
} as const;
export type Card = keyof typeof cards;
export function isShareKind(value: string): value is Exclude<Card, "home"> {
  return value !== "home" && Object.hasOwn(cards, value);
}
export function sharePath(kind: Card) {
  return kind === "home" ? "/" : "/share/" + kind;
}
export function isRoomPath(path: string) {
  return (
    path === "/" ||
    (path.startsWith("/share/") &&
      isShareKind(path.slice(7)) &&
      path !== "/share/album")
  );
}
