"""Compare retrieval modes on the gold set in eval/questions.md.

Metrics per mode:
  Recall@1/@5 - share of questions whose gold symbol is in the top K
  File@5      - share where the gold *file* is in the top 5 (looser)
  MRR         - mean of 1/rank of the gold symbol (0 if not in top 10)
  p50/p95 ms  - query latency

Usage:
    python scripts/eval.py                       # all four modes
    python scripts/eval.py --modes bm25 hybrid   # subset
    python scripts/eval.py --out eval/results.md # also write a markdown table
"""

import argparse
import statistics
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gitcontext.retrieve.hybrid import MODES, Retriever  # noqa: E402

K = 10


from eval_helpers import load_gold, pct, rank_of  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gold", type=Path, default=Path("eval/questions.md"))
    ap.add_argument("--modes", nargs="+", choices=MODES, default=list(MODES))
    ap.add_argument("--include-tests", action="store_true")
    ap.add_argument("--scope", default="auto", choices=["auto", "code", "all"],
                    help="auto = same routing the app uses; code = code chunks only")
    ap.add_argument("--out", type=Path)
    ap.add_argument("-v", "--verbose", action="store_true", help="print misses")
    a = ap.parse_args()

    gold = load_gold(a.gold)
    r = Retriever(include_tests=a.include_tests, scope=a.scope,
                  need_dense=any(m != "bm25" for m in a.modes))
    r.search("warm up", mode=a.modes[-1], k=1)

    rows = []
    for mode in a.modes:
        ranks, files5, lat = [], [], []
        for g in gold:
            t = time.perf_counter()
            res = r.search(g["q"], mode=mode, k=K)
            lat.append((time.perf_counter() - t) * 1000)
            rk = rank_of(res, g)
            ranks.append(rk)
            files5.append(any(x["file_path"] == g["file"] for x in res[:5]))
            if a.verbose and (rk is None or rk > 5):
                top = ", ".join(x["symbol_name"] for x in res[:3])
                print(f"  [{mode}] miss@5: {g['q']}  -> got {top}")
        n = len(gold)
        rows.append({
            "mode": mode,
            "R@1": sum(1 for x in ranks if x and x <= 1) / n,
            "R@5": sum(1 for x in ranks if x and x <= 5) / n,
            "File@5": sum(files5) / n,
            "MRR": sum(1 / x for x in ranks if x) / n,
            "p50": statistics.median(lat),
            "p95": pct(lat, 95),
        })

    cols = ["Mode", "Recall@1", "Recall@5", "File@5", f"MRR@{K}", "p50 ms", "p95 ms"]
    vals = [[x["mode"], f"{x['R@1']:.2f}", f"{x['R@5']:.2f}", f"{x['File@5']:.2f}",
             f"{x['MRR']:.2f}", f"{x['p50']:.0f}", f"{x['p95']:.0f}"] for x in rows]

    # aligned table for the terminal
    w = [max(len(c), *(len(v[i]) for v in vals)) for i, c in enumerate(cols)]
    fmt = lambda r: "  ".join(c.ljust(w[0]) if i == 0 else c.rjust(w[i]) for i, c in enumerate(r))
    print(f"Gold set: {len(gold)} questions\n")
    print(fmt(cols))
    print("  ".join("-" * n for n in w))
    for v in vals:
        print(fmt(v))

    # markdown table for the README
    table = "\n".join([f"Gold set: {len(gold)} questions", "",
                       "| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
                      + ["| " + " | ".join(v) + " |" for v in vals])
    if a.out:
        a.out.write_text(table + "\n")
        print(f"\nWrote {a.out}")


if __name__ == "__main__":
    main()
