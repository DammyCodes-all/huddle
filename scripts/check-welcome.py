"""Run with Python Playwright and Chromium against npm start -- --port 3101."""
import os
from base64 import b64decode
from pathlib import Path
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
    page = browser.new_page(has_touch=True, timezone_id="America/Los_Angeles")
    page.clock.set_fixed_time("2027-01-14T23:30:00Z")
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/api/guest", guest)
    page.route("**/illustrations/*", lambda route: route.abort())
    network = page.context.new_cdp_session(page)
    network.send("Network.enable")
    network.send("Network.emulateNetworkConditions", dict(
        offline=False, latency=150, downloadThroughput=180000, uploadThroughput=90000))
    page.goto(url, timeout=30000)
    network.send("Network.emulateNetworkConditions", dict(
        offline=False, latency=0, downloadThroughput=-1, uploadThroughput=-1))
    page.evaluate("document.fonts.ready")
    assert page.evaluate("Array.from(document.querySelectorAll('header img, main img')).slice(0,4).every(i => i.src.startsWith('data:image/svg+xml') && i.naturalWidth > 0)")
    logo = page.locator("header img").get_attribute("src")
    wordmark = Path(__file__).resolve().parents[1] / "public/brand/wordmark.svg"
    assert b64decode(logo.split(",", 1)[1]) == wordmark.read_bytes()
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
        if width in (390, 1280):
            pupil = page.locator('svg[aria-label="Sol"] ellipse').first

            def gaze(delay=460):
                page.wait_for_timeout(delay)
                return pupil.evaluate("""el => {
                    const eye = el.parentElement.getScreenCTM()
                    const pupil = el.getScreenCTM()
                    return [pupil.e - eye.e, pupil.f - eye.f]
                }""")

            sol = page.locator('svg[aria-label="Sol"]')

            def expression():
                return sol.evaluate("""el => {
                    const head = el.querySelector('path[fill="#FFD514"]').parentElement
                    const mouth = el.querySelector('path[fill="#f23824"]').parentElement
                    return [head.getCTM().b, mouth.getCTM().d]
                }""")

            rest = gaze()
            neutral = expression()
            name = page.get_by_label("Your name")
            name.focus()
            x, y = gaze()
            focused = expression()
            assert focused[0] != neutral[0] and focused[1] < neutral[1]
            assert (y > 1 and x < 0) if width == 390 else (x > 2), (x, y)
            name.fill("Alexandra Williams")
            # Sample while the 520 ms typing expression is still active.
            typed = gaze(290)
            assert expression()[1] < focused[1]
            if width == 390:
                assert typed[0] > x, (x, typed)
            page.get_by_label("Outing name").focus()
            assert gaze() != typed
            page.get_by_label("Outing name").blur()
            assert gaze() == rest and expression() == neutral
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
    # A lookup from an abandoned outing must not populate the next form.
    delayed = []
    def hold_lookup(route):
        delayed.append(route)

    page.route("**/api/guest", hold_lookup)
    button("Plan something for us").tap()
    page.get_by_label("Country").fill("NG")
    page.get_by_label("Outing city").fill("Lagos")
    with page.expect_request("**/api/guest"):
        button("Search locations").tap()
    button("Back to home").tap()
    button("I have something in mind").tap()
    page.get_by_label("Outing city").wait_for()
    delayed[0].fulfill(json={"status": "ok", "value": [city]})
    page.wait_for_timeout(300)
    assert page.get_by_label("Outing city").is_visible(), "Stale location from abandoned form"
    page.unroute("**/api/guest", hold_lookup)
    button("Back to home").tap()

    for label in ["I have something in mind", "Plan something for us"]:
        width = 360 if label.startswith("I") else 1280
        page.set_viewport_size({"width":width,"height":730})
        button(label).press("Enter")
        page.get_by_label("Your name").fill("Tobi")
        page.locator('[name=title]').fill("Picnic")
        assert page.locator('svg[aria-label="Sol"]').evaluate("el => !el.getAnimations({subtree:true}).length && !el.hasAttribute('data-focused') && !el.hasAttribute('data-typing')")
        assert page.locator("main p").count() == 1
        assert not page.locator("output").count()
        assert not button("Create room").count()
        if os.getenv("SCREENSHOTS"):
            page.screenshot(path=f"/tmp/setup-{label[0]}.png", full_page=True)
        page.get_by_label("Outing city").fill("Lagos")
        country = page.get_by_role("combobox", name="Country", exact=True)
        options = page.get_by_role("listbox")
        button("Show countries").tap()
        options.wait_for()
        assert options.get_by_role("option").count() > 100
        fits()
        if os.getenv("SCREENSHOTS"):
            page.screenshot(path=f"/tmp/countries-{width}.png", full_page=True)
        country.press("Escape")
        options.wait_for(state="hidden")
        country.tap()
        options.wait_for()
        country.fill("xyzxyz")
        page.get_by_text("No matching country").wait_for()
        country.fill("nig")
        if width == 360:
            options.get_by_role("option", name="Nigeria", exact=True).tap()
        else:
            country.press("ArrowDown")
            country.press("Enter")
        assert country.input_value() == "Nigeria"
        options.wait_for(state="hidden")
        country.fill("ng")
        country.press("Tab")
        assert country.input_value() == "Nigeria"
        assert page.get_by_label("Outing city").evaluate("el => el === document.activeElement")
        button("Search locations").click()
        change = button("Change location, Lagos, Nigeria")
        change.wait_for()
        page.get_by_text("Everyone’s budget is in NGN.").wait_for()
        assert not page.get_by_role("checkbox").count()
        assert button("Preview room").is_disabled()
        trigger = page.get_by_role("button", name="Outing date")
        page.route("**/*.js", lambda route: route.abort())
        trigger.tap()
        page.get_by_role("grid").wait_for()
        page.unroute("**/*.js")
        assert page.locator("dialog[open]").evaluate("el => el.scrollWidth <= el.clientWidth")
        assert page.locator("dialog [data-today] button").is_enabled()
        assert page.locator("dialog [data-today]").get_attribute("data-day") == "2027-01-15"
        assert page.locator('dialog [data-day="2027-01-14"] button').is_disabled()
        page.keyboard.press("Escape")
        page.get_by_role("dialog").wait_for(state="hidden")
        assert trigger.evaluate("el => el === document.activeElement")
        trigger.press("Enter")
        page.locator("dialog nav button").last.click()
        day = page.locator("dialog [data-day]:has(button:enabled)").first
        chosen = day.get_attribute("data-day")
        day.locator("button").press("Enter")
        assert not page.locator("input[name=stops]").count()
        assert button("Preview room").is_enabled()
        fits()
        if os.getenv("SCREENSHOTS"):
            page.screenshot(path=f"/tmp/selected-{width}.png", full_page=True)
            trigger.click()
            page.get_by_role("grid").wait_for()
            page.screenshot(path=f"/tmp/calendar-{width}.png")
            page.keyboard.press("Escape")
        before = len(sent)
        button("Preview room").press("Enter")
        page.get_by_role("heading", name="Room preview").wait_for()
        assert page.locator("time").get_attribute("datetime") == chosen
        assert page.locator("form svg text").text_content() == str(int(chosen[-2:]))
        assert page.locator("bdi").inner_text() == "Picnic"
        assert "Tobi" not in page.locator("main").inner_text()
        button("Edit").tap()
        assert page.get_by_label("Your name").input_value() == "Tobi"
        title = "W"*48 if width == 360 else "Saturday with the whole crew in Lagos"
        page.locator('[name=title]').fill(title)
        assert page.locator("#title-count").inner_text() == f"{len(title)} / 48 characters"
        button("Preview room").tap()
        assert page.locator("bdi").inner_text() == title
        assert page.locator("time").get_attribute("datetime") == chosen
        for size in [320,390,768,1024,1440,width]:
            page.set_viewport_size({"width":size,"height":844})
            fits()
            assert page.locator("bdi").evaluate("el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1")
        if os.getenv("SCREENSHOTS"):
            page.screenshot(path=f"/tmp/preview-{width}.png", full_page=True)
        assert len(sent) == before
        button("Create room").click()
        page.locator("form [role=alert]").wait_for()
        assert sent[-1] == dict(op="create", title=title, name="Tobi", isIdea=label.startswith("I"),
                                destination=dict(city, day=chosen, stops=1))
        button("Edit").click()
        change.click()
        page.get_by_label("Country").wait_for()
        assert not trigger.count()
        button("Back to home").click()

    button("Join a room").click()
    page.get_by_label("Invite link").wait_for()
    page.get_by_text("Friends see your name and avatar. Your answers stay private.").wait_for()
    page.goto(url + "#room=" + "a"*24 + "." + "b"*64)
    page.get_by_label("Your name").wait_for()
    page.wait_for_function("!document.querySelector('[name=link]')")
    assert page.locator("header img").get_attribute("src") == "/brand/wordmark.svg"
    assert not errors, errors
    browser.close()
    print("Welcome checks passed")
