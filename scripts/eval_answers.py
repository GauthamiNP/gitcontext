"""End-to-end answer eval: run every gold question through retrieval + the local LLM.

Metrics:
  Cites gold        - share of answers that cite the gold function/method
  Citation precision- share of all citations that point into the gold file
  Valid citations   - share of [n] markers that refer to a real source (no hallucinated refs)
  Refusals          - answers that said they couldn't find it
  p50/p95 total ms  - end-to-end latency including generation

Answer *correctness* still needs a human (or a spot-checked LLM judge): this
script writes every answer to eval/answers.jsonl so you can grade a sample.

    python scripts/eval_answers.py --limit 10      # quick check
    python scripts/eval_answers.py                 # full gold set
"""

import argparse
import json
import statistics
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gitcontext import config                              # noqa: E402
from gitcontext.answer import answer                       # noqa: E402
from gitcontext.retrieve.hybrid import Retriever           # noqa: E402
from eval_helpers import load_gold, pct                    # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gold", type=Path, default=Path("eval/questions.md"))
    ap.add_argument("--mode", default="hybrid")
    ap.add_argument("--model", default=config.LLM_MODEL)
    ap.add_argument("--limit", type=int)
    ap.add_argument("--out", type=Path, default=Path("eval/answers.jsonl"))
    a = ap.parse_args()

    gold = load_gold(a.gold)[: a.limit]
    r = Retriever()
    cites_gold = refusals = n_cites = in_file = n_markers = valid = 0
    lat = []
    with a.out.open("w") as fh:
        for i, g in enumerate(gold, 1):
            res = answer(r, g["q"], mode=a.mode, model=a.model)
            syms = {c["symbol"] for c in res["citations"]}
            hit = bool(syms & set(g["symbols"]))
            cites_gold += hit
            refusals += "couldn't find" in res["answer"].lower()
            n_cites += len(res["citations"])
            in_file += sum(c["file_path"] == g["file"] for c in res["citations"])
            n_markers += len(res["citations"]) + len(res["invalid_citations"])
            valid += len(res["citations"])
            lat.append(res["timing_ms"]["total"])
            fh.write(json.dumps({**res, "gold": g, "cites_gold": hit}) + "\n")
            print(f"[{i}/{len(gold)}] {'ok ' if hit else 'MISS'} {res['timing_ms']['total']:>6} ms  {g['q']}")

    n = len(gold)
    print(f"\nModel: {a.model}   retrieval: {a.mode}   questions: {n}")
    print(f"Cites gold symbol:   {cites_gold / n:.2f}")
    print(f"Citation precision:  {in_file / max(n_cites, 1):.2f}  (cited sources in the gold file)")
    print(f"Valid citations:     {valid / max(n_markers, 1):.2f}")
    print(f"Refusals:            {refusals}")
    print(f"Latency p50 / p95:   {statistics.median(lat) / 1000:.1f} s / {pct(lat, 95) / 1000:.1f} s")
    print(f"Answers written to {a.out} for hand grading")


if __name__ == "__main__":
    main()
