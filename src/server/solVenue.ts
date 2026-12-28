import { z } from "zod";
import { models } from "./benchmark.ts";
import { describeVenue, isVenueDescription } from "../venue-copy.ts";

type Venue = Parameters<typeof describeVenue>[0];
const response = z.object({
  choices: z.array(
    z.object({ message: z.object({ content: z.string().max(3200) }) }),
  ),
});
const lines = z.array(z.string().max(150)).max(9);
const words = (s: string) => s.toLowerCase().match(/[a-z]+/g) ?? [];
// Extra vocabulary is for conversational phrasing, never new amenities or facts.
const phrasing = new Set(
  words(
    `here's for you your group friends everyone each other all of together this one can could try go take spend some time with a an the then and or on at by in to from through here around along over out as which choose compare see find explore browse enjoy wander walk share catch up chat talk their eye first before after it that also day spot visit get is are offers features brings showcases focuses includes has gives space place where serves`,
  ),
);

function accept(line: string, source: string) {
  const terms = words(line);
  const evidence = new Set(words(source));
  return (
    isVenueDescription(line) &&
    /^[A-Z][a-zA-Z ’',-]+\.$/.test(line) &&
    terms.length >= 5 &&
    terms.length <= 24 &&
    terms.every((t) => evidence.has(t) || phrasing.has(t)) &&
    terms.some((t) => evidence.has(t) && !phrasing.has(t))
  );
}

// Called once on fresh public listings, before publishing. No session, venue
// names, coordinates, room text, guest answers or cost data enter the prompt.
export async function writeVenueCopy(
  venues: Venue[],
  mode: "explore" | "match",
  env: Record<string, string | undefined>,
  timeout: number,
  request: typeof fetch = fetch,
) {
  const id = env.CLOUDFLARE_ACCOUNT_ID?.trim(),
    token = env.CLOUDFLARE_API_TOKEN?.trim();
  if (
    !id ||
    !token ||
    !/^[a-f0-9]{32}$/i.test(id) ||
    !venues.length ||
    venues.length > 9 ||
    timeout < 500
  )
    return;
  const briefs = venues.map((v) => describeVenue(v));
  if (briefs.some((b) => !b)) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(timeout, 5000));
  try {
    const result = await request(
      `https://api.cloudflare.com/client/v4/accounts/${id}/ai/v1/chat/completions`,
      {
        method: "POST",
        redirect: "error",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          model: models.llama,
          stream: false,
          max_tokens: 512,
          messages: [
            {
              role: "system",
              content: `You are Sol, a warm local guide. Write one English sentence of 8 to 18 words per venue for the ${mode === "match" ? "matched places" : "explore"} cards. Describe what the place is known for or what visitors can do there. Lead with the venue or the visitor, for example "This gallery showcases Nigerian paintings and textiles." or "Here you can walk along the shore or sit by the water." Vary the openings. Use a statement ending in a period. No first person, questions, commands, opinions, sales language or emoji. Keep a concrete detail from each brief and use its vocabulary. Never add names, amenities, fees, hours, travel, access, timing or promises. Return only a JSON array of strings in input order.`,
            },
            { role: "user", content: JSON.stringify(briefs) },
          ],
        }),
      },
    );
    if (!result.ok) return;
    const payload = response.parse(await result.json());
    const content = payload.choices[0]?.message.content;
    if (!content) return;
    const copy = lines.parse(JSON.parse(content));
    if (copy.length !== venues.length) return;
    for (const [i, line] of copy.entries()) {
      if (accept(line, briefs[i]!)) venues[i]!.about = line;
    }
  } catch {
    // A writing failure must not change which places are eligible or published.
  } finally {
    clearTimeout(timer);
  }
}
