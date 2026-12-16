"""Embed data/chunks.jsonl and load it into Qdrant.

Usage:
    python scripts/index.py                    # embedded Qdrant in data/qdrant_local
    QDRANT_URL=http://localhost:6333 python scripts/index.py   # Docker Qdrant
"""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from gitcontext import config                                   # noqa: E402
from gitcontext.chunks_io import load_all_chunks                    # noqa: E402
from gitcontext.retrieve.embedder import Embedder               # noqa: E402
from gitcontext.retrieve import store                           # noqa: E402


def main():
    chunks = load_all_chunks()
    n_hist = sum(c["is_history"] for c in chunks)
    print(f"Loaded {len(chunks) - n_hist} code chunks + {n_hist} history chunks")

    t = time.perf_counter()
    emb = Embedder()
    vecs = emb.embed_passages([c["text"] for c in chunks])
    print(f"Embedded with {emb.model_name} (dim {emb.dim}) in {time.perf_counter() - t:.1f}s")

    client = store.get_client()
    store.recreate_collection(client, emb.dim)
    store.upsert_chunks(client, chunks, vecs)
    n = client.count(config.COLLECTION).count
    where = config.QDRANT_URL or config.QDRANT_PATH
    print(f"Qdrant collection '{config.COLLECTION}' at {where}: {n} points")


if __name__ == "__main__":
    main()
