"""Exercise the approved UI against local Convex. Simulate external voice and AI responses only."""
from datetime import datetime, timezone, timedelta
import os
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3101/"
city = dict(city="Lagos", country="NG", currency="NGN", digits=2,
            zone="Africa/Lagos", lat=6.45, lon=3.4,
            day=(datetime.now(timezone.utc)+timedelta(days=4)).date().isoformat(), stops=1)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
        args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
    for width in [320,390,1280]:
        page=browser.new_page(viewport=dict(width=width,height=844),has_touch=True,
                              reduced_motion="no-preference" if width==390 else "reduce")
        page.set_default_timeout(15000)
        result=page.request.post(base+"api/guest", headers={"origin":base[:-1]},
                                 data=dict(op="create",name="Jo",title="Dinner",destination=city))
        assert result.ok
        events=[]
        def simulate(route):
            data=route.request.post_data_json
            if data["op"] not in ("voice","suggest"):
                route.continue_()
                return
            assert data["consent"] and data["round"]==1
            events.append(data["op"])
            if data["op"]=="voice":
                assert len(data["audio"])>16
                route.fulfill(json="Dinner after five")
            elif width==320:
                route.fulfill(status=503,body="{}")
            else:
                route.fulfill(json=dict(availability="5–9 pm",limit="approximate",amount=12000,
                                        transportIncluded=True,details={"dietary":{"text":"no nuts","firm":True}}))
        page.route("**/api/guest",simulate)
        page.goto(base+"#room={roomId}.{invite}".format(**result.json()))
        def tap(name):
            page.get_by_role("button",name=name,exact=True).tap()
        tap("Reply privately")
        field=page.get_by_role("textbox")
        tap("Dictate reply")
        page.get_by_text("Listening",exact=False).wait_for()
        tap("Cancel dictation")
        assert events==[]
        tap("Dictate reply")
        page.get_by_text("Listening",exact=False).wait_for()
        page.wait_for_timeout(600)
        assert events==[]
        tap("Send audio to AssemblyAI")
        field.wait_for()
        assert field.input_value()=="Dinner after five" and events==["voice"]
        assert page.evaluate("document.activeElement.tagName!=='TEXTAREA'")
        message="5–9 pm, about 12k including my ride home, no nuts"
        field.fill(message)
        tap("Draft with Sol")
        if width==320:
            page.get_by_text("Sol couldn’t draft",exact=False).wait_for()
            assert field.input_value()==message
            tap("All day")
            tap("I’m flexible")
        else:
            tap("Rough target")
        tap("Skip")
        page.get_by_text("Anything I should plan around?",exact=True).wait_for()
        tap("Skip")
        page.get_by_role("button",name="Confirm reply").wait_for()
        assert events==["voice","suggest"]
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        tap("Confirm reply")
        tap("Edit my reply")
        summary=page.locator(".sol-reply .summary").inner_text()
        if width==320:
            assert "I’m flexible" in summary
        else:
            assert "₦12,000 · Rough target" in summary and "no nuts · Firm" in summary
        assert "Add an interest" in summary
        page.close()
    browser.close()
    print("Conversation controls, consent, provider fallback and private saves passed")
