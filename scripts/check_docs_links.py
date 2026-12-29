#!/usr/bin/env python3
"""Checks the links and pictures in the public docs. Stdlib only, no server, no network.
    python3 scripts/check_docs_links.py            (the repository this script is in)
    python3 scripts/check_docs_links.py SOME_DIR   (another copy of it, for the break-and-see)

Looked at: README.md, CONTRIBUTING.md, SECURITY.md, CHANGELOG.md and docs/*.md. Text in code blocks and `code` is skipped.
 1. Every relative link, picture ([a](b), ![a](b), <img src>, <source srcset>) points to a file or folder that exists.
 2. A #anchor (in the same file or in another .md file) matches a heading there, the way GitHub makes them.
 3. No link points into `frontend/` (the old app, removed in 0.3.0), and README, CONTRIBUTING and the guides do not
    name it (CHANGELOG.md keeps the history of earlier versions, so only its links are looked at).
Web addresses (http, https, mailto) are not followed."""
import re
import sys
from pathlib import Path
from urllib.parse import unquote

ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
FILES = ["README.md", "CONTRIBUTING.md", "SECURITY.md", "CHANGELOG.md"]
PROSE_FREE = {"CHANGELOG.md"}   # may mention `frontend/` as history

FENCE = re.compile(r"^\s*(```|~~~)")
INLINE_CODE = re.compile(r"`[^`\n]*`")
LINK = re.compile(r"!?\[[^\]\n]*\]\(\s*<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\s*\)")
HTML_SRC = re.compile(r"""\b(?:src|srcset|href)\s*=\s*["']([^"']+)["']""")
HEADING = re.compile(r"^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$")


def lines_outside_code(text):
    """(number, line) for each line that is not inside a fenced code block, with `inline code` blanked out."""
    fenced = False
    for n, line in enumerate(text.splitlines(), 1):
        if FENCE.match(line):
            fenced = not fenced
            continue
        if not fenced:
            yield n, INLINE_CODE.sub("``", line)


def slug(heading):
    """How GitHub turns a heading into an anchor: formatting dropped, lower case, punctuation removed, spaces to hyphens."""
    h = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", heading)
    h = re.sub(r"[*_`~]", lambda m: "_" if m.group(0) == "_" else "", h)
    h = re.sub(r"<[^>]+>", "", h).strip().lower()
    h = re.sub(r"[^\w\- ]", "", h)
    return h.replace(" ", "-")


_anchors = {}


def anchors_of(path):
    if path not in _anchors:
        seen, found = {}, set()
        for _, line in lines_outside_code(path.read_text(encoding="utf-8")):
            m = HEADING.match(line)
            if m:
                s = slug(m.group(2))
                k = seen.get(s, 0)
                seen[s] = k + 1
                found.add(s if k == 0 else "%s-%d" % (s, k))
        _anchors[path] = found
    return _anchors[path]


def targets(text):
    for n, line in lines_outside_code(text):
        for m in LINK.finditer(line):
            yield n, m.group(1)
        for m in HTML_SRC.finditer(line):
            for part in m.group(1).split(","):   # a srcset may hold several
                if part.strip():
                    yield n, part.split()[0]


def check_file(path):
    problems = []
    rel = path.relative_to(ROOT).as_posix()
    text = path.read_text(encoding="utf-8")
    for n, raw in targets(text):
        if re.match(r"^(https?:|mailto:|tel:|data:)", raw, re.I):
            continue
        target, _, anchor = raw.partition("#")
        target = unquote(target)
        if "frontend/" in target:
            problems.append("%s:%d  points into frontend/: %s" % (rel, n, raw))
            continue
        dest = path if not target else (path.parent / target).resolve()
        if target and not dest.exists():
            problems.append("%s:%d  no such file: %s" % (rel, n, raw))
            continue
        if anchor and dest.is_file() and dest.suffix == ".md" and unquote(anchor).lower() not in anchors_of(dest):
            problems.append("%s:%d  no heading for #%s in %s" % (rel, n, anchor, dest.relative_to(ROOT).as_posix()))
    if rel not in PROSE_FREE:
        for n, line in lines_outside_code(text):
            if "frontend/" in line:
                problems.append("%s:%d  names frontend/ (the old app)" % (rel, n))
    return problems


def main():
    files = [ROOT / f for f in FILES if (ROOT / f).is_file()] + sorted((ROOT / "docs").glob("*.md"))
    problems, links = [], 0
    for f in files:
        links += sum(1 for _ in targets(f.read_text(encoding="utf-8")))
        problems += check_file(f)
    for p in problems:
        print("FAIL  " + p)
    print("check_docs_links: %d files, %d links, %s" % (len(files), links, "all passed" if not problems else "%d problems" % len(problems)))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
