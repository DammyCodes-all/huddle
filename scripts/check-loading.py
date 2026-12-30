"""Run against a local production build on 3101 with NEXT_PUBLIC_CONVEX_URL set.

Hold individual requests so assertions do not depend on network speed. All room
data is synthetic, including the first Convex subscription snapshot.
"""
import json
import os
import time
from playwright.sync_api import sync_playwright, expect

base = "http://127.0.0.1:3101"
room = "#room=" + "a" * 24
expires = int(time.time() * 1000) + 900_000
city = dict(city="Lagos", zone="Africa/Lagos", day="2027-01-02", country="NG",
            digits=2, currency="NGN", stops=1, lat=6.45, lon=3.4)
place = dict(name="Sample Gallery", url="https://example.org/gallery",
             activity="gallery", start=720, duration=60, costIncomplete=False,
             checked=expires - 900_000, siteHours=False, meal=False)
feed = dict(expires=expires, pending=False, items=[place], shared=[], saved=[])


def snapshot(stage):
    if stage == "expired":
        return None
    value = dict(title="Test day", phase="collecting", names=["Jo"], avatars=[0],
                 entryOpen=True, round=1, progress=None)
    if stage == "reopened":
        value["round"] = 2
    if stage in ("confirmed", "vote"):
        decision = dict(current=dict(stage=stage, version=1, choices=[0], closes=expires),
                        eligible=True, submitted=False)
        if stage == "confirmed":
            decision["winner"] = place
        else:
            value["reveal"] = dict(options=[place], expires=expires)
        value.update(phase=stage, decision=decision)
    return value


def subscribe(ws):
    def receive(raw):
        message = json.loads(raw)
        if "watch" in hold or message["type"] != "ModifyQuerySet":
            return
        updates = [dict(type="QueryUpdated", queryId=q["queryId"], value=snapshot(stage),
                        logLines=[], journal=None) for q in message["modifications"]
                   if q["type"] == "Add"]
        ws.send(json.dumps(dict(type="Transition", modifications=updates,
                               startVersion=dict(querySet=0, ts="AAAAAAAAAAA=", identity=0),
                               endVersion=dict(querySet=message["newVersion"],
                                               ts="AQAAAAAAAAA=", identity=0))))
    ws.on_message(receive)


def guest(route):
    op = route.request.post_data_json["op"]
    if op in hold:
        held[op] = route
    elif op == "connect":
        route.fulfill(json=dict(viewer="b"*64, expiresAt=expires))
    elif op == "resume":
        route.fulfill(json=dict(name="Jo", round=1, role=role, phase=stage,
                                destination=city, answer=None))
    else:
        route.abort()


def release(op, result, status=200):
    for _ in range(100):
        if op in held:
            break
        page.wait_for_timeout(20)
    assert op in held, op
    held.pop(op).fulfill(status=status, json=result)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    errors = []
    page = browser.new_page(has_touch=True, reduced_motion="reduce")
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(9000)
    page.route_web_socket("**/sync", subscribe)
    page.route("**/api/guest", guest)
    button = lambda label: page.get_by_role("button", name=label, exact=True)
    text = lambda label: page.get_by_text(label, exact=True)
    role = "host"
    stage, hold, held = "collecting", set(), {}

    for path in ["/", "/recover"] + ["/share/" + k for k in
            "room invite explore plan vote rsvp album".split()]:
        page.goto(base + path)
        page.reload()
        (button("Back home") if path == "/recover" else button("Join a room")).wait_for()
    print("Reloaded home, recovery and all seven public share routes")

    # Keep the first HTML paint on screen before React runs.
    page.route("**/_next/static/**/*.js*", lambda route: route.abort())
    page.goto(base + "/share/room" + room)
    page.reload()
    text("Opening your room…").wait_for(timeout=5000)
    expect(button("Join a room")).to_be_hidden()
    page.unroute("**/_next/static/**/*.js*")
    hold = {"connect"}
    page.reload()
    text("Opening your room…").wait_for()
    for width in [320, 390, 768, 1024, 1440]:
        page.set_viewport_size(dict(width=width, height=844))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not page.evaluate("document.querySelector('main').getAnimations({subtree:true}).length")
        if width == 390 and os.getenv("SCREENSHOTS"):
            page.screenshot(path="/tmp/room-loading.png")
    release("connect", {}, 503)
    expect(button("Join room")).to_be_hidden()
    hold = {"watch"}
    button("Try again").press("Enter")
    text("Opening your room…").wait_for()
    button("Try again").wait_for(timeout=11000)
    expect(button("Join a room")).to_be_hidden()
    hold.clear()
    button("Try again").press("Enter")
    button("Explore places").wait_for(timeout=8000)
    print("Room pre-hydration, reduced motion, network failure and keyboard retry passed")

    # Observe painted frames, including those before hydration. A returning
    # guest must never pass through Welcome or the extra check-in card.
    page.add_init_script("""
        window.roomFrames = [];
        function sample() {
            const body = document.body;
            if (body && location.hash.startsWith('#room=')) {
                const copy = body.innerText.trim();
                const main = document.querySelector('main');
                const frame = copy.startsWith('Opening your room…') && main &&
                    getComputedStyle(main).display === 'grid' ? 'opening' :
                    document.querySelector('.waiting.decision-room') ? 'room' :
                    copy.slice(0, 50);
                if ((copy || roomFrames.length) && roomFrames.at(-1) !== frame)
                    roomFrames.push(frame);
            }
            requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
    """)
    role = "guest"
    for width in [390, 1280]:
        page.set_viewport_size(dict(width=width, height=844))
        hold = {"resume"}
        page.reload()
        page.wait_for_function("roomFrames.includes('opening')")
        release("resume", dict(name="Jo", round=1, role=role, phase=stage,
                                destination=city, answer=None))
        button("Explore places").wait_for()
        page.wait_for_function("roomFrames.includes('room')")
        frames = page.evaluate("roomFrames")
        assert frames == ["opening", "room"], frames
    stage, hold = "expired", set()
    page.reload()
    text("Session ended").wait_for()
    expect(page.locator("main")).to_have_css("display", "grid")
    stage = "reopened"
    page.reload()
    button("Join the new round").wait_for()
    stage = "collecting"
    print("Guest refresh went directly to the room, expired session stayed styled")

    for width in [390, 1280]:
        page.set_viewport_size(dict(width=width, height=844))
        hold = {"browse", "placeChange", "places"}
        if width == 390:
            page.goto(base + "/share/explore" + room)
            text("Checking local listings…").wait_for(timeout=6000)
            release("browse", feed)
            button("Save privately").wait_for()
        page.reload()
        text("Checking local listings…").wait_for(timeout=6000)
        expect(page.locator(".place-placeholder")).to_have_count(3)
        button("Saved").tap()
        text("Loading saved places…").wait_for()
        button("Room").tap()
        text("Loading suggestions…").wait_for()
        button("Explore").tap()
        if os.getenv("SCREENSHOTS"):
            page.screenshot(path=f"/tmp/explore-loading-{width}.png")
        release("browse", dict(feed, pending=True))
        button("Save privately").wait_for()
        expect(page.locator("#sheet h2")).to_have_text(place["name"])
        text("Checking local listings…").wait_for()
        release("places", {}, 503)
        expect(page.locator("#sheet h2")).to_have_text(place["name"])
        button("Refresh places").tap()
        text("Checking local listings…").wait_for()
        expect(page.locator("#sheet h2")).to_have_text(place["name"])
        release("places", feed)
        expect(button("Save privately")).to_be_enabled()
        button("Save privately").tap()
        text("Saving privately…").wait_for()
        expect(button("Save privately")).to_be_disabled()
        release("placeChange", dict(feed, saved=[place]))
        button("Saved (1)").wait_for()
        print("Explore reload, empty tabs and save passed", width)

    stage, hold = "vote", {"respond"}
    page.goto(base + "/share/vote" + room)
    button("Vote for this").wait_for()
    page.reload()
    button("Vote for this").tap()
    button("Submit vote").tap()
    text("Sending your response…").wait_for()
    expect(button("Submit vote")).to_be_disabled()
    release("respond", {}, 503)
    expect(button("Submit vote")).to_be_enabled()
    print("Vote pending and failure passed")

    stage, hold = "confirmed", {"myPlan", "rsvp"}
    page.goto(base + "/share/plan" + room)
    button("Loading your RSVP and costs…").wait_for(timeout=7000)
    release("myPlan", dict(reply="Maybe"))
    button("Maybe").wait_for()
    page.reload()
    expect(button("Loading your RSVP and costs…")).to_be_disabled()
    button("My costs").tap()
    expect(page.locator("dialog[open]")).not_to_contain_text("Unknown")
    release("myPlan", {}, 503)
    button("Try again").tap()
    text("Loading your RSVP and costs…").wait_for()
    release("myPlan", dict(reply="Maybe", cost=dict(admissionMinor=0, travelMinor=100000)))
    expect(page.locator(".cost-sum strong")).to_have_text("₦1,000")
    page.keyboard.press("Escape")
    button("Maybe").tap()
    button("Going").tap()
    button("Save my RSVP").tap()
    text("Saving your RSVP…").wait_for()
    expect(page.locator("dialog[open] button.option").first).to_be_disabled()
    release("rsvp", {})
    button("Going").wait_for()
    print("Private cost retry and RSVP passed")
    assert not errors, errors
    browser.close()
