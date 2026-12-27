"""Exercise the offline review with Chromium and Python Playwright."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import sys

out = Path(sys.argv[1]).resolve()
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    for width, height in [(320, 568), (390, 844), (768, 900), (1024, 768), (1280, 800), (1440, 900)]:
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=True,
                                reduced_motion="no-preference" if width == 390 else "reduce")
        page.set_default_timeout(4000)
        page.context.set_offline(True)
        page.set_content(out.read_text())
        page.evaluate("document.fonts.ready")
        def tap(name):
            page.get_by_role("button", name=name, exact=True).tap()

        def capture(state):
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight")
            assert page.evaluate("Array.from(document.querySelectorAll('button')).filter(b=>b.offsetWidth).every(b=>b.offsetHeight>=48 && b.offsetWidth>=48)")
            if width in (390, 1280):
                page.screenshot(path=str(out.parent / f"{state}-{width}.png"))

        if width <= 390:
            assert page.locator(".signal").bounding_box()["width"] <= 84
        page.evaluate("""() => {
            window.pops = [];
            document.addEventListener('animationstart', event => {
                if (event.animationName === 'bubble-pop')
                    window.pops.push(event.target.matches('.mine') ? 'sent' : 'received');
            });
        }""")
        tap("5–9 pm")
        page.get_by_text("₦10,000", exact=True).wait_for()
        page.wait_for_timeout(550)
        assert page.evaluate("window.pops") == (["sent", "received"] if width == 390 else [])
        assert page.locator(".thread p:not(:first-child)").evaluate_all("""messages =>
            messages.every(el => ['::before', '::after'].every(part =>
                getComputedStyle(el, part).content === 'none'))""")
        capture("Budget")
        assert page.locator(".thread .tail").count() == 0
        assert page.locator(".context").inner_text().strip() == "Only you"
        assert page.locator(".thread p:not(:first-child)").evaluate_all("""bubbles =>
            bubbles.length === 2 && bubbles.every(el => {
                const style = getComputedStyle(el);
                const left = parseFloat(style.borderBottomLeftRadius);
                const right = parseFloat(style.borderBottomRightRadius);
                return el.matches('.mine') ? right < left : left < right;
            })""")

        assert page.locator(".thread").evaluate("el => el.scrollHeight - el.clientHeight - el.scrollTop < 2")
        field = page.get_by_role("textbox")
        if width == 320:
            field.fill("Maybe 10k or 12k.")
            tap("Send reply")
            page.get_by_role("button", name="Edit last reply").wait_for()
            assert not field.evaluate("el => el === document.activeElement")
            tap("Edit last reply")
            assert field.input_value() == "Maybe 10k or 12k."
        field.fill("I can spend ten thousand naira." if width == 390 else "10,000 Naira.")
        field.press("Enter")
        tap("Firm maximum")
        tap("Live music")
        tap("Skip")
        page.get_by_text("Okay, I think we’ve got everything.", exact=False).wait_for()
        if width == 390:
            assert page.locator(".summary").count() == 0
        page.get_by_text("Your Saturday").wait_for()
        assert page.locator(".thread p + .summary").count() == 1
        page.wait_for_timeout(650)
        assert page.locator(".thread .mine").last.inner_text() == "Skip"
        assert page.locator(".summary").count() == 1
        capture("Review")
        tap("+ Add a need")
        page.get_by_text("Sure, what else", exact=False).wait_for()
        assert page.locator(".choices button").count() == 1
        tap("Never mind")
        tap("+ Add a need")
        need = "I’d like somewhere quiet so we can talk."
        field.fill(need)
        tap("Send reply")
        page.locator(".summary").get_by_text(need).wait_for()
        assert "₦10,000 · Firm maximum" in page.locator(".summary").inner_text()
        assert page.locator(".summary").count() == 1
        page.get_by_role("button", name="Change Interests",exact=False).press("Enter")
        if width == 320:
            page.set_viewport_size(dict(width=320, height=360))
        field.fill("Food")
        field.press("Enter")
        page.locator(".answer").filter(has_text="Food").wait_for()
        assert "₦10,000 · Firm maximum" in page.locator(".summary").inner_text()
        assert need in page.locator(".summary").inner_text()
        tap("Confirm private reply")
        page.get_by_text("Nothing was saved", exact=False).wait_for()
        tap("Review again")
        assert page.locator(".summary").count() == 1
        assert "₦10,000 · Firm maximum" in page.locator(".summary").inner_text()
        assert page.locator(".mine").last.inner_text() == "Food"
        page.close()
    browser.close()
