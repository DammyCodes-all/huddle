"""Run after serving build.sh output on port 3112."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for width in (320, 390, 1280):
        page = browser.new_page(viewport=dict(width=width,height=860), has_touch=True,
                                reduced_motion="reduce" if width==320 else "no-preference")
        page.set_default_timeout(4000)
        page.goto(os.getenv("WAITING_URL","http://127.0.0.1:3112/waiting.html"))
        def tap(text):
            page.get_by_role("button",name=text,exact=True).tap()
        page.get_by_text("4 of 6 ready").wait_for()
        assert page.locator(".summary p").count() == 0
        page.evaluate("document.fonts.ready")
        page.locator(".waiting section").evaluate("el=>Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished))")
        if os.getenv("SHOTS"):
            page.screenshot(path=os.environ["SHOTS"]+str(width)+".png",full_page=True)
        share = page.get_by_role("button",name="Invite friends",exact=True)
        assert share.inner_text() == ""
        assert share.bounding_box()["width"] >= 44
        share.press("Enter")
        popup=page.get_by_role("dialog")
        popup.wait_for()
        assert popup.evaluate("el=>getComputedStyle(el).animationName") == ("none" if width==320 else "huddleBubble")
        page.keyboard.press("Escape")
        tap("Reply privately")
        tap("Confirm sample reply")
        page.get_by_text("Your private reply is saved.").wait_for()
        page.get_by_text("4 of 6 ready").wait_for()
        tap("6 joined")
        assert page.locator(".roster .avatar").count()==6
        page.keyboard.press("Escape")
        state=page.get_by_label("Room state")
        state.select_option(label="Ready")
        tap("Close entry")
        tap("Confirm closing entry")
        tap("Find a plan")
        page.get_by_text("Looking for options").wait_for()
        for role in ("Guest","Host"):
            page.get_by_label("View as").select_option(label=role)
            for full in (False,True):
                page.get_by_label("Full room").set_checked(full)
                for i in (0,1,2,3,4):
                    state.select_option(str(i))
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(width,i)
                    assert page.locator(".faces .avatar").count()==(1 if i==0 else 6)
                    assert share.count()==int(i not in (0,4) and not full)
                    assert page.get_by_role("button",name="Share on WhatsApp").count()==int(i==0)
                    assert page.get_by_role("button",name="Copy invite",exact=True).count()==int(i==0)
                    if role=="Guest" and i:
                        assert not page.get_by_text("Room controls").count()
        page.close()
    browser.close()
    print("Waiting room checks passed")
