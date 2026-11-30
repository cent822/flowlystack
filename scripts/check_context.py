#!/usr/bin/env python3
"""Checks for the Dashboard's Context windows card: /context reports, compaction markers, the window size, the detail data
and the one-time re-read of an older usage cache. Plain asserts, no server:

    .venv/bin/python scripts/check_context.py

Everything runs on synthetic transcripts in a temp folder; your real transcripts and usage cache are never touched.
"""
import json
import os
import re
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

TMP = Path(tempfile.mkdtemp(prefix="flowlystack-context-check-"))
os.environ["FLOWLYSTACK_DB"] = str(TMP / "usage.db")
os.environ["FLOWLYSTACK_CODEX_DB"] = str(TMP / "codex.db")
os.environ["FLOWLYSTACK_SETTINGS_DIR"] = str(TMP / "settings")
os.environ["FLOWLYSTACK_PROMPTS_DIR"] = str(TMP / "prompts")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend import db, ingest, queries  # noqa: E402
from backend.sources.codex import db as codex_db, queries as codex_queries  # noqa: E402
from backend.sources.ollama import context as ollama_context  # noqa: E402

PROJECTS = TMP / "projects"
(PROJECTS / "p").mkdir(parents=True)
ingest.PROJECTS_DIR = PROJECTS
queries.SESSIONS_DIR = TMP / "no-live-sessions"
T0 = datetime(2026, 1, 5, 9, 0, tzinfo=timezone.utc)
SECRET = "SECRET-NAME"


def step(msg: str) -> None:
    print("ok  ", msg)


def at(minute):
    return (T0 + timedelta(minutes=minute)).isoformat().replace("+00:00", "Z")


def reply(sid, n, minute, ctx, model="claude-test-1", side=False):
    return {"type": "assistant", "sessionId": sid, "timestamp": at(minute), "isSidechain": side,
            "message": {"id": f"{sid}-{n}", "model": model, "usage": {"input_tokens": 10, "cache_read_input_tokens": ctx - 10, "output_tokens": 5}}}


def report(sid, uid, minute, window=1_000_000, model="claude-test-1", **extra):
    cats = [("System prompt", "used", 9000), ("Messages", "used", 31000), ("MCP tools (deferred)", "deferred", 5000),
            ("Autocompact buffer", "buffer", 33000), ("Free space", "free", 900000)]
    return {"type": "system", "subtype": "local_command", "sessionId": sid, "uuid": uid, "timestamp": at(minute), "content": SECRET,
            "contextUsage": {"model": model, "total_tokens": 40000, "raw_max_tokens": window, "percentage": 4,
                             "categories": [{"name": n, "kind": k, "tokens": t} for n, k, t in cats],
                             "mcp_tools": [{"name": SECRET}], "memory_files": [{"path": SECRET}], "agents": [SECRET], "skills": [SECRET]}, **extra}


def boundary(sid, uid, minute, pre):
    return {"type": "system", "subtype": "compact_boundary", "sessionId": sid, "uuid": uid, "timestamp": at(minute),
            "compactMetadata": {"trigger": "auto", "preTokens": pre, "postTokens": 100, "preservedSegment": SECRET}}


def write(name, lines, mode="w"):
    with open(PROJECTS / "p" / f"{name}.jsonl", mode) as f:
        f.writelines(json.dumps(o) + "\n" for o in lines)


# ---- session "a": a report before the first reply, 400 replies with a compaction after reply 233, then a second report
a = [report("a", "r0", 0)]
a += [reply("a", n, n, 1000 * n) for n in range(1, 234)]
a += [boundary("a", "c1", 233.5, 233000)]
a += [reply("a", n, n, 500 * n - 100000) for n in range(234, 401)]
a += [reply("a", 999, 150, 999999, side=True), report("a", "side", 500, window=5, isSidechain=True)]
write("a", a)
# ---- "b": no report, a model the app does not know; "c": a report for another model; "d": compacted after the last reply
write("b", [reply("b", 1, 1, 50000)])
write("c", [report("c", "r-old", 0, window=500000, model="claude-other"), reply("c", 1, 1, 50000)])
write("d", [reply("d", 1, 1, 150000), boundary("d", "c2", 2, 150000)])
# ---- malformed records are skipped and never stop a scan
bad = [report("e", "x1", 0), report("e", "x2", 0), report("e", "x3", 0), report("e", "x4", 0), boundary("e", "x5", 0, 5)]
bad[0]["contextUsage"] = "text"
bad[1]["contextUsage"]["categories"] = [None, {"name": 7, "kind": "used", "tokens": 1}, {"name": "n", "kind": "used", "tokens": "many"}]
bad[2]["contextUsage"]["raw_max_tokens"] = None
del bad[3]["uuid"]
bad[4]["compactMetadata"] = [1]
write("e", bad + [reply("e", 1, 1, 1000)])

con = db.connect()
assert ingest.scan(con) > 400
count = lambda t: con.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0]
assert count("context_reports") == 2 and count("compactions") == 2, (count("context_reports"), count("compactions"))
cats = json.loads(con.execute("SELECT categories FROM context_reports WHERE uuid='r0'").fetchone()[0])
assert cats == [["System prompt", 9000], ["Messages", 31000]]
step("reports and compaction markers are read; only `used` categories are kept; sidechain and malformed records are skipped")

assert SECRET not in "\n".join(con.iterdump())
detail = queries.context(con, "a")
rows = {s["id"]: s for s in queries.sessions(con, 50)}
assert SECRET not in json.dumps([detail, rows, queries.context(con, "c")])
step("no name of a file, skill, agent or tool, and none of the report's text, reaches the cache or the answers")

assert rows["a"]["ctx_window"] == 1_000_000 and rows["a"]["ctx_window_source"] == "recorded"
assert rows["b"]["ctx_window"] == 200_000 and rows["b"]["ctx_window_source"] == "estimated"
assert rows["c"]["ctx_window_source"] == "estimated" and rows["c"]["ctx_window"] == 200_000
assert queries._same_model("claude-test-1[1m]", "claude-test-1") and not queries._same_model(None, None)
assert rows["a"]["replies"] == 400 and rows["a"]["calls"] == 401 and not rows["a"]["compacted_since"] and rows["d"]["compacted_since"]
assert abs(rows["a"]["last_ts"] - (T0 + timedelta(minutes=400)).timestamp()) < 1   # the later system lines did not move it
step("window: recorded only from a report for the current model, else estimated; system lines do not move a session's times")

pts, comp = detail["series"], detail["compactions"]
nums = [p[0] for p in pts]
assert nums[0] == 1 and nums[-1] == 400 and nums == sorted(set(nums)) and len(pts) < 220
assert comp == [{"ts": comp[0]["ts"], "pre": 233000, "trigger": "auto", "after": 233}] and {233, 234} <= set(nums)
assert dict((p[0], p[2]) for p in pts)[233] == 233000 and max(p[2] for p in pts) < 999999
assert detail["report"]["at_start"] and detail["report"]["total"] == 40000 and detail["breakdown"]
write("a", [report("a", "r1", 600)], "a")
ingest.scan(con)
assert not queries.context(con, "a")["report"]["at_start"]
step("detail: a thinned series that keeps the first, last and both sides of a compaction; the latest report, marked if taken at the start")

assert queries.context(con, "nobody") == {"series": [], "compactions": [], "report": None, "breakdown": True}
assert queries.context(con, "b")["report"] is None and queries.context(con, "d")["compactions"][0]["after"] == 1
step("an unknown session, a session without a report and a compaction after the last reply all answer plainly")

# ---- an older cache: the tables are new, user_version is 0 and every file was already read to the end
before = {t: [tuple(r) for r in con.execute(f"SELECT * FROM {t} ORDER BY 1,2")] for t in ("sessions", "messages", "prompts", "tool_calls")}
con.execute("INSERT INTO messages VALUES('gone','m',1,'x',0,1,1,1,1,0)")   # history whose transcript no longer exists
con.execute("DROP TABLE context_reports")
con.execute("DROP TABLE compactions")
con.execute("PRAGMA user_version = 0")
con.commit()
con.close()
con = db.connect()
assert count("files") == 0 and ingest.scan(con) > 400
assert count("context_reports") == 3 and count("compactions") == 2
for t, was in before.items():
    now = [tuple(r) for r in con.execute(f"SELECT * FROM {t} ORDER BY 1,2")]
    assert [r for r in now if r[0] != "gone"] == was, t
assert con.execute("SELECT COUNT(*) FROM messages WHERE session_id='gone'").fetchone()[0] == 1
con.close()
con = db.connect()
assert count("files") > 0 and ingest.scan(con) == 0
step("an older cache is read again once: reports appear, no total changes, history without a transcript stays, and it happens only once")

cx = codex_db.connect()
cx.executemany("INSERT INTO turns VALUES(?,?,?,?,?,?,?,?,?)", [("s", n, n, "m", 100 * n, 0, 1, 0, 400000) for n in range(1, 4)])
cx.execute("INSERT INTO sessions(id, first_ts, last_ts) VALUES('s', 1, 3)")
d = codex_queries.context(cx, "s")
assert d["series"] == [[1, 1, 101], [2, 2, 201], [3, 3, 301]] and d["report"] is None and not d["breakdown"]
assert codex_queries.sessions(cx)[0]["ctx_window_source"] == "recorded"
assert ollama_context("x")["na"]
step("Codex answers the same shape without a breakdown; Ollama answers N/A")

# ---- text from an agent's files never enters the Dashboard's HTML strings unescaped
JS = Path(__file__).resolve().parent.parent / "frontend" / "js"
dash = {f.name: f.read_text(encoding="utf-8") for f in [JS / "main.js", *(JS / "charts").glob("*.js")]}
raw = re.compile(r"<[a-z][^`\n]*\$\{\s*(?:[a-z]\.(?:title|project|name|reason)\b|clean\(|shortModel\()")
found = [f"{n}: {line.strip()[:80]}" for n, text in dash.items() for line in text.splitlines() if raw.search(line)]
assert not found, found
assert "${esc(d.title)}" in dash["main.js"] and "${esc(d.project)}" in dash["lollipop.js"]
step("titles, project, model and tool names are escaped wherever the Dashboard builds HTML")

print("\nall context checks passed")
