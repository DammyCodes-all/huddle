"""Run with Python Playwright and Chromium against the Next development server."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv("HUDDLE_TEST_URL", "http://localhost:3000/").rstrip("/") + "/playground/map"
errors = []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 390, "height": 844},
                            has_touch=True, reduced_motion="reduce")
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    if os.getenv("HUDDLE_MAP_FIXTURE") == "1":
        # Keep the real MapLibre instance, camera and markers. Only substitute
        # the external style and tiles for offline interaction checks.
        print("Using synthetic map data")
        feature = dict(type="Feature", properties={}, geometry=dict(
            type="Polygon", coordinates=[[[3, 6], [4, 6], [4, 7], [3, 7], [3, 6]]]))
        style = dict(version=8, sources={"openmaptiles": dict(type="geojson", data=feature)},
                     layers=[dict(id="land", type="fill", source="openmaptiles",
                                  paint={"fill-color": "#e4eddf"})])
        page.route("https://tiles.openfreemap.org/styles/liberty",
                   lambda route: route.fulfill(json=style, headers={"Access-Control-Allow-Origin": "*"}))

    def tap(name):
        page.get_by_role("button", name=name, exact=True).tap()

    def heading(name):
        expect(page.locator("#sheet h2:visible")).to_have_text(name)

    def open_view(view):
        page.goto(url + "?view=" + view, wait_until="domcontentloaded")
        page.locator("#sheet").wait_for()

    open_view("explore")
    heading("Nike Art Gallery")
    expect(page.locator(".pin")).to_have_count(3, timeout=15000)
    # HTML markers can render before MapLibre has received a single tile.
    # The app drops the progress indicator on data readiness OR fallback.
    expect(page.locator(".map-progress")).to_have_count(0, timeout=18000)
    expect(page.locator("#map canvas")).to_be_visible()
    expect(page.locator(".pin")).to_have_count(3)
    expect(page.locator("#subtitle")).to_contain_text("textiles")
    expect(page.locator("#subtitle")).not_to_contain_text("Admission · Free")
    tap("More details")
    expect(page.locator("#extra")).to_contain_text("Admission · Free")
    tap("Less detail")
    tap("Save privately")
    tap("Saved (1)")
    expect(page.locator(".pin")).to_have_count(1)
    tap("Room")
    heading("No suggestions yet")
    tap("Browse places")
    tap("Show Red Door Gallery")
    heading("Red Door Gallery")
    tap("Suggest to room")
    page.keyboard.press("Escape")
    tap("Room")
    heading("No suggestions yet")
    tap("Explore")
    tap("Next venue")
    tap("Suggest to room")
    tap("Suggest anonymously")
    tap("In room")
    heading("Red Door Gallery")
    tap("List")
    expect(page.locator("#choices button")).to_have_count(1)
    tap("Map")
    tap("Saved (1)")
    heading("Nike Art Gallery")
    tap("Sources and details")
    expect(page.get_by_text("Photo by",exact=False)).to_be_hidden()
    page.locator("dialog[open] summary").click()
    expect(page.locator("dialog[open]")).to_contain_text("FrankvEck")
    page.keyboard.press("Escape")
    tap("Back to room")
    tap("Sol’s matches")
    heading("Nike Art Gallery")
    expect(page.locator("#number [data-wink]")).to_be_visible()
    expect(page.locator("#number .sol-rays")).to_have_css("animation-name", "none")
    assert "origin=" not in page.locator("#actions a").get_attribute("href")
    expect(page.locator("#meta")).to_contain_text("12:00")
    expect(page.locator("#subtitle")).to_contain_text("textiles")
    tap("Review plan")
    expect(page.locator("#extra .day-ticket")).to_contain_text("12:00–1:00 PM")
    tap("See my costs")
    expect(page.locator("dialog[open]")).to_contain_text("1,000")
    page.keyboard.press("Escape")
    tap("Close plan")
    tap("Tuck away venue")
    expect(page.locator("#actions")).to_be_hidden()
    tap("Show venue")
    tap("Next venue")
    heading("Red Door Gallery")
    tap("Review plan")
    tap("See my costs")
    expect(page.locator("dialog[open]")).to_contain_text("2,000")
    page.keyboard.press("Escape")
    tap("Close plan")
    tap("Sources and details")
    expect(page.locator("dialog[open]")).to_contain_text("Red Door Gallery")
    page.keyboard.press("Escape")
    page.set_viewport_size({"width":1280, "height":844})
    expect(page.locator("#handle")).to_be_hidden()
    page.get_by_role("button",name="Previous venue").press("Enter")
    heading("Nike Art Gallery")
    expect(page.locator(".pin[aria-pressed=true]")).to_have_attribute("aria-label","Show Nike Art Gallery")
    page.wait_for_function("""() => document.querySelector('.pin[aria-pressed=true]').getBoundingClientRect().left >
        document.querySelector('#sheet').getBoundingClientRect().right""")
    open_view("stops")
    tap("Review plan")
    expect(page.locator("#extra .stop")).to_have_count(3)
    page.locator("#extra .stop").last.click()
    heading("TCA Gallery")
    tap("Option 2")
    heading("Red Door Gallery")
    expect(page.locator("#extra")).to_contain_text("Shorter option")
    page.goto(url+"?view=none")
    expect(page.locator("h1")).to_contain_text("No match")
    page.set_viewport_size({"width":320,"height":700})
    # Throttle after hydration to exercise List while the tiles load.
    tap("Back to room")
    network = page.context.new_cdp_session(page)
    network.send("Network.enable")
    network.send("Network.emulateNetworkConditions",
                 dict(offline=False, latency=1200, downloadThroughput=32000, uploadThroughput=16000))
    tap("Explore places")
    tap("List")
    expect(page.locator("#choices button")).to_have_count(3)
    network.send("Network.emulateNetworkConditions",
                 dict(offline=False, latency=0, downloadThroughput=-1, uploadThroughput=-1))
    network.detach()
    page.route("**/nike-gallery.jpg",lambda route:route.abort())
    page.route("https://tiles.openfreemap.org/**",lambda route:route.abort())
    open_view("matches")
    expect(page.locator("#status")).to_contain_text("unavailable", timeout=18000)
    expect(page.locator("#visual .sol-fallback")).to_be_visible()
    assert page.locator("#visual img").evaluate("async e=>{await e.decode();return e.naturalWidth>0 && e.currentSrc.includes('sol-exploring')}")
    for i in range(3):
        button = page.locator("#choices button").nth(i)
        button.tap()
        heading(button.locator("div").inner_text().splitlines()[0])
    assert not errors, errors
    browser.close()
