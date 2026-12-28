"""Run only on an isolated local Convex and Next build. Append synthetic listings for a fresh room."""
import json
import os
import subprocess
import tempfile
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:3101/"
assert "NEXT_PUBLIC_CONVEX_URL=http://127.0.0.1:3210" in Path(".env.local").read_text().splitlines()
assert any(line.startswith("CONVEX_DEPLOYMENT=anonymous:") for line in Path(".env.local").read_text().splitlines())
assert not any(os.getenv(k) for k in ("CONVEX_DEPLOYMENT", "CONVEX_DEPLOY_KEY", "CONVEX_SELF_HOSTED_URL"))
city = dict(city="Lagos", country="NG", currency="NGN", digits=2,
            zone="Africa/Lagos", lat=6.45, lon=3.4,
            day=(datetime.now(timezone.utc)+timedelta(days=4)).date().isoformat(), stops=1)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"))
    page = browser.new_page(has_touch=True, reduced_motion="reduce")
    page.set_default_timeout(8000)
    result = page.request.post(base+"api/guest", headers={"origin":base[:-1]},
                               data=dict(op="create", name="Jo", title="Beach day", isIdea=True, destination=city))
    assert result.ok, result.status
    now = int(time.time()*1000)
    items = [dict(name=name, activity="beach", url=f"https://www.openstreetmap.org/way/{10+i}",
                  point=dict(lat=6.42+i*0.01,lon=3.43+i*0.01), checked=now, siteHours=False, meal=False,
                  **(dict(opens=540, closes=1080, price=800000) if i==0 else {}))
             for i,name in enumerate(["Sample Sands","The Long Name Beach and Conservation Centre","Sample Cove"])]
    with tempfile.NamedTemporaryFile("w",suffix=".json") as rows:
        json.dump([dict(roomId=result.json()["roomId"],round=1,started=now,pending=False,items=items,shared=[])],rows)
        rows.flush()
        subprocess.run(["npx","convex","import","--append","--table","explorations","-y",rows.name],check=True)
    page.goto(base+"#room={roomId}.{invite}".format(**result.json()))
    def button(name):
        return page.get_by_role("button",name=name,exact=True).first
    button("Explore places").tap()
    page.locator("#sheet h2",has_text="Sample Sands").wait_for()
    assert "Beach day" in page.inner_text("h1")
    for width in [320,390,768,1024,1440]:
        page.set_viewport_size(dict(width=width,height=844))
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if width in (390,1440):
            page.screenshot(path=f"/tmp/huddle-{width}.png",full_page=True)
    button("Sources and details").tap()
    page.keyboard.press("Escape")
    button("Save privately").tap()
    button("Saved (1)").wait_for()
    button("Room").tap()
    page.get_by_text("No suggestions yet").wait_for()
    button("Saved (1)").tap()
    button("Suggest to room").focus()
    page.keyboard.press("Enter")
    page.keyboard.press("Escape")
    button("Suggest to room").tap()
    button("Suggest anonymously").tap()
    page.get_by_text("Suggestion received.",exact=False).wait_for()
    button("Room").tap()
    page.locator("#sheet h2",has_text="Sample Sands").wait_for(timeout=35000)
    button("Back to room").tap()
    button("Explore places").tap()
    button("Saved (1)").wait_for()
    browser.close()
