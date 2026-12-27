"""Check the isolated preview after following README.md."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for width, motion in [(320, "reduce"), (1280, "no-preference")]:
        page = browser.new_page(has_touch=True, reduced_motion=motion,
                                viewport={"width": width, "height": 844})
        page.set_default_timeout(4000)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(os.getenv("HUDDLE_REVIEW_URL", "http://127.0.0.1:3102/check-in/"))

        def choose(label):
            button = page.get_by_role("button", name=label, exact=True)
            if width == 320:
                button.tap()
            else:
                button.press("Enter")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), label
            assert not errors, errors

        def check_host(total):
            choose("Host")
            assert page.locator(".row strong").inner_text() == f"{total} people joined"
            assert page.locator(".row span").inner_text() == "4 ready"
            assert page.locator(".crew svg").count() == total
            assert not page.locator(".crew").inner_text().strip()
            assert page.locator(".row").evaluate("el => el.scrollWidth <= el.clientWidth")

        check_host(5)
        choose("Guest")
        page.locator("#name").fill("Ada")
        choose("See all")
        choose("Toast")
        choose("Use this avatar")
        assert page.locator("#name").input_value() == "Ada"
        assert page.get_by_role("button", name="Toast").get_attribute("aria-pressed") == "true"
        for step in [
            "Join room", "Edit", "Dew", "Save changes", "Go to room",
            "Switch devices", "Get private link", "Simulate expiry",
            "Get a fresh sample link", "Open on new device", "Cancel",
            "Open on new device", "Move my place here",
        ]:
            choose(step)
        assert page.locator("bdi").inner_text() == "Ada"
        check_host(6)
        for step in [
            "Close entry", "Cancel", "Set time", "Save deadline",
            "Preview deadline passing", "Continue with 4 replies",
            "Plan with 4 replies", "Preview new guest entry",
        ]:
            choose(step)
        assert "Entry is closed" in page.locator("h1").inner_text()
        choose("Guest")
        assert page.locator("bdi").inner_text() == "Ada"
        for scenario in ["full", "invalid", "closed", "expired"]:
            page.locator("select").select_option(scenario)
            assert not page.locator("bdi,.crew").count()
        page.close()
    browser.close()
    print("Check-in preview passed")
