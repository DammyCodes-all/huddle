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


private_drafts = {}
def guest(route):
    op = route.request.post_data_json["op"]
    if op in hold:
        held[op] = route
    elif op == "saveDraft":
        data = route.request.post_data_json
        revision = data["revision"] + 1
        private_drafts["unfinished"] = dict(body=data["body"], revision=revision)
        route.fulfill(json=revision)
    elif op == "connect":
        route.fulfill(json=dict(viewer="b"*64, expiresAt=expires))
    elif op == "resume":
        route.fulfill(json=dict(name="Jo", round=1, role=role, phase=stage,
                                destination=city, answer=None, **private_drafts))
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
        if (location.pathname === "/share/room" && location.hash.startsWith("#room=")) {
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
                if (!roomFrames.includes("room") && roomFrames.length < 12) requestAnimationFrame(sample);
            }
            requestAnimationFrame(sample);
        }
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

    # Wait for a real room snapshot before showing the invitation.
    role, hold = "host", {"cities", "create", "resume"}
    page.set_viewport_size(dict(width=390, height=844))
    page.goto(base + "/")
    button("Plan something for us").tap()
    page.get_by_label("Your name").fill("Jo")
    page.locator("[name=title]").fill("Gallery Saturday")
    page.get_by_label("Country").fill("NG")
    page.get_by_label("Outing city").fill("Lagos")
    button("Search locations").tap()
    release("cities", dict(status="ok", value=[
        {k: v for k, v in city.items() if k not in ["stops", "day"]}]))
    page.get_by_role("button", name="Outing date").tap()
    page.locator("dialog [data-day] button:enabled").first.tap()
    button("Preview room").tap()
    button("Create room").tap()
    text("Creating room…").wait_for()
    release("create", dict(roomId=room[6:], invite="c"*64))
    text("Opening your room…").wait_for()
    release("resume", dict(name="Jo", round=1, role=role, phase=stage,
                           destination=city, answer=None))
    button("Go to room").wait_for()
    expect(text("Connecting to Huddle…")).to_be_hidden()
    hold = {"watch"}
    button("Go to room").tap()
    button("Room controls").wait_for()
    print("Room creation, invitation and entry passed")

    # The live subscription must survive local navigation. Hold any replacement
    # query so a second boot screen fails instead of passing on fast networks.
    hold = {"watch", "profile", "save", "converse"}
    button("Room controls").tap()
    button("Back to room").tap()
    page.locator(".account").tap()
    button("Edit my profile").tap()
    page.get_by_label("Your name").fill("Joey")
    button("Save changes").tap()
    text("Saving profile…").wait_for()
    release("profile", {})
    expect(page.locator(".account")).to_contain_text("Joey")
    button("Reply privately").tap()
    button("All day").tap()
    release("converse", {}, 503)
    button("Try Sol again").tap()
    release("converse", dict(reply="What is your budget?", chips=["Flexible"],
                             draft=dict(time=None, budget=None, interest=None, details={})))
    page.get_by_label("Reply to Sol").fill("10k max, cinema, somewhere quiet")
    button("Send reply").tap()
    release("converse", dict(reply="What time are you free?", chips=["All day"],
        draft=dict(time={"from":0,"until":1440}, budget=dict(kind="firm", amountMinor=1000000),
                   interest="cinema", details=dict(needs=dict(text="Quiet",firm=False)))))
    expect(button("Review my reply")).to_have_count(0)
    button("Confirm reply").tap()
    text("Saving…").wait_for()
    release("save", {})
    button("Edit my reply").wait_for()
    print("Host controls, profile and private reply retained the live room")

    role, hold = "guest", {"connect", "join"}
    page.reload()  # Visit the invitation from a new guest session.
    release("connect", {}, 403)
    page.get_by_label("Your name").fill("Jo")
    button("Join room").tap()
    text("Joining the room…").wait_for()
    hold = {"resume"}
    release("join", {})
    text("Opening your room…").wait_for()
    release("resume", dict(name="Jo", round=1, role=role, phase=stage,
                           destination=city, answer=None))
    button("Go to room").wait_for()
    hold = {"watch"}
    button("Go to room").tap()
    button("Explore places").wait_for()
    print("First join still checks in once and keeps its subscription")

    hold = {"recover"}
    page.goto(base + "/recover#" + room[6:] + "." + "d"*64)
    button("Move my place here").tap()
    text("Moving…").wait_for()
    release("recover", {})
    button("Explore places").wait_for()
    hold = {"connect", "requestEntry", "claimEntry"}
    page.goto(base + "/share/invite" + room)
    release("connect", {}, 403)
    page.get_by_label("Your name").fill("Lee")
    button("Request to join").tap()
    release("requestEntry", dict(code="1234"))
    button("Check access").tap()
    text("Checking access…").wait_for()
    hold.clear()
    release("claimEntry", True)
    button("Explore places").wait_for()
    print("Session transfer and approved entry reached the room directly")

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
    button("Submit vote").tap()
    release("respond", {})
    button("Wait in room").wait_for()
    expect(button("Submit vote")).to_have_count(0)
    print("Vote pending, retry and success before the live update passed")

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
    # Incomplete AI output must not strand a guest or save an unseen reply.
    private_drafts.clear()
    stage, role, hold = "collecting", "guest", {"converse", "save"}
    page.set_viewport_size(dict(width=390, height=844))
    page.goto(base + "/share/room" + room)
    button("Reply privately").tap()
    def sol_turn(message, reply, draft):
        expect(button("Send reply")).to_be_disabled()
        page.get_by_label("Reply to Sol").fill(message)
        button("Send reply").tap()
        release("converse", dict(reply=reply, draft=draft, chips=["Edit needs"]))
        page.wait_for_function("() => !document.querySelector('.thread > p:last-of-type').classList.contains('mine')")
    draft = dict(time={"from":0, "until":1440}, budget=dict(kind="firm", amountMinor=4000000),
                 interest=None, details={})
    sol_turn("All day, 40k, beach and food", "Any specific needs or deal-breakers?", draft)
    text("I still need an activity for your reply. What sounds fun?").wait_for()
    # Older bubbles must survive even when the model context rolls over.
    for index in range(8):
        sol_turn("Keep my budget " + str(index), "Any needs or deal-breakers?", draft)
        expect(button("Send reply")).to_be_disabled()
        page.get_by_text("Any needs or deal-breakers?", exact=True).nth(index).wait_for()
    sol_turn("none", "Here’s a summary. Please review", draft)
    expect(text("I still need an activity for your reply. What sounds fun?")).to_have_count(2)
    assert "save" not in held
    text("Draft saved").wait_for()
    page.evaluate("sessionStorage.clear()")
    page.reload()
    button("Reply privately").tap()
    text("All day, 40k, beach and food").wait_for()
    text("Keep my budget 7").wait_for()
    expect(button("Review my reply")).to_have_count(0)
    sol_turn("Restaurant and beach", "What time are you free?",
             dict(draft, interest="restaurant", needsSkipped=True,
                  details=dict(interests=dict(text="Beach",firm=False))))
    text("Check your answers below. Tap Confirm reply to save them.").wait_for()
    expect(button("Confirm reply")).to_be_enabled()
    assert "save" not in held
    button("Back to room").tap()
    button("Reply privately").tap()
    button("Confirm reply").wait_for()
    button("Confirm reply").tap()
    text("Saving…").wait_for()
    trip = held["save"].request.post_data_json["answer"]["trip"]
    assert trip["budgetMinor"] == 4000000 and trip["interest"] == "restaurant"
    release("save", {})
    button("Edit my reply").wait_for()
    assert not page.evaluate("Object.keys(sessionStorage).some(k => k.includes(':draft:'))")
    print("Sol partial review, reload, return to chat and explicit save passed")

    # A stale AI question must not hide the final preview.
    private_drafts.clear()
    page.reload()
    button("Reply privately").tap()
    blank = dict(time=None, budget=None, interest=None, details={})
    sol_turn("I'll be free all day..", "What is your budget?", blank)
    sol_turn("My maximum is 40 k", "What activity sounds good?",
             dict(draft, time=None))
    sol_turn("A park", "Any needs or deal-breakers?", dict(draft, time=None, interest="park"))
    sol_turn("none", "What time are you free?", blank)
    expect(button("Confirm reply")).to_be_enabled()
    expect(button("Review my reply")).to_have_count(0)
    assert "save" not in held
    text("Draft saved").wait_for()
    # Simulate a pre-fix checkpoint with the last answer missing from JSON.
    old = private_drafts["unfinished"]
    body = json.loads(old["body"])
    assert body["draft"]["time"] == {"from":0,"until":1440}
    body["draft"]["time"] = None
    question = "What time are you free?"
    body["messages"] += [dict(mine=True,text="All day"),dict(text=question)]
    body["previous"].append(dict(message="All day",reply=question,chips=["All day"]))
    old["body"] = json.dumps(body)
    page.reload()
    button("Reply privately").tap()
    expect(button("Confirm reply")).to_be_enabled()
    expect(text(question)).to_have_count(0)
    assert "save" not in held
    print("Sol automatic preview and recovery of stalled drafts passed")

    assert not errors, errors
    browser.close()
