#!/usr/bin/env python3
"""A throwaway FlowlyStack to try things on: login on, a test account, made-up data. Nothing of yours is read or written.

    .venv/bin/python scripts/test_server.py               http://127.0.0.1:8380 until Ctrl+C
    .venv/bin/python scripts/test_server.py --port 8381   another port
    .venv/bin/python scripts/test_server.py --empty       no account and no data: the first visit
    .venv/bin/python scripts/test_server.py --rich        more made-up usage for the Dashboard: three agents, running sessions
    .venv/bin/python scripts/test_server.py --library     about 70 more Library prompts: tags, projects, notes, stars, edits, three agents
    .venv/bin/python scripts/test_server.py --thousands   3,000 made-up Library prompts, to see how the Gallery draws a big Library (instead of --library)
    .venv/bin/python scripts/test_server.py --documents   about 30 made-up documents in three collections, two saved chats that cite some of them (with --library or alone)
    .venv/bin/python scripts/test_server.py --lattice     about 20 more Library prompts and one Linkshell project for the Lattice: sessions that follow each other, copies of one text, shared files, links and ticket ids (with --library or alone)
    .venv/bin/python scripts/test_server.py --entities    about 14 entities in four runs for the Lattice (with --lattice; see ENT_RUNS)
    .venv/bin/python scripts/test_server.py --linkshell   four made-up Linkshell projects for its list (see write_linkshell): finished, in progress, not started, empty (with --library or alone)
    .venv/bin/python scripts/test_server.py --linkshell-big   one more Linkshell project, "Big plan": 301 blocks, 378 links, 5 frames, for timing the canvas (see write_linkshell_big; with --linkshell or alone)
    .venv/bin/python scripts/test_server.py --open-settings   Settings may change the Ollama address, the update check and link previews

While it runs, from a second Terminal window (with the same --port, if you chose one), to see live updates:

    .venv/bin/python scripts/test_server.py add-usage             one more made-up session
    .venv/bin/python scripts/test_server.py add-prompt            one more Library prompt
    .venv/bin/python scripts/test_server.py add-lattice           the --lattice data, added to a server that is running (once)
    .venv/bin/python scripts/test_server.py add-entities          the --entities data, added to a server that is running (once; needs the --lattice data and the Studio prompts)
    .venv/bin/python scripts/test_server.py add-linkshell         the --linkshell data, added to a server that is running (once)
    .venv/bin/python scripts/test_server.py add-linkshell-big     the "Big plan" of --linkshell-big, added to a server that is running (once)
    .venv/bin/python scripts/test_server.py add-trash             five deleted things: one of each kind that the Trash can hold
    .venv/bin/python scripts/test_server.py restart --away 10     away for 10 seconds, then back with the same data

Everything lives in one new temporary folder, deleted on Ctrl+C: the home folder (so ~/.claude and ~/.codex are made-up ones), the
prompts, the settings, the login and the caches. The server gets only the variables listed in server_env(), never yours (no API
keys). Before it starts, guard() asks the backend itself where it would read and write, and stops if any place is outside that folder.
Ollama, Meilisearch, the update check and link previews are switched off or point at an address where nothing answers. They are locked
by the environment, so Settings shows them as such; with --open-settings the Ollama address, the update check and link previews are left
to Settings instead: the Ollama address starts at an address where nothing answers, and the update check asks only such an address too.
It listens on this computer only (127.0.0.1). Standard library only; the server needs the project's .venv."""
import argparse
import json
import os
import random
import shutil
import signal
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PYTHON = ROOT / ".venv" / "bin" / "python"
NOWHERE = "http://127.0.0.1:1"     # nothing listens there
PORTS = range(8380, 8400)          # its own range, so it can never take the place of a real FlowlyStack
USER, PASSWORD = "tester", "koi-pond-test"   # opens only a throwaway server on this computer

LIBRARY = [
    ("Explain what this function does, then list the edge cases it misses.", "orchard"),
    ("Write a commit message for the staged changes. One line, then a short why.", "orchard"),
    ("Find why the login test fails only on the second run.", "lighthouse"),
    ("Turn these meeting notes into a short list of decisions.", "lighthouse"),
    ("Compare these two layouts and recommend one, with one reason.", "paper-boat"),
    ("Compare the three options below.\n\n- cost\n- time\n- risk\n\nEnd with one recommendation. <b>This tag must show as text.</b>", "paper-boat"),
]
STUDIO = [
    ("Weekly report writer", "Write a weekly report for {{audience}}.\n\nKeep every number. Use short sentences.", ["writing"]),
    ("Code review checklist", "Review the change below. Report only real problems, worst first.", ["code"]),
    ("Plain language editor", "Rewrite the text below in plain language for {{reader}}.", ["writing", "editing"]),
]


OPEN = ("FLOWLYSTACK_OLLAMA_URL", "FLOWLYSTACK_UPDATE_CHECK", "FLOWLYSTACK_LINK_PREVIEW")   # what --open-settings leaves to Settings


def server_env(tmp: Path, open_settings: bool = False, **more) -> dict:
    """The whole environment of the server: a short list, so nothing from the caller's own environment slips in."""
    env = {k: os.environ[k] for k in ("PATH", "LANG", "LC_ALL", "TZ", "TMPDIR") if k in os.environ}
    env.update({
        "HOME": str(tmp / "home"), "CODEX_HOME": str(tmp / "home" / ".codex"),
        "FLOWLYSTACK_PROMPTS_DIR": str(tmp / "prompts"), "FLOWLYSTACK_SETTINGS_DIR": str(tmp / "settings"),
        "FLOWLYSTACK_DB": str(tmp / "cache" / "claude.db"), "FLOWLYSTACK_CODEX_DB": str(tmp / "cache" / "codex.db"),
        "FLOWLYSTACK_OLLAMA_DB": str(tmp / "cache" / "ollama.db"), "FLOWLYSTACK_ALIAS_DIR": str(tmp / "alias"),
        "FLOWLYSTACK_WEBUI_DIR": str(tmp / "no-webui"),
        "FLOWLYSTACK_MEILI_URL": NOWHERE, "FLOWLYSTACK_OLLAMA_URL": NOWHERE,
        "FLOWLYSTACK_UPDATE_CHECK": "off", "FLOWLYSTACK_LINK_PREVIEW": "off",
        "PYTHONDONTWRITEBYTECODE": "1",
    })
    if open_settings:
        for k in OPEN:
            del env[k]
        env["FLOWLYSTACK_UPDATE_URL"] = NOWHERE   # the check is on by default: it must never reach GitHub
    env.update(more)
    return env


def open_settings(tmp: Path) -> None:
    """With --open-settings: the Ollama address is a saved setting, so it can be changed, and it starts where nothing answers."""
    (tmp / "settings" / "settings.json").write_text(json.dumps({"schema_version": 1, "values": {"connections": {"ollama": {"url": NOWHERE}}}}))


def guard(tmp: Path, env: dict) -> None:
    """Asks backend/config.py for every path it would use. Only the code itself may lie outside the temporary folder."""
    code = ("import json; from pathlib import Path; from backend import config as c; "
            "print(json.dumps({k: str(v) for k, v in vars(c).items() if isinstance(v, Path)}))")
    paths = json.loads(subprocess.run([str(PYTHON), "-c", code], cwd=str(ROOT), env=env, check=True, stdout=subprocess.PIPE).stdout)
    inside = tmp.resolve()
    bad = [k for k, v in paths.items() if k not in ("ROOT", "FRONTEND_DIR") and inside not in Path(v).resolve().parents]
    if bad or (ROOT / "flowlystack.config.json").exists():
        raise SystemExit("Refusing to start: the server would use a place outside its throwaway folder (%s)."
                         % (", ".join(bad) or "flowlystack.config.json in this folder"))


def add_usage(tmp: Path) -> None:
    """One more session: one question, one answer, 2,000 tokens."""
    now = datetime.now(timezone.utc)
    sid, at = "test-session-added-%d" % time.time_ns(), now.isoformat().replace("+00:00", "Z")
    base = {"sessionId": sid, "cwd": "/x/orchard", "version": "0.0.0", "entrypoint": "cli", "timestamp": at}
    lines = [{**base, "type": "user", "uuid": sid + "-u", "message": {"role": "user", "content": "Made-up question"}},
             {**base, "type": "assistant", "uuid": sid + "-a", "message": {"id": sid + "-m", "model": "claude-opus-5-5", "content": [],
              "usage": {"input_tokens": 1200, "output_tokens": 800, "cache_read_input_tokens": 9000, "cache_creation_input_tokens": 0}}},
             {"type": "custom-title", "sessionId": sid, "customTitle": "Session added at " + datetime.now().strftime("%H:%M:%S")}]
    f = tmp / "home" / ".claude" / "projects" / "orchard" / (sid + ".jsonl")
    f.parent.mkdir(parents=True, exist_ok=True)   # --rich names its project folders differently
    f.write_text("".join(json.dumps(x) + "\n" for x in lines))


def write_usage(tmp: Path) -> None:
    """Two weeks of made-up Claude Code sessions, in the few fields backend/ingest.py reads."""
    now = datetime.now(timezone.utc)
    for day in range(14):
        project = ("orchard", "lighthouse", "paper-boat")[day % 3]
        sid, start = "test-session-%02d" % day, now - timedelta(days=day, hours=2)
        base = {"sessionId": sid, "cwd": "/x/" + project, "version": "0.0.0", "entrypoint": "cli"}
        lines = []
        for turn in range(4 + day % 5):
            at = (start + timedelta(minutes=6 * turn)).isoformat().replace("+00:00", "Z")
            lines.append({**base, "type": "user", "uuid": "%s-u%d" % (sid, turn), "timestamp": at,
                          "message": {"role": "user", "content": "Made-up question %d" % (turn + 1)}})
            lines.append({**base, "type": "assistant", "uuid": "%s-a%d" % (sid, turn), "timestamp": at, "message": {
                "id": "%s-m%d" % (sid, turn), "model": ("claude-opus-5-5", "claude-sonnet-5-5")[turn % 2],
                "content": [{"type": "tool_use", "id": "%s-t%d" % (sid, turn), "name": ("Read", "Edit", "Bash")[turn % 3], "input": {}}],
                "usage": {"input_tokens": 900 + 130 * turn, "output_tokens": 400 + 90 * day, "cache_read_input_tokens": 9000 + 4000 * turn,
                          "cache_creation_input_tokens": 1500}}})
        lines.append({"type": "custom-title", "sessionId": sid, "customTitle": "Made-up session %d" % (day + 1)})
        lines.append({"type": "cost-state", "sessionId": sid, "totalCostUSD": round(0.4 + 0.15 * day, 2)})
        f = tmp / "home" / ".claude" / "projects" / project / (sid + ".jsonl")
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text("".join(json.dumps(x) + "\n" for x in lines))


def write_rich_usage(tmp: Path) -> None:
    """--rich, instead of write_usage: three months of Claude Code with days without work, nine models, compactions, /context reports
    and two sessions that count as running (this script and its parent are the processes); two weeks spread of Codex; Ollama's chats
    through a made-up Open WebUI database."""
    r, now, home = random.Random(7), datetime.now(timezone.utc), tmp / "home"
    iso = lambda d: d.isoformat().replace("+00:00", "Z")
    models = ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-2", "claude-opus-4-1", "claude-sonnet-4-5",
              "claude-haiku-4-5", "claude-opus-4-6", "claude-sonnet-4-6"]
    projects = ["orchard", "lighthouse", "paper-boat", "a-very-long-project-name-here", "koi <b>pond", "garden", "boat-house", "lilies", "tenth", "eleventh"]
    tools = ["Bash", "Read", "Edit", "Write", "Grep", "mcp__browser__take_screenshot", "Task", "mcp__flowlystack__studio_search", "WebFetch", "Glob"]
    titles = ["Plan the orchard gate", "A long made-up session title about a paper boat that sails around the koi pond before evening", "Fix <b>the</b> gate"]
    jsonl = lambda lines: "".join(json.dumps(x) + "\n" for x in lines)
    k = 0
    for day in range(88):
        if day % 9 in (3, 4):
            continue   # days without work
        for _ in range(1 + day % 3):
            k += 1
            sid, start = "made-up-%03d" % k, now - timedelta(days=day, hours=1 + (k * 5) % 9)
            base = {"sessionId": sid, "cwd": "/x/" + projects[k % 10 if k % 4 else 0], "version": "0", "entrypoint": "cli"}
            lines, ctx, turns = [], 18000, 160 if k == 1 else 12 + (k * 7) % 30
            for t in range(turns):
                at = iso(start - timedelta(minutes=turns - t) * 1.5)
                ctx += r.randint(800, 5200)
                if k == 1 and t == 90:
                    lines.append({"type": "system", "subtype": "compact_boundary", "sessionId": sid, "uuid": "c1", "timestamp": at,
                                  "compactMetadata": {"trigger": "auto", "preTokens": ctx}})
                    ctx = 30000
                if t % 3 == 0:
                    lines.append({**base, "type": "user", "uuid": "%s-u%d" % (sid, t), "timestamp": at, "message": {"role": "user", "content": "Made-up question"}})
                lines.append({**base, "type": "assistant", "uuid": "%s-a%d" % (sid, t), "timestamp": at, "message": {
                    "id": "%s-m%d" % (sid, t), "model": models[k % 9] if day > 20 else models[k % 3],
                    "content": [{"type": "tool_use", "id": "%s-t%d" % (sid, t), "name": tools[min(9, int(abs(r.gauss(0, 3))))], "input": {}}],
                    "usage": {"input_tokens": 300, "output_tokens": r.randint(300, 2500), "cache_read_input_tokens": max(0, ctx - 2300),
                              "cache_creation_input_tokens": 2000}}})
            if k in (1, 2):
                used = [("System prompt", 9700), ("System tools", 13300), ("MCP tools", 14200), ("MCP server instructions", 1600),
                        ("Custom agents", 900), ("Memory files", 1700), ("Skills", 7200), ("Messages", 131400)]
                lines.append({"type": "system", "subtype": "local_command", "sessionId": sid, "uuid": "r%d" % k, "timestamp": iso(start + timedelta(minutes=1)),
                              "content": "x", "contextUsage": {"model": models[k % 3], "total_tokens": 180000, "raw_max_tokens": 1000000, "percentage": 18,
                                                              "categories": [{"name": n, "kind": "used", "tokens": v} for n, v in used]}})
            lines.append({"type": "custom-title", "sessionId": sid, "customTitle": "%s %d" % (titles[k % 3], k)})
            if k % 5:
                lines.append({"type": "cost-state", "sessionId": sid, "totalCostUSD": round(r.random() * 14, 2)})
            f = home / ".claude" / "projects" / ("p%d" % (k % 10)) / (sid + ".jsonl")
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(jsonl(lines))
    running = home / ".claude" / "sessions"
    running.mkdir(parents=True, exist_ok=True)
    for i, (pid, status) in enumerate([(os.getpid(), "busy"), (os.getppid(), "idle")]):
        (running / ("%d.json" % pid)).write_text(json.dumps({"pid": pid, "sessionId": "made-up-%03d" % (i + 1), "status": status,
                                                              "startedAt": 1, "updatedAt": time.time() * 1000}))
    codex = home / ".codex" / "sessions" / "2026" / "12" / "01"
    codex.mkdir(parents=True, exist_ok=True)
    for j in range(14):
        sid, start, total = str(uuid.UUID(int=r.getrandbits(128))), now - timedelta(days=j * 2, hours=3), 0
        events = [("session_meta", {"cwd": "/x/" + projects[j % 4], "originator": "codex", "cli_version": "0"}),
                  ("turn_context", {"model": ["gpt-5.5-codex", "gpt-5.5"][j % 2]}),
                  ("event_msg", {"type": "user_message", "message": "Made-up Codex question %d" % j})]
        for t in range(10 + j):
            inp = 9000 + t * 6000
            total += inp + 900
            events += [("event_msg", {"type": "token_count", "info": {"total_token_usage": {"total_tokens": total}, "model_context_window": 272000,
                                      "last_token_usage": {"input_tokens": inp, "cached_input_tokens": inp - 3000, "output_tokens": 900}}}),
                       ("response_item", {"type": "function_call", "call_id": "%s%d" % (sid, t), "name": ["shell", "apply_patch"][t % 2]})]
        (codex / ("rollout-x-%s.jsonl" % sid)).write_text(jsonl({"timestamp": iso(start + timedelta(minutes=i)), "type": a, "payload": b}
                                                               for i, (a, b) in enumerate(events)))
    webui = tmp / "no-webui"   # the folder the environment already names
    webui.mkdir()
    db = sqlite3.connect(webui / "webui.db")
    db.execute("CREATE TABLE chat(id TEXT, title TEXT)")
    db.execute("CREATE TABLE chat_message(id TEXT, chat_id TEXT, role TEXT, model_id TEXT, usage TEXT, created_at INT, updated_at INT)")
    for j in range(9):
        db.execute("INSERT INTO chat VALUES(?,?)", ("ch%d" % j, "Made-up chat %d" % j))
        for t in range(6):
            at = int(time.time() - j * 3 * 86400 - 3600 + t * 60)
            usage = json.dumps({"prompt_eval_count": 400, "eval_count": 250 + 10 * t, "eval_duration": int((5 + j % 3) * 1e9)})
            db.execute("INSERT INTO chat_message VALUES(?,?,?,?,?,?,?)", ("u%d%d" % (j, t), "ch%d" % j, "user", None, None, at, at))
            db.execute("INSERT INTO chat_message VALUES(?,?,?,?,?,?,?)",
                       ("a%d%d" % (j, t), "ch%d" % j, "assistant", ["gemma3:12b", "qwen3:4b", "llama4:8b"][j % 3], usage, at, at))
    db.commit()
    db.close()


def write_library(env: dict, prompts=LIBRARY) -> None:
    """Library prompts through the app's own writer, run inside the throwaway environment."""
    code = ("import json, sys, time; from backend.promptstore import write_prompt\n"
            "for i, (text, project) in enumerate(json.load(sys.stdin)): write_prompt(text, time.time() - 7200 * (i + 1), 'test-%d' % i, '/x/' + project)")
    subprocess.run([str(PYTHON), "-c", code], cwd=str(ROOT), env=env, check=True, input=json.dumps(prompts).encode())


def big_library() -> list:
    """--library: 64 more prompts, always the same ones, so the checks can count them. Newest first; every one is older than LIBRARY's."""
    topics = [("Plan the orchard gate", "garden"), ("Sharpen this abstract", "writing"), ("Trace the slow query", "code"), ("Name the boats", "writing"),
              ("Review the pull request", "code"), ("Mix a pond colour", "colour"), ("Draft the release note", "writing"), ("Sort the seed list", "garden")]
    projects = ["orchard", "lighthouse", "paper-boat", "koi & pond? #2", "a-very-long-project-name-that-goes-on-and-on-past-any-row"]
    out = []
    for i in range(64):
        topic, tag = topics[i % 8]
        o = {"text": "%s, part %d.\n\nKeep it short and say what you are unsure of. Item %d of the made-up library." % (topic, i // 8 + 1, i + 1),
             "project": projects[i % 5], "agent": "codex" if i % 9 == 4 else "ollama" if i % 11 == 6 else "claude", "tags": [tag], "title": "",
             "note": "", "starred": i % 13 == 2, "edited": i % 10 == 3}
        if i % 6 == 1:
            o["tags"].append("review")
        if i % 16 == 5:
            o["tags"] += ["c#", "a&b <b>"]
        if i % 12 == 7:
            o["note"] = "Worked well for the boathouse. Next time name the reader first, number %d." % i
        if i == 0:
            o.update(text="A <b>bold</b> request.\n\nShow <b>this</b> as text, never as markup.", title="<b>Bold</b> is only text", tags=["colour", "review"])
        if i == 1:
            o["title"] = "A title with one-very-long-word-" + "lantern" * 30
        out.append(o)
    return out


LATTICE_COPY = "Review the change below. Report only real problems, worst first."   # the text of a Studio prompt (STUDIO[1]): a Library prompt with it joins it by a "same text" line
LATTICE_TWICE = "Write a short release note for the lantern update. Plain words, no hype."


def lattice_prompts() -> list:
    """--lattice: 20 Library prompts, always the same ones, newest of all. Two sessions (so "followed by" lines), copies of one text (also of a Studio prompt), files, links and ticket
    ids named by two or more prompts (so reference nodes), and two names of imported documents (--documents) for "names the document" lines. (text, session, project, minutes ago)"""
    out = []
    for i, text in enumerate(["Plan the lantern update. Start with a list of what changed.", "Draft the first section of the lantern notes.", "Shorten the lantern notes to ten lines.",
                              "Check the notes against frontend/js/main.js and list the differences.", "Turn the differences into tickets, one per line. Use the number KOI-123 for the first."]):
        out.append((text, "lat-session-a", "lantern", 400 - 10 * i))
    for i, text in enumerate(["Open KOI-123 and summarise what it asks for in two sentences.", "Compare https://example.com/pond-guide with the notes and say what is missing.",
                              "Rewrite the pond guide summary for a reader who has never kept koi.", "Check that frontend/js/main.js still matches the new summary."]):
        out.append((text, "lat-session-b", "lighthouse", 300 - 10 * i))
    out += [(LATTICE_TWICE, "lat-copy-1", "orchard", 200), (LATTICE_TWICE.upper(), "lat-copy-2", "orchard", 190), (LATTICE_TWICE + "  ", "lat-copy-3", "paper-boat", 180),
            (LATTICE_COPY, "lat-copy-4", "orchard", 170),
            ("Summarise pond-care-v1.md in five lines.", "lat-doc-1", "paper-boat", 160), ("List what garden-03.md says about pruning, and compare it with https://example.com/pond-guide.", "lat-doc-2", "orchard", 150),
            ("Where is frontend/js/main.js loaded? Answer in one line.", "lat-file-1", "lighthouse", 140), ("Name three risks of ticket KOI-123.", "lat-file-2", "lantern", 130),
            ("A lone prompt about nothing else, so one item has no connection to others at all.", "lat-lone", "elsewhere", 120), ("Another lone prompt about pond weather.", "lat-lone-2", "elsewhere-2", 110),
            ("What does the lantern update change for new users?", "lat-session-c", "lantern", 100)]
    return out


def write_lattice_prompts(env: dict) -> None:
    code = ("import json, sys, time; from backend.promptstore import write_prompt\n"
            "for text, session, project, ago in json.load(sys.stdin): write_prompt(text, time.time() - 60 * ago, session, '/x/' + project)")
    subprocess.run([str(PYTHON), "-c", code], cwd=str(ROOT), env=env, check=True, input=json.dumps(lattice_prompts()).encode())


def write_lattice_linkshell(base: str, cookie: str) -> None:
    """--lattice: one Linkshell project with a Prompt block that holds the text of LATTICE_TWICE and a Reference block with a link that two prompts name: it joins the picture by a
    "used in" and a "refers to" line. Through the app's own routes."""
    d = call(base, "/api/linkshell", {"name": "Lantern plan"}, cookie)[0]
    pid, g = d["project"]["id"], d["graph"]
    start = next(b for b in g["blocks"] if b["type"] == "start")
    blocks = [start,
              {"id": "b-prompt", "type": "prompt", "title": "Release note", "x": start["x"] + 260, "y": start["y"], "w": 190, "h": 88},
              {"id": "b-ref", "type": "reference", "title": "Pond guide", "x": start["x"] + 260, "y": start["y"] + 160, "w": 190, "h": 88, "urls": ["https://example.com/pond-guide"]}]
    r = call(base, "/api/linkshell/%s/graph" % pid, {"graph": {"blocks": blocks, "links": [{"from": start["id"], "to": "b-prompt", "kind": "order"}], "frames": [], "viewport": g.get("viewport", {})}, "rev": g["rev"]}, cookie, "PUT")[0]
    call(base, "/api/linkshell/%s/blocks/b-prompt/text" % pid, {"text": LATTICE_TWICE, "message": ""}, cookie, "PUT")


def png(w: int, h: int, rgb: tuple) -> bytes:
    """A small made-up picture of one colour (standard library only), for a Reference block's files."""
    import struct
    import zlib

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    rows = b"".join(b"\x00" + bytes(rgb) * w for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b"")


LS_NAMES = ("Personal website", "Recipe app", "Garden calendar", "Blank plan")


def write_linkshell(base: str, cookie: str, tmp: Path) -> None:
    """--linkshell: four made-up Linkshell projects, written through the app's own routes (the same names, ids of blocks and texts every time):
    "Personal website" (finished: every step Done, two phases, a Spec), "Recipe app" (in progress: one step Done, one Skipped with a step note, one Ready, one To do;
    two phases, the second collapsed; every block type; both link kinds; a Prompt with three versions; a Reference with two small pictures, a note on each file and a
    web link; one block removed from the canvas into .removed/; starred and tagged), "Garden calendar" (not started: three To do steps, tagged) and "Blank plan"
    (only its Brief: "no prompts yet"). Their "edited" times are spread over days afterwards, by writing the throwaway project files. Only ever run against a
    throwaway server."""
    def do(method: str, path: str, body=None):
        return call(base, "/api/linkshell" + path, body, cookie, method)[0]

    def blk(bid, kind, title, x, y, frame="", status="todo", **more):
        return {"id": bid, "type": kind, "title": title, "x": x, "y": y, "w": 190, "h": 88, "frame": frame, "status": status, **more}

    def frm(fid, title, x, y, w, h, collapsed=False):
        return {"id": fid, "title": title, "x": x, "y": y, "w": w, "h": h, "collapsed": collapsed}

    def make(name, brief, blocks=(), links=(), frames=(), texts=None, files=None, removed=None, tags=(), star=False):
        d = do("POST", "", {"name": name, "brief": brief})
        pid, g = d["project"]["id"], d["graph"]
        start = dict(next(b for b in g["blocks"] if b["type"] == "start"), status="done" if blocks else "todo")
        fix = lambda x: start["id"] if x == "START" else x
        blocks = [dict(b) for b in blocks]
        for bid, items in (files or {}).items():   # a Reference's pictures, uploaded as the raw body, with a note on each file
            block = next(b for b in blocks if b["id"] == bid)
            block["assets"], block["file_notes"] = [], {}
            for fname, data, note in items:
                stored = do("PUT", "/%s/assets?name=%s" % (pid, fname), data)["asset"]
                block["assets"].append(stored)
                if note:
                    block["file_notes"][stored] = note
        everything = [start, *blocks] if blocks else [start]
        edges = [{**l, "from": fix(l["from"]), "to": fix(l["to"])} for l in links]
        if removed:   # saved on the canvas first, then taken off it: its files wait in .removed/
            g = do("PUT", "/%s/graph" % pid, {"graph": {"blocks": [*everything, removed[0]], "links": [], "frames": list(frames), "viewport": g["viewport"]}, "rev": g["rev"]})["graph"]
            do("PUT", "/%s/blocks/%s/text" % (pid, removed[0]["id"]), {"text": removed[1], "message": ""})
        if blocks:
            g = do("PUT", "/%s/graph" % pid, {"graph": {"blocks": everything, "links": edges, "frames": list(frames), "viewport": g["viewport"]}, "rev": g["rev"]})["graph"]
        for bid, versions in (texts or {}).items():   # every saved text is a version (Prompt and Spec), oldest first
            for text, message in versions:
                do("PUT", "/%s/blocks/%s/text" % (pid, bid), {"text": text, "message": message})
        if tags or star:
            do("PATCH", "/" + pid, {"tags": list(tags), "star": star})
        return pid

    ids = {}
    ids["Personal website"] = make(
        "Personal website", "A one-page portfolio in plain HTML and CSS.",
        [blk("b-scaffold", "prompt", "Scaffold the page", 320, 90, "f-setup", "done", agent="claude"), blk("b-style", "prompt", "Write the styles", 560, 90, "f-setup", "done", agent="claude"),
         blk("b-hero", "prompt", "Hero section", 320, 330, "f-pages", "done", agent="codex"), blk("b-contact", "prompt", "Contact form", 560, 330, "f-pages", "done", agent="claude"),
         blk("b-rules", "spec", "Design rules", 120, 330, "", "todo")],
        [{"from": "START", "to": "b-scaffold", "kind": "order"}, {"from": "b-scaffold", "to": "b-style", "kind": "order"}, {"from": "b-style", "to": "b-hero", "kind": "order"},
         {"from": "b-hero", "to": "b-contact", "kind": "order"}, {"from": "b-rules", "to": "b-hero", "kind": "context"}],
        [frm("f-setup", "Phase 1 · Setup", 290, 40, 520, 190), frm("f-pages", "Phase 2 · Pages", 290, 280, 520, 190)],
        {"b-scaffold": [("Create index.html, styles.css and a small folder layout.\n\nNo framework.", "")], "b-style": [("Write the styles: one calm colour, one font, room to breathe.", "")],
         "b-hero": [("Build the hero: a name, one line about me and a picture.", "")], "b-contact": [("Add a contact form that opens the visitor's mail app.", "")],
         "b-rules": [("Keep the page under 100 KB. No tracking, no outside fonts.", "")]},
        tags=["web", "personal"])
    ids["Recipe app"] = make(
        "Recipe app", "A small app to keep family recipes: a list, a page for each recipe and a shopping list.",
        [blk("b-schema", "prompt", "Design the data", 320, 90, "f-plan", "done", agent="claude"),
         blk("b-api", "prompt", "Write the API", 560, 90, "f-plan", "skipped", agent="codex", note="Skipped: the host already has one."),
         blk("b-list", "prompt", "Recipe list screen", 320, 330, "f-screens", "todo", agent="claude"),
         blk("b-detail", "prompt", "Recipe page", 560, 330, "f-screens", "todo", agent="ollama"),
         blk("b-style", "spec", "House style", 80, 330, "", "todo"), blk("b-note", "note", "Ask Mira about the shopping list", 80, 470, "", "todo"),
         blk("b-ref", "reference", "Layout ideas", 80, 200, "", "todo", urls=["https://example.com/recipe-layouts"])],
        [{"from": "START", "to": "b-schema", "kind": "order"}, {"from": "b-schema", "to": "b-api", "kind": "order"}, {"from": "b-api", "to": "b-list", "kind": "order"},
         {"from": "b-list", "to": "b-detail", "kind": "order"}, {"from": "b-style", "to": "b-list", "kind": "context"}, {"from": "b-ref", "to": "b-list", "kind": "context"}],
        [frm("f-plan", "Phase 1 · Plan", 290, 40, 520, 190), frm("f-screens", "Phase 2 · Screens", 290, 280, 520, 190, True)],
        {"b-schema": [("Design the tables for recipes, ingredients and steps.", "")], "b-api": [("Write a small JSON API for the recipes.", "")],
         "b-list": [("Build the recipe list screen.", ""), ("Build the recipe list screen: search, tags and a star.", "Added the controls"), ("Build the recipe list screen: search, tags and a star. Keep it to one column.", "One column")],
         "b-detail": [("Build the page of one recipe, with a button for the shopping list.", "")], "b-style": [("Soft colours, large text, one accent.", "")]},
        files={"b-ref": [("layout-grid.png", png(48, 32, (140, 170, 150)), "Three columns on a wide screen."), ("layout-list.png", png(32, 48, (200, 160, 120)), "")]},
        removed=(blk("b-old", "prompt", "An idea left out", 80, 600, "", "todo"), "Add a login. Left out: this app has one user."),
        tags=["app", "family"], star=True)
    ids["Garden calendar"] = make(
        "Garden calendar", "When to sow, water and pick, month by month.",
        [blk("b-months", "prompt", "List the months", 320, 90, "", "todo", agent="claude"), blk("b-plants", "prompt", "List the plants", 560, 90, "", "todo", agent="claude"),
         blk("b-print", "prompt", "A page to print", 800, 90, "", "todo", agent="codex")],
        [{"from": "START", "to": "b-months", "kind": "order"}, {"from": "b-months", "to": "b-plants", "kind": "order"}, {"from": "b-plants", "to": "b-print", "kind": "order"}],
        texts={"b-months": [("List the twelve months and what to do in the garden in each.", "")], "b-plants": [("List ten easy plants with their months.", "")], "b-print": [("Make one printable page.", "")]},
        tags=["home"])
    ids["Blank plan"] = make("Blank plan", "")
    now = time.time()
    for name, age in (("Recipe app", 2 * 3600), ("Garden calendar", 26 * 3600), ("Personal website", 5 * 86400), ("Blank plan", 9 * 86400)):   # the list's "edited" column
        for pj in (tmp / "prompts" / "linkshell").glob(ids[name] + "/project.json"):
            p = json.loads(pj.read_text())
            p["updated_at"] = now - age
            pj.write_text(json.dumps(p, indent=2))


BIG_NAME = "Big plan"


def write_linkshell_big(base: str, cookie: str) -> None:
    """--linkshell-big: one faked Linkshell plan to time the canvas: the Brief and 300 blocks in a grid of 20 columns (Prompt, Prompt, Prompt, Spec, Reference, Note in turn, every
    fifth Done), 378 links (right and down, none to or from a Note), five frames of three rows each. Fixed ids (b-0 to b-299, f-0 to f-4), written through the app's own
    routes. Its name is not in LS_NAMES: the four projects of --linkshell stay what they are. Only ever run against a throwaway server."""
    def do(method: str, path: str, body=None):
        return call(base, "/api/linkshell" + path, body, cookie, method)[0]
    d = do("POST", "", {"name": BIG_NAME, "brief": "A faked plan of 301 blocks, to time the canvas."})
    pid, g = d["project"]["id"], d["graph"]
    start, cols, n = g["blocks"][0], 20, 300
    kinds = ["prompt", "prompt", "prompt", "spec", "reference", "note"]
    blocks = [start] + [{"id": "b-%d" % i, "type": kinds[i % 6], "title": "Block %d" % i, "x": 300 + (i % cols) * 260, "y": 60 + (i // cols) * 130, "w": 190, "h": 88, "frame": "",
                         "status": "done" if i % 5 == 0 else "todo", "agent": "claude"} for i in range(n)]
    ok = lambda a, b: kinds[b % 6] != "note" and kinds[a % 6] != "note"
    links = []
    for i in range(n - 1):
        if len(links) < 450 and i % cols < cols - 1 and ok(i, i + 1):
            links.append({"from": "b-%d" % i, "to": "b-%d" % (i + 1), "kind": "order"})
    for i in range(n - cols):
        if len(links) < 450 and ok(i, i + cols):
            links.append({"from": "b-%d" % i, "to": "b-%d" % (i + cols), "kind": "order"})
    links.append({"from": start["id"], "to": "b-0", "kind": "order"})
    frames = [{"id": "f-%d" % f, "title": "Phase %d" % f, "x": 280, "y": 40 + f * 390 - 20, "w": cols * 260 + 20, "h": 380, "collapsed": False} for f in range(5)]
    do("PUT", "/%s/graph" % pid, {"graph": {"blocks": blocks, "links": links, "frames": frames, "viewport": g["viewport"]}, "rev": g["rev"]})


ENT_PROMPTS = [   # --entities: four more Library prompts of its own (the quotes must not depend on prompts that other checks edit or delete): they name people, a company, a test and a report (text, session, project, minutes ago)
    ("Ask Sam Rivera at Orchard Co to review the pond budget before Friday.", "lat-ent-1", "orchard", 90),
    ("Mira Okafor owns the pond budget, so ask her first. This prompt is deleted again by add-entities.", "lat-ent-gone", "orchard", 80),
    ("Find why the login test fails only after the second run, then write a commit message for the staged changes.", "lat-ent-2", "lighthouse", 70),
    ("Compare these two layouts and recommend one. Turn these meeting notes into a short list of decisions, and write a weekly report for the team.", "lat-ent-3", "paper-boat", 60),
]
# --entities: four runs written through the backend's own validator (kgraph.add_batch), so the data is the real format. `find` names the item by a piece of its text;
# the quote is copied from that text. after: "hide" or "undo" (the state of the run afterwards). The kind "gadget" is added and deleted again (its entity shows as Other).
ENT_RUNS = [
    {"by": "Claude Code", "via": "mcp", "note": "Lantern notes pass", "after": "", "entities": [
        {"name": "Lantern update", "kind": "product", "aliases": ["the lantern release"], "note": "The release the lantern prompts plan and describe."},
        {"name": "KOI-123", "kind": "process", "aliases": ["KOI 123"], "note": "A ticket named in two prompts."},
        {"name": "Pond guide", "kind": "product", "aliases": [], "note": ""},
        {"name": "main.js", "kind": "technology", "aliases": ["frontend/js/main.js"], "note": "The file two prompts check."},
        {"name": "Release note", "kind": "process", "aliases": [], "note": ""},
        {"name": "Login test", "kind": "process", "aliases": [], "note": ""},
        {"name": "Koi", "kind": "concept", "aliases": ["nishikigoi"], "note": "Ornamental carp."},
        {"name": "Pond weather", "kind": "gadget", "aliases": [], "note": "Made with a kind that is deleted afterwards."}],
     "edges": [
        {"type": "mentions", "to": "Lantern update", "find": "Plan the lantern update.", "quote": "Plan the lantern update."},
        {"type": "mentions", "to": "KOI-123", "find": "Open KOI-123 and summarise", "quote": "Open KOI-123 and summarise what it asks for"},
        {"type": "mentions", "to": "Pond guide", "find": "Compare https://example.com/pond-guide", "quote": "https://example.com/pond-guide"},
        {"type": "mentions", "to": "main.js", "find": "Check that frontend/js/main.js", "quote": "frontend/js/main.js still matches"},
        {"type": "mentions", "to": "Release note", "find": "Write a short release note", "quote": "Write a short release note for the lantern update"},
        {"type": "mentions", "to": "Login test", "find": "Find why the login test fails only after", "quote": "Find why the login test fails only after the second run"},
        {"type": "mentions", "to": "Koi", "find": "Rewrite the pond guide summary", "quote": "reader who has never kept koi"},
        {"type": "mentions", "to": "Pond weather", "find": "Another lone prompt about pond weather", "quote": "Another lone prompt about pond weather"},
        {"type": "mentions", "to": "Lantern update", "find": "Write a short release note", "quote": "release note for the lantern update"},
        {"type": "related", "from": "Lantern update", "to": "Release note", "label": "is announced in", "find": "Write a short release note", "quote": "release note for the lantern update"},
        {"type": "related", "from": "Pond guide", "to": "Koi", "label": "teaches about", "find": "Rewrite the pond guide summary", "quote": "reader who has never kept koi"}]},
    {"by": "local model: qwen2.5:7b-instruct", "via": "local", "note": "", "after": "", "entities": [
        {"name": "Sam Rivera", "kind": "person", "aliases": ["Sam"], "note": ""},
        {"name": "Orchard Co", "kind": "organization", "aliases": [], "note": ""},
        {"name": "Weekly report", "kind": "process", "aliases": [], "note": ""},
        {"name": "Commit message", "kind": "concept", "aliases": [], "note": ""},
        {"name": "Mira Okafor", "kind": "person", "aliases": [], "note": "Her prompt is deleted afterwards (source no longer exists)."}],
     "edges": [
        {"type": "mentions", "to": "Sam Rivera", "find": "Ask Sam Rivera at Orchard Co", "quote": "Ask Sam Rivera at Orchard Co"},
        {"type": "mentions", "to": "Orchard Co", "find": "Ask Sam Rivera at Orchard Co", "quote": "Sam Rivera at Orchard Co to review"},
        {"type": "mentions", "to": "Weekly report", "find": "write a weekly report for the team", "quote": "write a weekly report for the team"},
        {"type": "mentions", "to": "Commit message", "find": "Find why the login test fails only after", "quote": "write a commit message for the staged changes"},
        {"type": "mentions", "to": "Mira Okafor", "find": "Mira Okafor owns the pond budget", "quote": "Mira Okafor owns the pond budget"},
        {"type": "related", "from": "Sam Rivera", "to": "Orchard Co", "label": "works at", "find": "Ask Sam Rivera at Orchard Co", "quote": "Ask Sam Rivera at Orchard Co"}]},
    {"by": "Claude Code", "via": "mcp", "note": "Draft pass (hidden)", "after": "hide", "entities": [
        {"name": "Layout choice", "kind": "concept", "aliases": [], "note": ""}, {"name": "Draft idea", "kind": "concept", "aliases": [], "note": ""}],
     "edges": [
        {"type": "mentions", "to": "Layout choice", "find": "Compare these two layouts and recommend one. Turn", "quote": "Compare these two layouts and recommend one"},
        {"type": "mentions", "to": "Draft idea", "find": "Compare these two layouts and recommend one. Turn", "quote": "Turn these meeting notes into a short list of decisions"}]},
    {"by": "Claude Code", "via": "mcp", "note": "Wrong run (undone)", "after": "undo", "entities": [{"name": "Wrong thing", "kind": "concept", "aliases": [], "note": ""}],
     "edges": [{"type": "mentions", "to": "Wrong thing", "find": "Where is frontend/js/main.js loaded", "quote": "Where is frontend/js/main.js loaded"}]},
]
ENT_CODE = r'''
import json, sys, time
from pathlib import Path
from backend import kgraph, kgraph_kinds as kinds, promptstore as ps
from backend.promptstore import PROMPTS_DIR, STUDIO_DIR
runs = json.load(sys.stdin)
stores = kgraph.Stores(PROMPTS_DIR, STUDIO_DIR, None)
def item_of(find):
    hits = [i for which, d in (("lib", ps.load_all(PROMPTS_DIR)), ("studio", ps.load_all(STUDIO_DIR))) for i in d if find in (i.get("text") or "")]
    if not hits:
        raise SystemExit("add-entities: no item has the text %r" % find)
    return sorted(h["id"] for h in hits)[0]   # copies of one text: the first by id
k = kinds.add("Gadget", "a small device", "#aa5500", "#e08a33")
for r in runs:
    run = kgraph.start_run(r["by"], r["note"], r["via"])
    ents = [dict(e, kind=(k["slug"] if e["kind"] == "gadget" else e["kind"])) for e in r["entities"]]
    edges = [{**{a: b for a, b in e.items() if a != "find"}, "item": item_of(e["find"])} for e in r["edges"]]
    out = kgraph.add_batch({"entities": ents, "edges": edges}, by=r["by"], via=r["via"], run=run["id"], strict=True, stores=stores)
    if r["after"] == "hide": kgraph.hide_batch(run["id"], True)
    if r["after"] == "undo": kgraph.undo_batch(run["id"])
kinds.delete(k["slug"])
gone = item_of("Mira Okafor owns the pond budget")
for p in Path(PROMPTS_DIR).glob("**/%s.json" % gone): p.unlink()
(Path(PROMPTS_DIR) / "kgraph" / "batches" / "gb-0123456789.json").write_text("this file is damaged")
print("added %d runs" % len(runs))
'''


def write_entities(env: dict) -> None:
    """--entities: the entity layer for the Lattice (see ENT_RUNS). Needs the --lattice prompts; adds four prompts of its own."""
    code = "import json, sys, time; from backend.promptstore import write_prompt\nfor text, session, project, ago in json.load(sys.stdin): write_prompt(text, time.time() - 60 * ago, session, '/x/' + project)"
    subprocess.run([str(PYTHON), "-c", code], cwd=str(ROOT), env=env, check=True, input=json.dumps(ENT_PROMPTS).encode())
    subprocess.run([str(PYTHON), "-c", ENT_CODE], cwd=str(ROOT), env=env, check=True, input=json.dumps(ENT_RUNS).encode())


def thousands(n: int = 3000) -> list:
    """--thousands: n made-up prompts, always the same ones (a fixed seed): lengths from a line to a page, questions, {{variables}}, code blocks, three agents,
    about eight topics, spread over half a year, with groups of near-identical ones. For measuring the Gallery, not for the checks."""
    rnd = random.Random(7)
    topics = ["orchard gate", "release note", "slow query", "pond colour", "boat names", "abstract", "pull request", "seed list", "meeting notes", "log lines", "contract clause", "recipe"]
    verbs = ["Plan", "Draft", "Review", "Trace", "Sort", "Explain", "Shorten", "Translate", "Compare", "Rewrite"]
    extra = ["Keep it short.", "Say what you are unsure of.", "Use plain words.", "List the edge cases.", "Give two options.", "Number the steps.", "Name the reader first."]
    out = []
    for i in range(n):
        topic, verb = topics[rnd.randrange(len(topics))], verbs[rnd.randrange(len(verbs))]
        lines = ["%s the %s, part %d." % (verb, topic, rnd.randrange(1, 40))]
        lines += [rnd.choice(extra) for _ in range(rnd.choice([0, 1, 1, 2, 4, 9, 25]))]
        if rnd.random() < 0.3:
            lines.append("Is that clear? What is missing?")
        if rnd.random() < 0.15:
            lines.append("Use {{audience}} as the reader and {{tone}} as the tone.")
        if rnd.random() < 0.12:
            lines += ["```", "select * from pond where id = %d;" % i, "```"]
        if i % 25 < 4:   # near-identical groups
            lines = ["Sort the seed list, part 1. Keep it short and say what you are unsure of.", "Item %d of the made-up library." % (i % 9)]
        out.append({"text": "\n".join(lines), "project": rnd.choice(["orchard", "lighthouse", "paper-boat"]), "agent": rnd.choice(["claude"] * 6 + ["codex"] * 3 + ["ollama"]), "tags": [rnd.choice(["garden", "writing", "code"])]})
    return out


def write_thousands(env: dict) -> None:
    code = ("import json, sys, time; from backend import promptstore as ps\n"
            "for i, o in enumerate(json.load(sys.stdin)):\n"
            "    pid = ps.write_prompt(o['text'], time.time() - 86400 - 5000 * i, 'big-%04d' % i, '/x/' + o['project'],\n"
            "                          extra={} if o['agent'] == 'claude' else {'agent': o['agent']})\n"
            "    ps.update_meta(pid, {'tags': o['tags'], 'title': '', 'note': '', 'starred': False})")
    subprocess.run([str(PYTHON), "-c", code], cwd=str(ROOT), env=env, check=True, input=json.dumps(thousands()).encode())


def write_big_library(tmp: Path, env: dict) -> None:
    """The prompts of --library, through the app's own writer; and a made-up Codex session and Open WebUI message to import."""
    code = ("import json, sys, time; from backend import promptstore as ps\n"
            "for i, o in enumerate(json.load(sys.stdin)):\n"
            "    pid = ps.write_prompt(o['text'], time.time() - 86400 - 40000 * i, 'lib-%03d' % i, '/x/' + o['project'],\n"
            "                          extra={} if o['agent'] == 'claude' else {'agent': o['agent']})\n"
            "    ps.update_meta(pid, {k: o[k] for k in ('tags', 'title', 'note', 'starred')})\n"
            "    if o['edited']: ps.save_text(pid, o['text'] + '\\nOne line each.', 'Made-up edit')")
    subprocess.run([str(PYTHON), "-c", code], cwd=str(ROOT), env=env, check=True, input=json.dumps(big_library()).encode())
    at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    codex = tmp / "home" / ".codex" / "sessions" / "2026" / "12" / "01"
    codex.mkdir(parents=True, exist_ok=True)
    events = [("session_meta", {"cwd": "/x/orchard", "originator": "codex", "cli_version": "0"}), ("turn_context", {"model": "gpt-5.5"}),
              ("event_msg", {"type": "user_message", "message": "A made-up Codex prompt waiting to be imported"})]
    (codex / "rollout-x-00000000-0000-4000-8000-000000000001.jsonl").write_text("".join(json.dumps({"timestamp": at, "type": a, "payload": b}) + "\n" for a, b in events))
    webui = tmp / "no-webui"   # the folder the environment already names; --rich has made it and its two tables, without the text column
    webui.mkdir(exist_ok=True)
    db = sqlite3.connect(webui / "webui.db")
    db.execute("CREATE TABLE IF NOT EXISTS chat(id TEXT, title TEXT)")
    db.execute("CREATE TABLE IF NOT EXISTS chat_message(id TEXT, chat_id TEXT, role TEXT, model_id TEXT, usage TEXT, created_at INT, updated_at INT)")
    db.execute("ALTER TABLE chat_message ADD COLUMN content TEXT")
    db.execute("INSERT INTO chat VALUES('lib', 'Made-up chat')")
    db.execute("INSERT INTO chat_message(id, chat_id, role, content, created_at, updated_at) VALUES('lib-u1', 'lib', 'user', ?, ?, ?)",
               (json.dumps("A made-up Open WebUI prompt waiting to be imported"), int(time.time()), int(time.time())))
    db.commit()
    db.close()

DOC_TOPICS = {
    "garden": "orchard seed soil prune graft bloom compost harvest trellis mulch pollen root sprout blossom furrow shed".split(),
    "boats": "hull keel rudder sail mast anchor harbour tide rope knot deck oar lantern jetty paddle plank".split(),
    "pond": "koi lily reed ripple algae filter depth willow frog dragonfly shore pebble current shade lotus".split(),
}
DOC_SHELVES = [("Garden notes", "garden"), ("Boat house", "boats"),
               ("A very long made-up shelf name about a paper boat that sails around the koi pond and comes back before evening", "pond")]


def make_documents() -> list[dict]:
    """--documents: 30 made-up documents, always the same: markdown, text, JSON and JSONL, three topics, lengths from a line to a few pages, two pairs and one triple of
    near-copies, one file made mostly of numbers, one with markup in its name, one in two collections. `days` = how long ago it was imported (6 on one day: a bulk import)."""
    rnd = random.Random(11)
    out = []

    own: list[str] = []   # words only this document uses, so two documents are alike only when they are copies of one another

    def para(topic, n=40):
        w, everyone = DOC_TOPICS[topic], sum(DOC_TOPICS.values(), [])
        pick = lambda: rnd.choice(own) if rnd.random() < 0.3 else rnd.choice(w) if rnd.random() < 0.75 else rnd.choice(everyone)
        return " ".join(pick() for _ in range(n)).capitalize() + "."

    def fresh():
        own[:] = ["".join(rnd.choice(["ba", "ko", "ri", "lu", "men", "sho", "tan", "vel"]) for _ in range(rnd.choice([2, 3]))) for _ in range(14)]

    def md(topic, title, sections=3, size=40):
        t = "# %s\n\n%s\n\n" % (title, para(topic, size))
        for i in range(sections):
            t += "## Part %d\n\n%s\n\n- %s\n- %s\n- %s\n\n" % (i + 1, para(topic, size), para(topic, 6), para(topic, 6), para(topic, 6))
            if i % 2:
                t += "```\nselect * from %s where id = %d;\n```\n\nCounted %d of %d.\n\n" % (topic, i, rnd.randrange(10, 900), rnd.randrange(900, 9000))
        return t
    shelf = {"garden": 0, "boats": 1, "pond": 2}
    for i in range(30):
        topic = ("garden", "boats", "pond")[i % 3]
        kind = ("markdown", "markdown", "text", "markdown", "json", "jsonl")[i % 6]
        title = "%s %02d" % (topic.capitalize(), i)
        fresh()
        if kind == "markdown":
            name, text = title.lower().replace(" ", "-") + ".md", md(topic, title, sections=1 + i % 5, size=30 + 25 * (i % 4))
        elif kind == "text":
            name, text = title.lower().replace(" ", "-") + ".txt", "\n\n".join(para(topic, 50) for _ in range(1 + i % 4))
        elif kind == "json":
            name, text = title.lower().replace(" ", "-") + ".json", json.dumps({"title": title, "notes": [para(topic, 12) for _ in range(3 + i % 4)]}, indent=1)
        else:
            name, text = title.lower().replace(" ", "-") + ".jsonl", "".join(json.dumps({"n": k, "text": para(topic, 14)}) + "\n" for k in range(4 + i % 5))
        out.append({"name": name, "text": text, "shelf": shelf[topic], "days": 3 + (i * 4) % 118})
    fresh()
    big = md("garden", "The long garden book", sections=14, size=140)
    out[0].update(name="the-long-garden-book.md", text=big)
    out[4].update(name="a-very-long-name-" + "heron-" * 20 + ".json")
    out[7].update(name="<b>Boat notes & more.md")
    out[1].update(text="# One line\n\nMade up.\n")   # the shortest
    fresh()
    base = md("pond", "Pond care", sections=3, size=45)
    for k, d in enumerate((3, 5, 7)):   # three near-copies, three versions of one file
        out[9 + 3 * k].update(name="pond-care-v%d.md" % (k + 1), text=base + "".join("\nRevised line %d." % j for j in range(k)), shelf=2, days=20 + 30 * k)
    fresh()
    base2 = md("boats", "Boat house rules", sections=2, size=40)
    for k in range(2):   # a pair
        out[2 + 12 * k].update(name="boat-rules-%s.md" % "ab"[k], text=base2 + ("\nOne more rule." if k else ""), shelf=1, days=40 + 25 * k)
    out[13].update(name="measurements.txt", text=" ".join("%d.%d%%" % (rnd.randrange(1000), rnd.randrange(100)) + (" #" if j % 3 == 0 else "") for j in range(160)), shelf=2)   # mostly numbers
    for j in range(6):   # a bulk import: six documents on one day
        out[24 + j]["days"] = 5
    return out


def write_documents(base: str, tmp: Path, env: dict) -> None:
    """--documents: the documents through the real upload route (as add_trash does), their import times set back in the throwaway folder (the API cannot), one document
    added to a second collection, then two saved chats written by the app's own chat code: one inside a collection and one in My prompts that searches several."""
    import urllib.parse
    cookie = post(base, "/api/auth/login", {"username": USER, "password": PASSWORD})
    cols = [call(base, "/api/collections", {"name": n}, cookie)[0]["id"] for n, _ in DOC_SHELVES]
    now, root, ids = time.time(), tmp / "prompts" / "collections", []
    for k, d in enumerate(make_documents()):
        doc = call(base, "/api/collections/%s/documents?name=%s" % (cols[d["shelf"]], urllib.parse.quote(d["name"])), d["text"].encode(), cookie, "PUT")[0]["document"]
        f = root / "docs" / doc["id"] / "doc.json"
        meta = json.loads(f.read_text())
        meta["ts"] = now - d["days"] * 86400 - 3600 * (k % 7)
        f.write_text(json.dumps(meta, ensure_ascii=False, indent=2))
        ids.append(doc["id"])
    call(base, "/api/collections/%s/documents/%s/add-to" % (cols[1], ids[1]), {"collection": cols[0]}, cookie)   # one document in two collections
    code = ("import json, sys\nfrom backend import collections as co\nfrom backend.rag import chat as ragchat\n"
            "cols = json.load(sys.stdin)\n"
            "def ask(cid, scope, question, picks, below=()):\n"
            "    ch = co.create_chat(cid, scope)\n"
            "    for q, docs in picks:\n"
            "        found = []\n"
            "        for rank, did in enumerate(docs):\n"
            "            d = co.get_document(did); p = co.passages(did)[0]\n"
            "            found.append({'id': '%s#%d' % (did, p['n']), 'ref': did, 'n': p['n'], 'source': 'document', 'name': d['name'], 'locator': p.get('locator', ''), 'text': p['text'], 'tags': [],\n"
            "                          'collections': sorted(d['collections']), 'score': round(1 - rank * 0.1, 3), 'vector_score': None, 'keyword_rank': rank + 1})\n"
            "        plan = ragchat.build_messages(q, found[:len(found) - below[0]] if below else found, '', [], ragchat.CONTEXT_TURNS, 8192)\n"
            "        cites = {pid: n for n, pid in enumerate(plan['included'], 1)}\n"
            "        shown = [{**x, 'cite': cites.get(x['id'])} for x in found]\n"
            "        co.add_exchange(cid, ch['id'], {'prompt': q, 'response': 'A made-up answer.', 'system': plan['system'], 'context': plan['context'], 'model': {'provider': 'made-up', 'name': 'made-up'},\n"
            "            'params': {'temperature': 0.2, 'num_ctx': 8192}, 'partial': False, 'searched': True, 'mode': 'keyword', 'note': '', 'included': plan['included'], 'retrieved': shown,\n"
            "            'info': {'why': 'made up', 'best': None, 'cutoff': 0, 'below': 0}, 'dropped': plan['dropped'], 'cut': plan['cut'], 'trimmed': plan['trimmed'], 'proposal': None}, scope)\n"
            "docs = [d['id'] for d in co.all_documents()]\n"
            "by = {c: [d['id'] for d in co.documents(c)] for c in cols}\n"
            "a, b, c = cols\n"
            "ask(a, [a], '', [('What do I know about pruning?', by[a][:3]), ('Which seeds go first?', by[a][1:4]), ('Plan the compost heap.', by[a][2:5])])\n"
            "ask('prompts', [b, c], '', [('How do I tie a bowline?', by[b][:3]), ('Keep the pond clear in summer.', by[c][:2] + by[b][3:4])], below=(1,))\n")
    subprocess.run([str(PYTHON), "-c", code], cwd=str(ROOT), env=env, check=True, input=json.dumps(cols).encode())


def call(base: str, path: str, body=None, cookie: str = "", method: str = "POST"):
    """The answer and its cookie. `body` is sent as JSON, or as it is when it is bytes (an upload)."""
    data = body if isinstance(body, bytes) else None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + path, data=data, method=method, headers={"Content-Type": "application/json", "Cookie": cookie})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r), (r.headers.get("Set-Cookie") or "").split(";")[0]


def post(base: str, path: str, body: dict, cookie: str = "") -> str:
    return call(base, path, body, cookie)[1]


def add_trash(base: str, env: dict) -> None:
    """One deleted thing of each of the five kinds, made and deleted through the app's own routes. The document's collection stays, so the
    document can be restored."""
    cookie = post(base, "/api/auth/login", {"username": USER, "password": PASSWORD})

    def do(method: str, path: str, body=None):
        return call(base, "/api/" + path, body, cookie, method)[0]
    before = {x["id"] for x in do("GET", "prompts?page_size=200")["items"]}
    write_library(env, [("Name three <b>quiet</b> colours for a koi pond.\n\nOne line each.", "orchard")])
    prompt = next(x["id"] for x in do("GET", "prompts?page_size=200")["items"] if x["id"] not in before)
    do("PUT", "prompts/%s/text" % prompt, {"text": "Name five <b>quiet</b> colours for a koi pond.\n\nOne line each, with a reason.", "message": ""})
    do("DELETE", "prompts/" + prompt)
    do("DELETE", "studio/" + do("POST", "studio", {"title": "Packing list for a paper boat", "text": "Write a packing list for {{trip}}.\n\n" + "\n".join(
        "%d. One more thing to think about before the boat leaves." % n for n in range(1, 31)), "tags": ["writing", "travel"]})["id"])
    do("DELETE", "linkshell/" + do("POST", "linkshell", {"name": "Boat house plan"})["project"]["id"])
    shelf = do("POST", "collections", {"name": "Garden shelf"})["id"]
    document = do("PUT", "collections/%s/documents?name=lilies.md" % shelf, b"# Lilies\n\nMade up, number %d.\n" % time.time_ns())["document"]   # the same text twice would be one shared document
    do("DELETE", "collections/%s/documents/%s" % (shelf, document["id"]))
    do("DELETE", "collections/" + do("POST", "collections", {"name": "Old pond notes", "tags": ["water"]})["id"])


def wait_for(base: str, server: subprocess.Popen) -> None:
    for _ in range(240):
        if server.poll() is not None:
            raise SystemExit("The test server stopped while starting (see the messages above).")
        try:
            urllib.request.urlopen(base + "/api/auth/state", timeout=2).close()
            return
        except (urllib.error.URLError, OSError):
            time.sleep(0.25)
    raise SystemExit("The test server did not answer within a minute.")


def note(tmp: Path, port: int, starts: int) -> None:
    """How the commands find this server: a small file in its own throwaway folder."""
    (tmp / "server.new").write_text(json.dumps({"port": port, "pid": os.getpid(), "starts": starts}))
    (tmp / "server.new").replace(tmp / "server.json")


def running(port: int):
    """The folder and the note of the test server on this port. Only folders that this script made are looked at."""
    for f in Path(tempfile.gettempdir()).glob("flowlystack-test-*/server.json"):
        try:
            n = json.loads(f.read_text())
            os.kill(n["pid"], 0)   # sends nothing: is it still there?
        except (OSError, ValueError, KeyError):
            continue
        if n["port"] == port:
            return f.parent, n
    raise SystemExit("No test server is running on port %d. Start it first, or name its port with --port." % port)


def command(name: str, port: int, away: float) -> None:
    tmp, before = running(port)
    env = server_env(tmp)
    guard(tmp, env)
    if name == "add-usage":
        add_usage(tmp)
        print("Added one session with 2,000 tokens. The page shows it after a few seconds.")
    elif name == "add-prompt":
        write_library(env, [("A made-up prompt, added at %s." % datetime.now().strftime("%H:%M:%S"), "orchard")])
        print("Added one Library prompt. The page shows it after a few seconds.")
    elif name == "add-lattice":
        write_lattice_prompts(env)
        write_lattice_linkshell("http://127.0.0.1:%d" % port, post("http://127.0.0.1:%d" % port, "/api/auth/login", {"username": USER, "password": PASSWORD}))
        print("Added about 20 Library prompts and one Linkshell project for the Lattice. Its picture is built again in a few seconds.")
    elif name == "add-linkshell":
        base = "http://127.0.0.1:%d" % port
        cookie = post(base, "/api/auth/login", {"username": USER, "password": PASSWORD})
        if any(i["name"] in LS_NAMES for i in call(base, "/api/linkshell", None, cookie, "GET")[0]["items"]):
            raise SystemExit("add-linkshell: the Linkshell projects of --linkshell are there already (add them once).")
        write_linkshell(base, cookie, tmp)
        print("Added four Linkshell projects: finished, in progress, not started and empty. The list shows them when it is opened.")
    elif name == "add-linkshell-big":
        base = "http://127.0.0.1:%d" % port
        cookie = post(base, "/api/auth/login", {"username": USER, "password": PASSWORD})
        if any(i["name"] == BIG_NAME for i in call(base, "/api/linkshell", None, cookie, "GET")[0]["items"]):
            raise SystemExit("add-linkshell-big: the Big plan of --linkshell-big is there already (add it once).")
        write_linkshell_big(base, cookie)
        print("Added the Big plan: 301 blocks, 378 links and 5 frames. The list shows it when it is opened.")
    elif name == "add-entities":
        write_entities(env)
        print("Added the entity layer (four runs, 16 entities written, 13 of them in the picture). The Lattice shows it the next time it is looked at.")
    elif name == "add-trash":
        add_trash("http://127.0.0.1:%d" % port, env)
        print("Added five deleted things. The Trash shows them when it is opened.")
    else:
        (tmp / "restart.new").write_text(str(away))
        (tmp / "restart.new").replace(tmp / "restart")
        print("The test server goes away for %g seconds." % away, flush=True)
        while running(port)[1]["starts"] == before["starts"]:
            time.sleep(0.1)
        print("It is back, with the same data.")


def stop(server) -> None:
    if server and server.poll() is None:
        server.terminate()
        try:
            server.wait(10)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()


def main() -> None:
    ap = argparse.ArgumentParser(description="A throwaway FlowlyStack with made-up data.")
    ap.add_argument("command", nargs="?", choices=("add-usage", "add-prompt", "add-trash", "add-lattice", "add-entities", "add-linkshell", "add-linkshell-big", "restart"), help="something to do with the test server that is running; without it one is started")
    ap.add_argument("--away", type=float, default=0, help="for restart: how many seconds it stays away")
    ap.add_argument("--port", type=int, default=8380)
    ap.add_argument("--empty", action="store_true", help="no account and no data: the first visit")
    ap.add_argument("--rich", action="store_true", help="other made-up usage, for the Dashboard: three agents, days without work, running sessions")
    ap.add_argument("--library", action="store_true", help="about 70 more Library prompts, and Codex and Open WebUI ones to import")
    ap.add_argument("--thousands", action="store_true", help="3,000 made-up Library prompts (instead of --library), to measure the Gallery")
    ap.add_argument("--documents", action="store_true", help="about 30 made-up documents in three collections and two saved chats that cite some of them")
    ap.add_argument("--lattice", action="store_true", help="about 20 more Library prompts and one Linkshell project for the Lattice (sessions, copies, shared files, links and ticket ids)")
    ap.add_argument("--linkshell", action="store_true", help="four made-up Linkshell projects for its list: finished, in progress, not started, empty")
    ap.add_argument("--linkshell-big", action="store_true", help="one more Linkshell project, the Big plan (301 blocks, 378 links, 5 frames), to time the canvas")
    ap.add_argument("--entities", action="store_true", help="the Lattice's entity layer: four runs written through the backend's own validator (needs --lattice)")
    ap.add_argument("--old-frontend", action="store_true", help="serve the old app (frontend/) instead of the built React app (web/dist): for the checks that compare a React page with the released one, until step 3 of stage 11 takes frontend/ away")
    ap.add_argument("--open-settings", action="store_true", help="leave the Ollama address, the update check and link previews to Settings instead of locking them through the environment; the update check and Ollama still point where nothing answers")
    a = ap.parse_args()
    if a.port not in PORTS:
        raise SystemExit("Choose a port from %d to %d: the others may belong to a real FlowlyStack." % (PORTS[0], PORTS[-1]))
    if not PYTHON.exists():
        raise SystemExit("No .venv in this folder yet:  uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r pyproject.toml")
    if a.command:
        return command(a.command, a.port, a.away)
    with socket.socket() as s:
        if s.connect_ex(("127.0.0.1", a.port)) == 0:
            raise SystemExit("Port %d is already in use. Stop that program first or choose another port with --port." % a.port)

    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))   # a plain `kill` cleans up too
    tmp = Path(tempfile.mkdtemp(prefix="flowlystack-test-"))
    server = None

    def start() -> subprocess.Popen:
        return subprocess.Popen([str(PYTHON), "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", str(a.port),
                                 "--timeout-graceful-shutdown", "1", "--log-level", "warning"], cwd=str(ROOT), env=env)
    try:
        for d in ("home", "prompts", "settings", "cache", "alias"):
            (tmp / d).mkdir()
        env, base = server_env(tmp, a.open_settings, **({"FLOWLYSTACK_WEB_DIR": str(ROOT / "frontend")} if a.old_frontend else {})), "http://127.0.0.1:%d" % a.port
        guard(tmp, env)
        if a.open_settings:
            open_settings(tmp)
        if not a.empty:
            (write_rich_usage if a.rich else write_usage)(tmp)
            write_library(env)
            if a.library:
                write_big_library(tmp, env)
            if a.thousands:
                write_thousands(env)
            if a.lattice:
                write_lattice_prompts(env)
        server = start()
        wait_for(base, server)
        if not a.empty:
            cookie = post(base, "/api/auth/signup", {"username": USER, "password": PASSWORD})
            for title, text, tags in STUDIO:
                post(base, "/api/studio", {"title": title, "text": text, "tags": tags}, cookie)
        if a.documents and not a.empty:
            write_documents(base, tmp, env)
        if a.lattice and not a.empty:
            write_lattice_linkshell(base, cookie)
        if a.linkshell and not a.empty:
            write_linkshell(base, cookie, tmp)
        if a.linkshell_big and not a.empty:
            write_linkshell_big(base, cookie)
        if a.entities and not a.empty:
            if not a.lattice:
                raise SystemExit("--entities needs --lattice (its quotes come from the Lattice prompts).")
            write_entities(env)
        note(tmp, a.port, 1)
        print("\nTest server: %s\n%s\nData folder: %s (deleted when this stops)\nStop it with Ctrl+C.\n"
              % (base, "No account yet: the page asks you to create one." if a.empty else "Log in with: %s / %s" % (USER, PASSWORD), tmp), flush=True)
        starts, ask = 1, tmp / "restart"
        while server.poll() is None:
            if ask.exists():
                away = float(ask.read_text())
                ask.unlink()
                stop(server)
                time.sleep(away)
                server, starts = start(), starts + 1
                wait_for(base, server)
                note(tmp, a.port, starts)
            time.sleep(0.2)
        raise SystemExit("The test server stopped by itself.")
    except KeyboardInterrupt:
        pass
    finally:
        stop(server)
        shutil.rmtree(tmp, ignore_errors=True)
        print("Stopped; the throwaway data is deleted.")


if __name__ == "__main__":
    main()
