"""Render Huddle OG assets and a standalone review sheet with local brand files."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from zipfile import ZipFile
import os
base = Path(__file__).resolve().parent
app = base.parents[1]
out = app.parent/'shared'
out.mkdir(exist_ok=True)
dest = out/'huddle-og'
dest.mkdir(exist_ok=True)
def serve(route):
    path = route.request.url.split('huddle.test/')[-1]
    file = app/'src/tokens.css' if path=='tokens.css' else app/'public'/path
    if path=='':
        route.fulfill(content_type='text/html',body='<!DOCTYPE html><meta charset=utf-8><body></body>')
    elif file.is_file() and file.resolve().is_relative_to(app):
        route.fulfill(path=file)
    else:
        route.abort()
with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'))
    page = browser.new_page(viewport={'width':1200,'height':630},reduced_motion='reduce')
    page.route('**/*',serve)
    page.goto('http://huddle.test/')
    page.add_style_tag(content=(base/'art.css').read_text())
    page.add_script_tag(content=(base/'cards.js').read_text())
    data=page.evaluate('cards')
    for square in (False,True):
        page.evaluate('square=>document.body.innerHTML=cards.map(c=>poster(c,square)).join("")',square)
        page.evaluate('document.fonts.ready')
        page.wait_for_function('Array.from(document.images).every(i=>i.complete&&i.naturalWidth)')
        page.wait_for_timeout(250)
        for i,c in enumerate(data):
            file=dest/(c[0]+('-square' if square else '')+'.png')
            page.locator('article').nth(i).screenshot(path=file,animations='disabled')
            assert file.stat().st_size<500000
    page.set_viewport_size({'width':1440, 'height':900})
    page.add_style_tag(content=(base/'sheet.css').read_text())
    page.evaluate("""() => {
        document.body.innerHTML = '<main><header><img src="/brand/wordmark.svg"><h1>Link previews</h1></header><section></section></main>'
        const grid = document.querySelector('section')
        for (const [i,card] of cards.entries()) {
            grid.insertAdjacentHTML('beforeend', `<article><h2><span>0${i+1}</span>${card[1]}</h2><img></article>`)
        }
    }""")
    import base64
    for i,c in enumerate(data):
        url="data:image/png;base64,"+base64.b64encode((dest/(c[0]+'.png')).read_bytes()).decode()
        page.locator('article img').nth(i).evaluate('(img,url)=>img.src=url',url)
    page.evaluate('document.fonts.ready')
    page.wait_for_function('Array.from(document.images).every(i=>i.complete&&i.naturalWidth)')
    page.screenshot(path=out/'Huddle-link-previews.png',full_page=True)
    browser.close()
with ZipFile(out/'Huddle-OG.zip','w') as z:
    for f in sorted(dest.glob('*.png')):
        z.write(f,f.name)
