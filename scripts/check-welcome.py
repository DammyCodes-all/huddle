"""Run with Python Playwright and Chromium against npm start -- --port 3101."""
import os
from playwright.sync_api import sync_playwright

url = os.getenv("HUDDLE_TEST_URL", "http://127.0.0.1:3101/")
city = dict(city="Lagos", country="NG", currency="NGN", digits=2,
            zone="Africa/Lagos", lat=6.45, lon=3.4)
sent = []


def guest(route):
    body = route.request.post_data_json
    sent.append(body)
    if body["op"] == "cities":
        assert body["country"]=="NG"
        route.fulfill(json={"status": "ok", "value": [city]})
    else:
        route.fulfill(status=403, json={})


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(has_touch=True)
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/api/guest", guest)
    page.route("**/illustrations/*", lambda route: route.abort())
    page.goto(url)
    page.evaluate("document.fonts.ready")
    assert page.evaluate("Array.from(document.querySelectorAll('header img, main img')).slice(0,4).every(i => i.src.startsWith('data:image/svg+xml') && i.naturalWidth > 0)")
    page.wait_for_timeout(900)

    def button(label):
        return page.get_by_role("button", name=label, exact=True)

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    for width, height in [(320, 568), (360, 713), (390, 844), (430, 932), (768, 1024), (1024, 768), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        fits()
        if width <= 430:
            primary = button("Plan something for us").bounding_box()
            assert 48 <= primary["height"] <= 50
            assert primary["width"] <= width * 0.82
            more = button("How it works").bounding_box()
            assert more["y"] + more["height"] <= height
        if os.getenv("SCREENSHOTS"):
            page.screenshot(path=f"/tmp/landing-{width}.png", full_page=True, animations="disabled")
        button("Plan something for us").tap()
        page.get_by_label("Outing name").wait_for()
        fits()
        button("Back to home").click()

    page.emulate_media(reduced_motion="reduce")
    button("How it works").press("Enter")
    assert page.evaluate("document.activeElement.id === 'how-title' && scrollY > 0")
    assert page.get_by_role("listitem").count() == 3
    button("Back to top").press("Enter")
    assert page.evaluate("scrollY === 0 && document.activeElement.tagName === 'H1'")
    assert page.evaluate("document.getAnimations().length === 0")
    page.set_viewport_size({"width":360,"height":713})
    for label in ["I have something in mind", "Plan something for us"]:
        button(label).press("Enter")
        page.get_by_label("Your name").fill("Tobi")
        page.locator('[name=title]').fill("Picnic")
        assert page.locator("main p").count() == 1
        assert not page.locator("output").count()
        assert not button("Create room").count()
        if os.getenv("SCREENSHOTS"):
            page.screenshot(path=f"/tmp/setup-{label[0]}.png", full_page=True)
        page.get_by_label("Outing city").fill("Lagos")
        page.get_by_label("Country").fill("Nigeria" if label.startswith("I") else "ng")
        button("Search locations").click()
        page.get_by_text("Lagos, Nigeria",exact=False).wait_for()
        page.get_by_label("Outing date").fill("2030-04-06")
        page.get_by_role("checkbox").check()
        button("Create room").click()
        page.locator("form [role=alert]").wait_for()
        assert sent[-1] == dict(op="create", title="Picnic", name="Tobi",
                                destination=dict(city, day="2030-04-06"))
        button("Back to home").click()

    button("Join a room").click()
    page.get_by_label("Invite link").wait_for()
    assert page.locator("main p").count() == 1
    page.goto(url + "#room=" + "a"*24 + "." + "b"*64)
    page.get_by_label("Your name").wait_for()
    page.wait_for_function("!document.querySelector('[name=link]')")
    assert not errors, errors
    browser.close()
    print("Welcome checks passed")
