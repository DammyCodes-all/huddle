"""Check a static review build. Pass the build folder and screenshot directory."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root, out = map(Path,sys.argv[1:])
def serve(route):
    file = root / route.request.url.split("review.local/")[1]
    if file.is_file():
        route.fulfill(path=file)
    else:
        route.abort()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium")
    page = browser.new_page(has_touch=True,reduced_motion="reduce")
    page.set_default_timeout(4000)
    page.route("**/*",serve)
    page.goto("http://review.local/index.html")
    page.get_by_text("Palm Sands",exact=True).first.wait_for()
    for mode in ["balanced","single","empty"]:
        page.select_option("select",mode)
        for width in [320,390,768,1024,1280]:
            page.set_viewport_size(dict(width=width,height=844))
            page.evaluate("document.fonts.ready")
            page.evaluate("Promise.all([...document.images].map(img=>img.decode()))")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert "₦10,000" not in page.inner_text("main")
            if width in (390,1280):
                page.screenshot(path=out/f"{mode}-{width}.png",full_page=True)
        if mode=="balanced":
            page.get_by_text("See the other option").tap()
            page.get_by_text("Coconut Cove",exact=True).first.wait_for()
            page.get_by_text("Back to Best Match").click()
        else:
            assert not page.get_by_text("See the other option").count()
        if mode=="empty":
            page.get_by_text("Try again").tap()
            page.get_by_text("Retry requested").wait_for()
            page.get_by_text("Review my reply").tap()
            page.get_by_text("Reviewing privately").wait_for()
            page.select_option("select","guest")
            assert not page.get_by_text("Try again").count()
            continue
        info = page.get_by_role("button",name="Sources and details")
        info.tap()
        assert page.locator("dialog[open]").evaluate("el=>getComputedStyle(el).animationName")=="none"
        sources = page.get_by_role("dialog",name="Sources and details")
        assert "Palm Sands" in sources.inner_text()
        sources.get_by_role("button",name="Close").click()
        assert info.evaluate("el=>el===document.activeElement")
        page.get_by_text("See my costs").focus()
        page.keyboard.press("Enter")
        dialog=page.get_by_role("dialog")
        dialog.wait_for()
        assert "₦10,000" in dialog.inner_text()
        page.keyboard.press("Escape")
        assert not dialog.count()
        if mode=="balanced":
            page.get_by_text("See the other option").click()
            info.press("Enter")
            assert "Coconut Cove" in sources.inner_text()
            page.keyboard.press("Escape")
            page.get_by_text("See my costs").click()
            assert "₦9,900" in dialog.inner_text()
            page.keyboard.press("Escape")
    page.select_option("select","balanced")
    page.emulate_media(reduced_motion="no-preference")
    for width in [320,390,1280]:
        page.set_viewport_size(dict(width=width,height=844))
        info.tap()
        assert sources.evaluate("el=>getComputedStyle(el).animationName")=="huddleBubble"
        assert sources.evaluate("el=>getComputedStyle(el,'::backdrop').animationName")=="huddleDim"
        assert sources.locator("dt").first.evaluate("el=>getComputedStyle(el.parentElement).animationName")=="huddleSettle"
        assert sources.evaluate("el=>el.scrollWidth<=el.clientWidth")
        page.keyboard.press("Escape")
    browser.close()
