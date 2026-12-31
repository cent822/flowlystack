#!/usr/bin/env python3
"""The "starts empty" proof for the Docker image: runs the image with fresh anonymous volumes (no mounts at all), waits for it,
and checks what a first visitor would meet. Stdlib only; needs the docker command.

    python3 scripts/smoke_image.py flowlystack:local

Checks: the app answers within 120 s; the first-visit state says no account exists yet; the front page is served; the app
process (PID 1) does not run as root; the prompts folder is empty; the data folder holds no login file. The built web app:
/login is the built page and every file it loads answers 200 with the right type, `/`, `/index.html` and a built file the login
page does not load are closed (302 to /login); inside the image /app/web/dist/index.html and the eight licence texts exist, and
/app/frontend, /app/web/src and node do not. The container gets a random host port
on 127.0.0.1 and a throwaway name, and is removed (with its volumes) at the end, pass or fail. Exit code 0 = all good."""
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

# The licence and notice texts the image carries (web/licenses/, copied to /app/licenses): the fonts and components the app ships, and the libraries bundled into it, with THIRD-PARTY-NOTICES.txt (made by web/scripts/third-party-notices.mjs) for every npm package in the build.
LICENCES = ["CossUI-MIT.txt", "Figtree-OFL.txt", "Inter-LICENSE.txt", "JetBrainsMono-OFL.txt", "THIRD-PARTY-NOTICES.txt", "d3.NOTICE.txt", "dagre.NOTICE.txt", "qrcode.NOTICE.txt"]


def docker(*args, check=True):
    r = subprocess.run(["docker"] + list(args), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
    if check and r.returncode != 0:
        raise AssertionError("docker %s failed:\n%s" % (" ".join(args), r.stdout))
    return r.stdout.strip()


def get(url, timeout=5):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return r.status, r.read().decode("utf-8", "replace")


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def get_raw(url, timeout=5):
    """(status, headers, body, Location) without following a redirect."""
    try:
        with urllib.request.build_opener(NoRedirect).open(url, timeout=timeout) as r:
            return r.status, r.headers, r.read(), r.headers.get("Location")
    except urllib.error.HTTPError as e:
        return e.code, e.headers, e.read(), e.headers.get("Location")


def login_files(base):
    """Every file the built login page loads, found like a browser would: the page's links, the fonts its CSS names with url(),
    and the chunks its scripts import. Returns {path: (status, content type)} and the page's text."""
    status, headers, body, _ = get_raw(base + "/login")
    page = body.decode("utf-8", "replace")
    assert status == 200 and '<div id="root">' in page, "/login is not the built page: %s %s" % (status, page[:200])
    seen, todo = {}, [m for m in re.findall(r'(?:src|href)="(/assets/[^"?#]+)"', page)]
    assert re.search(r'<script[^>]+type="module"[^>]+src="/assets/login-[^"]+\.js"', page), "no login-….js module script in /login"
    while todo:
        path = todo.pop()
        if path in seen:
            continue
        st, h, b, _ = get_raw(base + path)
        seen[path] = (st, h.get("Content-Type", ""))
        text = b.decode("utf-8", "replace") if path.endswith((".js", ".css")) else ""
        if path.endswith(".css"):
            todo += [urllib.parse.urljoin(path, u) for u in re.findall(r'url\(["\']?([^)"\'?#]+)', text) if not u.startswith("data:")]
        if path.endswith(".js"):
            todo += [urllib.parse.urljoin(path, u) for u in re.findall(r'["\'](\./[^"\']+\.js)["\']', text)]
    return seen


def main(argv):
    if len(argv) != 1:
        sys.stderr.write(__doc__)
        return 2
    image = argv[0]
    name = "flowlystack-smoke-" + uuid.uuid4().hex[:8]
    try:
        print("image %s: %s" % (image, docker("image", "inspect", "--format", "{{.Os}}/{{.Architecture}}, {{.Size}} bytes", image)))
        # --rm removes the anonymous volumes with the container; no -v, so nothing from this computer is mounted.
        # The auth gate stays ON: the first visitor must see the sign-up state, not a bypass.
        docker("run", "-d", "--rm", "--name", name, "-p", "127.0.0.1::8372", image)
        m = re.search(r":(\d+)$", docker("port", name, "8372/tcp").splitlines()[0])
        base = "http://127.0.0.1:%s" % m.group(1)

        state = None
        deadline = time.time() + 120
        while time.time() < deadline:
            try:
                status, body = get(base + "/api/auth/state")
                if status == 200:
                    state = json.loads(body)
                    break
            except (urllib.error.URLError, ConnectionError, OSError, ValueError):
                pass
            time.sleep(2)
        assert state is not None, "the app did not answer in 120 s:\n" + docker("logs", "--tail", "30", name, check=False)
        print("ok  answers after %d s: /api/auth/state -> %s" % (120 - (deadline - time.time()), json.dumps(state)))

        # No account yet: the sign-up screen is what a first visitor must meet, with nobody signed in.
        assert state.get("needs_setup") is True and state.get("signed_in") is False, state
        print("ok  first-visit state: sign-up needed, nobody signed in")

        status, page = get(base + "/")
        assert status == 200 and "flowlystack" in page.lower(), page[:200]
        print("ok  the front page is served")

        # The built web app (web/dist) and what the closed app lets a signed-out visitor reach.
        files = login_files(base)
        want = {".js": "javascript", ".css": "text/css"}
        for path, (st, ctype) in sorted(files.items()):
            ext = path[path.rfind("."):]
            # A font comes as font/woff2 or application/octet-stream (the Python image's type table); a browser loads it either way.
            assert st == 200 and (want[ext] in ctype if ext in want else not ctype.startswith("text/")), "%s -> %s %s" % (path, st, ctype)
        assert any(p.endswith(".css") for p in files) and any(p.endswith(".woff2") for p in files), sorted(files)
        print("ok  /login is the built page; its %d files answer 200 with the right type" % len(files))
        for path in ("/", "/index.html"):
            st, _, _, loc = get_raw(base + path)
            assert st == 302 and (loc or "").startswith("/login"), "%s -> %s %s (a signed-out visitor must be sent to /login)" % (path, st, loc)
        built = docker("exec", name, "sh", "-c", "ls /app/web/dist/assets").split()
        other = [f for f in built if "/assets/" + f not in files]
        assert other, "every built file is open to a signed-out visitor"
        st, _, _, loc = get_raw(base + "/assets/" + other[0])
        assert st == 302 and (loc or "").startswith("/login"), "/assets/%s -> %s %s (it is not a login file)" % (other[0], st, loc)
        print("ok  / and /index.html and a built file the login page does not load are closed (302 to /login)")

        # `docker exec` starts a new process as the container's default user; the app is PID 1 after the entrypoint drops privileges.
        uid = docker("exec", name, "sh", "-c", "awk '/^Uid:/ {print $2}' /proc/1/status")
        assert uid not in ("", "0"), "the app (PID 1) runs as root (uid %s)" % uid
        print("ok  the app process runs as uid %s, not root" % uid)

        prompts = docker("exec", name, "sh", "-c", "ls -A /app/prompts | wc -l")
        assert prompts == "0", "the prompts folder is not empty (%s entries)" % prompts
        auth = docker("exec", name, "sh", "-c", "test -e /app/data/auth.json && echo yes || echo no")
        assert auth == "no", "an auth.json exists before anyone signed up"
        print("ok  prompts folder empty, no login file")

        # What is in the image: the built app and the licence texts, and nothing of the source or Node.
        assert docker("exec", name, "sh", "-c", "test -f /app/web/dist/index.html && echo yes || echo no") == "yes", "no /app/web/dist/index.html"
        gone = docker("exec", name, "sh", "-c", "for p in /app/frontend /app/web/src; do test -e $p && echo $p; done; command -v node || true")
        assert gone == "", "these must not be in the image: " + gone
        lic = sorted(docker("exec", name, "sh", "-c", "ls /app/licenses").split())
        assert lic == LICENCES, "licences: %s" % lic
        print("ok  the image holds web/dist and the %d licence texts, and no frontend/, web/src or node" % len(LICENCES))
        print("\nsmoke_image: all passed")
        return 0
    except AssertionError as e:
        print("FAIL  %s" % e)
        return 1
    except urllib.error.HTTPError as e:
        print("FAIL  %s answered %s %s (is the web app built into the image?)" % (e.url, e.code, e.reason))
        return 1
    finally:
        docker("rm", "-f", "-v", name, check=False)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
