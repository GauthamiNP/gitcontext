"""Keyword search with BM25 and a code-aware tokenizer.

Dense embeddings blur exact identifiers ("rebuild_auth", "TooManyRedirects").
BM25 nails them, so the two complement each other in hybrid search.
"""

from __future__ import annotations

import re

from rank_bm25 import BM25Okapi

_WORD = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+")
_CAMEL = re.compile(r"[A-Z]+(?=[A-Z][a-z])|[A-Z]?[a-z]+|[A-Z]+|\d+")
STOP = {"the", "a", "an", "is", "are", "of", "to", "in", "and", "or", "for", "on",
        "how", "what", "where", "does", "do", "which", "when", "why", "it", "this",
        "self", "def", "return", "if", "else", "none", "import", "from", "file"}


def tokenize(text: str) -> list[str]:
    """'SessionRedirectMixin.rebuild_auth' ->
    ['sessionredirectmixin', 'session', 'redirect', 'mixin', 'rebuild_auth', 'rebuild', 'auth']
    Keeps the whole identifier (exact matches score high) plus its parts."""
    out = []
    for w in _WORD.findall(text):
        lw = w.lower()
        if lw in STOP:
            continue
        out.append(lw)
        parts = [p.lower() for s in w.split("_") for p in _CAMEL.findall(s)]
        if len(parts) > 1:
            out += [p for p in parts if p not in STOP and len(p) > 1]
    return out


class BM25Index:
    def __init__(self, chunks: list[dict]):
        self.chunks = chunks
        # symbol + path are repeated so a name match counts for a bit more
        docs = [tokenize(f"{c['symbol_name']} {c['symbol_name']} {c['file_path']} {c['text']}")
                for c in chunks]
        self.bm25 = BM25Okapi(docs)

    def search(self, query: str, k: int = 20, include_tests: bool = False,
               scope: str = "all") -> list[dict]:
        scores = self.bm25.get_scores(tokenize(query))
        out = []
        for i in scores.argsort()[::-1]:
            if scores[i] <= 0 or len(out) == k:
                break
            c = self.chunks[i]
            if scope == "code" and c["is_history"] or scope == "history" and not c["is_history"]:
                continue
            if include_tests or not c["is_test"]:
                out.append({**self.chunks[i], "score": float(scores[i])})
        return out
