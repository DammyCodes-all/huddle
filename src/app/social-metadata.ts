import type { Metadata } from "next";
import { headers } from "next/headers";
import { cards, sharePath, type Card } from "../social";

async function publicOrigin() {
  const configured = process.env.HUDDLE_PUBLIC_URL;
  if (configured) {
    const url = new URL(configured);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw new Error("HUDDLE_PUBLIC_URL must be an HTTPS origin");
    return url.origin;
  }
  const vercel =
    process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return new URL("https://" + vercel).origin;
  // Local builds and hosts without a build-time domain. Ignore forwarded hosts,
  // query strings and user-supplied paths when constructing public metadata.
  const host = (await headers()).get("host") ?? "";
  if (!/^(?:[a-z0-9.-]+|\[::1\])(?::\d{1,5})?$/i.test(host))
    throw new Error("Invalid public host");
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(host);
  return new URL((local ? "http://" : "https://") + host).origin;
}
export async function socialMetadata(kind: Card): Promise<Metadata> {
  const origin = await publicOrigin();
  const [title, description, alt] = cards[kind];
  const url = origin + sharePath(kind);
  const image = origin + "/og/v1/" + kind;
  return {
    title: kind === "home" ? "Huddle · Outside, together." : title,
    description,
    ...(kind === "home" ? {} : { robots: { index: false, follow: false } }),
    openGraph: {
      title,
      description,
      url,
      siteName: "Huddle",
      type: "website",
      images: [
        {
          url: image + ".png",
          width: 1200,
          height: 630,
          type: "image/png",
          alt,
        },
        {
          url:
            kind === "home"
              ? origin + "/og/v2/home-square.png"
              : image + "-square.png",
          width: 630,
          height: 630,
          type: "image/png",
          alt: kind === "home" ? "Huddle. " + alt : alt.split(/[.!?] /).at(-1),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: image + ".png", alt }],
    },
  };
}
