"""Retrieve -> build a numbered context -> ask the LLM -> map [n] citations
back to file:line and commit.

Citations are checked: a [n] that doesn't match a source is dropped and
reported, so the UI never shows a made-up location.
"""

from __future__ import annotations

import re
import time

from . import config
from .llm import chat
from .retrieve.hybrid import Retriever

SYSTEM = """You are GitContext, an assistant that answers questions about a code repository.
Answer ONLY from the numbered sources provided. A source is either a chunk of code (with file and
line range) or a piece of project history (a commit, pull request or issue) that explains why code changed.
Rules:
- Cite every claim with the source number in square brackets, like [1] or [2][3].
- Name the function/method and file where the behaviour lives.
- If the sources don't contain the answer, say "I couldn't find this in the indexed code." Do not guess.
- Be concise: 2-6 sentences, then an optional short code excerpt copied from a source.

Example of the required citation style:
"Retries are configured in `HTTPAdapter.__init__` [2], which wraps the value in urllib3's Retry [2][4]."
"""

_CITE = re.compile(r"\[(\d+)\]")


def _source_block(i: int, c: dict) -> str:
    m = c.get("metadata", {})
    if c["chunk_type"] in ("commit", "pr", "issue"):
        return f"[{i}] {c['chunk_type'].upper()} {c['file_path'].split(':', 1)[1]} ({m.get('url')})\n{c['text']}"
    head = (f"[{i}] {c['file_path']}:{c['start_line']}-{c['end_line']} "
            f"({c['chunk_type']} {c['symbol_name']}; last commit {m.get('commit', '')[:8]} "
            f"by {m.get('author', '?')})")
    body = "\n".join(c["text"].splitlines()[1:])  # drop our '# file:' header line
    return f"{head}\n```python\n{body}\n```"


def build_messages(question: str, chunks: list[dict]) -> list[dict]:
    sources = "\n\n".join(_source_block(i, c) for i, c in enumerate(chunks, 1))
    return [
        {"role": "system", "content": SYSTEM},
        {"role": "user", "content": f"Sources:\n\n{sources}\n\nQuestion: {question}\n\n"
                                    "Answer with [n] citations after each claim."},
    ]


def infer_citations(text: str, chunks: list[dict]) -> list[int]:
    found = []
    for i, c in enumerate(chunks, 1):
        if c["chunk_type"] == "module":
            continue
        short = c["symbol_name"].split(".")[-1]
        if re.search(rf"\b{re.escape(c['symbol_name'])}\b", text) or \
                (len(short) > 3 and not short.startswith("__") and re.search(rf"`?\b{re.escape(short)}\b", text)):
            found.append(i)
    return found


def citation(i: int, c: dict) -> dict:
    m = c.get("metadata", {})
    return {
        "n": i, "kind": c["chunk_type"], "url": m.get("url"),
        "file_path": c["file_path"], "symbol": c["symbol_name"],
        "start_line": c["start_line"], "end_line": c["end_line"],
        "commit": m.get("commit"), "author": m.get("author"),
        "last_modified": m.get("last_modified"),
    }


def answer(retriever: Retriever, question: str, mode: str = "hybrid",
           k: int = config.LLM_CONTEXT_CHUNKS, model: str = config.LLM_MODEL) -> dict:
    t0 = time.perf_counter()
    chunks = retriever.search(question, mode=mode, k=k)
    t_retrieve = (time.perf_counter() - t0) * 1000

    out = chat(build_messages(question, chunks), model=model)

    used = sorted({int(n) for n in _CITE.findall(out["text"])})
    valid = [n for n in used if 1 <= n <= len(chunks)]
    inferred = []
    if not used:
        # Small models sometimes skip the [n] markers. Fall back to linking
        # sources whose symbol the answer names, and flag them as inferred.
        inferred = infer_citations(out["text"], chunks)
        valid = inferred
    return {
        "question": question,
        "answer": out["text"],
        "citations": [citation(n, chunks[n - 1]) for n in valid],
        "invalid_citations": [n for n in used if n not in valid],
        "inferred_citations": bool(inferred),
        "sources": [citation(i, c) for i, c in enumerate(chunks, 1)],
        "model": out["model"],
        "mode": mode,
        "timing_ms": {"retrieve": round(t_retrieve), "generate": round(out["gen_ms"]),
                      "total": round((time.perf_counter() - t0) * 1000)},
    }
