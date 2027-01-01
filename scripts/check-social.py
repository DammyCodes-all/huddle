"""Check the initial HTML and asset responses from a running production build."""
from html.parser import HTMLParser
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import os

base = os.getenv("HUDDLE_TEST_URL", "http://127.0.0.1:3101").rstrip("/")
origin = os.getenv("HUDDLE_PUBLIC_URL", base).rstrip("/")
agents = ["WhatsApp/2.24", "facebookexternalhit/1.1", "Twitterbot/1.0",
          "LinkedInBot/1.0", "Slackbot-LinkExpanding 1.0", "Discordbot/2.0"]


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = {}

    def handle_starttag(self, tag, attrs):
        if tag == "meta":
            props = dict(attrs)
            key = props.get("property", props.get("name"))
            self.tags.setdefault(key, []).append(props.get("content"))


for kind in "home room invite explore plan vote rsvp album".split():
    path = "/" if kind == "home" else "/share/" + kind
    wide = origin + "/og/v1/" + kind + ".png"
    square = origin + "/og/v2/home-square.png" if kind == "home" else wide[:-4] + "-square.png"
    for agent in agents:
        request = Request(base + path + "?utm_source=test-tracker", headers={"User-Agent": agent})
        with urlopen(request, timeout=15) as response:
            html = response.read().decode().split("</head>")[0]
        head = Head()
        head.feed(html)
        tags = head.tags
        assert tags["og:url"] == [origin + path], (kind, tags.get("og:url"))
        assert tags["og:image"] == [wide, square], tags["og:image"]
        assert tags["og:image:width"] == ["1200", "630"]
        assert tags["og:image:height"] == ["630", "630"]
        assert tags["twitter:card"] == ["summary_large_image"]
        assert tags["twitter:image"] == [wide]
        assert all(tags[key][0] for key in ["og:title", "og:description", "og:image:alt", "twitter:image:alt"])
        for values in tags.values():
            assert all("test-tracker" not in str(v) and "#room=" not in str(v) for v in values)
    for url in [wide, square]:
        with urlopen(url, timeout=15) as image:
            assert image.headers.get_content_type() == "image/png"
            assert image.read(8) == b"\x89PNG\r\n\x1a\n"
    print(kind, "passed",flush=True)
try:
    urlopen(base + "/share/unknown", timeout=15)
except HTTPError as err:
    assert err.code == 404
else:
    raise AssertionError("Unknown share path was accepted")
