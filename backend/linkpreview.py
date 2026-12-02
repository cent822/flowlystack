"""Link preview for a Prompt Studio prompt: the title and the picture of a web page. Standard library only.

This is the app's SECOND outside request (the first is the update check, `updatecheck.py`). Rules, all enforced here:

- It happens only when the user presses "Fetch preview" on one prompt, never on open, save, paste or a timer, and only while
  Settings > Prompt Studio > Link previews is on (`studio.link_previews`). The route checks that; this module never decides to fetch.
- A plain GET with a generic User-Agent, no cookie, nothing about the user or the prompt. The site learns the address of this computer.
- Only http and https. The host is resolved here and EVERY address it resolves to must be a public one: loopback, private
  (10.x, 192.168.x ...), link-local, reserved and multicast addresses are refused, so a pasted address cannot make the server
  read the user's own network (Docker and Pi installs sit on a LAN). The connection then goes to the address that was checked,
  not to the name again (no DNS rebinding), and the certificate is checked against the name.
- Redirects are followed by hand, at most 3, and each target goes through the same checks.
- Time and size are capped: 5 s per read, 12 s in all, 1 MB of HTML, 5 MB of picture. The picture must be a PNG, JPG or WebP by its
  first bytes (never SVG), and is stored like any other picture of the prompt.
- Text from the page is data: it is cut to length and later escaped by the page that shows it; nothing in it is ever run.

`FLOWLYSTACK_LINK_PREVIEW_ALLOW_PRIVATE=1` lets the checks reach a fake server on this computer. It exists for tests only and is
never set in Docker or the installers.
"""
from __future__ import annotations

import http.client
import ipaddress
import os
import socket
import ssl
import time
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

from . import promptstore

TIMEOUT = 5            # seconds for one connect or read
DEADLINE = 12          # seconds for the whole preview
MAX_HTML = 1_000_000
MAX_REDIRECTS = 3
USER_AGENT = "FlowlyStack link preview"   # generic: no version, no user
MAX_TITLE = promptstore.MAX_LINK_TITLE


class PreviewError(Exception):
    """A preview that could not be made, with a plain reason for the user and the HTTP code the route answers with."""
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


def _public(ip: str) -> bool:
    a = ipaddress.ip_address(ip)
    if a.version == 6 and a.ipv4_mapped:
        a = a.ipv4_mapped   # ::ffff:127.0.0.1 is still loopback
    return a.is_global and not a.is_multicast


def _addresses(host: str, port: int) -> list[str]:
    """The addresses `host` resolves to, all of which must be public (unless the test switch is on)."""
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError:
        raise PreviewError("that web address could not be found")
    ips = list(dict.fromkeys(i[4][0].split("%")[0] for i in infos))
    if not ips:
        raise PreviewError("that web address could not be found")
    if os.environ.get("FLOWLYSTACK_LINK_PREVIEW_ALLOW_PRIVATE") != "1" and not all(_public(ip) for ip in ips):
        raise PreviewError("that address points to this computer or a private network, so it is not fetched", 400)
    return ips


def _get(url: str, accept: str, limit: int, deadline: float, truncate: bool) -> tuple[str, dict, bytes]:
    """GET `url` (following up to MAX_REDIRECTS redirects, each re-checked). Returns (final url, headers, body).
    A body longer than `limit` is cut when `truncate` (HTML: the head is enough), else refused (a picture)."""
    for _ in range(MAX_REDIRECTS + 1):
        u = urlsplit(url)
        if u.scheme not in ("http", "https") or not u.hostname:
            raise PreviewError("only web addresses starting with http:// or https:// can be fetched", 400)
        host, https = u.hostname, u.scheme == "https"
        port = u.port or (443 if https else 80)
        left = deadline - time.monotonic()
        if left <= 0:
            raise PreviewError("the page took too long to answer")
        sock = None
        for ip in _addresses(host, port):   # the connection goes to a checked address, never to the name again
            try:
                sock = socket.create_connection((ip, port), timeout=min(TIMEOUT, left))
                break
            except OSError:
                continue
        if sock is None:
            raise PreviewError("could not connect to that address")
        try:
            if https:
                try:
                    sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
                except ssl.SSLError:
                    raise PreviewError("the site's security certificate could not be verified")
            sock.settimeout(TIMEOUT)
            conn = (http.client.HTTPSConnection if https else http.client.HTTPConnection)(host, port, timeout=TIMEOUT)
            conn.sock = sock   # already connected and checked: http.client does not connect again
            path = (u.path or "/") + (("?" + u.query) if u.query else "")
            conn.request("GET", path, headers={"User-Agent": USER_AGENT, "Accept": accept, "Accept-Encoding": "identity", "Connection": "close"})
            r = conn.getresponse()
            if r.status in (301, 302, 303, 307, 308):
                loc = r.getheader("Location")
                if not loc:
                    raise PreviewError("the page redirected without saying where")
                url = urljoin(url, loc)
                continue
            if r.status != 200:
                raise PreviewError(f"the page answered {r.status} {r.reason}".strip())
            body = bytearray()
            while True:
                chunk = r.read(65536)
                if not chunk:
                    break
                body += chunk
                if len(body) > limit:
                    if truncate:
                        del body[limit:]
                        break
                    raise PreviewError("the picture is too large")
                if time.monotonic() > deadline:
                    raise PreviewError("the page took too long to answer")
            return url, dict(r.getheaders()), bytes(body)
        except (OSError, http.client.HTTPException) as e:
            raise PreviewError("the page did not answer in time" if isinstance(e, TimeoutError) else "the page could not be read")
        finally:
            try:
                sock.close()
            except OSError:
                pass
    raise PreviewError("the page redirected too many times")


class _Head(HTMLParser):
    """The title and the picture address a page declares. Reads only what it needs; scripts and styles are ignored."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title, self.og_title, self.tw_title = "", "", ""
        self.images: dict[str, str] = {}
        self._in_title = False

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "title":
            self._in_title = True
        elif tag == "meta":
            key, val = (a.get("property") or a.get("name") or "").lower(), a.get("content", "")
            if key == "og:title" and not self.og_title:
                self.og_title = val
            elif key == "twitter:title" and not self.tw_title:
                self.tw_title = val
            elif key in ("og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src") and val.strip():
                self.images.setdefault(key, val.strip())
        elif tag == "link" and "image_src" in a.get("rel", "").lower().split() and a.get("href", "").strip():
            self.images.setdefault("image_src", a["href"].strip())

    def handle_endtag(self, tag):
        if tag == "title":
            self._in_title = False

    def handle_data(self, data):
        if self._in_title and len(self.title) < 600:
            self.title += data


def _charset(headers: dict, body: bytes) -> str:
    ct = {k.lower(): v for k, v in headers.items()}.get("content-type", "")
    if "charset=" in ct.lower():
        return ct.lower().split("charset=")[1].split(";")[0].strip(" \"'")
    head = body[:2048].lower()
    if b"charset=" in head:
        return head.split(b"charset=")[1].split(b">")[0].strip(b" \"'/;").split(b"\"")[0].split(b"'")[0].decode("ascii", "ignore")
    return "utf-8"


def _text(s: str) -> str:
    return " ".join(s.split())[:MAX_TITLE]


def fetch_preview(url: str) -> dict:
    """The preview of `url`: {"title", "image" (bytes or None), "image_note", "final_url"}. Raises PreviewError when the page itself cannot be read.
    A missing or unusable picture is not an error: `image_note` says why there is none."""
    deadline = time.monotonic() + DEADLINE
    final, headers, body = _get(url, "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", MAX_HTML, deadline, True)
    ctype = {k.lower(): v for k, v in headers.items()}.get("content-type", "").lower()
    if ctype and not any(t in ctype for t in ("html", "xml", "text/plain")):
        raise PreviewError("that address is not a web page")
    try:
        text = body.decode(_charset(headers, body), "replace")
    except LookupError:
        text = body.decode("utf-8", "replace")
    p = _Head()
    try:
        p.feed(text)
        p.close()
    except Exception:   # a broken page is still a page: use whatever was read
        pass
    title = _text(p.og_title or p.tw_title or p.title)
    image, note = None, "The page does not name a picture."
    ref = next((p.images[k] for k in ("og:image", "og:image:secure_url", "og:image:url", "twitter:image", "twitter:image:src", "image_src") if k in p.images), "")
    if ref:
        try:
            img_url = urljoin(final, ref)
            _, _, data = _get(img_url, "image/png,image/jpeg,image/webp;q=0.9,*/*;q=0.2", promptstore.MAX_IMAGE_BYTES, deadline, False)
            if promptstore.sniff_image(data):
                image, note = data, ""
            else:
                note = "The page's picture is not a PNG, JPG or WebP."
        except PreviewError as e:
            note = f"The page's picture could not be fetched ({e})."
    return {"title": title, "image": image, "image_note": note, "final_url": final}
