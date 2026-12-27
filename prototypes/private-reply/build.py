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
<main class="chat">
<div class="context"><span>Sat, 2 Jan · Lagos</span><span>{icon('lock')} Only you</span></div>
{stage}
<section class="thread" tabindex="0" aria-label="Conversation with Sol" role="log"></section>
<div class="controls">
<div class="choices"></div>
<form>
<button class="voice" type="button">Voice</button>
<input aria-label="Reply to Sol" autocomplete="off" maxlength="100" required>
<button class="send" aria-label="Send reply">{icon('send')}</button>
</form>
<div class="note" role="status">Design preview · Nothing is sent or saved</div>
</div>
</main>
<script>{(here / "reply.js").read_text()}</script>
<!-- {licenses} -->
</html>""")
