"""Cross-encoder reranking: score (query, chunk) pairs jointly.

Slower than bi-encoder search, so it only runs on the top ~20-30 candidates.
"""

from __future__ import annotations

from functools import lru_cache

from .. import config


@lru_cache(maxsize=1)
def _model(name: str):
    from sentence_transformers import CrossEncoder
    return CrossEncoder(name, max_length=512)


def rerank(query: str, candidates: list[dict], k: int = 5,
           model_name: str = config.RERANK_MODEL) -> list[dict]:
    if not candidates:
        return []
    scores = _model(model_name).predict([(query, c["text"]) for c in candidates])
    ranked = sorted(zip(candidates, scores), key=lambda x: float(x[1]), reverse=True)
    return [{**c, "rerank_score": float(s)} for c, s in ranked[:k]]
