#!/usr/bin/env python3
"""Text rules over the React app's source (web/src), for what a type check cannot say. Stdlib only, no server, no network.
    python3 scripts/check_web_source.py
They replace the three things the old app's checks read from frontend/ (gone with it in stage 11 step 3):
- R1  Text from an agent's files is rendered as text. The only places that put HTML into the page are the files listed here, and
      each is our own icon or sanitized Markdown (our own icons and sanitized Markdown only). A new use fails until it is added on purpose.
      Also no `.innerHTML`, `insertAdjacentHTML`, `outerHTML` or `document.write` anywhere.
- R2  The Calendar caption in the Gallery says "stands out" and none of "darker", "lighter", "brighter": the colour ramp is reversed
      at night, so a shade direction would be wrong in one of the two modes.
- R3  A command of the palette (the Cmd+K list) that changes the address says so with `to`, so an unsaved edit is asked about first:
      the palette is the only code that moves the address for a command, through `c.to`, and the type of an entry keeps `to` next to `run`."""
import re
import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "web" / "src"
HTML_SINKS = {   # file (under web/src) -> why it may put HTML into the page
    "login/login.tsx": "the logo (our own icon)",
    "pages/settings/account.tsx": "the QR code of two-step setup (made by our own code)",
    "pages/settings/settings.tsx": "section icons (our own)",
    "shell/breadcrumb.tsx": "page icons (our own)",
    "shell/palette.tsx": "command icons (our own)",
    "shell/sidebar.tsx": "the logo and page icons (our own)",
}
step = lambda m: print("ok  ", m)


def sources():
    return {str(p.relative_to(SRC)).replace("\\", "/"): p.read_text(encoding="utf-8") for p in sorted(SRC.rglob("*")) if p.suffix in (".ts", ".tsx")}


files = sources()
assert len(files) > 100, "found only %d source files: has web/src moved?" % len(files)

# R1
used = {n for n, text in files.items() if "dangerouslySetInnerHTML" in text}
assert used == set(HTML_SINKS), "dangerouslySetInnerHTML: new in %s, no longer used in %s" % (sorted(used - set(HTML_SINKS)), sorted(set(HTML_SINKS) - used))
raw = [f"{n}: {line.strip()[:80]}" for n, text in files.items() for line in text.splitlines()
       if re.search(r"\.innerHTML|insertAdjacentHTML|\.outerHTML|document\.write\(", line) and not line.lstrip().startswith("//")]
assert not raw, raw
step("HTML enters the page only in the %d listed files (our own icons, the logo, the QR code); no innerHTML anywhere" % len(HTML_SINKS))

# R2
slides = files["pages/gallery/slides.ts"]
cal = next(line for line in slides.splitlines() if 'key: "cal"' in line).lower()
assert "stands out" in cal and not any(w in cal for w in ("darker", "lighter", "brighter")), cal
step("the Calendar caption holds in day and night: it names no shade direction")

# R3
palette = files["shell/palette.tsx"]
moves = [line.strip() for line in palette.splitlines() if re.search(r"location\.hash\s*=[^=]|location\.assign|location\.href\s*=", line)]
assert moves == ["if (left) { if (c.to) location.hash = c.to; c.run?.(); }"], moves
assert "({ to: string; run?: () => void } | { run: () => void; to?: undefined })" in palette, "the Entry type no longer pairs a command with `to`"
step("the palette moves the address only through `to` (one line does it), and every entry type has `to` or a `run` that does not leave the page")

print("\nall web source checks passed")
