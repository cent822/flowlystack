#!/usr/bin/env python3
"""Checks for how backend/ serves the built React app (stage 11, step 1): which files the login gate opens, and the page shown when
nothing is built. Plain asserts, no server, no build: fixture folders in a temp directory. Imports backend/ (needs the app's packages).

    .venv/bin/python scripts/check_web_serving.py

The gate opens exactly the files the built login.html loads, worked out from that page (backend/auth_api.py, derive_login_files):
the files it links, the files the CSS among them names with url() (the fonts), the files the JS among them imports statically, and
again for those. Dynamic import(), outside addresses, data: URLs, paths with .., missing files and files outside the folder add nothing.
The check with a real build, a real server and login on is scripts/check_auth_api.py (needs web/dist) and web/tests/served.mjs.
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="flowlystack-web-check-"))
for k, d in (("FLOWLYSTACK_SETTINGS_DIR", "settings"), ("FLOWLYSTACK_PROMPTS_DIR", "prompts")):
    os.environ[k] = str(TMP / d)
for k, f in (("FLOWLYSTACK_DB", "usage.db"), ("FLOWLYSTACK_OLLAMA_DB", "ollama.db"), ("FLOWLYSTACK_CODEX_DB", "codex.db")):
    os.environ[k] = str(TMP / f)
os.environ["FLOWLYSTACK_AUTH"] = "off"
os.environ["FLOWLYSTACK_MEILI_URL"] = "http://127.0.0.1:1"
os.environ["FLOWLYSTACK_WEB_DIR"] = str(TMP / "empty")   # nothing built: main.py is imported against an empty folder
(TMP / "empty").mkdir()
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from backend import auth_api, config   # noqa: E402


def step(msg):
    print("ok  ", msg)


def write(base: Path, rel: str, text: str = "x"):
    f = base / rel
    f.parent.mkdir(parents=True, exist_ok=True)
    f.write_text(text, "utf8")


def fixture(name: str, h: str) -> Path:
    """A folder shaped like the real dist, with hash `h` in the names, and files that must stay closed."""
    base = TMP / name / "dist"
    write(TMP / name, "secret.js", "outside the folder")
    write(base, "login.html", f"""<!doctype html><html><head>
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<script>var inline = 1;</script>
<script type="module" crossorigin src="/assets/login-{h}.js"></script>
<link rel="modulepreload" crossorigin href="/assets/chunk-a-{h}.js">
<link rel="modulepreload" crossorigin href="/assets/chunk-b-{h}.js">
<link rel="stylesheet" crossorigin href="/assets/theme-{h}.css">
<link rel="preload" href="https://cdn.example/outside.js"><link rel="preload" href="//cdn.example/outside2.js">
<link rel="preload" href="data:text/plain,hello"><link rel="preload" href="/assets/../index.html">
<link rel="preload" href="/assets/listed-but-missing-{h}.js"></head><body><div id="root"></div></body></html>""")
    write(base, "index.html", f'<script type="module" src="/assets/main-{h}.js"></script>')
    write(base, "favicon.svg", "<svg/>")
    write(base, f"assets/login-{h}.js", f'import{{a}}from"./chunk-a-{h}.js";import"./chunk-b-{h}.js";const lazy=()=>import("./lazy-{h}.js");export{{lazy}};')
    write(base, f"assets/chunk-a-{h}.js", f'import{{c}}from"./chunk-c-{h}.js";import{{d}}from"/assets/chunk-d-{h}.js";export const a=1;')
    write(base, f"assets/chunk-b-{h}.js", f'import"../../secret.js";import"https://cdn.example/x.js";import"./gone-{h}.js";export const b=1;')
    write(base, f"assets/chunk-c-{h}.js", f'import"../index.html";export const c=1;')
    write(base, f"assets/chunk-d-{h}.js", "export const d=1;")
    write(base, f"assets/lazy-{h}.js", f'import"./only-lazy-{h}.js";export const l=1;')
    write(base, f"assets/only-lazy-{h}.js", "export const o=1;")
    write(base, f"assets/main-{h}.js", "export const m=1;")
    write(base, f"assets/dashboard-{h}.js", "export const z=1;")
    for font in ("figtree-latin", "figtree-latin-ext", "mono-latin", "mono-latin-ext"):
        write(base, f"assets/{font}-{h}.woff2", "font")
    write(base, f"assets/theme-{h}.css", "@font-face{src:url(/assets/figtree-latin-%s.woff2)}@font-face{src:url('/assets/figtree-latin-ext-%s.woff2')}"
          "@font-face{src:url(\"./mono-latin-%s.woff2\")}@font-face{src:url( /assets/mono-latin-ext-%s.woff2 )}"
          ".a{background:url(data:image/png;base64,AAAA)}.b{background:url(https://cdn.example/a.png)}.c{background:url(../../secret.js)}"
          ".d{background:url(/assets/missing-%s.png)}" % ((h,) * 5))
    link = base / f"assets/link-{h}.js"   # a file that is inside the folder by name but really lives outside it
    link.symlink_to(TMP / name / "secret.js")
    write(base, f"assets/chunk-d-{h}.js", f'import"./link-{h}.js";export const d=1;')
    return base


def expected(h: str) -> set:
    return {"/favicon.svg", f"/assets/login-{h}.js", f"/assets/chunk-a-{h}.js", f"/assets/chunk-b-{h}.js", f"/assets/theme-{h}.css",
            f"/assets/chunk-c-{h}.js", f"/assets/chunk-d-{h}.js",
            f"/assets/figtree-latin-{h}.woff2", f"/assets/figtree-latin-ext-{h}.woff2", f"/assets/mono-latin-{h}.woff2", f"/assets/mono-latin-ext-{h}.woff2"}


# --- 1.4 the derived set is the closure and nothing more
A = fixture("one", "AAAA")
got = auth_api.derive_login_files(A)
assert got == expected("AAAA"), (sorted(got ^ expected("AAAA")))
step("derived set = the files login.html links, the fonts its CSS names (also with quotes, spaces, a relative url) and the chunks they import, and nothing else")
for closed in ("/index.html", "/assets/main-AAAA.js", "/assets/dashboard-AAAA.js", "/login.html", "/assets/lazy-AAAA.js", "/assets/only-lazy-AAAA.js"):
    assert closed not in got, closed
step("the app's own files stay closed: index.html, a page chunk, an app-only chunk")

# --- 1.5 the limits
for bad in ("/assets/lazy-AAAA.js", "/assets/only-lazy-AAAA.js"):
    assert bad not in got          # a dynamic import() is not followed
assert not any("cdn.example" in p or p.startswith("data:") for p in got)   # outside address, data: URL
assert "/secret.js" not in got and "/assets/link-AAAA.js" not in got and "/index.html" not in got   # `..`, a file that resolves outside the folder
assert "/assets/gone-AAAA.js" not in got and "/assets/listed-but-missing-AAAA.js" not in got and "/assets/missing-AAAA.png" not in got   # missing files
step("limits: a dynamic import, an outside address, a data: URL, a .. path, a symlink out of the folder and missing files add nothing")
assert auth_api.derive_login_files(TMP / "nowhere") == frozenset()
write(TMP / "nologin", "index.html")
assert auth_api.derive_login_files(TMP / "nologin") == frozenset()
step("no folder or no login.html: nothing is public")

# a runaway: more files than the ceiling
big = TMP / "big"
write(big, "login.html", '<script type="module" src="/assets/m0.js"></script>')
for i in range(auth_api.MAX_LOGIN_FILES + 50):
    write(big, f"assets/m{i}.js", f'import"./m{i + 1}.js";')
assert len(auth_api.derive_login_files(big)) <= auth_api.MAX_LOGIN_FILES
step(f"a chain of imports stops at {auth_api.MAX_LOGIN_FILES} files")

# --- 1.2 FLOWLYSTACK_WEB_DIR
def web_dir(env_value):
    env = {k: v for k, v in os.environ.items() if k != "FLOWLYSTACK_WEB_DIR"}
    if env_value is not None:
        env["FLOWLYSTACK_WEB_DIR"] = env_value
    code = "from backend import config; print(config.FRONTEND_DIR)"
    return subprocess.run([sys.executable, "-c", code], cwd=str(ROOT), env=env, check=True, stdout=subprocess.PIPE, text=True).stdout.strip()
assert web_dir(None) == str(ROOT / "web" / "dist"), web_dir(None)
assert web_dir(str(A)) == str(A)
assert web_dir("") == str(ROOT / "web" / "dist")
step("FRONTEND_DIR is web/dist, and FLOWLYSTACK_WEB_DIR points it at another folder")

# --- 1.6 login_files(): the folder served, cached by login.html's time and size, picked up again after a rebuild
calls = []
real = auth_api.derive_login_files
auth_api.derive_login_files = lambda web: (calls.append(1), real(web))[1]
config.FRONTEND_DIR = A
assert auth_api.login_files() == expected("AAAA") and auth_api.login_files() == expected("AAAA")
assert len(calls) == 1, "worked out once, then cached"
B = fixture("two", "BBBB")
config.FRONTEND_DIR = B
assert auth_api.login_files() == expected("BBBB") and len(calls) == 2
page = B / "login.html"
new = page.read_text().replace("BBBB", "CCCC")      # a rebuild while the server runs: new hashes, same folder
for old in list(B.glob("assets/*BBBB*")):
    old.rename(old.with_name(old.name.replace("BBBB", "CCCC")))
for f in B.glob("assets/*CCCC*"):
    if f.is_symlink():
        continue
    f.write_text(f.read_text().replace("BBBB", "CCCC"))
(B / "assets/link-CCCC.js").unlink()
page.write_text(new)
os.utime(page, ns=(page.stat().st_atime_ns, page.stat().st_mtime_ns + 5_000_000_000))
assert auth_api.login_files() == expected("CCCC"), sorted(auth_api.login_files() ^ expected("CCCC"))
assert "/assets/login-BBBB.js" not in auth_api.login_files() and len(calls) == 3
again = auth_api.login_files()
assert auth_api.login_files() is again and len(calls) == 3
auth_api.derive_login_files = real
step("a rebuild with new hashes opens the new files and closes the old ones without a restart; unchanged login.html is not read again")

# --- the gate's rule on a path
config.FRONTEND_DIR = A
for p in ("/login", "/login.html", "/favicon.svg", "/api/auth/state", "/assets/login-AAAA.js", "/assets/theme-AAAA.css", "/assets/figtree-latin-AAAA.woff2"):
    assert auth_api._public(p), p
for p in ("/", "/index.html", "/assets/main-AAAA.js", "/assets/dashboard-AAAA.js", "/api/overview", "/api/stream", "/mcp-setup", "/favicon.ico",
          "/css/tokens.css", "/js/login.js", "/js/main.js", "/js/theme.js", "/assets/", "/assets/login-AAAA.js/", "/api/authx"):
    assert not auth_api._public(p), p
step("the gate: login page, its files and /api/auth/* are public; the app, the other assets, /api, the old names and /favicon.ico are not")

# --- 1.3 the page shown when nothing is built (main.py imported against an empty folder)
config.FRONTEND_DIR = TMP / "empty"   # what FLOWLYSTACK_WEB_DIR gave at the start; main.py reads it when it is imported
from backend import main   # noqa: E402

assert main.FRONTEND_DIR == TMP / "empty"
for name in ("index.html", "login.html"):
    r = main._page(name)
    assert r.status_code == 503, r.status_code
    body = r.body.decode()
    assert "<h1>" in body and "web files are not built yet" in body and "Node.js" in body and "22.12" in body and "./run.sh" in body and "Docker" in body
    low = body.lower()
    assert "<script" not in low and "http://" not in low and "https://" not in low and "src=" not in low and "href=" not in low and str(TMP) not in body
    assert "traceback" not in low
step("nothing built: / and /login answer one plain 503 page with its two ways, no script, no outside address, no path")
write(TMP / "empty", "index.html", "<html>built</html>")
r = main._page("index.html")
assert r.status_code == 200 and Path(r.path) == TMP / "empty" / "index.html"
assert main._page("login.html").status_code == 503
step("a page that exists is served as it is, a missing one still gets the 503 page")
assert any(getattr(m, "name", "") == "static" for m in main.app.routes), "the static mount exists although the folder had no files at start"
step("the server starts (imports) with an empty folder: the static mount does not need a build")

print("\nall web serving checks passed")
