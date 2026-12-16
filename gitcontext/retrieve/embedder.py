"""Dense embeddings via sentence-transformers (runs on CPU)."""

from __future__ import annotations

from functools import lru_cache

import numpy as np

from .. import config


@lru_cache(maxsize=2)
def _model(name: str):
    from sentence_transformers import SentenceTransformer
    return SentenceTransformer(name)


class Embedder:
    def __init__(self, model_name: str = config.EMBED_MODEL):
        self.model_name = model_name
        self.model = _model(model_name)
        self.dim = self.model.get_embedding_dimension()

    def embed_passages(self, texts: list[str], batch_size: int = 32) -> np.ndarray:
        return self.model.encode(texts, batch_size=batch_size, normalize_embeddings=True,
                                 show_progress_bar=len(texts) > 100)

    def embed_query(self, query: str) -> np.ndarray:
        return self.model.encode(config.QUERY_PREFIX + query, normalize_embeddings=True)
