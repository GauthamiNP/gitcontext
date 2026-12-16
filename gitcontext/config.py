"""Central settings. Override any of these with environment variables."""

import os

# Qdrant: set QDRANT_URL to use a server (docker compose up -d).
# Leave it unset to use Qdrant's embedded local mode (no Docker needed).
QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_PATH = os.getenv("QDRANT_PATH", "data/qdrant_local")
COLLECTION = os.getenv("GITCONTEXT_COLLECTION", "gitcontext")

CHUNKS_PATH = os.getenv("GITCONTEXT_CHUNKS", "data/chunks.jsonl")

# Small, strong, CPU-friendly defaults. Swap for a code-specific model later
# (e.g. jinaai/jina-embeddings-v2-base-code) and compare in the eval.
EMBED_MODEL = os.getenv("GITCONTEXT_EMBED_MODEL", "BAAI/bge-small-en-v1.5")
RERANK_MODEL = os.getenv("GITCONTEXT_RERANK_MODEL", "cross-encoder/ms-marco-MiniLM-L-6-v2")

# BGE models retrieve better when the *query* (not the passage) has this prefix.
QUERY_PREFIX = os.getenv(
    "GITCONTEXT_QUERY_PREFIX",
    "Represent this sentence for searching relevant passages: "
    if "bge" in EMBED_MODEL.lower() else "",
)
