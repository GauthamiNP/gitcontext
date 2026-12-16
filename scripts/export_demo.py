"""Export a static snapshot of the index for the web demo (web/).

The hosted demo has no Python, Qdrant or Ollama behind it, so this script
precomputes everything the browser can't do itself:

  index.json      code chunks (tests excluded), BM25 statistics, int8 embeddings
                  -> the browser runs real BM25 / dense / hybrid search on these
  files.json      source of every indexed file, for the repository explorer
  gold.json       the 90 gold questions with top-10 results of all four modes
                  (including the cross-encoder rerank) and the gold rank
  answers.json    cited answers from the local LLM for a set of demo questions
  meta.json       index stats, models, eval tables

Usage (after build_chunks.py, build_history.py, index.py, and `ollama serve`):
    python scripts/export_demo.py                 # everything
    python scripts/export_demo.py --skip-answers  # no LLM needed
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

from gitcontext import config                                   # noqa: E402
from gitcontext.answer import answer                            # noqa: E402
from gitcontext.retrieve.bm25 import tokenize                   # noqa: E402
from gitcontext.retrieve.hybrid import MODES, Retriever         # noqa: E402
from eval_helpers import load_gold, rank_of                     # noqa: E402

OUT = ROOT / "web" / "public" / "demo"

# Questions with a pre-generated LLM answer. A mix of "where/how" code
# questions and "why/when" questions that route to commit history.
DEMO_QUESTIONS = [
    "How is the Authorization header removed on cross-host redirects?",
    "Where are HTTP redirects followed?",
    "Where does requests decide which proxy to use?",
    "How are TLS certificates verified and where does the CA bundle come from?",
    "How does a Session pick which transport adapter to use for a URL?",
    "How does streaming download iterate over response chunks?",
    "How is the response text encoding guessed when the server doesn't send one?",
    "How does digest authentication compute the Authorization header?",
    "How are cookies from a response saved into the cookie jar?",
    "What does raise_for_status do for 4xx and 5xx responses?",
    "How does HTTPAdapter configure max_retries?",
    "Which exception is raised when there are more than 30 redirects?",
    "Which commit changed how proxy credentials are handled?",
    "When did requests switch to the src/ layout?",
    "How are proxy credentials added as Proxy-Authorization headers?",
    "What is the default User-Agent header?",
]


def chunk_view(c: dict) -> dict:
    m = c.get("metadata", {})
    return {
        "id": c["chunk_id"], "file": c["file_path"], "type": c["chunk_type"],
        "symbol": c["symbol_name"], "start": c["start_line"], "end": c["end_line"],
        "text": c["text"],
        "commit": (m.get("commit") or "")[:10], "author": m.get("author"),
        "date": (m.get("last_modified") or "")[:10], "message": m.get("commit_message"),
        "url": m.get("url"), "pr": m.get("pr"),
    }


def hit(h: dict) -> dict:
    return {"id": h["chunk_id"], "score": round(float(h.get("rerank_score", h["score"])), 5)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-answers", action="store_true")
    ap.add_argument("--skip-gold", action="store_true")
    ap.add_argument("--keep-answers", action="store_true",
                    help="reuse answers already in answers.json; only generate new questions")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)

    r = Retriever(scope="auto")
    all_chunks = r.bm25.chunks
    by_id = {c["chunk_id"]: c for c in all_chunks}
    code = [c for c in all_chunks if not c["is_history"] and not c["is_test"]]

    # --- index.json: code chunks + exact BM25 stats + quantised vectors ------
    bm = r.bm25.bm25
    pos = {c["chunk_id"]: i for i, c in enumerate(all_chunks)}
    vocab = set()
    doc_tokens = []
    for c in code:
        toks = tokenize(f"{c['symbol_name']} {c['symbol_name']} {c['file_path']} {c['text']}")
        doc_tokens.append(toks)
        vocab.update(toks)
    idf = {t: round(float(bm.idf[t]), 5) for t in vocab if t in bm.idf}

    client = r.client
    pts = client.retrieve(config.COLLECTION, ids=[_point_id(c["chunk_id"]) for c in code],
                          with_vectors=True, with_payload=["chunk_id"])
    vec_by = {p.payload["chunk_id"]: np.asarray(p.vector, dtype=np.float32) for p in pts}
    vecs = np.stack([vec_by[c["chunk_id"]] for c in code])
    scale = float(np.abs(vecs).max()) / 127.0
    q8 = np.clip(np.round(vecs / scale), -127, 127).astype(np.int8)

    index = {
        "chunks": [chunk_view(c) for c in code],
        "bm25": {"k1": bm.k1, "b": bm.b, "avgdl": bm.avgdl, "idf": idf,
                 "doc_len": [len(t) for t in doc_tokens]},
        "dense": {"model": config.EMBED_MODEL, "dim": int(vecs.shape[1]),
                  "query_prefix": config.QUERY_PREFIX, "scale": scale,
                  "int8": base64.b64encode(q8.tobytes()).decode()},
    }
    _dump("index.json", index)

    # --- files.json --------------------------------------------------------
    repo = Path(config.REPO_PATH)
    files = {}
    for f in sorted({c["file_path"] for c in code}):
        files[f] = (repo / f).read_text(errors="replace")
    _dump("files.json", files)

    # --- gold.json: 90 questions x 4 modes, exactly as the eval runs ---------
    if not args.skip_gold:
        gold = load_gold(ROOT / "eval" / "questions.md")
        import copy
        rc = copy.copy(r)
        rc.scope = "code"  # the eval runs on code scope
        rows = []
        t0 = time.perf_counter()
        for i, g in enumerate(gold, 1):
            row = {"q": g["q"], "file": g["file"], "symbols": g["symbols"], "modes": {}}
            for mode in MODES:
                t = time.perf_counter()
                res = rc.search(g["q"], mode=mode, k=10)
                ms = (time.perf_counter() - t) * 1000
                row["modes"][mode] = {"ms": round(ms, 1), "rank": rank_of(res, g),
                                      "hits": [hit(h) for h in res]}
            rows.append(row)
            print(f"\rgold {i}/{len(gold)}  {time.perf_counter() - t0:.0f}s", end="", flush=True)
        print()
        _dump("gold.json", rows)

    # --- answers.json: cited answers from the local LLM ----------------------
    extra_ids = set()
    if not args.skip_answers:
        answers = []
        old = OUT / "answers.json"
        kept = {a["question"]: a for a in json.loads(old.read_text())} \
            if args.keep_answers and old.exists() else {}
        for i, q in enumerate(DEMO_QUESTIONS, 1):
            if q in kept:
                answers.append(kept[q])
                extra_ids.update(s["id"] for s in kept[q]["sources"])
                continue
            t = time.perf_counter()
            a = answer(r, q, mode="hybrid")
            for s in a["sources"]:
                cid = _find_id(all_chunks, s)
                s["id"] = cid
                extra_ids.add(cid)
            for c in a["citations"]:
                c["id"] = _find_id(all_chunks, c)
            a["scope"] = "all" if any(s["kind"] in ("commit", "pr", "issue") for s in a["sources"]) else "code"
            answers.append(a)
            print(f"answer {i}/{len(DEMO_QUESTIONS)} in {time.perf_counter() - t:.0f}s: "
                  f"{len(a['citations'])} citations")
        _dump("answers.json", answers)
    else:
        old = OUT / "answers.json"
        if old.exists():
            for a in json.loads(old.read_text()):
                extra_ids.update(s["id"] for s in a["sources"])

    code_ids = {c["chunk_id"] for c in code}
    history = {i: chunk_view(by_id[i]) for i in extra_ids if i in by_id and i not in code_ids}
    _dump("history.json", history)

    # --- meta.json -----------------------------------------------------------
    types = Counter(c["chunk_type"] for c in code)
    head = subprocess.run(["git", "-C", str(repo), "log", "-1", "--format=%H|%cs|%s"],
                          capture_output=True, text=True).stdout.strip().split("|", 2)
    meta = {
        "repo": "psf/requests", "repo_url": "https://github.com/psf/requests",
        "indexed_at_commit": head[0], "indexed_at_date": head[1],
        "files": len(files), "code_chunks": len(code), "chunk_types": types,
        "history_chunks": sum(c["is_history"] for c in all_chunks),
        "pr_linked_commits": sum(1 for c in all_chunks if c["is_history"] and c["metadata"].get("pr")),
        "embed_model": config.EMBED_MODEL, "rerank_model": config.RERANK_MODEL,
        "llm": config.LLM_MODEL,
        "generated_at": time.strftime("%Y-%m-%d"),
        "eval": _eval_tables(),
        "activity": _activity(repo),
    }
    _dump("meta.json", meta)


def _activity(repo: Path) -> dict:
    """Commit stats for the repository-insights dashboard (from git, offline)."""
    log = subprocess.run(["git", "-C", str(repo), "log", "--no-merges", "--format=%as|%aN|%s"],
                         capture_output=True, text=True).stdout.strip().splitlines()
    rows = [l.split("|", 2) for l in log]
    months = Counter(d[:7] for d, _, _ in rows)
    years = Counter(d[:4] for d, _, _ in rows)
    authors = Counter(a for _, a, _ in rows)
    merges = int(subprocess.run(["git", "-C", str(repo), "rev-list", "--merges", "--count", "HEAD"],
                                capture_output=True, text=True).stdout.strip() or 0)
    tags = subprocess.run(["git", "-C", str(repo), "tag"], capture_output=True, text=True).stdout.split()
    pr_refs = {m for _, _, s in rows for m in re.findall(r"\(#(\d+)\)", s)}
    last = sorted(months)[-24:]
    return {
        "commits": len(rows), "merge_commits": merges, "contributors": len(authors),
        "releases": len(tags), "prs_referenced": len(pr_refs),
        "first_commit": min(d for d, _, _ in rows), "last_commit": max(d for d, _, _ in rows),
        "by_month": [{"month": m, "commits": months[m]} for m in last],
        "by_year": [{"year": y, "commits": years[y]} for y in sorted(years)],
        "top_authors": [{"name": a, "commits": n} for a, n in authors.most_common(8)],
    }


def _point_id(chunk_id: str):
    from gitcontext.retrieve.store import point_id
    return point_id(chunk_id)


def _find_id(chunks: list[dict], cit: dict) -> str | None:
    for c in chunks:
        if c["file_path"] == cit["file_path"] and c["start_line"] == cit["start_line"] \
                and c["symbol_name"] == cit["symbol"]:
            return c["chunk_id"]
    return None


def _eval_tables() -> dict:
    """Parse the result tables in README.md, so the UI shows the committed numbers."""
    text = (ROOT / "README.md").read_text()
    out = {}
    m = re.search(r"\| Mode \| Recall@1 .*?\n\|[-| ]+\n((?:\|[^\n]*\n)+)", text.split("## Results", 1)[1])
    rows = []
    for line in m.group(1).strip().splitlines():
        c = [x.strip() for x in line.strip("|").split("|")]
        rows.append({"mode": c[0], "r1": float(c[1]), "r5": float(c[2]), "file5": float(c[3]),
                     "mrr": float(c[4]), "p50": float(c[5]), "p95": float(c[6])})
    out["retrieval"] = rows
    m = re.search(r"### Answer quality.*?\| Metric \| Result \|\n\|[-| ]+\n((?:\|[^\n]*\n)+)", text, re.S)
    out["answers"] = [dict(zip(("metric", "value"), [x.strip() for x in l.strip("|").split("|")]))
                      for l in m.group(1).strip().splitlines()]
    return out


def _dump(name: str, obj):
    p = OUT / name
    p.write_text(json.dumps(obj, separators=(",", ":"), default=str))
    print(f"wrote {p.relative_to(ROOT)} ({p.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
