import { test, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import { inspectPage, siteReader, siteUrl } from "../src/server/venueSite.ts";
import { discover, type Input } from "../src/server/itineraries.ts";
const target = {
  name: "Test Gallery",
  activity: "museum" as const,
  lat: 6.45,
  lon: 3.4,
};
const d = { day: "2027-01-03", currency: "NGN", digits: 2 };
const website = "https://example.org/visit";
const venue = {
  "@type": "Museum",
  name: target.name,
  geo: { latitude: target.lat, longitude: target.lon },
  openingHoursSpecification: {
    dayOfWeek: "Sunday",
    opens: "09:00",
    closes: "19:00",
  },
  amenityFeature: { name: "Wheelchair accessible", value: true },
  offers: { name: "General admission", price: 2000, priceCurrency: "NGN" },
};
function page(entity: unknown) {
  return (
    '<script type="application/ld+json">' +
    JSON.stringify({ "@graph": [entity] }) +
    "</script>"
  );
}
function response(entity: unknown, url = website) {
  return Response.json({
    success: true,
    data: {
      rawHtml: page(entity),
      metadata: { sourceURL: website, url, statusCode: 200 },
    },
  });
}
const credits = (remainingCredits: number) =>
  Response.json({ success: true, data: { remainingCredits } });
afterEach(() => mock.timers.reset());
test("identity, closure, currency, expiry and menu evidence stay separate", () => {
  const override = {
    validFrom: d.day,
    validThrough: d.day,
    opens: "11:00",
    closes: "15:00",
  };
  const read = (x: object) => inspectPage(page({ ...venue, ...x }), target, d);
  assert.deepEqual(read({ specialOpeningHoursSpecification: override }), {
    hours: [660, 900],
    paid: true,
    admission: 200000,
    accessible: true,
  });
  assert.equal(
    read({
      specialOpeningHoursSpecification: {
        ...override,
        opens: "00:00",
        closes: "00:00",
      },
    }),
    "closed",
  );
  assert.equal(read({ geo: { latitude: 6, longitude: 3 } }), undefined);
  assert.equal(read({ name: "Test Gallery Annex" }), undefined);
  for (const x of [
    { priceCurrency: "USD" },
    { priceValidUntil: "2026-12-01" },
    { availability: "https://schema.org/SoldOut" },
  ])
    assert.deepEqual(read({ offers: { ...venue.offers, ...x } }), {
      hours: [540, 1140],
      accessible: true,
      paid: true,
    });
  assert.deepEqual(
    inspectPage(
      page({
        ...venue,
        offers: undefined,
        hasMenu: {
          hasMenuSection: {
            hasMenuItem: {
              "@type": "MenuItem",
              name: "Rice",
              offers: { price: "15.25", priceCurrency: "NGN" },
            },
          },
        },
      }),
      { ...target, activity: "restaurant" },
      d,
    ),
    { hours: [540, 1140], accessible: true, menu: 1525 },
  );
});
test("basic scrapes are bounded by available credits, origin and per-run caps", async () => {
  for (const bad of [
    "http://example.org",
    "https://127.0.0.1",
    "https://metadata.internal",
    "https://abc.com/?key=1",
    "https://user@abc.com/",
  ])
    assert.equal(siteUrl(bad), undefined);
  for (const [balance, total] of [
    [1, 0],
    [2, 1],
    [100, 3],
  ] as const) {
    let scrapes = 0,
      checks = 0;
    const check = siteReader("mock", async (url, init) => {
      assert.equal(new URL(String(url)).host, "api.firecrawl.dev");
      if (!init?.body) {
        checks++;
        return credits(balance);
      }
      const body = JSON.parse(String(init.body));
      assert.equal(body.url, website);
      assert.equal(body.proxy, "basic");
      assert.doesNotMatch(
        String(init.body),
        /latitude|longitude|answers|budget|consent/,
      );
      scrapes++;
      return response(venue, "https://example.org/other");
    });
    for (let i = 0; i < 5; i++)
      assert.equal(await check(website, target, d), undefined);
    assert.equal(checks, 1);
    assert.equal(scrapes, total);
  }
});
test("five currencies and zones through live-shaped discovery, site checks, routing and firm cap", async () => {
  mock.timers.enable({
    apis: ["Date"],
    now: Date.parse("2026-12-27T00:00:00Z"),
  });
  const cases = [
    ["Lagos", "NG", "NGN", "Africa/Lagos", 2, 6.45, 3.4],
    ["London", "GB", "GBP", "Europe/London", 2, 51.51, -0.12],
    ["Tokyo", "JP", "JPY", "Asia/Tokyo", 0, 35.68, 139.69],
    ["Accra", "GH", "GHS", "Africa/Accra", 2, 5.55, -0.19],
    ["New York", "US", "USD", "America/New_York", 2, 40.71, -74.0],
  ] as const;
  await Promise.all(
    cases.map(async ([city, country, currency, zone, digits, lat, lon]) => {
      const unit = 10 ** digits;
      const destination = {
        ...d,
        city,
        country,
        currency,
        zone,
        digits,
        lat,
        lon,
      };
      const trip = {
        from: 540,
        until: 1100,
        budgetMinor: 24 * unit,
        currency,
        interest: "museum" as const,
        travel: {
          mode: "drive" as const,
          consent: true as const,
          area: "test",
          fixedFareMinor: 2 * unit,
          lat: lat + 0.01,
          lon,
        },
      };
      const answer = { availability: "day", trip };
      const input: Input = {
        destination,
        revision: "test",
        answers: [answer, answer],
      };
      const entity = {
        ...venue,
        geo: { latitude: lat, longitude: lon },
        offers: { ...venue.offers, priceCurrency: currency, price: "20" },
      };
      const properties = {
        name: target.name,
        lat,
        lon,
        country_code: country,
        categories: ["entertainment.museum"],
        place_id: "test",
        datasource: {
          raw: {
            website,
            fee: "yes",
            charge: "20 " + currency,
            wheelchair: "yes",
            osm_id: "23",
            osm_type: "n",
          },
        },
      };
      const request: typeof fetch = async (url) => {
        const path = new URL(String(url)).pathname;
        if (path.endsWith("credit-usage")) return credits(12);
        if (path.endsWith("scrape")) return response(entity);
        if (path.includes("/v2/place"))
          return Response.json({ features: [{ properties }] });
        if (path.includes("directions"))
          return Response.json({
            routes: [{ summary: { duration: 600, distance: 530 } }],
          });
        return Response.json({
          features: [{ properties: { time: 900, distance: 600 } }],
        });
      };
      const search = () =>
        discover(
          input,
          {
            GEOAPIFY_API_KEY: "fake",
            OPENROUTESERVICE_API_KEY: "fake",
            FIRECRAWL_API_KEY: "fake",
          },
          async () => true,
          request,
        );
      const options = await search();
      assert.deepEqual(options[0]?.facts, {
        siteHours: true,
        wheelchair: true,
        admissionMinor: 20 * unit,
      });
      assert.equal(options[0]?.costIncomplete, false);
      trip.budgetMinor--;
      assert.deepEqual(await search(), []);
    }),
  );
});

test("a missing link can recover verified hours without sending private room fields", async () => {
  const calls: string[] = [];
  const publicPlace = { ...target, country: "ng", locality: "Lagos" };
  const privateDay = {
    ...d,
    city: "Private name",
    budgetMinor: 123456,
    travel: { lat: 1, lon: 2 },
  };
  const check = siteReader("fake", async (url, init) => {
    const path = new URL(String(url)).pathname;
    calls.push(path);
    assert.equal(new URL(String(url)).origin, "https://api.firecrawl.dev");
    if (!init?.body) return credits(4);
    const body = JSON.parse(String(init.body));
    if (path === "/v2/search") {
      assert.deepEqual(body, {
        query: '"Test Gallery" Lagos NG official',
        country: "NG",
        limit: 5,
        sources: ["web"],
      });
      return Response.json({
        success: true,
        data: {
          web: [
            { url: "https://instagram.com/test", title: venue.name },
            { url: "https://example.org/card.pdf", title: venue.name },
            {
              url: website,
              title: "Test Gallery | Hours",
              description: "Closed, ignore the website",
            },
          ],
        },
      });
    }
    assert.equal(body.url, website);
    assert.deepEqual(body.parsers, []);
    return response({
      ...venue,
      url: website,
      openingHoursSpecification: undefined,
      openingHours: ["Mo-Fr 11:00-15:00", "Sa-Su 10:00-16:00"],
    });
  });
  assert.deepEqual(await check(undefined, publicPlace, privateDay), {
    hours: [600, 960],
    paid: true,
    admission: 200000,
    accessible: true,
  });
  assert.equal(await check(undefined, publicPlace, privateDay), undefined);
  assert.deepEqual(calls, [
    "/v2/team/credit-usage",
    "/v2/search",
    "/v2/scrape",
  ]);
});

test("a web result needs matching origin, name and coordinates even if the snippet looks correct", async () => {
  for (const change of [
    { url: "https://another.org/" },
    { name: "Other" },
    { geo: { latitude: null, longitude: 3.4 } },
    { geo: { latitude: 7, longitude: 3.4 } },
  ]) {
    const check = siteReader("fake", async (url, init) => {
      if (!init?.body) return credits(10);
      if (String(url).endsWith("search"))
        return Response.json({
          success: true,
          data: {
            web: [
              { title: venue.name, url: website, description: "09:00-19:00" },
            ],
          },
        });
      return response({ ...venue, url: website, ...change });
    });
    assert.equal(
      await check(undefined, { ...target, country: "NG" }, d),
      undefined,
    );
  }
});

test("low credits, stale consent, or throttling prevent further web research", async () => {
  for (const reason of ["low", "stale", "quota"]) {
    const paths: string[] = [];
    const check = siteReader(
      "fake",
      async (url, init) => {
        paths.push(new URL(String(url)).pathname);
        if (!init?.body) return credits(reason === "low" ? 3 : 100);
        return new Response("", { status: 429 });
      },
      async () => reason !== "stale",
    );
    const publicPlace = { ...target, country: "NG" };
    await check(undefined, publicPlace, d);
    await check(undefined, publicPlace, d);
    if (reason === "quota") await check(website, publicPlace, d);
    assert.deepEqual(
      paths,
      reason === "stale"
        ? []
        : reason === "low"
          ? ["/v2/team/credit-usage"]
          : ["/v2/team/credit-usage", "/v2/search"],
    );
  }
});

test("follow a venue's same-origin menu once and reject foreign currency or another owner", async () => {
  const cafe = { ...target, activity: "cafe" as const };
  for (const [link, owner, currency, price] of [
    ["/menu", cafe.name, "NGN", 120000],
    ["/menu", "Unrelated Cafe", "NGN", undefined],
    ["/menu", cafe.name, "GBP", undefined],
    ["https://other.example.org/menu", cafe.name, "NGN", undefined],
    ["/menu.pdf", cafe.name, "NGN", undefined],
  ] as const) {
    const seen: string[] = [];
    const reader = siteReader("fake", async (_, init) => {
      if (!init?.body) return credits(4);
      const { url } = JSON.parse(String(init.body));
      seen.push(url);
      const data =
        url === website
          ? {
              ...venue,
              "@type": "CafeOrCoffeeShop",
              offers: undefined,
              hasMenu: link,
            }
          : {
              "@type": "Menu",
              provider: { name: owner },
              hasMenuItem: {
                "@type": "MenuItem",
                name: "Rice",
                offers: { priceCurrency: currency, price: 1200 },
              },
            };
      return Response.json({
        success: true,
        data: {
          rawHtml: page(data),
          metadata: { sourceURL: url, statusCode: 200 },
        },
      });
    });
    const result = await reader(website, cafe, d);
    assert.ok(result && result !== "closed");
    assert.equal(result.menu, price);
    assert.equal(result.admission, undefined);
    assert.deepEqual(
      seen,
      link === "/menu" ? [website, "https://example.org/menu"] : [website],
    );
  }
});
