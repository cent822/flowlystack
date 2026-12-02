#!/usr/bin/env python3
"""Checks for the Studio link preview (backend/linkpreview.py) and its route function. Plain asserts, standard library only.

    python3 scripts/check_linkpreview.py

A fake web site runs on this computer, the prompts and settings folders are temporary, nothing real is read or written and no
request leaves this machine. The fake site is on 127.0.0.1, which the app refuses by design; the checks switch that off with the
test-only variable, and test the refusal itself without it.
"""
import json
import os
import socket
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="flowlystack-linkpreview-check-"))
os.environ["FLOWLYSTACK_PROMPTS_DIR"] = str(TMP / "prompts")
os.environ["FLOWLYSTACK_SETTINGS_DIR"] = str(TMP / "settings")
os.environ["FLOWLYSTACK_MEILI_URL"] = "http://127.0.0.1:1"   # no search service: the substring engine
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi import HTTPException   # noqa: E402
from backend import linkpreview as lp, promptstore as ps, studio_api   # noqa: E402

PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 40
SEEN: list[dict] = []   # the headers of every request the fake site received


def step(msg: str) -> None:
    print("ok  ", msg)


class Site(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code=200, body=b"", ctype="text/html; charset=utf-8", extra=()):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):   # the app gave up on a big or slow answer on purpose
            pass

    def do_GET(self):
        SEEN.append({k.lower(): v for k, v in self.headers.items()} | {"_path": self.path})
        p = self.path.split("?")[0]
        if p == "/a":
            self.send(body=b'<html><head><meta property="og:title" content="Hello &amp; welcome"><meta property="og:image" content="/img.png"><title>ignored</title></head></html>')
        elif p == "/title-only":
            self.send(body=b"<html><head><TITLE> Plain\n  title &lt;b&gt; </TITLE></head><body>x</body></html>")
        elif p == "/latin1":
            self.send(body="<title>Café</title>".encode("latin-1"), ctype="text/html; charset=iso-8859-1")
        elif p == "/script":
            self.send(body=b"<title>&lt;script&gt;alert(1)&lt;/script&gt;" + b"x" * 500 + b"</title>")
        elif p == "/img.png":
            self.send(body=PNG, ctype="image/png")
        elif p == "/img.svg":
            self.send(body=b"<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>", ctype="image/svg+xml")
        elif p == "/img.html":
            self.send(body=b"<html>not a picture</html>")
        elif p == "/svgpage":
            self.send(body=b'<meta property="og:image" content="/img.svg"><title>S</title>')
        elif p == "/htmlpage":
            self.send(body=b'<meta property="og:image" content="/img.html"><title>H</title>')
        elif p == "/gonepage":
            self.send(body=b'<meta property="og:image" content="/nothing.png"><title>G</title>')
        elif p == "/bigpage":
            self.send(body=b'<meta property="og:image" content="/big.png"><title>B</title>')
        elif p == "/big.png":
            self.send(body=PNG + b"\0" * (6 * 1024 * 1024), ctype="image/png")
        elif p == "/bightml":
            self.send(body=b"<title>Early title</title>" + b"<!-- " + b"x" * (3 * 1024 * 1024) + b" -->")
        elif p == "/r1":
            self.send(302, extra=[("Location", "/r2")])
        elif p == "/r2":
            self.send(301, extra=[("Location", "/a")])
        elif p == "/loop":
            self.send(302, extra=[("Location", "/loop")])
        elif p == "/to-private":
            self.send(302, extra=[("Location", f"http://private.test:{PORT}/a")])
        elif p == "/png-as-page":
            self.send(body=PNG, ctype="image/png")
        elif p == "/slow":
            time.sleep(3)
            self.send(body=b"<title>Too late</title>")
        else:
            self.send(404, b"nothing here")


srv = ThreadingHTTPServer(("127.0.0.1", 0), Site)
PORT = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{PORT}"


def refused(url, status, word):
    try:
        lp.fetch_preview(url)
    except lp.PreviewError as e:
        assert e.status == status and word in str(e), (url, e.status, str(e))
        return
    raise SystemExit(f"{url} must be refused")


# ---------- the address rules (the test switch is OFF) ----------
os.environ.pop("FLOWLYSTACK_LINK_PREVIEW_ALLOW_PRIVATE", None)
for ip in ("127.0.0.1", "10.0.0.1", "192.168.1.1", "172.16.5.5", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1"):
    assert not lp._public(ip), ip
for ip in ("8.8.8.8", "93.184.216.34", "2606:4700:4700::1111", "::ffff:8.8.8.8"):
    assert lp._public(ip), ip
for url in (f"http://localhost:{PORT}/a", f"{BASE}/a", f"http://[::1]:{PORT}/a", "http://10.1.2.3/", "http://192.168.0.1/admin", "http://169.254.169.254/latest/meta-data/",
            "http://0.0.0.0/", "http://2130706433/", "http://0x7f.1/", "http://127.1/"):
    refused(url, 400, "private network")
for url in ("file:///etc/passwd", "ftp://example.com/x", "javascript:alert(1)", "data:text/html,x", "http://", "gopher://example.com"):
    refused(url, 400, "http")
assert not SEEN, "a refused address must never reach the site"
step("addresses: loopback, private, link-local, reserved, mapped and numeric forms are refused before any connection; only http(s)")

# ---------- DNS: every address must be public, the connection goes to the checked address, a redirect is re-checked ----------
real_gai, real_cc = socket.getaddrinfo, socket.create_connection
CALLS = []
TABLE = {"good.test": ["93.184.216.34"], "mixed.test": ["93.184.216.34", "10.0.0.5"], "private.test": ["10.0.0.5"], "rebind.test": ["127.0.0.1"]}


def fake_gai(host, port, *a, **k):
    if host in TABLE:
        return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port)) for ip in TABLE[host]]
    return real_gai(host, port, *a, **k)


def fake_cc(addr, timeout=None, *a, **k):
    CALLS.append(addr)
    return real_cc(("127.0.0.1", PORT), timeout)   # a "public" address is the fake site, so no request leaves this computer


socket.getaddrinfo, socket.create_connection = fake_gai, fake_cc
try:
    r = lp.fetch_preview(f"http://good.test:{PORT}/a")
    assert r["title"] == "Hello & welcome" and CALLS and CALLS[0] == ("93.184.216.34", PORT), CALLS   # the checked address, not the name
    for host in ("mixed.test", "private.test", "rebind.test"):
        refused(f"http://{host}:{PORT}/a", 400, "private network")
    n = len(CALLS)
    refused(f"http://good.test:{PORT}/to-private", 400, "private network")   # the first hop is fine, the redirect target is not
    assert len(CALLS) == n + 1, "only the first hop may connect"
finally:
    socket.getaddrinfo, socket.create_connection = real_gai, real_cc
step("DNS: one private address among several refuses; the connection goes to the checked IP; a redirect to a private host is refused")

# ---------- what is read from a page (the test switch is ON) ----------
os.environ["FLOWLYSTACK_LINK_PREVIEW_ALLOW_PRIVATE"] = "1"
SEEN.clear()
r = lp.fetch_preview(f"{BASE}/a")
assert r["title"] == "Hello & welcome" and r["image"] == PNG and r["image_note"] == "" and r["final_url"] == f"{BASE}/a"
req = SEEN[0]
assert req["user-agent"] == "FlowlyStack link preview" and "cookie" not in req and "referer" not in req and "authorization" not in req and req["accept-encoding"] == "identity"
assert set(req) <= {"host", "user-agent", "accept", "accept-encoding", "connection", "_path"}, set(req)
assert SEEN[1]["_path"] == "/img.png" and SEEN[1]["user-agent"] == req["user-agent"]
step("page: og:title and a relative og:image are found; the request is plain (generic User-Agent, no cookie, no referer, nothing about the user)")

r = lp.fetch_preview(f"{BASE}/title-only")
assert r["title"] == "Plain title <b>" and r["image"] is None and "does not name" in r["image_note"]
assert lp.fetch_preview(f"{BASE}/latin1")["title"] == "Café"
r = lp.fetch_preview(f"{BASE}/script")
assert r["title"].startswith("<script>alert(1)</script>") and len(r["title"]) == lp.MAX_TITLE   # text stays text, cut to length
assert lp.fetch_preview(f"{BASE}/r1")["title"] == "Hello & welcome"   # two redirects
step("page: plain <title>, entities, a declared charset, an over-long title cut; redirects followed")

for path, word in (("/svgpage", "not a PNG"), ("/htmlpage", "not a PNG"), ("/gonepage", "could not be fetched"), ("/bigpage", "too large")):
    r = lp.fetch_preview(BASE + path)
    assert r["title"] and r["image"] is None and word in r["image_note"], (path, r["image_note"])
step("picture: an SVG, an HTML file posing as a picture, a missing one and an over-size one give a title and no picture, with the reason")

assert lp.fetch_preview(f"{BASE}/bightml")["title"] == "Early title"
step("page: a 3 MB page is cut at 1 MB and its title still found")

refused(f"{BASE}/loop", 502, "too many times")
refused(f"{BASE}/missing", 502, "404")
refused(f"{BASE}/png-as-page", 502, "not a web page")
lp.TIMEOUT, lp.DEADLINE = 1, 2
t0 = time.monotonic()
refused(f"{BASE}/slow", 502, "did not answer")
assert time.monotonic() - t0 < 4
lp.TIMEOUT, lp.DEADLINE = 5, 12
refused("http://127.0.0.1:1/", 502, "connect")
step("failures: a redirect loop, a 404, a non-page, a slow site and a closed port each give a plain reason")

# ---------- the route function ----------
os.environ["FLOWLYSTACK_LINK_PREVIEW"] = "off"
try:
    studio_api.studio_link_preview("ps-x", studio_api.LinkPreview(url=f"{BASE}/a"))
    raise SystemExit("switched off must refuse")
except HTTPException as e:
    assert e.status_code == 403
del os.environ["FLOWLYSTACK_LINK_PREVIEW"]
SEEN.clear()
for bad in ("javascript:alert(1)", "ftp://x/y", "no scheme"):
    try:
        studio_api.studio_link_preview("ps-x", studio_api.LinkPreview(url=bad))
        raise SystemExit("bad url")
    except HTTPException as e:
        assert e.status_code == 400
try:
    studio_api.studio_link_preview("ps-nope", studio_api.LinkPreview(url=f"{BASE}/a"))
    raise SystemExit("unknown prompt")
except HTTPException as e:
    assert e.status_code == 404
assert not SEEN, "off, a bad address and an unknown prompt must not fetch anything"
step("route: Settings off gives 403, a bad address 400, an unknown prompt 404, and none of them reaches the site")

pid = ps.create_studio("a prompt with a link", "Linked", ["x"], root=ps.STUDIO_DIR)["id"]
got = studio_api.studio_link_preview(pid, studio_api.LinkPreview(url=f"{BASE}/a"))
assert got["link"] == {"url": f"{BASE}/a", "title": "Hello & welcome"} and got["title_found"] and got["title_used"] and got["image"]["source"] == "preview" and got["image_note"] == ""
m = ps.get(pid, ps.STUDIO_DIR)["meta"]
assert [i["source"] for i in m["images"]] == ["preview"] and ps.studio_row(ps.get(pid, ps.STUDIO_DIR))["cover"] == got["image"]["id"]
assert ps.get(pid, ps.STUDIO_DIR)["title"] == "Linked", "the prompt's own title never changes"
step("route: the link, its title and the page's picture are saved; the prompt's title is untouched")

user = ps.add_image(pid, PNG + b"1", "mine.png", root=ps.STUDIO_DIR)
ps.update_meta(pid, {"cover": got["image"]["id"]}, ps.STUDIO_DIR)
got2 = studio_api.studio_link_preview(pid, studio_api.LinkPreview(url=f"{BASE}/a", title="My own words"))
m = ps.get(pid, ps.STUDIO_DIR)["meta"]
assert got2["link"]["title"] == "My own words" and not got2["title_used"] and got2["title_found"]
assert [i["source"] for i in m["images"]] == ["file", "preview"] and m["images"][0]["id"] == user["id"], "a second preview replaces the first, never the user's own picture"
assert m["cover"] == got2["image"]["id"], "the new preview takes over as the cover when the old one was"
assert len(list((Path(ps.get(pid, ps.STUDIO_DIR)["_path"]).parent / f"{pid}.images").glob("*.png"))) == 2
step("route: the user's title wins; a second preview replaces the first one's picture (and its cover place), not the user's own")

got3 = studio_api.studio_link_preview(pid, studio_api.LinkPreview(url=f"{BASE}/title-only"))
assert got3["image"] is None and "does not name" in got3["image_note"] and got3["link"]["url"] == f"{BASE}/title-only"
assert [i["source"] for i in ps.get(pid, ps.STUDIO_DIR)["meta"]["images"]] == ["file", "preview"], "no picture found: the earlier one stays"
for k in range(ps.MAX_IMAGES - 2):
    ps.add_image(pid, PNG + bytes([k]), root=ps.STUDIO_DIR)
full = studio_api.studio_link_preview(pid, studio_api.LinkPreview(url=f"{BASE}/a"))   # ten pictures, one of them the old preview: it is replaced
assert full["image"] and len(ps.get(pid, ps.STUDIO_DIR)["meta"]["images"]) == ps.MAX_IMAGES
pid2 = ps.create_studio("full of pictures", root=ps.STUDIO_DIR)["id"]
for k in range(ps.MAX_IMAGES):
    ps.add_image(pid2, PNG + bytes([k]), root=ps.STUDIO_DIR)
nope = studio_api.studio_link_preview(pid2, studio_api.LinkPreview(url=f"{BASE}/a"))
assert nope["image"] is None and "at most" in nope["image_note"] and nope["link"]["title"] == "Hello & welcome"
step("route: no picture found keeps the earlier one; ten pictures means the preview picture is replaced or, with none to replace, skipped with a reason (the link is still saved)")

try:
    studio_api.studio_link_preview(pid, studio_api.LinkPreview(url=f"{BASE}/missing"))
    raise SystemExit("a failed fetch must raise")
except HTTPException as e:
    assert e.status_code == 502 and "404" in e.detail
assert ps.get(pid, ps.STUDIO_DIR)["meta"]["link"]["url"] == f"{BASE}/a", "a failed fetch changes nothing"
step("route: a failed fetch answers 502 with the reason and changes nothing")

# ---------- search ----------
from backend.search import studio_engine   # noqa: E402
ps.update_meta(pid, {"link": {"url": f"{BASE}/a", "title": "Zebra crossing article"}}, ps.STUDIO_DIR)
items = ps.load_all(ps.STUDIO_DIR)
found, hl = studio_engine.match(items, "zebra")
assert [o["id"] for o in found] == [pid] and "zebra" in hl[pid]["link"].lower()
assert studio_engine.match(items, "nothing-like-this")[0] == []
step("search: the link title is found, with a highlight, by the substring engine (Meilisearch indexes it as link_title)")

import shutil   # noqa: E402
srv.shutdown()
shutil.rmtree(TMP, ignore_errors=True)
print("\nall link preview checks passed")
