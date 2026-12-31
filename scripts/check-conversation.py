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
        held=[]
        messages=[]
        draft={"time":None,"budget":None,"interest":None,"details":{}}

        long_message="I want to unwind after work. " + "A quiet garden sounds good. " * 28
        long_reply="No pressure. " + "A quiet spot could work well after a long day. " * 6
        def update(message, focus):
            global draft
            if message is None:
                if focus=="review":
                    return ("Here’s your reply. What would you like to change?",
                            ["Change budget","Change time"])
                return ("Hi, I’m Sol. When are you free, including your ride home?",
                        ["5–9 PM","All day"])
            messages.append(message)
            if message==long_message.strip():
                return (long_reply,["Review reply"])
            if message=="5–9 PM, dinner sounds good":
                draft["time"]={"from":1020,"until":1260}
                draft["interest"]="restaurant"
                return ("Got it — 5 to 9 PM. What budget feels comfortable, including your ride home?",
                        ["12k firm maximum","I’m flexible"])
            if message=="12k firm maximum":
                draft["budget"]={"kind":"firm","amountMinor":1200000}
                return ("₦12,000 firm maximum. Any dietary needs?",
                        ["No nuts","Skip"])
            if message=="No nuts":
                draft["details"]["dietary"]={"text":"No nuts","firm":True}
                return ("Noted: no nuts. Your reply is ready to review.",
                        ["Skip","Review reply"])
            if message=="One more thing":
                return ("What’s on your mind?", ["Another idea"])
            if message=="Skip":
                return ("Okay. Take a look at your reply before you confirm.",
                        ["Review reply","Change budget"])
            if message=="Change budget":
                return ("What would you like to change about your budget?",
                        ["I’m flexible","Make it rough at 15k"])
            if message in ("Actually make the budget flexible","I’m flexible"):
                draft["budget"]={"kind":"flexible","amountMinor":None}
                return ("Updated to flexible.",
                        ["Make it rough at 15k","Review reply"])
            if message=="Make it rough at 15k":
                draft["budget"]={"kind":"rough","amountMinor":1500000}
                return ("Updated to a rough ₦15,000 target.",
                        ["Review reply","Change time"])
            if message=="Make it firm at 12k":
                draft["budget"]={"kind":"firm","amountMinor":1200000}
                return ("Updated to a firm ₦12,000 maximum.",
                        ["Review reply","Change time"])
            if message=="Another idea":
                return ("Okay. Take a look at your reply before you confirm.",
                        ["Change budget","Change time"])
            return ("Okay. What else would you like to change?",["Review reply"])

        def simulate(route):
            data=route.request.post_data_json
            if data["op"]=="save" and width!=320:
                draft["interest"]=data["answer"]["trip"]["interest"]
                route.continue_()
                return
            if data["op"] not in ("voice","converse"):
                route.continue_()
                return
            assert data["consent"] is True and data["round"]==1
            events.append(data["op"])
            if data["op"]=="voice":
                assert len(data["audio"])>16
                route.fulfill(json="Dinner after five")
                return
            if width==320:
                if len(events)==1:
                    held.append((route,None))
                    return
                route.fulfill(status=503,body="{}")
                return
            assert data["draft"]==draft, (data["draft"], draft)
            recent=data.get("previous",[])
            assert len(recent)<=8 and all(item["message"]!="Try a park" for item in recent)
            if data["message"] is None:
                assert not recent and "summary" not in data
            if data["message"]=="One more thing":
                assert recent[0]["message"]=="5–9 PM, dinner sounds good"
                assert data["summary"]=="Older outing context"
            if data["message"]=="Another idea":
                assert len(recent)==8 and recent[-2]["message"]==long_message.strip()
                assert data["summary"]=="Updated outing context"
                assert recent[0]["message"]=="12k firm maximum"
            if data["message"]=="5–9 PM, dinner sounds good":
                assert len(recent)==1 and "When are you free" in recent[0]["reply"]
                assert recent[0]["message"] is None
            if data["message"]=="No nuts":
                assert "dietary" in data["previous"][-1]["reply"]
                assert data["previous"][-1]["chips"]==["No nuts","Skip"]
                assert data["previous"][-1]["message"]=="12k firm maximum"
            if data["message"]=="Try a park":
                route.fulfill(json=dict(reply="How about a park?",chips=["Skip"],
                                        draft={**draft,"details":{}}))
                return
            reply,chips=update(data["message"],data["focus"])
            response=dict(reply=reply,draft=draft,chips=chips)
            if len(recent)==8:
                response["summary"]="Updated outing context" if data["message"]=="One more thing" else "Older outing context"
            if data["message"]=="5–9 PM, dinner sounds good":
                held.append((route,response))
                return
            route.fulfill(json=response)

        page.route("**/api/guest",simulate)
        page.goto(base+"#room={roomId}.{invite}".format(**result.json()))
        def tap(name):
            page.get_by_role("button",name=name,exact=True).tap()
        tap("Reply privately")
        page.get_by_text("When are you free for the outing in Lagos",exact=False).wait_for()
        assert events==[] and page.locator('[data-state="thinking"]').count()==0
        assert page.get_by_role("textbox").is_enabled()
        rays = page.locator(".chat .sol-rays")
        motion = rays.evaluate("el => getComputedStyle(el).animationName")
        assert motion == ("sol-rays, sol-ripple" if width == 390 else "none")
        if width == 390:
            assert rays.evaluate("""el => {
                const [loop, ripple] = el.getAnimations();
                ripple.pause();
                ripple.currentTime = 0;
                const initial = getComputedStyle(el).d;
                ripple.currentTime = ripple.effect.getTiming().duration / 2;
                // The shoulders of the curls move too, beyond just the tips.
                const firstShoulder = d => d.split("C")[0];
                const changed = firstShoulder(getComputedStyle(el).d) !== firstShoulder(initial);
                const eyes = el.ownerSVGElement.querySelector("#eyes");
                if (eyes.getAnimations().length) return false;
                ripple.play();
                const face = el.ownerSVGElement.querySelector("#face");
                const pose = () => JSON.stringify(face.getBoundingClientRect());
                loop.pause();
                loop.currentTime = 0;
                const start = pose();
                loop.currentTime = loop.effect.getTiming().duration / 4;
                const turn = new DOMMatrix(getComputedStyle(el).transform);
                loop.play();
                return changed && turn.b > 0.99 && pose() === start &&
                    loop.effect.getTiming().iterations === Infinity;
            }""")
        if width==320:
            tap("All day")
            page.locator('[data-state="thinking"]').wait_for()
            page.get_by_role("textbox").fill("Maybe a park")
            held.pop()[0].fulfill(status=503,body="{}")
            assert page.get_by_role("textbox").input_value()=="Maybe a park"
            page.get_by_role("textbox").fill("")
            tap("Try Sol again")
            page.get_by_text("Sol couldn’t process that message",exact=False).wait_for()
            assert events==["converse","converse"]
            assert page.get_by_label("Free from").count()==0
            assert page.get_by_role("button",name="Review my reply").count()==0
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.close()
            continue
        assert events==[]
        field=page.get_by_role("textbox")
        tap("Dictate reply")
        page.get_by_text("Listening",exact=False).wait_for()
        tap("Cancel dictation")
        assert events==[]
        tap("Dictate reply")
        page.get_by_text("Listening",exact=False).wait_for()
        page.wait_for_timeout(600)
        tap("Send audio to AssemblyAI")
        page.wait_for_function("document.querySelector('textarea')?.value==='Dinner after five'")
        assert events==["voice"]
        field.fill("5–9 PM, dinner sounds good")
        tap("Send reply")
        signal=page.locator('.signal[data-state="thinking"]')
        signal.wait_for()
        assert field.is_visible() and field.is_editable()
        field.fill("12k firm maximum")
        field.press("Enter")
        assert page.get_by_role("button",name="Send reply").is_disabled()
        assert page.get_by_role("button",name="Dictate reply").is_disabled()
        if width==390:
            # Sample after the entrance and at least one complete sway and pulse.
            page.wait_for_function("""() => ['sol-reflect','sol-bloom'].every(name =>
                document.querySelector('.signal').getAnimations({subtree:true}).some(a =>
                a.animationName===name && a.effect.getComputedTiming().currentIteration>=1))""")
            sample="""el => [...el.querySelectorAll('svg, .thought i')].map(n=>getComputedStyle(n).transform)"""
            before=signal.evaluate(sample)
            page.wait_for_timeout(320)
            after=signal.evaluate(sample)
            assert before[0]!=after[0] and before[1:]!=after[1:]
        else:
            assert signal.evaluate("el => el.getAnimations({subtree:true}).length===0")
            assert signal.locator(".thought i").first.evaluate("el=>getComputedStyle(el).opacity")=="1"
        route,response=held.pop()
        route.fulfill(json=response)
        page.get_by_text("What budget feels comfortable",exact=False).wait_for()
        assert events==["voice","converse"]
        assert messages[-1]=="5–9 PM, dinner sounds good"
        assert signal.count()==0
        assert field.input_value()=="12k firm maximum"
        assert field.evaluate("el=>document.activeElement===el")
        field.press("Enter")
        page.get_by_text("Any dietary needs?",exact=False).wait_for()
        assert not page.locator(".summary").is_visible()
        assert page.locator(".thread").bounding_box()["height"] > 0.60*844
        assert page.locator(".summary").count()==0
        assert page.get_by_role("button",name="Confirm reply").count()==0
        assert page.locator(".chat .stage").evaluate("el=>getComputedStyle(el,'::after').content")=='"Sol"'
        for bubble,corner in [("p.mine","borderBottomRightRadius"),("p:not(.mine)","borderBottomLeftRadius")]:
            assert page.locator(".thread > "+bubble).last.evaluate("(el,corner)=>getComputedStyle(el)[corner]",corner)=="3px"
        tap("No nuts")
        page.get_by_text("Check your answers below.",exact=False).wait_for()
        assert page.locator(".thread .summary").is_visible()
        assert page.locator(".review-footer").inner_text().strip()=="Confirm reply"
        assert page.get_by_role("dialog").count()==0
        summary=page.locator(".sol-reply .summary")
        summary.get_by_text("₦12,000 · Firm maximum",exact=True).wait_for()
        assert "5:00–9:00 PM" in summary.inner_text()
        summary.get_by_text("No nuts · Firm",exact=False).wait_for()
        field.fill("Try a park")
        assert "Send or clear your unsent message" in page.locator(".review-footer").inner_text()
        assert page.get_by_role("button",name="Confirm reply").is_disabled()
        assert field.input_value()=="Try a park"
        field.press("Enter")
        tap("Keep my draft")
        summary.get_by_text("No nuts · Firm",exact=False).wait_for()
        field.fill("Skip")
        field.press("Enter")
        page.get_by_text("Take a look at your reply",exact=False).wait_for()
        tap("Change budget")
        page.get_by_text("What would you like to change about your budget?",exact=False).wait_for()
        tap("I’m flexible")
        tap("Apply changes")
        summary.get_by_text("I’m flexible",exact=True).wait_for()
        text=summary.inner_text()
        assert "5:00–9:00 PM" in text and "No nuts · Firm" in text
        page.get_by_role("button",name="Change Budget including your ride home, I’m flexible").tap()
        assert page.evaluate("document.activeElement.tagName==='TEXTAREA'")
        field.fill("Make it rough at 15k")
        field.press("Enter")
        page.get_by_text("Updated to a rough ₦15,000 target",exact=False).wait_for()
        summary.get_by_text("₦15,000 · Rough target",exact=True).wait_for()
        text=summary.inner_text()
        assert "5:00–9:00 PM" in text and "No nuts · Firm" in text
        assert messages[-1]=="Make it rough at 15k"
        assert field.get_attribute("maxlength")=="1000"
        field.fill(long_message)
        field.press("Enter")
        page.get_by_text("No pressure.",exact=False).wait_for()
        field.fill("One more thing")
        field.press("Enter")
        page.get_by_text("What’s on your mind?",exact=True).wait_for()
        tap("Another idea")
        tap("Confirm reply")
        tap("Edit my reply")
        page.get_by_text("Here’s your reply. What would you like to change?",exact=False).wait_for()
        summary=page.locator(".sol-reply .summary")
        assert "₦15,000 · Rough target" in summary.inner_text()
        assert "No nuts · Firm" in summary.inner_text()
        assert "5:00–9:00 PM" in summary.inner_text()
        page.get_by_role("button",name="Change Budget including your ride home, ₦15,000 · Rough target").tap()
        field.fill("Make it firm at 12k")
        field.press("Enter")
        page.get_by_text("Updated to a firm ₦12,000 maximum",exact=False).wait_for()
        summary.get_by_text("₦12,000 · Firm maximum",exact=True).wait_for()
        assert "No nuts · Firm" in summary.inner_text()
        tap("Confirm reply")
        page.get_by_role("button",name="Edit my reply").wait_for()
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.close()
    browser.close()
    print("Conversation controls, AI chips, AI retry and private saves passed")
