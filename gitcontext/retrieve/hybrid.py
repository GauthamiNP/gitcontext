"""One entry point for all four retrieval modes compared in the eval.

  dense   - Qdrant vector search
  bm25    - keyword search
  hybrid  - both, fused with Reciprocal Rank Fusion
  rerank  - hybrid candidates re-scored by a cross-encoder
"""

from __future__ import annotations

from .. import config
from ..chunks_io import load_chunks
from .bm25 import BM25Index

MODES = ("dense", "bm25", "hybrid", "rerank")


def rrf(rankings: list[list[dict]], k: int = 60) -> list[dict]:
    """Reciprocal Rank Fusion: score = sum 1/(k + rank). Uses ranks, not raw
    scores, so cosine similarities and BM25 scores don't need calibrating."""
    fused: dict[str, float] = {}
    by_id: dict[str, dict] = {}
    for ranking in rankings:
        for rank, c in enumerate(ranking):
            fused[c["chunk_id"]] = fused.get(c["chunk_id"], 0.0) + 1.0 / (k + rank + 1)
            by_id.setdefault(c["chunk_id"], c)
    order = sorted(fused, key=fused.get, reverse=True)
    return [{**by_id[i], "score": fused[i]} for i in order]


class Retriever:
    def __init__(self, chunks_path: str = config.CHUNKS_PATH, need_dense: bool = True,
                 include_tests: bool = False):
        # Test code mentions every feature by name and crowds out the real
        # implementation, so it is filtered out unless asked for.
        self.include_tests = include_tests
        self.bm25 = BM25Index(load_chunks(chunks_path))
        self.client = self.embedder = None
        if need_dense:
            from .embedder import Embedder
            from .store import get_client
            self.embedder = Embedder()
            self.client = get_client()

    def dense(self, query: str, k: int = 20) -> list[dict]:
        from .store import search
        return search(self.client, self.embedder.embed_query(query), k=k,
                      include_tests=self.include_tests)

    def search(self, query: str, mode: str = "rerank", k: int = 5,
               candidates: int = 30) -> list[dict]:
        if mode == "dense":
            return self.dense(query, k)
        if mode == "bm25":
            return self.bm25.search(query, k, self.include_tests)
        fused = rrf([self.dense(query, candidates),
                     self.bm25.search(query, candidates, self.include_tests)])
        if mode == "hybrid":
            return fused[:k]
        if mode == "rerank":
            from .rerank import rerank
            return rerank(query, fused[:candidates], k=k)
        raise ValueError(f"mode must be one of {MODES}")
