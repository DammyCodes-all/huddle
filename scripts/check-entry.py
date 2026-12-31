"""Run with local Convex and production Next on port 3101. Synthetic rooms only."""
from datetime import datetime, timezone, timedelta
import os
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3101/"
now = datetime.now(timezone(timedelta(hours=1)))
day = (now + timedelta(days=4)).date().isoformat()
city = dict(city="Lagos", country="NG", currency="NGN", digits=2,
            zone="Africa/Lagos", lat=6.45, lon=3.4, day=day, stops=1)


def press(page, name):
    page.get_by_role("button", name=name, exact=True).tap()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    def device(width):
        page = browser.new_page(viewport=dict(width=width, height=844),
                                has_touch=True, reduced_motion="reduce")
        page.set_default_timeout(8000)
        return page

    host, guest, moved, outsider = [device(w) for w in (1280, 320, 390, 390)]
    host.add_init_script('Object.defineProperty(navigator,"clipboard",{value:null})')
    result = host.request.post(base+"api/guest", headers={"origin": base[:-1]},
                               data=dict(op="create", name="Tola", title="Movie",
                                         destination=city))
    assert result.ok
    link = base+"#room={roomId}.{invite}".format(**result.json())
    host.goto(link)

    host.get_by_role("button", name="Copy invite").wait_for()
    assert "wa.me/" in host.get_by_role("link", name="WhatsApp").get_attribute("href")

    share = host.get_by_role("link", name="Share on WhatsApp").get_attribute("href")
    press(host, "Room controls")
    host.get_by_text("1 person joined").wait_for()
    guest.add_init_script('Object.defineProperty(navigator,"clipboard",{value:null})')
    network = guest.context.new_cdp_session(guest)
    network.send("Network.enable")
    network.send("Network.emulateNetworkConditions", dict(
        offline=False, latency=100, downloadThroughput=192000, uploadThroughput=64000))
    guest.set_default_timeout(20000)
    shared_link = parse_qs(urlsplit(share).query)["text"][0].splitlines()[-1]
    assert shared_link == link.replace("/#room=", "/share/room#room=")
    guest.goto(shared_link)
    guest.get_by_label("Your name").fill("Ada")
    guest.emulate_media(reduced_motion="no-preference")
    press(guest, "See all")
    assert guest.locator(".checkin section").evaluate("el=>getComputedStyle(el).animationName")=="huddleBubble"
    choices = guest.locator(".grid button")
    assert choices.count() == 12
    assert choices.last.evaluate("el=>getComputedStyle(el).animationName")=="huddlePop"
    choices.last.press("Enter")
    assert guest.evaluate("document.documentElement.scrollWidth<=innerWidth")
    press(guest, "Use this avatar")
    press(guest, "Join room")
    assert guest.evaluate("document.documentElement.scrollWidth<=innerWidth")
    press(guest, "Edit")
    guest.get_by_label("Your name").fill("Adanna")
    press(guest, "Save changes")
    guest.get_by_text("Adanna", exact=True).wait_for()
    host.get_by_text("2 people joined").wait_for()
    assert host.locator(".crew svg").count() == 2
    assert "Adanna" not in host.locator("main").inner_text()
    press(host, "Back to room")
    press(host, "Invite friends")
    assert host.get_by_role("link",name="Share on WhatsApp").get_attribute("href") == share
    press(host, "Copy invite")
    assert host.get_by_label("Copy the message and link").input_value().endswith("\n\n"+shared_link)
    host.keyboard.press("Escape")
    press(host, "Room controls")
    press(host, "Set time")
    host.locator("#time").fill((now+timedelta(days=1)).strftime("%Y-%m-%dT18:00"))
    press(host, "Save deadline")
    host.get_by_text("6:00 PM", exact=False).wait_for()
    press(host, "Edit")
    press(host, "Remove deadline")
    host.get_by_text("No deadline").wait_for()
    press(host, "Close entry")
    press(host, "Close entry")
    host.get_by_text("Closed to new guests").wait_for()
    outsider.goto(link)
    outsider.get_by_label("Your name").fill("New")
    press(outsider, "Join room")
    outsider.get_by_text("No new guests").wait_for()
    # Reload returns to the waiting room. On narrow phones the name is
    # visually hidden, but the profile button still owns the saved identity.
    guest.reload()
    profile = guest.locator(".account")
    profile.wait_for()
    assert profile.locator("bdi").text_content() == "Adanna"
    profile.tap()
    press(guest, "Switch devices")
    press(guest, "Get private link")
    press(guest, "Copy private link")
    transfer = guest.get_by_label("Private recovery link").input_value()
    moved.goto(transfer)
    press(moved, "Move my place here")
    moved.locator(".account").wait_for()
    assert moved.locator(".account bdi").text_content() == "Adanna"
    moved.get_by_text("Entry closed",exact=True).wait_for()
    assert moved.locator(".summary p").count() == 0
    press(moved, "2 joined")
    assert moved.locator(".roster .avatar").count() == 2
    moved.keyboard.press("Escape")
    if os.getenv("HUDDLE_ENTRY_ONLY") == "1":
        browser.close()
        print("Guest check-in, room controls, reload and transfer passed")
        raise SystemExit(0)
    def no_ai(route):
        if route.request.post_data_json.get("op")=="converse":
            route.fulfill(status=503,body="{}")
        else:
            route.continue_()
    moved.route("**/api/guest", no_ai)
    press(moved, "Reply privately")
    press(moved, "All day")
    moved.get_by_text("Sol’s AI is unavailable right now",exact=False).wait_for()
    moved.get_by_label("Free from").fill("18:00")
    moved.get_by_label("Back by").fill("22:00")
    press(moved, "Use times")
    moved.get_by_label("Amount (NGN)").fill("10000")
    press(moved, "Use budget")
    moved.get_by_label("Activity").select_option("cinema")
    press(moved, "Use activity")
    moved.get_by_role("textbox", name="Need", exact=True).fill("Somewhere quiet")
    press(moved, "Save need")
    summary=moved.locator(".summary")
    summary.get_by_text("Cinema",exact=True).wait_for()
    assert "₦10,000 · Firm maximum" in summary.inner_text()
    assert "Somewhere quiet" in summary.inner_text()
    assert moved.evaluate("document.documentElement.scrollWidth<=innerWidth")
    press(moved, "+ Add travel estimates")
    press(moved, "Start at Lagos centre")
    moved.get_by_role("dialog").get_by_role("checkbox").check()
    press(moved, "Use travel settings")
    summary.get_by_text("Sharing enabled",exact=False).wait_for()
    def reject_save(route):
        if route.request.post_data_json["op"] == "save":
            route.fulfill(status=503,body="{}")
        else:
            route.continue_()
    moved.route("**/api/guest", reject_save)
    press(moved, "Confirm reply")
    moved.locator('.summary [role="alert"]').wait_for()
    assert "Somewhere quiet" in summary.inner_text()
    moved.unroute("**/api/guest", reject_save)
    press(moved, "Confirm reply")
    moved.get_by_role("button",name="Edit my reply",exact=True).wait_for()
    moved.reload()
    press(moved, "Go to room")
    press(moved, "Edit my reply")
    summary.get_by_text("Cinema",exact=True).wait_for()
    assert "₦10,000 · Firm maximum" in summary.inner_text()
    assert "Somewhere quiet" in summary.inner_text()
    assert "Sharing enabled" in summary.inner_text()
    for op in ["shared","resume"]:
        result=host.evaluate("""async body=>{
            const res=await fetch("/api/guest", {method:"POST",
              headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
            return {status:res.status, body:await res.text()};
        }""", dict(op=op,roomId=link.split("=")[1].split(".")[0]))
        assert result["status"]==200, (op, result["status"])
        assert "Somewhere quiet" not in result["body"] and "budgetMinor" not in result["body"]
    moved.get_by_role("button",name="Change Travel estimates",exact=False).tap()
    press(moved, "Remove starting area")
    press(moved, "Continue without sharing")
    press(moved, "Confirm reply")
    press(moved, "Edit my reply")
    moved.get_by_role("button",name="+ Add travel estimates").wait_for()
    guest.get_by_text("Session ended.", exact=False).wait_for()
    outsider.goto(transfer)
    press(outsider, "Move my place here")
    outsider.get_by_text("already used", exact=False).wait_for()
    browser.close()
    print("Guest check-in, room controls and transfer checks passed")
