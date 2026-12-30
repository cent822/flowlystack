#!/bin/bash
# Start flowlystack locally: http://127.0.0.1:8372
cd "$(dirname "$0")"
# A leftover server (for example one that hung during a reload) would make the new one fail with a cryptic
# "address already in use" and the browser would keep spinning, so say who holds the port.
OLD=$(lsof -nP -iTCP:"${PORT:-8372}" -sTCP:LISTEN -t 2>/dev/null | head -1)
[ -n "$OLD" ] && { echo "Port ${PORT:-8372} is already in use by process $OLD. Stop it first:  kill $OLD" >&2; exit 1; }
# pyproject.toml is the one dependency list. Installing from it on every start costs a fraction of a second when
# nothing changed, and keeps an existing .venv in step after a pull.
[ -d .venv ] || uv venv --python 3.12 .venv || exit 1
# Offline (or PyPI unreachable): if the packages are already installed, start with them instead of refusing.
if ! uv pip install --quiet --python .venv/bin/python -r pyproject.toml; then
  if .venv/bin/python -c "import uvicorn, fastapi" 2>/dev/null; then
    echo "Could not check the dependencies (offline?); starting with the ones already installed." >&2
  else
    echo "Could not install the dependencies from pyproject.toml (see the message above)." >&2; exit 1
  fi
fi
# The web app (React) is built into web/dist. With Node 22.12 or later this builds it when needed: packages only when
# web/node_modules is missing or package-lock.json is newer, the build only when web/dist is missing or a source file is newer
# (so a normal start is a few stat calls and a git pull rebuilds by itself). Without Node, or when it fails, say so and still
# start: the page then explains what is missing. WEB_BUILD=0 skips all of it (tests, or you built it already).
if [ "${WEB_BUILD:-1}" != "0" ] && [ -f web/package.json ]; then
  web_fail() {
    echo "$1" >&2
    echo "The web app is not built. Either install Node.js 22.12 or later and run ./run.sh again, or use Docker (see the README)." >&2
    [ -f web/dist/index.html ] && echo "An older build in web/dist is served meanwhile." >&2
  }
  web_need_build() {
    [ -f web/dist/index.html ] || return 0
    [ -n "$(find web/src web/public web/index.html web/login.html web/vite.config.ts web/tsconfig.json web/package-lock.json \
      -newer web/dist/index.html -print -quit 2>/dev/null)" ]
  }
  NODE_V=""
  command -v node >/dev/null 2>&1 && NODE_V=$(node -p process.versions.node 2>/dev/null)
  if [ -z "$NODE_V" ]; then
    web_fail "Node.js was not found."
  else
    NODE_MAJOR=${NODE_V%%.*}; NODE_REST=${NODE_V#*.}; NODE_MINOR=${NODE_REST%%.*}
    if [ "$NODE_MAJOR" -lt 22 ] 2>/dev/null || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -lt 12 ]; } 2>/dev/null; then
      web_fail "Node.js $NODE_V is too old (22.12 or later is needed)."
    else
      WEB_OK=1
      if [ ! -d web/node_modules ] || [ web/package-lock.json -nt web/node_modules/.package-lock.json ]; then
        echo "Installing the web app's packages (the first start takes a few minutes)..." >&2
        if ! WEB_OUT=$(cd web && npm ci 2>&1); then
          if [ -d web/node_modules ]; then
            echo "Could not check the web app's packages (offline?); building with the ones already installed." >&2
          else
            printf '%s\n' "$WEB_OUT" | tail -n 8 >&2
            web_fail "Could not install the web app's packages."; WEB_OK=0
          fi
        fi
      fi
      if [ "$WEB_OK" = 1 ] && web_need_build; then
        echo "Building the web app..." >&2
        if ! WEB_OUT=$(cd web && npx vite build 2>&1); then
          printf '%s\n' "$WEB_OUT" | tail -n 15 >&2
          web_fail "Building the web app failed."
        fi
      fi
    fi
  fi
fi
# Auto-restarts when files under backend/ change (RELOAD=0 ./run.sh to turn off).
# --timeout-graceful-shutdown: the live-update stream (/api/stream) never ends on its own, so without a limit
# every reload waited forever for any open browser tab and the server stayed down until it was restarted by hand.
RELOAD_ARGS=(--reload --reload-dir backend)
[ "${RELOAD:-1}" = "0" ] && RELOAD_ARGS=()
exec .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port "${PORT:-8372}" --timeout-graceful-shutdown 1 "${RELOAD_ARGS[@]}"
