"""Use a synthetic WAV microphone with the running review server."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

wav = Path(sys.argv[1]).resolve()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
              f"--use-file-for-fake-audio-capture={wav}"])
    page = browser.new_page(viewport={"width":390, "height":844}, has_touch=True, is_mobile=True, reduced_motion="reduce")
    page.on("pageerror", lambda err: print(err))
    page.goto("http://127.0.0.1:3000/")
    page.set_default_timeout(5000)
    page.get_by_text("All day",exact=True).tap()
    field=page.get_by_role("textbox")
    field.fill("12k")
    mic=page.get_by_role("button",name="Dictate reply")
    mic.tap()
    page.get_by_text("Listening",exact=False).wait_for()
    page.keyboard.press("Escape")
    assert field.input_value()=="12k"
    field.fill("")
    mic.tap()
    page.get_by_text("Listening",exact=False).wait_for()
    page.wait_for_timeout(2700)
    page.screenshot(path=str(wav.parent/"Mic.png"))
    send = page.get_by_role("button", name="Send audio for transcription")
    assert send.locator("svg").inner_html() == page.locator("form .send svg").inner_html()
    send.tap()
    field.wait_for(timeout=40000)
    assert field.input_value(),page.locator(".note").inner_text()
    assert page.locator(".mine").count()==1
    assert page.evaluate("document.activeElement.tagName !== 'TEXTAREA'")
    page.get_by_role("button", name="Send reply").tap()
    page.locator(".mine").nth(1).wait_for()
    assert page.evaluate("document.activeElement.tagName !== 'TEXTAREA'")
    assert page.locator(".mine").count() == 2
    page.goto("http://127.0.0.1:3000/?review")
    page.get_by_role("button", name="+ Add a need").tap()
    mic.tap()
    page.get_by_text("Listening",exact=False).wait_for()
    page.wait_for_timeout(2700)
    send.tap()
    field.wait_for(timeout=40000)
    assert field.input_value()
    field.fill("Can we find a quiet spot?")
    page.get_by_role("button", name="Send reply").tap()
    page.locator(".summary").get_by_text("Can we find a quiet spot?").wait_for()
    assert "₦10,000 · Firm maximum" in page.locator(".summary").inner_text()
    page.add_init_script("""navigator.mediaDevices.getUserMedia = async () => {throw new Error()}""")
    page.goto("http://127.0.0.1:3000/")
    field.fill("After 5")
    mic.tap()
    page.get_by_text("Microphone unavailable",exact=False).wait_for()
    assert field.input_value()=="After 5"
    browser.close()
