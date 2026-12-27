"""Personal review server. Only serve the bundled page and bounded PCM dictation."""
import io
import json
import subprocess
import sys
import threading
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

page, cli, model = map(Path, sys.argv[1:])
slot = threading.Lock()


class Review(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self, status, body=b"", mime="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split("?")[0] != "/":
            return self.respond(404)
        self.respond(200, page.read_bytes(), "text/html; charset=utf-8")

    def do_POST(self):
        if self.path != "/transcribe" or self.headers.get("Content-Type") != "audio/pcm":
            return self.respond(400)
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self.respond(400)
        if size % 2 or not 8000 <= size <= 640000:
            return self.respond(422)
        self.connection.settimeout(15)
        pcm = self.rfile.read(size)
        if len(pcm) != size or max(map(abs, memoryview(pcm).cast("h"))) < 120:
            return self.respond(422)
        if not slot.acquire(False):
            return self.respond(429)
        try:
            buf = io.BytesIO()
            with wave.open(buf, "wb") as wav:
                wav.setparams((1, 2, 16000, 0, "NONE", "NONE"))
                wav.writeframes(pcm)
            # Limit encoder context for short clips, leaving room for padding.
            context = max(480, 384 + size // 640)
            hints = []
            if self.headers.get("X-Question") == "budget":
                hints = ["--prompt", "Lagos, Nigeria. Naira, Ikeja, Lekki."]
            result = subprocess.run(
                [str(cli), "-m", str(model), "-t", "3", "-nt", "-np", "-sns",
                 "-ac", str(context), *hints, "-otxt", "-of", "-", "-f", "-"],
                input=buf.getvalue(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                timeout=30, check=True,
            )
            text = result.stdout.decode().strip()
            if not text:
                return self.respond(422)
            self.respond(200, json.dumps({"text": text}).encode())
        except (OSError, subprocess.SubprocessError, UnicodeError):
            self.respond(503)
        finally:
            slot.release()


ThreadingHTTPServer(("0.0.0.0", 3000), Review).serve_forever()
