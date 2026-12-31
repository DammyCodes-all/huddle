import { photos } from "./activity-photos.ts";
import type { Category } from "./server/live.ts";

// Keep suggestions about what friends can do distinct from verified amenities.
const ideas: Record<Category, string> = {
  swim: "Meet for a swim together.",
  concert: "See a live performance together.",
  event: "Join a scheduled activity together.",
  restaurant: "Here you can share a meal and catch up around the table.",
  cafe: "You can meet here for coffee and a chat.",
  museum:
    "You can explore the exhibits at your own pace or walk through them together.",
  park: "The park gives you space to walk together or find a spot to sit and talk.",
  cinema: "Here you can catch a film together and compare notes afterwards.",
  beach: "You can walk along the shore or sit by the water with friends.",
  gallery:
    "Here you can browse the artwork and spend time with the pieces that catch your eye.",
  bowling: "You can bowl a few frames together or split into teams.",
  zoo: "You can explore the animal exhibits at your own pace.",
  themepark:
    "You can explore the park’s attractions together and take turns picking the next one.",
  waterpark: "You can splash around and play in the water with friends.",
  arcade: "You can try different arcade games and compete for the high score.",
  mall: "You can browse the shops together or split up and meet again afterwards.",
  escape:
    "You’ll work together to solve clues and find a way out before time runs out.",
  golf: "You can play a round of mini golf and compare scores as you go.",
  aquarium:
    "Here you can get a closer look at aquatic life as you explore the exhibits.",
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
      "This gallery showcases Nigerian paintings, textiles and sculptures across several floors.",
  },
  {
    name: "Red Door Gallery",
    lat: 6.424313,
    lon: 3.423566,
    area: "Victoria Island",
    about: "This Victoria Island gallery showcases contemporary African art.",
  },
  {
    name: "Terra Kulture Gallery",
    lat: 6.425187,
    lon: 3.426812,
    area: "Victoria Island",
    about:
      "This cultural centre brings Nigerian art, theatre and food together under one roof.",
  },
  {
    name: "TCA Gallery",
    lat: 6.440188,
    lon: 3.434826,
    area: "Victoria Island",
    about:
      "Here you can browse artwork on Victoria Island, near Five Cowries Creek.",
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

// Older room snapshots can still contain first-person suggestions.
export function isVenueDescription(line: string) {
  return (
    line.endsWith(".") &&
    !/\b(i|me|my|mine|we|us|our|ours|let['’]s)\b|^(how about|why not|what if|my pick)\b|[?!]/i.test(
      line,
    )
  );
}

export function describeVenue(place: Place) {
  const category = place.activity ?? (place.beach ? "beach" : undefined);
  return (
    (place.about && isVenueDescription(place.about)
      ? place.about
      : undefined) ??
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
      return `You can enjoy ${cuisine} food${tags.outdoor_seating === "yes" ? " at a table outside" : ""}.`;
    if (tags.outdoor_seating === "yes")
      return activity === "cafe"
        ? "This café has outdoor tables where you can sit and chat over coffee."
        : "You can sit outside and share a meal with friends.";
  }
  if (activity === "museum") {
    if (tags.museum === "art")
      return "Here you can explore the museum’s art collection.";
    if (tags.museum === "history")
      return "This museum focuses on history, with exhibits you can explore together.";
    if (tags.museum === "science")
      return "You can explore science exhibits at your own pace here.";
  }
  if (activity === "beach" && tags.surface === "sand")
    return "Here you can stroll along the sandy shore or sit by the water.";
}

// Allow only bundled, attributed media for the matching branch. Do not
// fetch provider thumbnails with unknown reuse rights or retention terms.
const branches = [
  {
    names: ["British Museum", "The British Museum"],
    lat: 51.5194,
    lon: -0.127,
    slug: "british-museum",
    file: "British_Museum_entrance",
    author: "Gertjan R.",
    version: "3.0",
    height: 720,
  },
  {
    names: [
      "National Arts Theatre",
      "National Theatre",
      "Wole Soyinka Centre for Culture and the Creative Arts",
    ],
    lat: 6.47647,
    lon: 3.36949,
    slug: "national-theatre-lagos",
    file: "National_Theatre_Nigeria",
    author: "Godiva Omoruyi",
    version: "4.0",
    height: 615,
  },
  {
    names: ["National Museum of Ghana", "National Museum"],
    lat: 5.55667,
    lon: -0.20778,
    slug: "national-museum-ghana",
    file: "National_Museum_of_Ghana",
    author: "Livinba",
    version: "3.0",
    height: 720,
  },
];
export function venuePhoto(place: Place) {
  const point = place.point;
  const branch =
    point &&
    branches.find(
      (b) =>
        b.names.some(
          (n) => n.toLowerCase() === place.name.trim().toLowerCase(),
        ) &&
        Math.hypot(
          point.lat - b.lat,
          (point.lon - b.lon) * Math.cos((b.lat * Math.PI) / 180),
        ) < 0.0016,
    );
  if (branch)
    return {
      src: "/brand/" + branch.slug + ".jpg",
      width: 960,
      height: branch.height,
      alt: branch.names[0]!,
      source: "https://commons.wikimedia.org/wiki/File:" + branch.file + ".jpg",
      credit: branch.author + " · Wikimedia Commons",
      license:
        "https://creativecommons.org/licenses/by-sa/" + branch.version + "/",
      terms: "CC BY-SA " + branch.version,
      reviewed: "2026-12-31",
    };
  if (galleryProfile(place)?.name !== "Nike Art Gallery") return;
  return {
    src: "/brand/nike-gallery.jpg",
    width: 250,
    height: 187,
    alt: "Nike Art Gallery in Lekki",
    source:
      "https://commons.wikimedia.org/wiki/File:Lagos_Lekki_Nike_Art_Gallery_Aug_2026_IMG_6951b.jpg",
    credit: "FrankvEck · Wikimedia Commons",
    license: "https://creativecommons.org/licenses/by-sa/4.0/",
    terms: "CC BY-SA 4.0",
  };
}

// Activity examples are decorative. They must never count as branch evidence.
export function venueMedia(place: Place) {
  const exact = venuePhoto(place);
  if (exact) return { ...exact, kind: "venue" as const };
  const activity = place.activity;
  if (!activity || !Object.hasOwn(photos, activity)) return;
  const choices = photos[activity];
  if (!choices.length) return;
  let key = 0;
  for (const c of place.name.trim().toLowerCase())
    key = (Math.imul(key, 31) + c.charCodeAt(0)) >>> 0;
  return { ...choices[key % choices.length]!, kind: "example" as const };
}
