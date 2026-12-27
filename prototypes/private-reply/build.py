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
<template id="bubble-tail">
<svg class="tail" aria-hidden="true" viewBox="0 0 32 26">
<path d="M11 2 C11 11 10 16 4 20 Q1 22.5 5 22.5 C14 22.5 16 18 21 19 C24 19.6 26 21 30 21"
      fill="var(--bubble)" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"
      stroke-linecap="round"/>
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
