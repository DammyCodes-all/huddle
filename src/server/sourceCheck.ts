import { z } from "zod";
import { read } from "./live.ts";

// Fixed public QA pages only. The benchmark never supplies venue data to the planner.
const pages = {
  park: {
    url: "https://freedomparklagos.com/visit.php",
    price: /(?:adult[s]?\s+₦\s*1,000|₦\s*1,000\s+adults)/i,
    hours: /11:00\s*am\s*[-–]\s*10:00\s*pm/i,
  },
  museum: {
    url: "https://www.britishmuseum.org/visit",
    price: /free entry/i,
    hours: /10[.:]00\s*[-–]\s*17[.:]00/i,
  },
};
export async function verifyPage(
  sample: keyof typeof pages,
  key?: string,
  request: typeof fetch = fetch,
) {
  if (!key) return { status: "configuration" as const };
  const headers = {
    Authorization: "Bearer " + key,
    "Content-Type": "application/json",
  };
  const credits = await read(
    new URL("https://api.firecrawl.dev/v2/team/credit-usage"),
    request,
    z.object({
      success: z.literal(true),
      data: z.object({ remainingCredits: z.number() }),
    }),
    { headers },
  );
  if (credits.status !== "ok") return credits;
  if (credits.value.data.remainingCredits < 2)
    return { status: "quota" as const };
  const page = pages[sample];
  const res = await read(
    new URL("https://api.firecrawl.dev/v2/scrape"),
    request,
    z.object({
      success: z.literal(true),
      data: z.object({
        markdown: z.string().max(500000),
        metadata: z.object({
          statusCode: z.literal(200),
          sourceURL: z.string(),
        }),
      }),
    }),
    {
      headers,
      timeout: 25000,
      body: JSON.stringify({
        url: page.url,
        formats: ["markdown"],
        onlyMainContent: false,
        maxAge: 0,
        proxy: "basic",
        timeout: 20000,
      }),
    },
  );
  if (res.status !== "ok") return res;
  if (res.value.data.metadata.sourceURL !== page.url)
    return { status: "invalid" as const };
  const text = res.value.data.markdown
    .replace(/[|*_#]/g, " ")
    .replace(/\s+/g, " ");
  return {
    status: "ok" as const,
    price: page.price.test(text),
    hours: page.hours.test(text),
  };
}
