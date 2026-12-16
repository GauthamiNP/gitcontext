"""Ask a question and see the top chunks.

Usage:
    python scripts/search.py "where are redirects followed?"
    python scripts/search.py "TooManyRedirects" --mode bm25 -k 3
    python scripts/search.py "how is auth stripped on redirect" --compare
"""

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gitcontext.retrieve.hybrid import MODES, Retriever  # noqa: E402


def show(results, mode, ms):
    print(f"\n--- {mode}  ({ms:.0f} ms)")
    for i, r in enumerate(results, 1):
        sc = r.get("rerank_score", r["score"])
        loc = (r["file_path"] if r.get("is_history")
               else f"{r['file_path']}:{r['start_line']}-{r['end_line']}")
        sym = r["symbol_name"] if len(r["symbol_name"]) <= 42 else r["symbol_name"][:39] + "..."
        print(f"{i}. {sym:<42} {loc:<34} {sc:>8.3f}  "
              f"commit {(r['metadata'].get('commit') or '')[:8]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("query")
    ap.add_argument("--mode", choices=MODES, default="rerank")
    ap.add_argument("--include-tests", action="store_true")
    ap.add_argument("--scope", default="auto", choices=["auto", "code", "history", "all"])
    ap.add_argument("-k", type=int, default=5)
    ap.add_argument("--compare", action="store_true", help="run all four modes")
    a = ap.parse_args()

    modes = MODES if a.compare else (a.mode,)
    r = Retriever(include_tests=a.include_tests, scope=a.scope,
                  need_dense=any(m != "bm25" for m in modes))
    r.search(a.query, mode=modes[-1], k=1)  # warm up models so timings are fair
    print(f"Q: {a.query}")
    for m in modes:
        t = time.perf_counter()
        res = r.search(a.query, mode=m, k=a.k)
        show(res, m, (time.perf_counter() - t) * 1000)


if __name__ == "__main__":
    main()
