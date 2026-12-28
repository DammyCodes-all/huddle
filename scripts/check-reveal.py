"""Exercise the integrated plan with a synthetic guest in the dev-only map playground."""
import os
from playwright.sync_api import sync_playwright, expect

url = os.getenv("HUDDLE_TEST_URL", "http://localhost:3109").rstrip("/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium",
                                 args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(has_touch=True, reduced_motion="reduce")
    page.set_default_timeout(18000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    def tap(name):
        page.get_by_role("button", name=name, exact=True).tap()

    page.goto(url + "/playground/map?view=confirmed", wait_until="domcontentloaded")
    page.locator(".ticket").wait_for()
    for width, height in [(390, 844), (320, 568), (1280, 820)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.wait_for_timeout(350)
        page.screenshot(path=f"/tmp/plan{width}.png")
        tap("My costs")
        expect(page.locator(".cost-sum strong")).to_have_text("₦1,000")
        assert page.locator("dialog[open]").evaluate("e=>e.scrollWidth===e.clientWidth")
        page.screenshot(path=f"/tmp/cost{width}.png")
        page.keyboard.press("Escape")
        tap("Add to calendar")
        page.screenshot(path=f"/tmp/cal{width}.png")
        expect(page.get_by_text("Download calendar")).to_be_visible()
        page.keyboard.press("Escape")
        tap("Share invite")
        href = page.get_by_text("Share on WhatsApp").get_attribute("href")
        assert "Gallery" not in href and "room%3Dsample" in href
        page.keyboard.press("Escape")
    tap("My RSVP")
    tap("Maybe")
    tap("Save my RSVP")
    expect(page.get_by_role("button", name="Maybe")).to_be_visible()
    page.route("https://tiles.openfreemap.org/**", lambda route: route.abort())
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("main[data-list=true]")).to_be_visible(timeout=20000)
    tap("My costs")
    tap("Done")
    assert not errors, errors
    print("Confirmed plan controls and map fallback passed")
