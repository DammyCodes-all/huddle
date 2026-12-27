"""Run against a production build on port 3101 connected to local Convex.

Creates two synthetic rooms. Only the city lookup and clipboard are simulated.
"""
import os
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for path, title, motion, width in [
        ("I have something in mind", "Coffee", "no-preference", 390),
        ("Plan something for us", "Our day out", "reduce", 1280),
    ]:
        page = browser.new_page(viewport=dict(width=width, height=844),
                                has_touch=True, reduced_motion=motion)
        page.set_default_timeout(7000)
        page.add_init_script("""Object.defineProperty(navigator, "clipboard", {
          value: {writeText: async value => {
            if (window.deny) throw Error();
            window.copied = value;
          }}
        })""")
        ops = []

        def route(request):
            op = request.request.post_data_json["op"]
            ops.append(op)
            if op == "cities":
                city = dict(city="Lagos", country="NG", currency="NGN", digits=2,
                            zone="Africa/Lagos", lat=6.45, lon=3.4)
                request.fulfill(json=dict(status="ok", value=[city]))
            else:
                request.continue_()

        def press(label):
            page.get_by_role("button", name=label, exact=True).tap()

        page.route("**/api/guest", route)
        page.goto("http://127.0.0.1:3101/")
        press(path)
        page.get_by_label("Your name").fill("Tobi")
        page.locator("[name=title]").fill(title)
        page.get_by_label("Country").fill("NG")
        page.get_by_label("Outing city").fill("Lagos")
        press("Search locations")
        page.get_by_role("button", name="Outing date").tap()
        page.locator("dialog [data-day] button:enabled").first.tap()
        press("Preview room")
        assert "create" not in ops
        press("Create room")
        page.get_by_role("heading", name="Invite your friends", exact=True).wait_for()
        if motion == "reduce":
            assert page.locator("main img").evaluate("img => img.currentSrc.endsWith('.png')")
            assert not page.locator("i").count()
        else:
            page.locator("i").first.wait_for(state="attached")
        share = page.get_by_role("link", name="Share on WhatsApp")
        share.wait_for()
        assert ops.count("create") == 1
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.url.split("#")[1].startswith("room=")
        target = urlparse(share.get_attribute("href"))
        assert target.netloc == "wa.me"
        assert parse_qs(target.query)["text"] == [
            page.locator("section p").inner_text() + "\n\n" + page.url
        ]
        expected = parse_qs(target.query)["text"][0]
        press("Copy invite")
        page.get_by_text("Invite copied").wait_for()
        assert page.evaluate("window.copied") == expected
        page.evaluate("window.deny = true")
        press("Invite copied")
        page.get_by_label("Copy the message and link").wait_for()
        assert page.evaluate("document.activeElement.value") == expected
        page.locator("i").first.wait_for(state="detached")
        press("Go to room")
        page.get_by_role("heading", name=title, exact=True).wait_for()
        assert page.get_by_role("link", name="Share on WhatsApp").get_attribute("href")==target.geturl()
        page.evaluate("window.deny = false; window.copied = null")
        press("Copy invite")
        page.get_by_text("Invite copied").wait_for()
        assert page.evaluate("window.copied") == expected
        page.reload()
        page.get_by_role("heading", name=title, exact=True).wait_for()
        assert not page.locator("i").count()
        page.close()
    browser.close()
    print("Invitation checks passed")
