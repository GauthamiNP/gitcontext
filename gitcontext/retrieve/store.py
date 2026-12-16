"""Qdrant vector store: one point per chunk, full chunk dict as payload."""

from __future__ import annotations

import uuid

import atexit

from qdrant_client import QdrantClient, models

from .. import config


def get_client() -> QdrantClient:
    if config.QDRANT_URL:
        client = QdrantClient(url=config.QDRANT_URL)
    else:
        client = QdrantClient(path=config.QDRANT_PATH)  # embedded, file-backed
    atexit.register(client.close)
    return client


def point_id(chunk_id: str) -> str:
    # Qdrant ids must be ints or UUIDs; derive a stable UUID from our chunk id
    return str(uuid.uuid5(uuid.NAMESPACE_URL, chunk_id))


def recreate_collection(client: QdrantClient, dim: int, name: str = config.COLLECTION):
    if client.collection_exists(name):
        client.delete_collection(name)
    client.create_collection(
        name,
        vectors_config=models.VectorParams(size=dim, distance=models.Distance.COSINE),
    )
    if not config.QDRANT_URL:
        return  # embedded mode ignores payload indexes
    # payload indexes make metadata filters (file, type, tests) fast on a server
    for field in ("file_path", "chunk_type", "symbol_name"):
        client.create_payload_index(name, field, models.PayloadSchemaType.KEYWORD)
    for field in ("is_test", "is_history"):
        client.create_payload_index(name, field, models.PayloadSchemaType.BOOL)


def upsert_chunks(client: QdrantClient, chunks: list[dict], vectors,
                  name: str = config.COLLECTION, batch: int = 128):
    for i in range(0, len(chunks), batch):
        client.upsert(name, points=[
            models.PointStruct(id=point_id(c["chunk_id"]), vector=v.tolist(), payload=c)
            for c, v in zip(chunks[i:i + batch], vectors[i:i + batch])
        ])


def search(client: QdrantClient, query_vec, k: int = 20, name: str = config.COLLECTION,
           include_tests: bool = False, scope: str = "all") -> list[dict]:
    must, must_not = [], []
    if not include_tests:
        must_not.append(models.FieldCondition(key="is_test", match=models.MatchValue(value=True)))
    if scope in ("code", "history"):
        must.append(models.FieldCondition(key="is_history",
                                          match=models.MatchValue(value=scope == "history")))
    flt = models.Filter(must=must or None, must_not=must_not or None) if (must or must_not) else None
    res = client.query_points(name, query=query_vec.tolist(), limit=k,
                              query_filter=flt, with_payload=True)
    return [{**p.payload, "score": p.score} for p in res.points]
