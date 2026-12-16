"""Stale-index detection and incremental re-indexing.

The index remembers the commit it was built from (`indexed_at_commit` on every
chunk). To refresh:

  1. `git diff --name-status <indexed>..HEAD` lists files added, modified,
     deleted or renamed since then.
  2. Only those files are re-chunked.
  3. A new chunk whose (file, symbol, content_hash) matches an old chunk reuses
     the old vector, so unchanged functions in a changed file aren't re-embedded
     (line numbers and metadata are still updated).
  4. Points for chunks that disappeared are deleted from Qdrant.

Cost is proportional to what changed, not to the size of the repo.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from git import Repo
from qdrant_client import models

from .. import config
from ..chunks_io import is_test_path
from ..retrieve import store
from .repo import chunk_repo, is_indexable


@dataclass
class Staleness:
    indexed_commit: str
    head_commit: str
    commits_behind: int
    changed: dict[str, str] = field(default_factory=dict)   # path -> A/M/D

    @property
    def stale(self) -> bool:
        return bool(self.changed) or self.indexed_commit != self.head_commit


def _read_chunks(path: Path) -> list[dict]:
    with open(path) as fh:
        return [json.loads(l) for l in fh if l.strip()]


def check(repo_root: Path, chunks_path: Path = Path(config.CHUNKS_PATH),
          pull: bool = False) -> Staleness:
    repo = Repo(repo_root)
    if pull:
        repo.remotes.origin.pull()
    old = _read_chunks(chunks_path)
    indexed = old[0]["metadata"]["indexed_at_commit"]
    head = repo.head.commit.hexsha
    changed: dict[str, str] = {}
    behind = 0
    if indexed != head:
        behind = int(repo.git.rev_list("--count", f"{indexed}..{head}"))
        for line in repo.git.diff("--name-status", "-M", indexed, head).splitlines():
            status, *paths = line.split("\t")
            if status.startswith("R"):              # rename = delete old + add new
                old_p, new_p = paths
                if is_indexable(old_p):
                    changed[old_p] = "D"
                if is_indexable(new_p):
                    changed[new_p] = "A"
            elif is_indexable(paths[0]):
                changed[paths[0]] = status[0]
    return Staleness(indexed, head, behind, changed)


def reindex(repo_root: Path, chunks_path: Path = Path(config.CHUNKS_PATH),
            pull: bool = False, embedder=None, client=None) -> dict:
    t0 = time.perf_counter()
    st = check(repo_root, chunks_path, pull)
    report = {"indexed_commit": st.indexed_commit[:10], "head_commit": st.head_commit[:10],
              "commits_behind": st.commits_behind, "files_changed": len(st.changed),
              "chunks_added": 0, "chunks_reused": 0, "chunks_deleted": 0, "seconds": 0.0}
    old = _read_chunks(chunks_path)
    if not st.stale:
        return report

    touched = set(st.changed)
    keep = [c for c in old if c["file_path"] not in touched]
    old_touched = [c for c in old if c["file_path"] in touched]
    new_chunks = [c.to_dict() for c in
                  chunk_repo(repo_root, only=[f for f, s in st.changed.items() if s != "D"])[0]]

    # reuse vectors for chunks whose code didn't change
    old_by_key = {(c["file_path"], c["symbol_name"], c["content_hash"]): c for c in old_touched}
    reuse, embed = [], []
    for c in new_chunks:
        (reuse if (c["file_path"], c["symbol_name"], c["content_hash"]) in old_by_key else embed).append(c)

    if client is None:
        client = store.get_client()
    new_ids = {store.point_id(c["chunk_id"]) for c in new_chunks}
    gone = [store.point_id(c["chunk_id"]) for c in old_touched
            if store.point_id(c["chunk_id"]) not in new_ids]

    for c in new_chunks:
        c["is_test"] = is_test_path(c["file_path"])

    if reuse:
        olds = [old_by_key[(c["file_path"], c["symbol_name"], c["content_hash"])] for c in reuse]
        got = client.retrieve(config.COLLECTION, ids=[store.point_id(o["chunk_id"]) for o in olds],
                              with_vectors=True)
        vec = {p.id: p.vector for p in got}
        vecs = np.array([vec[store.point_id(o["chunk_id"])] for o in olds])
        store.upsert_chunks(client, reuse, vecs)
    if embed:
        if embedder is None:
            from ..retrieve.embedder import Embedder
            embedder = Embedder()
        store.upsert_chunks(client, embed, embedder.embed_passages([c["text"] for c in embed]))
    if gone:
        client.delete(config.COLLECTION, points_selector=models.PointIdsList(points=gone))

    # every chunk now reflects HEAD
    merged = keep + new_chunks
    for c in merged:
        c["metadata"]["indexed_at_commit"] = st.head_commit
        c.pop("is_test", None)
    # one call stamps the new commit on every point (nested key update)
    client.set_payload(config.COLLECTION, payload={"indexed_at_commit": st.head_commit},
                       key="metadata", points=models.Filter())
    with open(chunks_path, "w") as fh:
        for c in merged:
            fh.write(json.dumps(c) + "\n")

    report.update(chunks_added=len(embed), chunks_reused=len(reuse), chunks_deleted=len(gone),
                  seconds=round(time.perf_counter() - t0, 1))
    return report
