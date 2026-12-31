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
        site: "example.org",
        checked: Date.now(),
        siteHours: true,
        wheelchair: true,
        admissionMinor: 20 * unit,
        evidence: ["siteHours", "wheelchair", "admissionMinor"].map((key) => ({
          key,
          source:
            key === "siteHours" ? "example.org" : "OpenStreetMap + example.org",
          checked: Date.now(),
          day: d.day,
        })),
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

const identity =
  "<title>Visit · Test Gallery</title><address>1 Market Street<br>Lagos</address>";
const listed = {
  ...target,
  locality: "Lagos",
  street: "Market Street",
  house: "1",
};
test("visible hours, access, gate prices and dated closures require the right branch", () => {
  const html =
    identity +
    `<p>Park opening hours Mon – Sun 11:00 AM – 10:00 PM</p>
 <p>Office</p><p>Mon – Fri | 10:00 AM – 6:00 PM</p>
 <p>Adults ₦1,000 · ₦500 children under 12. Payable at the gate.</p>
 <p>Last admission: 8:30 pm</p><p>Step-free entrance</p>
 <p>Accessible toilets</p><p hidden>Free entry</p>
 <script>Closed on Tuesday</script><del>General admission: ₦500</del>`;
  const day = { ...d, day: "2027-01-05" };
  assert.deepEqual(inspectPage(html, listed, day), {
    hours: [660, 1320],
    paid: true,
    admission: 100000,
    lastEntry: 1230,
    stepFree: true,
    accessibleToilet: true,
  });
  assert.equal(inspectPage(html, { ...listed, house: "2" }, day), undefined);
  assert.equal(
    inspectPage(html, listed, day, "https://example.org"),
    undefined,
  );
  for (const closure of [
    "Closed on Tuesday",
    "Closed 2027-01-05",
    "5 January 2027: closed",
    "Closed 4–6 January 2027",
    "Closed until further notice",
  ])
    assert.equal(
      inspectPage(html + "<p>" + closure + "</p>", listed, day),
      "closed",
      closure,
    );
});
test("discovered plain pages need canonical origin and geolocation; discrepancies narrow evidence", () => {
  const html =
    '<title>Test Gallery</title><link rel="canonical" href="https://example.org/visit"><meta name="geo.position" content="6.45;3.4"><p>Sunday: 10:00–17:00</p>';
  assert.deepEqual(inspectPage(html, target, d, "https://example.org"), {
    hours: [600, 1020],
  });
  assert.equal(inspectPage(html, target, d, "https://other.org"), undefined);
  assert.equal(inspectPage(html.replace("6.45", "6.49"), target, d), undefined);
  const conflict = inspectPage(
    page(venue) +
      "<p>Daily 10:00 - 17:00</p><p>General admission: NGN 3000</p><p>No wheelchair access</p>",
    target,
    d,
  );
  assert.deepEqual(conflict, {
    hours: [600, 1020],
    paid: true,
    priceConflict: true,
    accessible: false,
  });
});
test("HTML-only menu and access links stay on the verified site and share the three-page limit", async () => {
  const seen: string[] = [];
  const reader = siteReader("mock", async (_, init) => {
    if (!init?.body) return credits(20);
    const { url } = JSON.parse(String(init.body));
    seen.push(url);
    const rawHtml =
      url === website
        ? identity +
          `<a href="/menu%2Epdf">Menu</a><a href="/menu.jpg">Menu</a><a href="https://other.org/menu">Menu</a>
   <a href="/food">Food menu</a><a href="/access">Accessibility</a><a href="/tickets">Tickets</a>`
        : url.endsWith("/food")
          ? `<h1>Menu</h1><table><tr><td>Rice and beans</td><td>₦3,500.50</td></tr></table>
   <p>Set meal per person: NGN 5000</p><p>Mandatory service charge: ₦250</p>`
          : "<h1>Accessibility</h1><p>No step-free access</p><p>Wheelchair accessible toilets</p>";
    return Response.json({
      success: true,
      data: {
        rawHtml,
        metadata: { sourceURL: url, statusCode: 200, contentType: "text/html" },
      },
    });
  });
  const facts = await reader(website, { ...listed, activity: "restaurant" }, d);
  assert.deepEqual(seen, [
    website,
    "https://example.org/food",
    "https://example.org/access",
  ]);
  assert.deepEqual(facts, {
    menu: 350050,
    setMeal: 500000,
    extraCharge: true,
    chargeMinor: 25000,
    stepFree: false,
    accessibleToilet: true,
  });
});
test("ambiguous, outdated or foreign prices never become a verified amount", () => {
  for (const label of [
    "Adults: ₦2500 on weekdays",
    "General admission: USD 20",
    "Adults: ₦1,20",
    "General admission: ₦1,000.999",
    "Prices valid until 2026-05-01</p><p>Adults: ₦100",
  ]) {
    const facts = inspectPage(identity + "<p>" + label + "</p>", listed, d);
    assert.ok(facts && facts !== "closed" && facts.priceConflict);
    assert.equal(facts.admission, undefined);
  }
  for (const ext of [".pdf", ".png", ".PDF/", "%2Ejpeg", ".webp", ".svg"])
    assert.equal(siteUrl(website + ext), undefined);
});

test("last admission applies after travel and extra charges block a firm cap", async () => {
  const destination = {
    ...d,
    city: "Lagos",
    country: "NG",
    zone: "Africa/Lagos",
    lat: target.lat,
    lon: target.lon,
  };
  const answer = {
    availability: "morning",
    trip: {
      from: 540,
      until: 1100,
      budgetMinor: 200000,
      currency: d.currency,
      interest: "museum" as const,
      travel: {
        mode: "walk" as const,
        consent: true as const,
        lat: 6.46,
        lon: 3.4,
        area: "private",
      },
    },
  };
  const properties = {
    name: target.name,
    lat: target.lat,
    lon: target.lon,
    place_id: "123",
    country_code: "ng",
    categories: ["entertainment.museum"],
    datasource: {
      raw: {
        website,
        osm_type: "n",
        osm_id: 41,
        charge: "2000 NGN",
        fee: "yes",
      },
    },
  };
  async function run(note: string) {
    return discover(
      { answers: [answer, answer], destination, revision: "timed" },
      {
        GEOAPIFY_API_KEY: "test",
        OPENROUTESERVICE_API_KEY: "test",
        FIRECRAWL_API_KEY: "test",
      },
      async () => true,
      async (url) => {
        const path = new URL(String(url)).pathname;
        if (path.endsWith("credit-usage")) return credits(10);
        if (path.endsWith("scrape"))
          return Response.json({
            success: true,
            data: {
              rawHtml: page(venue) + "<p>" + note + "</p>",
              metadata: { sourceURL: website, statusCode: 200 },
            },
          });
        if (path.includes("/v2/place"))
          return Response.json({ features: [{ properties }] });
        if (path.includes("directions"))
          return Response.json({
            routes: [{ summary: { duration: 600, distance: 800 } }],
          });
        return Response.json({
          features: [{ properties: { time: 600, distance: 800 } }],
        });
      },
    );
  }
  const [good, late, extra] = await Promise.all([
    run("Last entry: 09:10"),
    run("Last entry: 09:09"),
    run("Mandatory booking fee: ₦200"),
  ]);
  assert.equal(good[0]?.start, 550);
  assert.equal(good[0]?.facts?.lastEntry, 550);
  assert.deepEqual(late, []);
  assert.deepEqual(extra, []);
});
test("a non-HTML response cannot provide menu facts", async () => {
  const reader = siteReader("mock", async (_, init) =>
    !init?.body
      ? credits(3)
      : Response.json({
          success: true,
          data: {
            rawHtml: page(venue),
            metadata: {
              sourceURL: website,
              statusCode: 200,
              contentType: "application/pdf",
            },
          },
        }),
  );
  assert.equal(await reader(website, target, d), undefined);
});

test("museum navigation is not a price and date closures override ordinary hours", () => {
  const html =
    identity +
    "<a>Adult learning</a><p>Free entry</p><p>Daily: 10.00–17.00 (Fridays: 20.30)</p><p>Last entry: 16.45 (Fridays: 20.15)</p><p>The Museum is closed 24–26 December.</p>";
  assert.deepEqual(inspectPage(html, listed, d), {
    hours: [600, 1020],
    lastEntry: 1005,
    admission: 0,
  });
  assert.equal(
    inspectPage(html, listed, { ...d, day: "2027-12-25" }),
    "closed",
  );
});

test("six-person Lagos dinner includes return guarantees and never treats a menu sample as a complete bill", async () => {
  const destination = {
    ...d,
    city: "Lagos",
    country: "NG",
    zone: "Africa/Lagos",
    lat: target.lat,
    lon: target.lon,
  };
  const answers: Input["answers"] = Array.from({ length: 6 }, (_, i) => ({
    availability: "dinner",
    trip: {
      from: 1080,
      until: 1320,
      currency: "NGN",
      interest: "restaurant",
      budgetMinor: 1000000,
      travel: {
        mode: "drive",
        consent: true,
        area: "Private",
        lat: 6.46,
        lon: 3.4,
        maxFareMinor: i ? 100000 : 150000,
      },
    },
  }));
  const properties = {
    name: target.name,
    lat: target.lat,
    lon: target.lon,
    place_id: "123",
    country_code: "ng",
    categories: ["catering.restaurant"],
    datasource: { raw: { website, osm_type: "n", osm_id: 41 } },
  };
  const run = async (text: string) => {
    const costs: import("../src/server/itineraries.ts").Cost[][] = [];
    const options = await discover(
      { answers, destination, revision: "dinner" },
      {
        GEOAPIFY_API_KEY: "test",
        OPENROUTESERVICE_API_KEY: "test",
        FIRECRAWL_API_KEY: "test",
      },
      async () => true,
      async (url) => {
        const path = new URL(String(url)).pathname;
        if (path.endsWith("credit-usage")) return credits(10);
        if (path.endsWith("scrape"))
          return Response.json({
            success: true,
            data: {
              rawHtml:
                page({
                  ...venue,
                  offers: undefined,
                  openingHoursSpecification: undefined,
                  openingHours: "24/7",
                }) +
                "<p>" +
                text +
                "</p>",
              metadata: { sourceURL: website, statusCode: 200 },
            },
          });
        if (path.startsWith("/v2/place"))
          return Response.json({ features: [{ properties }] });
        if (path.includes("directions"))
          return Response.json({
            routes: [{ summary: { duration: 600, distance: 800 } }],
          });
        return Response.json({
          features: [{ properties: { time: 600, distance: 800 } }],
        });
      },
      costs,
    );
    return { options, costs };
  };
  const meal = (n: string) =>
    "Set meal per person: ₦" + n + " including all taxes and service charges";
  const [good, over, sample, extra] = await Promise.all([
    run(meal("7,000")),
    run(meal("8,000")),
    run("Set meal: ₦7,000"),
    run(meal("7,000") + "</p><p>Booking fee: ₦100"),
  ]);
  assert.equal(good.options[0]?.facts?.mealTotal, true);
  assert.equal(good.costs[0]?.length, 6);
  assert.deepEqual(good.costs[0]?.[0], {
    admissionMinor: 700000,
    travelMinor: 300000,
    ceiling: true,
    estimated: false,
  });
  assert.equal(good.costs[0]?.[1]?.travelMinor, 200000);
  assert.doesNotMatch(
    JSON.stringify(good.options),
    /maxFare|ceiling|Private|travelMinor/,
  );
  for (const rejected of [over, sample, extra])
    assert.deepEqual(rejected.options, []);
});

test("dated, conditional and conflicting meals cannot bypass price checks", () => {
  const food = { ...listed, activity: "restaurant" as const };
  for (const condition of [
    "Valid until 2026-12-31",
    "Dinner only",
    "Minimum of 4 guests",
    "Supplementary charge for changes",
    "Set menu per person: ₦9000 including VAT and service charge",
  ]) {
    const result = inspectPage(
      identity +
        "<p>Set meal per person: ₦7000 including VAT and service charge</p><p>" +
        condition +
        "</p>",
      food,
      d,
    );
    assert.ok(result && result !== "closed");
    assert.notEqual(result.mealTotal, true, condition);
  }
});

test("only dated screenings at the matched cinema with a known end become time choices", () => {
  const cinema = { ...target, activity: "cinema" as const };
  const location = { name: target.name, geo: venue.geo };
  const event = {
    "@type": "ScreeningEvent",
    name: "Morning Light",
    location,
    startDate: d.day + "T18:00",
    endDate: d.day + "T20:05",
  };
  const data = inspectPage(
    page({
      ...location,
      "@type": "MovieTheater",
      event: [
        event,
        { ...event, endDate: undefined },
        { ...event, location: { ...location, name: "Other branch" } },
        { ...event, startDate: "2027-01-02T17:00" },
        { ...event, eventStatus: "https://schema.org/EventCancelled" },
      ],
    }),
    cinema,
    d,
  );
  assert.ok(data && data !== "closed");
  assert.deepEqual(data.sessions, [
    { title: "Morning Light", start: 1080, duration: 125 },
  ]);
});

test("screenings use the destination day across UTC midnight", () => {
  const location = { name: target.name, geo: venue.geo };
  const read = (zone: string, startDate: string, endDate: string) =>
    inspectPage(
      page({
        ...location,
        "@type": "MovieTheater",
        event: [
          {
            "@type": "ScreeningEvent",
            name: "Light",
            location,
            startDate,
            endDate,
          },
        ],
      }),
      { ...target, activity: "cinema" },
      { ...d, zone },
    );
  assert.deepEqual(
    read("America/New_York", "2027-01-03T23:30Z", "2027-01-04T01:30Z"),
    { sessions: [{ title: "Light", start: 1110, duration: 120 }] },
  );
  assert.deepEqual(
    read("Asia/Tokyo", "2027-01-02T23:00Z", "2027-01-03T01:00Z"),
    { sessions: [{ title: "Light", start: 480, duration: 120 }] },
  );
  assert.deepEqual(
    read("Africa/Lagos", "2027-01-03T22:30Z", "2027-01-03T23:30Z"),
    {},
  );
});

import { parseProposal } from "../src/server/proposal.ts";
import { venueContext } from "../src/venue-context.ts";
test("one hotel answers lunch, swimming, live music and unfamiliar workshop requests independently", () => {
  const location = { name: "Harbour Hotel", geo: venue.geo };
  const offer = (name: string, price: number) => ({
    name,
    price,
    priceCurrency: "NGN",
    validThrough: d.day,
  });
  const event = {
    location,
    startDate: d.day + "T18:00",
    endDate: d.day + "T20:00",
    doorTime: d.day + "T17:30",
    typicalAgeRange: "16-",
    offers: offer("Standard", 5000),
  };
  const hotel = {
    ...location,
    "@type": "Hotel",
    offers: [offer("Room", 65000), offer("Pool day pass", 2500)],
    hasMenu: {
      hasMenuItem: {
        "@type": "MenuItem",
        name: "Rice",
        offers: offer("Lunch", 1500),
      },
    },
    event: [
      { ...event, "@type": "MusicEvent", name: "City Nights" },
      { ...event, "@type": "EducationEvent", name: "Raku workshop" },
      {
        ...event,
        "@type": "MusicEvent",
        name: "Sold out",
        offers: { availability: "https://schema.org/SoldOut" },
      },
    ],
  };
  const read = (label: string) => {
    const idea = parseProposal(label + " at Harbour Hotel")!;
    assert.ok(idea.accepts(location.name));
    assert.equal(idea.accepts("Harbour Hotel Annex"), false);
    const result = inspectPage(
      page(hotel),
      {
        ...target,
        name: location.name,
        activity: idea.category!,
        eventName: idea.eventName,
      },
      d,
    );
    assert.ok(result && result !== "closed");
    assert.doesNotMatch(JSON.stringify(result), /6500000/);
    return result;
  };
  assert.deepEqual(read("Lunch"), { menu: 150000 });
  assert.deepEqual(read("Swimming"), { dayPass: 250000 });
  const concert = read("Concert");
  assert.deepEqual(concert.sessions, [
    {
      title: "City Nights",
      start: 1080,
      duration: 120,
      doors: 1050,
      minimumAge: 16,
      ticketMinor: 500000,
    },
  ]);
  assert.equal(read("Raku workshop").sessions?.[0]?.title, "Raku workshop");
  assert.equal(read("Pottery workshop").sessions, undefined);
  const context = venueContext(
    { activity: "concert", facts: { sessions: concert.sessions } },
    String,
  );
  assert.equal(context.main?.confidence, "listed");
  assert.match(context.check, /5:30 PM.*16\+/);
});

test("standalone events require an exact branch and day and reject expired prices", () => {
  const concert = { ...target, activity: "concert" as const };
  const location = { name: target.name, geo: venue.geo };
  const event = {
    "@type": "MusicEvent",
    location,
    name: "Set",
    startDate: d.day + "T19:00",
    endDate: d.day + "T21:00",
    offers: {
      price: 4500,
      priceCurrency: "NGN",
      priceValidUntil: "2027-01-02",
    },
  };
  assert.deepEqual(inspectPage(page(event), concert, d), {
    sessions: [{ title: "Set", start: 1140, duration: 120 }],
  });
  assert.equal(
    inspectPage(page(event), concert, { ...d, day: "2027-01-04" }),
    undefined,
  );
  assert.equal(inspectPage(page(event), { ...concert, lat: 0 }, d), undefined);
  assert.equal(
    inspectPage(page(event), concert, d, "https://example.org"),
    undefined,
  );
});
