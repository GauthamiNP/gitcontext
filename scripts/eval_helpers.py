"""Shared helpers for the eval scripts."""

import re
from pathlib import Path


def load_gold(path: Path) -> list[dict]:
    rows = []
    for line in path.read_text().splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 4 and cells[0].isdigit():
            rows.append({"q": cells[1], "file": cells[2],
                         "symbols": [s.strip() for s in re.split(r"[;,]", cells[3]) if s.strip()]})
    return rows


def rank_of(results, gold) -> int | None:
    for i, r in enumerate(results, 1):
        if r["symbol_name"] in gold["symbols"]:
            return i
    return None


def pct(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(round(p / 100 * (len(xs) - 1))))]


