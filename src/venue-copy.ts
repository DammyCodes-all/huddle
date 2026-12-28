import type { Category } from "./server/live.ts";

// Keep suggestions about what friends can do distinct from verified amenities.
const ideas: Record<Category, string> = {
  restaurant: "I’d order a few dishes to share so everyone gets a taste.",
  cafe: "How about catching up over coffee here?",
  museum:
    "Explore the exhibits together and compare the stories that caught your attention.",
  park: "How about a walk in the park and a catch-up along the way?",
  cinema: "Pick a film together and save time to debate the ending.",
  beach: "How about a walk along the shore and a catch-up by the water?",
  gallery: "Which artwork would each of you take home if you could?",
  bowling: "Split into teams for a few frames of bowling.",
  zoo: "Explore the animal exhibits together at your own pace.",
  themepark:
    "Pick a few attractions together and decide which one to try first.",
  waterpark: "Spend some time in the water with friends.",
  arcade: "Take turns choosing games and see who sets the high score.",
  mall: "Browse the shops together and see what catches your eye.",
  escape: "Team up to solve clues and find a way out before time runs out.",
  golf: "Challenge your friends to a round of mini golf.",
  aquarium: "Explore the aquatic exhibits and see what you can spot together.",
};

type Place = {
  name: string;
  point?: { lat: number; lon: number };
  activity?: Category;
  about?: string;
  beach?: boolean;
};
const galleries = [
  {
    name: "Nike Art Gallery",
    lat: 6.4315,
    lon: 3.4819,
    area: "Lekki",
    about:
      "I’d start with the Nigerian textiles, then see which paintings catch your eye.",
  },
  {
    name: "Red Door Gallery",
    lat: 6.424313,
    lon: 3.423566,
    area: "Victoria Island",
    about:
      "How about picking a favourite piece of contemporary African art each?",
  },
  {
    name: "Terra Kulture Gallery",
    lat: 6.425187,
    lon: 3.426812,
    area: "Victoria Island",
    about:
      "Explore Nigerian art in a cultural centre that also brings together theatre and food.",
  },
  {
    name: "TCA Gallery",
    lat: 6.440188,
    lon: 3.434826,
    area: "Victoria Island",
    about: "How about a gallery stop near Five Cowries Creek?",
  },
];

export function galleryProfile({ name, point }: Place) {
  if (!point) return;
  return galleries.find(
    (g) =>
      g.name.toLowerCase() === name.trim().toLowerCase() &&
      Math.abs(point.lat - g.lat) < 0.002 &&
      Math.abs(point.lon - g.lon) < 0.002,
  );
}

export function describeVenue(place: Place) {
  const category = place.activity ?? (place.beach ? "beach" : undefined);
  return (
    place.about ??
    galleryProfile(place)?.about ??
    (category ? ideas[category] : undefined)
  );
}

// Only use known public tags from a matched listing. Never render arbitrary
// provider descriptions, contact details or unsupported claims about a venue.
export function listingDescription(
  activity: Category,
  tags: {
    cuisine?: unknown;
    museum?: unknown;
    outdoor_seating?: unknown;
    surface?: unknown;
  },
) {
  if (activity === "restaurant" || activity === "cafe") {
    const cuisines = new Map([
      ["nigerian", "Nigerian"],
      ["african", "African"],
      ["italian", "Italian"],
      ["indian", "Indian"],
      ["chinese", "Chinese"],
      ["japanese", "Japanese"],
      ["lebanese", "Lebanese"],
      ["mexican", "Mexican"],
      ["thai", "Thai"],
      ["turkish", "Turkish"],
      ["french", "French"],
      ["korean", "Korean"],
    ]);
    const cuisine =
      typeof tags.cuisine === "string"
        ? cuisines.get(tags.cuisine.trim().toLowerCase())
        : undefined;
    if (cuisine)
      return `Get together over ${cuisine} food${tags.outdoor_seating === "yes" ? " at a table outside" : ""}.`;
    if (tags.outdoor_seating === "yes")
      return activity === "cafe"
        ? "Catch up over coffee at an outdoor table."
        : "Sit outside and share a meal with friends.";
  }
  if (activity === "museum") {
    if (tags.museum === "art")
      return "Explore the art collection and compare your favourite pieces.";
    if (tags.museum === "history")
      return "Step back in time through the museum’s history exhibits.";
    if (tags.museum === "science")
      return "Explore the science exhibits and see what surprises you.";
  }
  if (activity === "beach" && tags.surface === "sand")
    return "Stroll along the sandy shore or sit by the water together.";
}
