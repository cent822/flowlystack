#!/usr/bin/env python3
"""run.sh offline: when the dependency install fails it starts with the installed packages, and stops only when there are none.
It also proves the web build part of run.sh (build web/dist when Node is there, only when needed, never stop the start).
No server and no network: a copy of run.sh in a temp folder, with a stand-in `uv`, `.venv/bin/python`, `node`, `npm` and `npx`.
    python3 scripts/check_run_offline.py
"""
import time
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if os.name == "nt" or not shutil.which("bash"):
    print("skipped: run.sh needs bash on macOS or Linux")
    sys.exit(0)

fails = []


def check(name, ok):
    print(("ok   " if ok else "FAIL ") + name)
    if not ok:
        fails.append(name)


def script(path, body):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("#!/bin/sh\n" + body + "\n")
    path.chmod(0o755)


def run(online, installed):
    tmp = Path(tempfile.mkdtemp(prefix="flowlystack-run-offline-check-"))
    shutil.copy(ROOT / "run.sh", tmp / "run.sh")
    script(tmp / "bin" / "uv", "exit %d" % (0 if online else 2))
    # `-c "import ..."` answers whether the packages are there; anything else is the server start
    script(tmp / ".venv" / "bin" / "python", 'if [ "$1" = "-c" ]; then exit %d; fi\necho STARTED "$@"' % (0 if installed else 1))
    env = {**os.environ, "PATH": str(tmp / "bin") + os.pathsep + os.environ["PATH"], "PORT": "1"}
    r = subprocess.run(["bash", str(tmp / "run.sh")], env=env, capture_output=True, text=True, timeout=30)
    shutil.rmtree(tmp, ignore_errors=True)
    return r


r = run(online=True, installed=True)
check("online: starts without a warning", r.returncode == 0 and "STARTED" in r.stdout and "offline" not in r.stderr)
r = run(online=False, installed=True)
check("offline with packages installed: warns and starts", r.returncode == 0 and "STARTED" in r.stdout and "offline" in r.stderr)
r = run(online=False, installed=False)
check("offline with nothing installed: stops with the message", r.returncode == 1 and "STARTED" not in r.stdout and "Could not install" in r.stderr)


# ---- the web build part (stand-in node, npm and npx; every call is logged) ----
TOOLS = ["lsof", "head", "tail", "find", "dirname", "cat", "sh", "bash", "printf", "mkdir"]


class Sandbox:
    """One copy of the repo's start files. start() runs run.sh once and returns (result, the calls logged during that start)."""

    def __init__(self, node_version="24.1.0", with_node=True):
        self.tmp = Path(tempfile.mkdtemp(prefix="flowlystack-run-web-check-"))
        self.log = self.tmp / "calls.log"
        self.log.write_text("")
        shutil.copy(ROOT / "run.sh", self.tmp / "run.sh")
        bin_ = self.tmp / "bin"
        bin_.mkdir()
        for t in TOOLS:  # a PATH with only what run.sh needs, so the real node on this computer is never found
            found = shutil.which(t)
            if found:
                os.symlink(found, bin_ / t)
        script(bin_ / "uv", "exit 0")
        script(self.tmp / ".venv" / "bin" / "python", 'if [ "$1" = "-c" ]; then exit 0; fi\necho STARTED "$@"')
        if with_node:
            script(bin_ / "node", 'echo "node $*" >> "%s"\nif [ "$1" = "-p" ]; then echo "$FAKE_NODE_V"; fi' % self.log)
        script(bin_ / "npm", 'echo "npm $*" >> "%s"\nif [ "$1" = "ci" ]; then\n'
               '  if [ -n "$FAKE_CI_FAIL" ]; then echo "npm error network down"; exit 1; fi\n'
               '  mkdir -p node_modules; : > node_modules/.package-lock.json\nfi' % self.log)
        script(bin_ / "npx", 'echo "npx $*" >> "%s"\nif [ -n "$FAKE_BUILD_FAIL" ]; then\n'
               '  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do echo "build error line $i"; done; exit 1\nfi\n'
               'mkdir -p dist; echo built > dist/index.html' % self.log)
        self.web = self.tmp / "web"
        for f in ["package.json", "package-lock.json", "index.html", "login.html", "vite.config.ts", "tsconfig.json",
                  "src/main.tsx", "public/favicon.svg"]:
            (self.web / f).parent.mkdir(parents=True, exist_ok=True)
            (self.web / f).write_text("x")
        self.age_sources()
        self.node_version = node_version

    def age_sources(self):
        old = time.time() - 1000
        for f in self.web.rglob("*"):  # folders too: a changed folder time (a file added or removed) counts as a change
            os.utime(f, (old, old))

    def bump(self, rel):
        future = time.time() + 100
        os.utime(self.web / rel, (future, future))

    def start(self, **extra):
        before = self.log.read_text().splitlines()
        env = {**os.environ, "PATH": str(self.tmp / "bin"), "PORT": "1", "FAKE_NODE_V": self.node_version, **extra}
        r = subprocess.run(["bash", str(self.tmp / "run.sh")], env=env, capture_output=True, text=True, timeout=30)
        return r, self.log.read_text().splitlines()[len(before):]

    def done(self):
        shutil.rmtree(self.tmp, ignore_errors=True)


def calls(c, prefix):
    return [x for x in c if x.startswith(prefix)]


TWO_WAYS = "install Node.js 22.12 or later and run ./run.sh again, or use Docker"

# 2.1 first start: packages, build, start
sb = Sandbox()
r, c = sb.start()
check("web: first start installs the packages, builds, then starts",
      r.returncode == 0 and "STARTED" in r.stdout and calls(c, "npm ci") and calls(c, "npx vite build") and (sb.web / "dist/index.html").exists())
# 2.2 second start: nothing
stamp = (sb.web / "dist/index.html").stat().st_mtime_ns
r, c = sb.start()
check("web: a second start installs and builds nothing", r.returncode == 0 and "STARTED" in r.stdout
      and not calls(c, "npm") and not calls(c, "npx") and (sb.web / "dist/index.html").stat().st_mtime_ns == stamp)
# 2.3 a source file rebuilds, the lock file reinstalls
sb.bump("src/main.tsx")
r, c = sb.start()
check("web: a newer source file rebuilds without npm ci", "STARTED" in r.stdout and not calls(c, "npm ci") and len(calls(c, "npx vite build")) == 1)
sb.age_sources()  # the stand-in build ran "now", before the bumped file's future time: put everything back in the past
r, c = sb.start()
check("web: ...and the next start is quiet again", not calls(c, "npm") and not calls(c, "npx"))
sb.bump("package-lock.json")
r, c = sb.start()
ci = [i for i, x in enumerate(c) if x.startswith("npm ci")]
vb = [i for i, x in enumerate(c) if x.startswith("npx vite build")]
check("web: a newer package-lock.json runs npm ci, then builds", "STARTED" in r.stdout and len(ci) == 1 and len(vb) == 1 and ci[0] < vb[0])
sb.done()

# 2.4 no Node
sb = Sandbox(with_node=False)
r, c = sb.start()
check("web: no Node: the two ways are printed and the server still starts",
      r.returncode == 0 and "STARTED" in r.stdout and "Node.js was not found" in r.stderr and TWO_WAYS in r.stderr and "Docker" in r.stderr and not c)
sb.done()

# 2.5 Node too old
sb = Sandbox(node_version="22.11.0")
r, c = sb.start()
check("web: Node 22.11.0 is too old: names the version, the two ways, still starts",
      r.returncode == 0 and "STARTED" in r.stdout and "22.11.0" in r.stderr and TWO_WAYS in r.stderr and not calls(c, "npm") and not calls(c, "npx"))
sb.done()
sb = Sandbox(node_version="22.12.0")
r, c = sb.start()
check("web: Node 22.12.0 is new enough", "STARTED" in r.stdout and calls(c, "npx vite build"))
sb.done()

# 2.6 a failing build: the last lines, the two ways, an existing dist stays
sb = Sandbox()
sb.start()  # a good build first
sb.bump("src/main.tsx")
r, c = sb.start(FAKE_BUILD_FAIL="1")
check("web: a failing build prints the last lines and the two ways, still starts, the old dist stays",
      r.returncode == 0 and "STARTED" in r.stdout and "build error line 20" in r.stderr and "build error line 5" not in r.stderr
      and TWO_WAYS in r.stderr and "older build" in r.stderr and (sb.web / "dist/index.html").exists())
sb.done()

# 2.7 npm ci fails: with node_modules present it builds anyway, with none it says so and starts
sb = Sandbox()
sb.start()
sb.bump("package-lock.json")
r, c = sb.start(FAKE_CI_FAIL="1")
check("web: npm ci fails with node_modules present: says it could not check, builds anyway, starts",
      "STARTED" in r.stdout and "Could not check the web app's packages" in r.stderr and calls(c, "npx vite build"))
sb.done()
sb = Sandbox()
r, c = sb.start(FAKE_CI_FAIL="1")
check("web: npm ci fails with no node_modules: the message and the two ways, no build, still starts",
      r.returncode == 0 and "STARTED" in r.stdout and "Could not install the web app's packages" in r.stderr and TWO_WAYS in r.stderr
      and "npm error network down" in r.stderr and not calls(c, "npx"))
sb.done()

# 2.8 WEB_BUILD=0: not even asked
sb = Sandbox()
r, c = sb.start(WEB_BUILD="0")
check("web: WEB_BUILD=0 asks neither node nor npm", r.returncode == 0 and "STARTED" in r.stdout and not c)
sb.done()

print(f"\n{len(fails)} failed" if fails else "\nall passed")
sys.exit(1 if fails else 0)
