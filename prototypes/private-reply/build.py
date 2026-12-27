"""Bundle the review for offline use, reusing the Hello, Sol artwork and motion."""
import base64
from pathlib import Path
import sys

here = Path(__file__).resolve().parent
study = here.parent / "hello-sol"
root = here.parents[1]
tokens = (root / "src/tokens.css").read_text()
for font in (root / "public/fonts").glob("*.woff2"):
    tokens = tokens.replace("/fonts/" + font.name, "data:font/woff2;base64," +
                            base64.b64encode(font.read_bytes()).decode())
stage = (study / "conversation.js").read_text().split('<div class="chat">')[1].split('<div class="thread"')[0]
styles = tokens + (study / "conversation.css").read_text() + (here / "style.css").read_text()
def icon(name):
    return (study / "icons" / (name + ".svg")).read_text()

licenses = "\n".join(p.read_text() for p in [
    study / "icons/LICENSE.md", *sorted((root / "public/fonts").glob("*LICENSE*"))])
Path(sys.argv[1]).write_text(f"""<!doctype html>
<html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,interactive-widget=resizes-content">
<title>Private reply · Huddle design preview</title>
<style>{styles}</style>
<template id="availability-icon">
<svg viewBox="0 0 40 40" aria-hidden="true">
<circle cx="20" cy="21" r="16" fill="#101344"/>
<circle cx="20" cy="19" r="16" fill="#ffd514"/>
<circle cx="20" cy="19" r="12" fill="white"/>
<path d="M20 11v8l6 3" fill="none" stroke-width="2.5"/>
<circle cx="20" cy="19" r="2" fill="#f23824"/>
</svg>
</template>
<template id="budget-icon">
<svg viewBox="0 0 40 40" aria-hidden="true">
<path d="M4 14Q4 10 8 10L31 7V26H4Z" fill="#092bd5"/>
<path d="M9 15L12 3L30 6L27 18Z" fill="#88e6b1"/>
<path d="M5 13Q6 15 10 15H32Q35 15 35 19V31Q35 35 31 35H9Q4 35 4 30V13Z" fill="#84baff"/>
<rect x="24" y="20" width="13" height="10" rx="4" fill="#ffd514"/>
<circle cx="29" cy="25" r="1" />
</svg>
</template>
<template id="interest-icon">
<svg viewBox="0 0 40 40" aria-hidden="true">
<path d="M20 35C16 32 3 24 3 15C3 5 15 2 20 11C26 2 37 6 37 15C37 24 25 32 20 35Z" fill="#ff715d"/>
<path d="M8 15Q8 11 12 11" stroke="white" fill="none" stroke-width="3"/>
</svg>
</template>
<template id="needs-icon">
<svg viewBox="0 0 40 40" aria-hidden="true">
<path d="M8 35V6Q14 2 22 6T36 6L32 16L36 25Q30 28 22 24T8 24" fill="#d3bcff"/>
<path d="M15 14L19 18L27 12" fill="none"/>
</svg>
</template>
<main class="chat">
<div class="context"><span>{icon('lock')} Only you</span></div>
{stage}
<section class="thread" tabindex="0" aria-label="Conversation with Sol" role="log"></section>
<div class="controls">
<div class="choices"></div>
<form>

<textarea aria-label="Reply to Sol" rows="1" autocomplete="off" maxlength="1000" required></textarea>
<button class="voice" type="button" aria-label="Dictate reply" title="Dictate reply"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg></button>
<button class="send" aria-label="Send reply">{icon('send')}</button>
</form>
<div class="recording" hidden>
<button class="cancel" aria-label="Cancel dictation">×</button>
<div class="meter" aria-hidden="true">{'<i></i>'*24}</div>
<time></time><button class="finish send" type="button" aria-label="Send audio for transcription">{icon('send')}</button>
</div>
<div class="note" role="status">Preview · Tap the mic to dictate. Review before sending.</div>
</div>
</main>
<script>{(here / "reply.js").read_text()}
{(here / "voice.js").read_text()}</script>
<!-- {licenses} -->
</html>""")
